const terminology = {
  "64 MiB": "64 mebibytes · 64 二进制兆字节",
  "RDMA Write": "Remote Direct Memory Access Write · 远程直接内存写入",
  RDMA: "Remote Direct Memory Access · 远程直接内存访问",
  IB: "InfiniBand · 高速互连网络",
  InfiniBand: "高速互连网络",
  RoCE: "RDMA over Converged Ethernet · 融合以太网上的远程直接内存访问",
  UEC: "Ultra Ethernet Consortium · 超以太网联盟",
  UET: "Ultra Ethernet Transport · 超以太网传输协议",
  NDR: "Next Data Rate · 此处指 400 吉比特每秒级链路",
  "Verbs API": "Verbs Application Programming Interface · 远程内存访问操作接口",
  RC: "Reliable Connection · 可靠连接",
  SM: "Subnet Manager · 子网管理器",
  LID: "Local Identifier · 本地标识符",
  LRH: "Local Route Header · 本地路由头",
  BTH: "Base Transport Header · 基础传输头",
  RETH: "RDMA Extended Transport Header · 远程直接内存访问扩展传输头",
  CBFC: "Credit-Based Flow Control · 基于信用的流量控制",
  VL: "Virtual Lane · 虚拟通道",
  "Adaptive Routing": "自适应路由",
  SHARP: "Scalable Hierarchical Aggregation and Reduction Protocol · 可扩展分层聚合与归约协议",
  "Best Effort": "尽力而为",
  EtherType: "Ethernet Type · 以太网类型字段",
  GRH: "Global Route Header · 全局路由头",
  MAC: "Media Access Control · 介质访问控制",
  IP: "Internet Protocol · 网际协议",
  UDP: "User Datagram Protocol · 用户数据报协议",
  PFC: "Priority-based Flow Control · 基于优先级的流量控制",
  ECN: "Explicit Congestion Notification · 显式拥塞通知",
  CE: "Congestion Experienced · 已遇拥塞",
  CNP: "Congestion Notification Packet · 拥塞通知包",
  DCQCN: "Data Center Quantized Congestion Notification · 数据中心量化拥塞通知",
  QP: "Queue Pair · 队列对",
  RNIC: "RDMA Network Interface Controller · 远程直接内存访问网卡",
  GPU: "Graphics Processing Unit · 图形处理器",
  "All-Reduce": "全归约",
  SL: "Service Level · 服务级别",
  Headroom: "在途报文预留缓冲",
  AI: "Artificial Intelligence · 人工智能",
  "Packet Spraying": "逐包多路径分发",
  "Packet Trimming": "报文裁剪",
  PSN: "Packet Sequence Number · 报文序列号",
  NACK: "Negative Acknowledgment · 否定确认",
  RUD: "Reliable Unordered Delivery · 可靠无序交付",
  NSCC: "Network Signal Congestion Control · 基于网络信号的拥塞控制",
  RCCC: "Receiver-Credit Congestion Control · 基于接收端信用的拥塞控制",
};

const demos = {
  ib: {
    title: "跟着 64 MiB 走一遍：注册内存到注册内存",
    nodes: ["A · ConnectX-7", "Quantum-2 QM9700", "B · ConnectX-7"],
    steps: [
      { node: 0, title: "先建立连接并授权写入", copy: "两端注册内存并建立 RC 类型的 QP。B 把目标缓冲区地址和远端访问密钥交给 A，授权范围限于注册的内存区域。", signal: "B 应用 → A 应用：交换远端地址与密钥" },
      { node: 0, title: "源网卡读取内存并组包", copy: "A 应用提交 RDMA Write，网卡按报文大小切分 64 MiB。首包携带远端地址、访问密钥和写入长度，传输头标识目标队列与序号。", signal: "A 应用 → A 网卡：提交写入请求" },
      { node: 1, title: "交换机查表并逐跳转发", copy: "QM9700 按目的 LID 选 B 的端口。A 到交换机、交换机到 B 是两段独立的信用账本。如果交换机到 B 的该 VL 信用耗尽，交换机等 B 腾出空间后再发。", signal: "B 网卡 → QM9700：通告可用信用" },
      { node: 2, title: "B 网卡把数据写进目标缓冲区", copy: "B 网卡处理报文并提供传输确认。B 的应用再通过约定通知开始使用数据。", signal: "B 网卡 → B 的注册内存：直接写入" },
    ],
  },
  loss: {
    title: "尽力而为以太网：缓冲用完会发生什么",
    nodes: ["源端 A ＋ C", "交换机 · 8 格缓冲", "目的端 B"],
    steps: [
      { node: 0, level: 0, title: "两路流量同时到达", copy: "A 和 C 各自向 B 发送，进入交换机的总速率超过发往 B 的出口速率。", signal: "进入 200 吉比特/秒 → 出口 100 吉比特/秒" },
      { node: 1, level: 5, title: "暂时排队", copy: "交换机把来不及转发的帧放进缓冲，出口持续发送，队列仍然上涨。", signal: "积压进入缓冲，已用 5 格" },
      { node: 1, level: 8, title: "缓冲满了，新帧可能丢弃", copy: "此处假设交换机采用尾丢弃。目的端能收到已转发的数据，缺失部分要靠上层的恢复机制处理。", signal: "已用 8 格，新到帧无处排队" },
    ],
  },
  training: {
    title: "逐步看一轮分布式训练",
    topology: ".training-map",
    steps: [
      { title: "四台服务器各自算局部梯度", copy: "A、B、C、D 持有同一份模型，各处理一份训练数据。每台先做本地计算，一个梯度元素分别算出 2、3、5、6。下一轮更新前，四台都需要同一个全局结果。", signal: "本地 GPU 计算 → 产生 2、3、5、6" },
      { title: "子网管理器组织拓扑，交换机选择可用上行", copy: "建网时，SM 发现端口、分配 LID 并下发转发配置。两台叶交换机都连 S1 和 S2。举个普通转发例子，A 发往 C 可走 A → L1 → S1 → L2 → C。启用自适应路由且 S1 上行忙时，具备等价出口的交换机可选 S2。归约示例则走单独配置的归约树。", signal: "普通转发：L1 → S1 或 S2 → L2" },
      { title: "同一条物理链路分担两类流量", copy: "例如把训练同步和大块数据读写配置为不同 SL，并映射到不同 VL。某条链路上大块读写所属通道的信用用完时，训练通道仍可在它有信用且被调度时发送。两者仍共享物理带宽。", signal: "同一链路：训练通道有信用，大块读写通道等待" },
      { title: "交换机在归约树上做部分求和", copy: "通信库发起受支持的 All-Reduce。SHARP 归约树里，L1 将 A、B 的 2 和 3 相加得到 5，L2 将 C、D 的 5 和 6 相加得到 11。S1 再将两份部分结果相加得到 16。", signal: "A、B → L1：5；C、D → L2：11；L1、L2 → S1：16" },
      { title: "四台服务器拿到结果，各自更新模型", copy: "归约结果沿树下发给四台。假设要取四机等权平均，各服务器把 16 除以 4 得到 4，再用它更新模型。交换机参与的是集合通信的求和，服务器仍执行前向、反向和参数更新。", signal: "S1 → L1、L2 → A、B、C、D：16" },
    ],
  },
  roce: {
    title: "同一份写入如何跨子网",
    nodes: ["A 的网卡", "路由交换机", "B 的网卡"],
    steps: [
      { node: 0, title: "源网卡加上外层封装", copy: "内层仍是远程写入传输。第一版加 GRH 和专用以太网类型字段。第二版改用 UDP、IP 和以太网头，为跨网段转发提供目的 IP。", signal: "A 的网卡：把写入分段并封装" },
      { node: 1, title: "中间设备按外层地址转发", copy: "第一版要求 A、B 在同一个二层域，交换机查看 MAC 地址。第二版可经过路由设备，设备查目的 IP，按出链路重新封装外层以太网头。", signal: "交换机：查二层地址；或由路由设备查三层地址" },
      { node: 2, title: "目的网卡交给内层可靠传输", copy: "B 的网卡识别封装和目标 QP，完成远程写入。由内层可靠连接做传输确认和重试。", signal: "B 网卡 → B 的目标缓冲区" },
    ],
  },
  congestion: {
    title: "一个拥塞点，两条独立的反馈路径",
    nodes: ["A 的网卡", "上游交换机", "拥塞交换机", "B 的网卡"],
    legend: "两端网卡均为 RNIC",
    steps: [
      { node: 2, from: 0, to: 3, level: 2, title: "数据正常走，另一条流开始汇入", copy: "A 的 QP 继续向 B 发送数据。C 的流量也在拥塞交换机汇入通往 B 的出口。两路流量一时超过出口转发能力，队列开始增长。", signal: "正常数据：A → 上游交换机 → 拥塞交换机 → B" },
      { node: 2, from: 2, to: 3, level: 4, title: "ECN 先标记，数据仍往 B 走", copy: "出口队列涨到示例标记水位。交换机给一份支持 ECN 的数据报文设置 CE，继续把它转发给 B。此时源端还没收到反馈。", signal: "ECN：拥塞交换机 → B，数据报文携带 CE" },
      { node: 1, from: 2, to: 1, level: 7, title: "突发继续，PFC 暂停紧邻的上游", copy: "示例中，在反馈回到 A 之前，相关入口优先级的缓冲也涨到暂停阈值。拥塞交换机向上游交换机发 PFC 帧，只暂停该链路的指定优先级。预留缓冲用来吸收在途报文。", signal: "PFC：拥塞交换机 → 上游交换机，暂停指定优先级" },
      { node: 3, from: 3, to: 0, level: 6, title: "B 把拥塞通知回传给 A", copy: "B 的网卡收到带 CE 标记的报文，生成 CNP 并发回 A。通知按网络路由返回，可经由不同的物理路径。", signal: "CNP：接收端 B → 发送端 A，反馈对应流的拥塞" },
      { node: 0, from: 0, to: 3, level: 4, title: "DCQCN 在 A 降低对应队列对的速率", copy: "A 的网卡识别收到反馈的 QP，降低这个队列对的发送速率。其他队列对仍按各自的反馈运行。拥塞点接收的数据少了，积压可以消退。", signal: "DCQCN：A 调低对应 QP 的发送速率" },
      { node: 1, from: 2, to: 1, level: 2, title: "暂停解除，源端逐步试探可用带宽", copy: "入口缓冲跌到恢复水位后，交换机可允许相邻上游恢复该优先级。A 如果一段时间内少收到 CNP，会按算法逐步提升对应 QP 的速率。", signal: "PFC 恢复逐跳发送；DCQCN 逐步提高速率" },
    ],
  },
  uet: {
    title: "UET 演示：多路径、乱序和恢复",
    nodes: ["源端 A", "两条以太网路径", "目的端 B"],
    legend: "观察一块数据里的前两份报文。本例使用 RUD，支持选择性重传。",
    steps: [
      { node: 0, title: "A 发出两份完整报文", copy: "每份报文的头部带有 PSN，载荷是这份报文实际要搬的数据。A 让这两份报文走不同路径。", signal: "路径一：PSN 1 ＋ 数据块①；路径二：PSN 2 ＋ 数据块②" },
      { node: 2, title: "报文 2 先到，报文 1 仍可能在路上", copy: "路径二先把报文 2 完整送到 B。B 接纳数据块②。单凭到达顺序，B 只能知道数据块①还没到，因为两条路径的延迟可以不同。", signal: "B 的接收状态：①未到，②已收到" },
      { node: 1, title: "路径一的交换机裁剪报文 1", copy: "路径一拥塞。启用裁剪的交换机移除报文 1 的尾部载荷，保留足以识别它的报头，并给截短报文加上裁剪指示。", signal: "交换机 → B：PSN 1 ＋ 裁剪指示" },
      { node: 2, title: "B 认出缺的是报文 1，向 A 回发 NACK", copy: "B 的 UET 看到裁剪指示，知道这份报文的载荷被移除。从保留的报头读出 PSN 1 后，B 发一份单独的 NACK 控制报文给 A，指出要恢复的是 PSN 1。", signal: "B → A：NACK，PSN 1" },
      { node: 0, title: "A 重发完整的报文 1", copy: "A 按反馈找到原始报文，在发送窗口允许时用原序列号重发完整载荷。B 之前已接纳数据块②，收到数据块①后，这两份数据就齐了。", signal: "A → B：PSN 1 ＋ 数据块①；B 现在拥有①和②" },
    ],
  },
};

const terms = Object.keys(terminology).sort((a, b) => b.length - a.length);
const escapedTerms = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const termPattern = new RegExp(`(?<![A-Za-z0-9-])(?:${escapedTerms.join("|")})(?![A-Za-z0-9-])`, "g");

function explainTerms(container) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);

  for (const node of nodes) {
    if (node.parentElement.closest("a, .term")) continue;
    const matches = [...node.data.matchAll(termPattern)];
    if (!matches.length) continue;
    const fragment = document.createDocumentFragment();
    let end = 0;

    for (const match of matches) {
      const term = match[0];
      fragment.append(node.data.slice(end, match.index));
      const wrapper = document.createElement("span");
      wrapper.className = "term";
      wrapper.append(term);
      const explanation = document.createElement("span");
      explanation.className = "term-expansion";
      explanation.textContent = `（${terminology[term]}）`;
      wrapper.append(explanation);
      fragment.append(wrapper);
      end = match.index + term.length;
    }

    fragment.append(node.data.slice(end));
    node.replaceWith(fragment);
  }
}

function mountDemo(container, demo) {
  container.innerHTML = `
    <h3 class="demo-title"></h3>
    <div class="lab-body">
      <div class="network">
        <ol class="network-nodes"></ol>
        <div class="feedback-grid" aria-hidden="true" hidden><i></i></div>
        <div class="queue-area" hidden>
          <div class="queue-label"><span class="queue-name">交换机缓冲区</span><span class="queue-count"></span></div>
          <div class="queue" aria-hidden="true"></div>
        </div>
        <p class="signal"></p>
        <p class="network-legend" hidden></p>
      </div>
      <div class="step">
        <div aria-live="polite" aria-atomic="true">
          <p class="step-count"></p>
          <h4 class="step-title"></h4>
          <p class="step-copy"></p>
        </div>
        <div class="step-actions">
          <button type="button" class="previous">上一步</button>
          <button type="button" class="primary next"></button>
        </div>
      </div>
    </div>`;

  const title = container.querySelector(".demo-title");
  const nodeList = container.querySelector(".network-nodes");
  const feedbackGrid = container.querySelector(".feedback-grid");
  const feedbackArrow = feedbackGrid.firstElementChild;
  const topology = demo.topology ? document.querySelector(demo.topology) : null;
  const queueArea = container.querySelector(".queue-area");
  const queue = container.querySelector(".queue");
  const queueCount = container.querySelector(".queue-count");
  const queueName = container.querySelector(".queue-name");
  const signal = container.querySelector(".signal");
  const legend = container.querySelector(".network-legend");
  const stepCount = container.querySelector(".step-count");
  const stepTitle = container.querySelector(".step-title");
  const stepCopy = container.querySelector(".step-copy");
  const previous = container.querySelector(".previous");
  const next = container.querySelector(".next");
  const queueSize = 8;
  let stepIndex = 0;

  title.textContent = demo.title;
  if (demo.legend) {
    legend.textContent = demo.legend;
    legend.hidden = false;
  }
  nodeList.hidden = !demo.nodes;
  nodeList.style.setProperty("--nodes", demo.nodes?.length ?? 3);
  for (const name of demo.nodes ?? []) {
    const item = document.createElement("li");
    item.textContent = name;
    nodeList.append(item);
  }

  if (demo.steps[0].level !== undefined) {
    queueArea.hidden = false;
    for (let index = 0; index < queueSize; index += 1) queue.append(document.createElement("span"));
  }

  function render() {
    const step = demo.steps[stepIndex];
    for (const [index, node] of [...nodeList.children].entries()) {
      node.classList.toggle("active", index === step.node);
    }
    if (topology) {
      topology.dataset.stage = stepIndex;
      for (const node of topology.querySelectorAll("[data-focus]")) {
        node.classList.toggle("active", node.dataset.focus.split(" ").includes(String(stepIndex)));
      }
    }
    if (step.from !== undefined) {
      feedbackGrid.hidden = false;
      feedbackArrow.style.gridColumn = `${Math.min(step.from, step.to) * 2 + 2} / ${Math.max(step.from, step.to) * 2 + 2}`;
      feedbackArrow.dataset.direction = step.from < step.to ? "forward" : "reverse";
      feedbackArrow.dataset.kind = ["data", "ecn", "pfc", "cnp", "data", "pfc"][stepIndex];
    }
    if (step.level !== undefined) {
      if (step.from !== undefined) {
        queueName.textContent = [2, 5].includes(stepIndex) ? "入口优先级缓冲 · 示意" : "发往 B 的出口队列 · 示意";
      }
      queue.dataset.level = step.level >= 6 ? "high" : "normal";
      for (const [index, cell] of [...queue.children].entries()) {
        cell.classList.toggle("filled", index < step.level);
      }
      queueCount.textContent = `${step.level} / ${queueSize} 格`;
    }
    signal.textContent = step.signal;
    stepCount.textContent = `第 ${stepIndex + 1} 步 / 共 ${demo.steps.length} 步`;
    stepTitle.textContent = step.title;
    stepCopy.textContent = step.copy;
    explainTerms(signal);
    explainTerms(stepTitle);
    explainTerms(stepCopy);
    previous.disabled = stepIndex === 0;
    next.textContent = stepIndex === demo.steps.length - 1 ? "重新演示 ↻" : "下一步 →";
  }

  previous.addEventListener("click", () => {
    stepIndex -= 1;
    render();
  });
  next.addEventListener("click", () => {
    stepIndex = (stepIndex + 1) % demo.steps.length;
    render();
  });
  render();
}

for (const container of document.querySelectorAll("[data-demo]")) {
  mountDemo(container, demos[container.dataset.demo]);
}
explainTerms(document.querySelector("main"));
