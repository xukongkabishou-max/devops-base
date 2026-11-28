const compiled = ["磁盘中已有 PA 可执行文件", "磁盘中已有 PB 可执行文件"];
const pipeline = "示例命令 ./PA input.txt | ./PB。下面跟踪 PA₁ 和 PB₁。";
const mapped = "PA₁ 的页表：虚拟页 0x3 → 页框 0x2A。PB₁ 的页表：虚拟页 0x3 → 页框 0x13。";
const inputDisk = "PA、PB 和 input.txt 在磁盘。";
const bufferRam = "PA₁ 的堆页在页框 0x2A，PB₁ 的堆页在页框 0x13。已驻留的代码和栈页也在内存里。";

const stages = [
  {
    title: "编写源码", source: ["编辑器正在写 PA.c", "编辑器正在写 PB.c"],
    instances: "正在运行的是编辑器。图中的 PA、PB 将在后面启动。",
    scheduler: "编辑器线程正在执行。保存文件时，它进入内核，使用自己的内核栈。",
    pages: "编辑器使用自己的页表，编辑内容位于它的用户内存。",
    io: "保存源码时，内核把写入内容交给文件系统。",
    pipe: "管道尚未创建。", cpu: ["核 0 · 编辑器，用户态，PC 指向编辑器指令", "核 1 · 空闲"],
    ram: "编辑器的代码、堆、栈和源码缓冲区占用内存。", disk: "保存后，源码文件经写回落盘。",
    explain: "源码是文件。此时使用 CPU、栈和堆的是编辑器进程。", topic: "launch",
  },
  {
    title: "编译与链接", source: ["PA.c → PA.o → 可执行文件 PA", "PB.c → PB.o → 可执行文件 PB"],
    instances: "两个可执行文件可反复启动。每次启动会得到一个新的进程。",
    scheduler: "编译器和链接器作为进程运行，各有用户栈和内核栈。",
    pages: "CPU 使用编译工具各自的页表，访问源码缓冲区和符号表。",
    io: "工具通过系统调用读取源码、生成目标文件和可执行文件。",
    pipe: "示例的管道尚未创建。", cpu: ["核 0 · 编译 PA，用户态", "核 1 · 可并行编译 PB，用户态"],
    ram: "编译器的代码、调用栈、符号表和文件缓存。",
    disk: "源码 → 目标文件 → 可执行文件。", explain: "编译时核心执行的是编译器的机器指令。生成的 PA、PB 此时是磁盘里的可执行文件。", topic: "launch",
  },
  {
    title: "启动两个进程", source: compiled, live: true,
    instances: "每跑一次 ./PA input.txt | ./PB，就得到一对新进程。再跑一次可得到 PA₂ / PB₂，各有地址空间和管道。这里跟踪第一对。",
    scheduler: "Shell 创建子进程，安排描述符。内核为两边的主线程建立任务记录与内核栈。",
    pages: "execve() 建立独立映射。代码按需载入，初始用户栈保存参数。示例缓冲页还未分配。",
    io: "文件系统查找 PA 和 PB，并提供可执行段的文件映射。",
    pipe: "Shell 创建管道，把 PA₁ 的标准输出接写端，把 PB₁ 的标准输入接读端。",
    cpu: ["核 0 · 子进程执行 execve()，内核态", "核 1 · 此刻空闲"],
    ram: "初始栈页、页表等已建立，部分代码页可在首次取指时调入。", disk: inputDisk,
    tasks: ["读取线程 T1 · 入口", "计数线程 T2 · 入口"], heaps: ["缓冲区未分配", "缓冲区未分配"],
    explain: "一份程序文件可以对应多份运行现场。复制的是进程的管理状态，每个进程都能独立运行或退出。", topic: "launch",
  },
  {
    title: "取指、用栈和堆", source: compiled, live: true, instances: pipeline,
    scheduler: "PA₁ 创建发送线程 T3。T1 和 T3 共享堆与页表，各用自己的用户栈和内核栈。",
    pages: mapped, io: "堆页首次写入如触发缺页，内核分配页框，更新页表后让原指令重试。",
    pipe: "管道已接通，当前未写入。",
    cpu: ["核 0 · T1，用户态，PC 0x1040，SP 0x7EF0，数据指针 0x3064", "核 1 · T2，用户态，PC 0x2040，SP 0x7EF0"],
    ram: bufferRam, disk: inputDisk, extraThread: true, address: true,
    tasks: ["T1 · 运行", "T2 · 运行"], heaps: ["Slot.bytes 等待文件数据", "buf 等待管道数据"],
    explain: "核里的 PC 记录指令位置，SP 记录栈顶。PA 的局部变量 slot 和 PB 的 buf 都可存在用户栈上，它们保存的是地址，真正的文本字节放在堆缓冲区。", topic: "memory",
  },
  {
    title: "读盘、阻塞与切换", source: compiled, live: true, instances: pipeline,
    scheduler: "T1 在 read() 内等待设备，内核保留它的现场与内核栈，选择就绪的 T2 接手核 0。",
    pages: mapped, io: "文件缓存未命中。文件系统定位块，驱动提交请求。设备完成后发中断，T1 进入就绪队列。",
    pipe: "管道为空。T2 如果先调用阻塞式 read()，也会睡眠。",
    cpu: ["核 0 · 从 T1 内核态切到 T2，恢复 T2 的 PC / SP 和地址空间", "核 1 · 本步用单核演示"],
    ram: bufferRam + " 设备把文本读入页缓存中，T1 恢复后再复制到用户缓冲区。", disk: "设备正在读取 input.txt 的数据块。",
    extraThread: true, address: true, tasks: ["T1 · 等设备", "T2 · 获得 CPU"], heaps: ["先等设备读到页缓存", "等待生产方发送"],
    explain: "进入内核处理 read() 时仍是 T1。T1 阻塞后才切换线程。调度器以后还会把 CPU 交还给就绪的 T1，它从先前暂停的位置继续。", topic: "tasks",
  },
  {
    title: "线程交接、进程通信", source: compiled, live: true, instances: pipeline,
    scheduler: "T1 把数据交给 T3 并发布队列许可。T3 写入管道后可唤醒在读端等待的 T2。",
    pages: mapped, io: "管道数据经物理内存流转。设备此刻没有新的读取请求。",
    pipe: "PA₁ 的堆 → write() → 内核管道页 → read() → PB₁ 的堆。",
    cpu: ["核 0 · T3 执行 write()，进入内核态", "核 1 · T2 被唤醒，恢复 read()"],
    ram: bufferRam + " 内核管道页暂存待取走的字节。", disk: inputDisk,
    extraThread: true, address: true, tasks: ["T1 · 已发布共享槽位", "T2 · 读入文本"], heaps: ["Slot.bytes 由 T1 和 T3 共享", "收到的字节写入本进程的 buf"],
    explain: "PA.c 用 empty 和 full 两个信号量轮流交接一个槽位。T3 的 write() 把 Slot.bytes 发入管道，PB.c 的 read() 再读入自己的 buf。", topic: "coordination",
  },
  {
    title: "并发与并行", source: compiled, live: true, instances: pipeline,
    scheduler: "单核交替恢复 T1 和 T2 的现场。双核可以同时为两线程提供执行位置。",
    pages: mapped, io: "缓存命中时，T1 可直接从文件页缓存取得下一批文本。",
    pipe: "发送和接收可以重叠。写端可能因缓冲区满而等待，读端可能因为空而等待。",
    cpu: ["核 0 · T1 读取下一批，用户态或进入 read()", "核 1 · T2 统计上一批，用户态"],
    ram: bufferRam + " 各进程的栈、堆数据保留在各自映射的内存中。", disk: inputDisk,
    extraThread: true, address: true, tasks: ["T1 · 读取下一批", "T2 · 处理上一批"], heaps: ["新的输入块", "上一批文本和累计行数"],
    explain: "双核可以在同一时刻执行两条指令流。只有一核时，两条指令流只能交错推进。在某一刻就绪的线程由调度器选择。", topic: "schedule", toggleCores: true,
  },
  {
    title: "关闭管道并退出", source: compiled,
    instances: "PA₁ 与 PB₁ 已退出。Shell 可以再次从同一份 PA、PB 文件启动新的进程。",
    scheduler: "内核结束线程、回收各自的栈与地址空间。Shell 读取退出状态后，剩余的进程记录被回收。",
    pages: "移除进程映射，归还可释放的私有页。文件缓存可以暂时留在内存。",
    io: "PB 输出总行数，终端显示结果。原始文件保存在磁盘。",
    pipe: "所有写端关闭且缓冲区读空后，PB 的 read() 返回 0，表示文件结束。",
    cpu: ["核 0 · 可执行 Shell 或其他就绪线程", "核 1 · 可执行其他任务或空闲"],
    ram: "PA₁ / PB₁ 的堆和栈已回收。管道在最后的引用释放后回收。", disk: inputDisk,
    explain: "进程退出释放本次运行的资源。磁盘里的程序文件仍然可以启动下一次运行。", topic: "tasks",
  },
];

const stepList = document.querySelector("#life-steps");
const fields = [...document.querySelectorAll("[data-field]")];
const title = document.querySelector("#life-title");
const count = document.querySelector("#life-count");
const processes = document.querySelector("#life-processes");
const kernelStacks = document.querySelector("#life-kernel-stacks");
const address = document.querySelector("#life-address");
const previous = document.querySelector("#life-prev");
const next = document.querySelector("#life-next");
const explanation = document.querySelector("#life-explain");
const topic = document.querySelector("#life-topic");
const announcement = document.querySelector("#life-announcement");
let stageIndex = 0;
let dualCore = true;

const buttons = stages.map(({ title }, index) => {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = title;
  button.addEventListener("click", () => renderStage(index));
  item.append(button);
  stepList.append(item);
  return button;
});

function processCard(stage, index, finished) {
  const name = index === 0 ? "PA₁ · 生产者" : "PB₁ · 消费者";
  if (!stage.live) return `<div class="map-card process-card dormant"><h4>${name}</h4><small>${finished ? "进程已退出，线程已结束，地址空间已释放。" : "进程尚未创建，线程和地址空间也还未建立。"}</small></div>`;
  const owner = index === 0 ? "T1" : "T2";
  const hasSender = index === 0 && stage.extraThread;
  const extraStack = index === 0 && stage.extraThread
    ? '<div class="map-stack"><b>T3 用户栈</b><small><code>send_to_pipe()</code> 的局部变量 <code>slot</code>、<code>len</code>、<code>sent</code>。T3 有自己的寄存器现场。</small></div>' : "";
  const locals = index === 0
    ? "<code>read_file()</code> 的 <code>fd</code>、<code>slot</code>、<code>n</code>"
    : "<code>main()</code> 的 <code>buf</code>、<code>n</code>、<code>lines</code>";
  return `<section class="map-card process-card">
    <h4>${name}</h4>
    <section class="process-group">
      <h5>进程的线程</h5>
      <div class="thread-record"><b>${stage.tasks[index]}</b><small>自己的 PC 和寄存器。用户态 SP → 下方的 ${owner} 用户栈。</small></div>
      ${hasSender ? '<div class="thread-record"><b>T3 · 发送线程</b><small>自己的 PC 和寄存器。用户态 SP → 下方的 T3 用户栈。</small></div>' : ""}
    </section>
    <section class="process-group address-space">
      <h5>本进程的虚拟地址空间</h5>
      <div class="memory-group">
        <b>进程内共享区域</b>
        <div class="map-segment"><b>代码段和全局数据</b><small>本进程的线程使用同一份映射。</small></div>
        <div class="map-heap"><b>堆 · ${stage.heaps[index]}</b><small>${stage.address ? "缓冲区虚拟地址 0x3064（示意）" : "程序运行后可申请堆缓冲区。"}</small></div>
      </div>
      <div class="memory-group">
        <b>按线程分配的用户栈</b>
        <div class="map-stack"><b>${owner} 用户栈</b><small>${stage.address ? locals + "。栈顶虚拟地址 0x7EF0（示意）。" : "装载时的初始栈保存程序参数。"}</small></div>
        ${extraStack}
      </div>
    </section>
  </section>`;
}

function renderStage(index) {
  stageIndex = index;
  const stage = stages[index];
  const values = { ...stage, sourceA: stage.source[0], sourceB: stage.source[1], core0: stage.cpu[0], core1: stage.cpu[1] };
  if (stage.toggleCores && !dualCore) {
    values.core0 = "核 0 · T1 → T2 → T1，交替执行";
    values.core1 = "单核示例 · 仅使用核 0";
  }
  for (const field of fields) field.textContent = values[field.dataset.field];
  buttons.forEach((button, position) => button.setAttribute("aria-current", position === index ? "step" : "false"));
  title.textContent = stage.title;
  count.textContent = `第 ${index + 1} 步 / 共 ${stages.length} 步`;
  const finished = index === stages.length - 1;
  processes.innerHTML = processCard(stage, 0, finished) + processCard(stage, 1, finished);
  kernelStacks.hidden = !stage.live;
  kernelStacks.innerHTML = stage.live ? `
    <div class="map-card"><strong>PA₁ 线程的内核栈</strong>
      <div class="thread-record"><b>T1 内核栈</b><small>${index === 4 ? "保留 read() 的调用现场，等设备完成。" : "T1 进入内核时使用。"}</small></div>
      ${stage.extraThread ? '<div class="thread-record"><b>T3 内核栈</b><small>T3 执行 write() 等系统调用时使用。</small></div>' : ""}
    </div>
    <div class="map-card"><strong>PB₁ 线程的内核栈</strong>
      <div class="thread-record"><b>T2 内核栈</b><small>${index === 5 ? "从管道 read() 的等待位置继续。" : "T2 进入内核时使用。"}</small></div>
    </div>` : "";
  address.hidden = !stage.address;
  address.innerHTML = stage.address ? `<strong>一次内存访问怎样穿过这张图（4 KiB 页，地址为示意）</strong>
    <div class="translation-row"><span>PA 取 <code>slot-&gt;bytes</code> 的地址，PB 取 <code>buf</code></span><b>→</b><span>CPU 寄存器保存指针值 <code>0x3064</code><small>虚拟页 0x3 ＋ 页内偏移 0x064</small></span><b>→</b><span>CPU 的内存管理单元查当前页表<small>页表由内核建立，硬件可缓存映射</small></span></div>
    <div class="twin"><div><small>PA₁ 页表 → 物理内存</small><code>0x2A × 0x1000 + 0x064 = 0x2A064</code></div><div><small>PB₁ 页表 → 物理内存</small><code>0x13 × 0x1000 + 0x064 = 0x13064</code></div></div>` : "";
  explanation.textContent = stage.explain;
  topic.href = `#${stage.topic}`;
  coreToggle.hidden = !stage.toggleCores;
  coreToggle.setAttribute("aria-pressed", String(dualCore));
  coreToggle.textContent = dualCore ? "双核 → 切到单核" : "单核 → 切到双核";
  previous.disabled = index === 0;
  next.disabled = index === stages.length - 1;
  announcement.textContent = `${count.textContent} · ${stage.title}`;
}

const coreToggle = document.createElement("button");
coreToggle.type = "button";
coreToggle.addEventListener("click", () => {
  dualCore = !dualCore;
  renderStage(stageIndex);
});
next.after(coreToggle);
previous.addEventListener("click", () => renderStage(stageIndex - 1));
next.addEventListener("click", () => renderStage(stageIndex + 1));
renderStage(0);
