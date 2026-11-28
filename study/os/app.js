const threadSource = [
  '#include <pthread.h>', '#include <stdio.h>', '#include <stdlib.h>', '',
  'int global_num = 100;',
  '',
  'static void test(void) {',
  '    int a = 10;',
  '    printf("test: a=%d\\n", a);',
  '}',
  '',
  'static void *worker(void *arg) {',
  '    int b = 20;',
  '    const int *q = arg;',
  '    printf("worker: %d\\n", b + *q + global_num);',
  '    return NULL;',
  '}',
  '',
  'int main(void) {',
  '    int x = 30;',
  '    int *p = malloc(sizeof *p);',
  '    if (!p) return 1;',
  '    *p = 40;',
  '    pthread_t tid;',
  '    if (pthread_create(&tid, NULL, worker, p)) {',
  '        free(p);',
  '        return 1;',
  '    }',
  '    test();',
  '    if (pthread_join(tid, NULL)) return 1;',
  '    printf("main: x=%d\\n", x);',
  '    free(p);',
  '}',
];

const sharedSource = [
  '#define _DEFAULT_SOURCE',
  '#include <stdio.h>',
  '#include <stdlib.h>',
  '#include <sys/mman.h>',
  '#include <sys/wait.h>',
  '#include <unistd.h>',
  '',
  'int main(void) {',
  '    int *p = mmap(NULL, sizeof *p,',
  '        PROT_READ | PROT_WRITE,',
  '        MAP_SHARED | MAP_ANONYMOUS, -1, 0);',
  '    if (p == MAP_FAILED) return 1;',
  '    *p = 40;',
  '',
  '    pid_t child = fork();',
  '    if (child < 0) return 1;',
  '    if (child == 0) {',
  '        *p = 42;',
  '        _exit(0);',
  '    }',
  '    if (waitpid(child, NULL, 0) < 0) return 1;',
  '    printf("A sees %d\\n", *p);',
  '    munmap(p, sizeof *p);',
  '}',
];

const notes = {
  cpu: ["CPU 寄存器", "PC 记着执行到哪条指令，SP 记着当前线程用到栈的哪儿。", "x86-64 上通常称 RIP 和 RSP。切换线程时，内核保存和恢复执行现场。同进程线程通常使用同一地址空间。", []],
  text: ["代码段 · main / test / worker", "三段函数代码都在这里。线程运行某个函数时，只在自己的栈上留下这一次调用的记录。", "可执行文件的指令通常映射为可读、可执行的文件页。栈帧的布局依赖 ABI 和编译选项。", [7, 12, 19]],
  data: ["数据段 · global_num", "全局变量只有这一份，主线程和工作线程都能用它。", "这个已初始化的可写全局整数通常在 .data。未初始化的全局变量通常放在 .bss。", [5, 15]],
  heap: ["堆对象 · *p = 40", "p 保存地址，40 存在这个地址指向的对象里。把 p 传给 worker，两个线程就可以读到同一个整数。", "对象由 malloc 分配，可能来自传统堆或分配器管理的其他映射。主线程等待 worker 结束后再 free。", [21, 23, 25, 30, 32]],
  main: ["主线程栈 · main() 调用帧", "x 是局部整数，p 是局部指针。图里从 p 连出去的那份数据在堆上。", "教学图把变量画在栈帧里。编译器也可以把局部变量保存在寄存器里或消除它们。", [19, 20, 21]],
  test: ["主线程栈 · test() 调用帧", "调用 test() 时，主线程多出一层记录，函数返回后 a 的生命周期结束。", "test() 在调用者线程里执行，函数调用无需新建线程。返回地址与局部变量的位置遵循编译器和 ABI 约定。", [7, 8, 29]],
  worker: ["工作线程栈 · worker() 调用帧", "工作线程有自己的局部变量 b 和指针 q，q 指向主线程交给它的同一个堆对象。", "线程各有用户栈和寄存器现场，仍在同一虚拟地址空间。持有效指针时，同进程其他线程也可访问栈对象，需注意生命周期和并发同步。", [12, 13, 14, 25]],
  mmu: ["地址翻译 · MMU 与页表", "CPU 拿到指针后，要用当前进程的地址对照表查找它落在哪块内存。", "MMU（Memory Management Unit，内存管理单元）先查 TLB（Translation Lookaside Buffer，地址转换缓存），未命中时用页表查物理页框并检查权限。", []],
  ram: ["物理内存 · 页框", "写入 40 后，两个线程通过同一个地址可以读到这同一份数据。", "示意采用 4 KiB 页。虚拟地址 0x3064 拆成虚拟页 0x3 与偏移 0x064。若映射到页框 0x2A，则物理地址为 0x2A064。", [23]],
  sharedA: ["进程 A · 共享映射", "父进程创建一块可以跨进程共享的内存，随后等待子进程改完。", "mmap() 建立 MAP_SHARED 匿名映射。fork() 后双方均保留这份共享映射。waitpid() 让父进程在子进程退出后再读。", [9, 10, 11, 15, 20, 21]],
  sharedB: ["进程 B · 共享映射", "子进程有自己的栈，但可以直接在共同的页面里把 40 改成 42。", "普通私有映射在 fork() 后通常使用写时复制。MAP_SHARED 映射的修改可以对另一进程可见。", [15, 17, 18, 19]],
  sharedPage: ["同一物理页 · 两套进程页表", "两个进程各有一份地址对照表，可以指到同一块内存。", "同一共享页可映射到相同或不同的虚拟地址。这里用 fork()，继承的虚拟地址相同。独立进程可用 shm_open() 打开同一个对象再 mmap()，此时各自选出的虚拟地址可能不同。", [9, 11, 15, 17, 21]],
};

const examples = {
  threads: {
    file: "memory.c", source: threadSource, command: "cc -g -O0 -pthread memory.c -o memory && ./memory",
    steps: [
      ["进入 main", "main"], ["申请堆对象", "heap"], ["调用 test", "test"], ["对照两条线程栈", "worker"],
    ],
  },
  shared: {
    file: "shared.c", source: sharedSource, command: "cc -g -O0 shared.c -o shared && ./shared",
    steps: [["建立共享映射", "sharedA"], ["fork 后子进程写入", "sharedB"], ["父进程读到 42", "sharedPage"]],
  },
};

const source = document.querySelector("#source");
const topology = document.querySelector("#topology");
const stepGroup = document.querySelector("#steps");
const exampleButtons = [...document.querySelectorAll("[data-example]")];
let example = "threads";
let step = 0;

function node(id, label, value, style = "") {
  return `<button type="button" class="node ${style}" data-node="${id}" aria-pressed="false"><b>${label}</b><small>${value}</small></button>`;
}

function layer(label, content) {
  return `<section class="layer"><h3 class="layer-title">${label}</h3>${content}</section>`;
}

function threadDiagram() {
  const main = node("main", "main() 栈帧", step === 0 ? "局部变量 x = 30" : "x = 30 · p → 堆对象", "stack");
  const test = step >= 2 ? node("test", "test() 栈帧", "局部变量 a = 10 · 同一个线程", "stack") : "";
  const worker = step === 3
    ? `<div class="frame-list"><strong>工作线程 · TID 1001</strong>${node("worker", "worker() 栈帧", "b = 20 · q → 同一堆对象", "stack")}</div>`
    : '<p class="micro">示意时刻尚未显示工作线程的执行现场。</p>';
  return layer("CPU · 当前执行现场", node("cpu", "主线程的 PC / SP", step === 3 ? "PC → test()，SP → 主线程栈。工作线程有自己的现场。" : "PC → 当前指令，SP → 主线程栈。", "stack")) +
    '<div class="route">↓ PC 找代码　↓ SP 找所属线程的栈</div>' +
    layer("用户空间 · 进程 A（PID 1000）", `<div class="proc"><div class="groups">
      <div class="group"><strong>进程内共享区域</strong>
        ${node("text", "代码段", "main() / test() / worker() 的指令")}
        ${node("data", "数据段", "global_num = 100")}
        ${node("heap", "堆", step === 3 ? "p、q → 同一个整数 40" : step > 0 ? "p → 整数 40" : "示例整数将在 malloc 后出现")}
      </div>
      <div class="group"><strong>按线程分配的用户栈</strong>
        <div class="frame-list"><strong>主线程 · TID 1000</strong>${test}${main}</div>
        ${worker}
      </div>
    </div></div>`) +
    '<div class="route">↓ 以访问堆中整数为例</div>' +
    layer("地址转换 · 硬件查询内核建立的页表", node("mmu", "虚拟地址 → 物理页框", step ? "0x3064 = 虚拟页 0x3 + 偏移 0x064" : "各映射使用进程 A 的地址空间")) +
    '<div class="route">↓ 页框基址 ＋ 同一个页内偏移</div>' +
    layer("物理内存 · RAM", node("ram", "示例物理页框 0x2A", step ? "0x2A000 + 0x064 = 0x2A064 → 40" : "堆对象还未分配。代码和栈中驻留的页在 RAM。", "physical"));
}

function sharedDiagram() {
  const child = step === 1 ? node("sharedB", "B 的共享映射", "局部指针 p → 共享页，写入 42") :
    `<p class="micro">${step === 0 ? "子进程尚未创建。" : "子进程已退出，B 的地址空间已释放。"}</p>`;
  return layer("CPU · 两个进程分别被调度", node("cpu", "每个线程有独立寄存器现场", "切换地址空间时，CPU 使用对应的翻译上下文。", "stack")) +
    '<div class="route">↓ 各自的指令流和用户栈</div>' +
    layer("用户空间 · 两套虚拟地址空间", `<div class="proc-layout">
      <div class="proc"><h3>进程 A · 父进程</h3>${node("sharedA", "A 的共享映射", step === 2 ? "自己的 p 指向已经改成 42 的页" : "在自己的地址空间内使用指针 p")}</div>
      <div class="proc"><h3>进程 B · 子进程</h3>${child}</div>
    </div>`) +
    '<div class="route">↓ A 的页表　　↓ B 的页表</div>' +
    layer("内核 · 分别管理映射和进程生命周期", node("sharedPage", "同一共享映射的后备页", step === 1 ? "两套页表指向同一个物理页框" : "当前只有 A 持有这份映射")) +
    '<div class="route">↓ 最终落到同一个位置</div>' +
    layer("物理内存 · RAM", node("sharedPage", "共享页中的整数", step === 0 ? "40" : "42", "physical"));
}

function inspect(id) {
  const [title, plain, technical, lines] = notes[id];
  document.querySelector("#focus-title").textContent = title;
  document.querySelector("#plain").textContent = plain;
  document.querySelector("#technical").textContent = technical;
  for (const item of topology.querySelectorAll("[data-node]")) {
    item.setAttribute("aria-pressed", String(item.dataset.node === id));
  }
  for (const item of source.children) item.classList.toggle("mark", lines.includes(Number(item.dataset.line)));
}

function showStep(index) {
  step = index;
  for (const [position, item] of [...stepGroup.children].entries()) {
    item.setAttribute("aria-pressed", String(position === step));
  }
  topology.innerHTML = example === "threads" ? threadDiagram() : sharedDiagram();
  inspect(examples[example].steps[step][1]);
}

function showExample(key) {
  example = key;
  const current = examples[key];
  for (const button of exampleButtons) button.setAttribute("aria-pressed", String(button.dataset.example === key));
  source.replaceChildren(...current.source.map((line, index) => {
    const span = document.createElement("span");
    span.className = "code-line";
    span.dataset.line = index + 1;
    span.textContent = line + "\n";
    return span;
  }));
  document.querySelector("#build").textContent = current.command;
  document.querySelector("#download").href = current.file;
  stepGroup.replaceChildren(...current.steps.map(([label], index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => showStep(index));
    return button;
  }));
  showStep(0);
}

topology.addEventListener("click", (event) => {
  const button = event.target.closest("[data-node]");
  if (button) inspect(button.dataset.node);
});
for (const button of exampleButtons) button.addEventListener("click", () => showExample(button.dataset.example));
showExample("threads");
