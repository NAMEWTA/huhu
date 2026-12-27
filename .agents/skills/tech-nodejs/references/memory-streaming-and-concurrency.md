# Node.js 内存、流式与并发陷阱

## V8 分配风暴、流式复制与 OOM

- **每块全量深拷贝引发二次方 V8 OOM**：在高频流式循环里对不断增长的消息对象每收到一个 chunk 就调 `structuredClone(state.message)` 或 `JSON.parse(JSON.stringify(parts))`，总分配量按「消息大小 × 分片数」二次方爆炸（可达 320 MB/s+）。哪怕副本全是短命垃圾，只要分配速率超过 V8 GC 吞吐，就会触发 `MarkCompactCollector: young object promotion failed` 直接 OOM 崩进程。
  - **做法**：增量对比复用已序列化分片或传不可变提交点快照；若三方依赖（且在打包器 `external` 外置加载）存在该问题，用幂等且**失败即中止**的 `postinstall` 补丁脚本（模式不匹配即报错）+ 真实运行时引用相等回归测试守住。生产定位用低开销 V8 Inspector `HeapProfiler` 采样，禁止默认触发 STW `v8.writeHeapSnapshot()`。
- **「刷新后正常，实时运行 OOM」——存储截断与实时广播不对称**：数据库写入截断到 50KB，但 WebSocket/IPC 实时广播把 10MB 原始工具输出原样发给所有客户端，或客户端用无界 `buf += chunk` 拼实时标准输出。广播副本必须与存储保持同等字节上限（同时用 `WeakMap` 保留原对象身份防差分跟踪器失灵，且不破坏合法结构化图片载荷）；实时标准输出用定长滚动尾缓冲（如 100KB），子进程输出改收集 `Buffer[]` 在 `close` 时一次 `Buffer.concat()` 并设硬字节上限（超限 `SIGKILL`）。
- **大导出与 ZIP 流陷阱**：
  - 对含内联 `data:image/...;base64` 的 JSON 调 `JSON.stringify` 会在堆上膨胀数倍引发 OOM；超过阈值（如 10KB）的二进制先剥离为独立二进制条目。
  - `archiver` 传非 ASCII 原字符串可能算错字节长且在桌面流式响应下不稳定，传 `Buffer.from(str, 'utf8')` 并挂 `error` 监听，中小型归档可直接 `JSZip` 生成 `nodebuffer` 配明确 `Content-Length`。
  - 注意 `process.memoryUsage()` 中 `external` 与 `arrayBuffers` 有重叠，不能直接相加。
- **文件监听风暴与无界递归扫描**：批量解压/检出 5 万文件时，每路径一个 `setTimeout` 防抖会分配数万定时器、并发触发几十次全量 `readdir` 把堆打爆。引入**洪峰模式**（待处理路径超过如 500 上限即丢弃逐文件事件，静默 1s 或最长 5s 后发一次粗粒度全树刷新）；递归扫描设硬条目上限（如 20,000 / 100,000）并用 `inFlight` Promise + 脏代次做单飞合并，排除 `.git` 与内部快照目录，大索引 JSON 用紧凑格式勿 `null, 2` 缩进。
- **主线程 CPU 阻塞与 `worker_threads` 坑**：
  - 像素热循环里用 `BigInt` 算 64 位哈希比 32 位 `Math.imul` 慢 10–50 倍。
  - 同步图像编码（如 `toJPEG` 耗时 20–60ms）及重量级本地模型（如 ONNX/sharp 长期钉死 1.3GB RSS）应移入 `worker_threads`（用 `ArrayBuffer` 转移所有权、可按需销毁释放原生 RSS）。注意 `toBitmap()` 输出 **BGRA** 字节序而 JS 编码器期望 **RGBA**（未交换 R/B 会色偏），且 ESM 打包产物须将 Worker 设为独立入口并通过 `fileURLToPath(import.meta.url)` 解析路径。

## 异步并发、定时器与 `Buffer` 底层陷阱

- **模块全局状态跨并发请求串线**：在单例服务上挂 `this.currentContext` 会在并发 `await` 间互相覆盖，导致权限提示和写入泄漏到别的会话。用 `node:async_hooks` 的 `AsyncLocalStorage` 绑定每次执行上下文；唯一标识用 `crypto.randomUUID()`，勿用进程内自增计数器。
- **异步「读-改-写」丢失更新与共享 JSON 覆盖**：两个并发异步处理器对同一配置/文件执行 `read → mutate → write` 会丢失前一次写入；对同一共享记录加 Promise 链互斥锁（`try ... finally { release(); }`）或数据库 `BEGIN IMMEDIATE` 事务；写共享 JSON 文档时保留未知命名空间键，禁止整包盲覆。
- **同步改异步遗留浮动 Promise**：把同步函数重构为 `async` 后，未加 `await` 或 `.catch()` 的调用点会在广播前竞态并产生未处理拒绝；启用 `@typescript-eslint/no-floating-promises` 审计全部调用点；避免用 `any` 掩盖漏掉的 `await` 把 `Promise` 对象传给下游。
- **`Buffer` 共享 8KB 内存池泄漏相邻字节**：Node 小 `Buffer` 共享底层 8KB `ArrayBuffer` 内存池。把 `buf.buffer` 直接交给加密、哈希或上传接口而不按 `(buf.byteOffset, buf.byteLength)` 切片，会把无关相邻内存字节混进上传文件或摘要！始终传递精确视图切片。
- **32 位有符号整数定时器溢出变 1ms 死循环**：Node `setTimeout`/`setInterval` 延迟超过 `2^31 - 1` ms（约 24.8 天）或为 `0`/非法值时，会静默退化成 **1ms 忙等死循环**拉满 CPU。落盘和重设定时器前严格校验上下界。
- **一次性定时任务自杀与多出口重复扇出**：
  - 一次性任务触发异步执行后立刻走删除逻辑，若删除路径调用了 `stop` 会把自己刚拉起的任务取消。先持久化 `enabled: false` 再执行，用 `(runId, attemptId)` 绑定所有权并冻结相对延迟为绝对时间戳。
  - 付费/限流副作用（如回合结束后台钩子）不要靠 400ms 防抖或分散的早返回假装互斥，改用显式单次门闩（`Set<id>` 开始清零、结束首次命中置位）或统一收口函数。
- **Express 重复查询参数多态**：`?include=a` 解析为 `string` 而 `?include=a&include=b` 解析为 `string[]`，统一约定逗号分隔并标准化解析。
- **WebCrypto 并发 AEAD 乱序**：并行调 `crypto.subtle.encrypt`/`decrypt` 经同一流传输时会乱序打乱帧序；发送端加密与接收端解密各自独立串行化。
