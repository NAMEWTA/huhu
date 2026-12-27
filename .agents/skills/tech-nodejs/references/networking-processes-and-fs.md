# Node.js 网络、子进程与跨平台文件系统陷阱

## `fetch`、`undici` 代理、TLS 与流超时

- **原生 `globalThis.fetch` 静默忽略非标准选项**：传入 `{ dns: { lookup } }` 或 `{ timeout: 5000 }` 经类型强转后零报错运行却**完全不生效**！
  - 超时必须用 `AbortSignal.timeout(ms)` / `AbortController`。
  - 强制 IPv4 或自定义 DNS 须构建 `undici.Agent({ connect: { lookup: (h, o, cb) => dns.lookup(h, { ...o, family: 4, verbatim: true }, cb) } })` 并传给 `dispatcher`；切勿把 IPv4 策略耦合在代理初始化里，所有 `fetch` 包装器统一共用 `getDispatcher(settings)`，配置刷新/释放时调用 `agent.close()` 防连接池泄漏。
  - 代理环境用 `undici.ProxyAgent` 注入 `dispatcher`，所有三方 SDK 传入自定义 `fetch` 时经 `wrapFetchWithProxy(customFetch)` 包装，禁止主进程直调裸 `fetch`。
- **`https-proxy-agent` `CONNECT` 自定义根证书漏配源站 TLS**：传给 `https-proxy-agent` 的 `ca` 只用于连接代理服务器本身，不作用于隧道建立后的目标源站；全局改 `agent.options.ca` 又会覆盖单请求自定义 CA。需在 `connect` 钩子里仅当请求未自带 `ca` 时注入缺失源站 CA，严禁关证书校验。
- **Node `ws` 代理与双错误覆盖**：
  - `new WebSocket(url)` 不会自动继承 `fetch` 代理，须显式传 `{ agent: getProxyNodeAgent() }`。
  - 在 `ws.on('unexpected-response')` 里调用 `ws.terminate()` 终止握手时，`ws` 会紧接着触发一条合成 `'error'` 事件（`WebSocket was closed before the connection was established`），直接覆盖刚拿到的 HTTP `401`/`502` 状态码！设 `let terminatedByUs = true` 屏蔽后续合成错误，并区分永久鉴权失败（`401`）与可重连瞬时失败（`502`/`ECONNREFUSED`）。
- **`fetch` 根因藏在 `err.cause`**：直接打印 `err.message` 只看到 `TypeError: fetch failed`，真正的 `ECONNREFUSED`/`EPERM`/`ETIMEDOUT`/`UND_ERR_CONNECT_TIMEOUT`/TLS 报错在 `err.cause` 链中，日志与分类器必须递归展开 `cause`。
- **HTTP 200 静默流挂死与长轮询超时竞争**：
  - HTTP 客户端超时只管到收到响应头；HTTP 200 SSE/流打开后对端静默，`for await` / `reader.read()` 会永久挂死。用 `Promise.race([iter.next(), chunkTimeout])` 保护逐块空闲超时，并在 `finally` 务必 `clearTimeout` 防句柄泄漏。
  - 长轮询服务等待时长（如 30s）必须严格小于客户端 HTTP 超时（如服务 15s < 客户端 30s），留足 RTT 余量。
- **本地释放端口与双栈探测**：
  - `http.Server.close()` 只停接新连接，浏览器 HTTP/1.1 `keep-alive` 套接字会一直占着端口导致下次绑定 `EADDRINUSE`；监听 `connection` 追踪全部 `net.Socket` 并在关闭时 `socket.destroy()`，多路径结算经幂等 `safeResolve` 守卫。
  - 探测端口可用性仅测 `127.0.0.1` 会漏掉监听在 `::1`（IPv6 回环，现代系统 `localhost` 优先解析）或 `0.0.0.0` 的进程，三者均须检测。
- **失败的远端能力拉取无退避**：远端元数据失败后若把缓存留在 `null` 且不记失败时间戳，离线/受限网环境下每次调用都会同步阻塞等待 10s 超时（放大成上千次卡顿）。记录 `lastFetchFailureAt` 并做 5 分钟退避与本地合理降级。

## 子进程、守护进程与 Shell 引用

- **杀包装进程留孤儿树**：对 `npx` / `npm exec` / shell 包装器发 `SIGTERM` 常只杀壳进程而把数百 MB 孙进程留成孤儿。发信号前先枚举进程子树（Windows 用 `taskkill /T /F`）或使用独立进程组，并为安装类子进程设硬超时与幂等 `settled` 标记。
- **被动常驻守护进程空闲误杀**：仅靠入站 RPC 刷新空闲退出计时器的 sidecar，会默默杀掉只做推流/全局热键/文件监听的被动能力。空闲判断须检查活跃租约；父进程在 socket `close` 广播退避重连，且主动 `disarm()` 时先清期望态并摘除断连监听再发停止 RPC 防关停期误拉起。
- **ESM 路径与跨 Shell 陷阱**：
  - Node ESM 无 `__dirname`，且 `new URL('.', import.meta.url).pathname` 在 Windows 产出非法前导斜杠 `/C:/...` 并保留 `%20` 编码；一律使用 `path.dirname(fileURLToPath(import.meta.url))`（或 Node 20.11+ `import.meta.dirname`）。
  - 避免对超长命令全串调 `matchAll` 仅取首个 token（6 万参数会分配 O(N) 对象），改用前导扫描；包装命令时保持 POSIX `KEY=val` 环境前缀在包装器之前，远程工作区跳过本机包装器查找。

## 跨平台文件系统、Unicode 与分页

- **`path.join` vs `path.resolve`**：`path.join(base, '/abs/out')` 会把绝对路径拼成 `<base>/abs/out`！接受用户绝对或相对路径时必须用 `path.resolve(base, userPath)`；清单文件内的相对路径应基于 `path.dirname(path.resolve(manifestPath))` 解析，而非 `process.cwd()`。
- **TOCTOU 占位截断**：远程或并发场景下先 `exists(p)` 再 `writeFile(p, '')` 会在真实写入插队后把文件内容清零。原子独占创建必须使用 `fs.writeFile(p, data, { flag: 'wx' })` 并捕获 `EEXIST`。
- **macOS NFD/NFC、大小写与符号链接**：
  - macOS 文件系统以 **NFD** 存储变音字符而用户输入/LLM 多为 **NFC**，且 macOS/Windows 默认大小写不敏感。路径索引比对须做 `p.normalize('NFC').toLowerCase()`，命中后返回**磁盘原始拼写**。
  - macOS 上 `/tmp` 指向 `/private/tmp`、`/var` 指向 `/private/var`，仅靠 `path.resolve()` 做跨进程路径相等判断会失败，统一经 `fs.realpathSync.native` 归一化（捕获远端/不存在路径）。
- **无锚点目录忽略正则**：文件监听里写 `/out[/\\]?/`、`/build[/\\]?/` 是子串匹配，会默默吞掉 `outputs/`、`builder/`、`about/`、`layout/`！按 `/[/\\]/` 切段后用 `IGNORED_NAMES.has(segment)` 精确段匹配。
- **文本行分页与 CRLF**：
  - 先按行数切再按 50KB 截断 `Buffer` 既会拦腰截断 UTF-8 多字节字符，又会让 `nextOffset` 跳过未读行并伪造 EOF。必须逐行累加含行号前缀与换行符的精确 UTF-8 字节数，按完整行停笔计算 `nextOffset`；若首行自身超预算须显式报错且不推进游标。
  - 解析 YAML frontmatter 或行锚正则前统一 `.replace(/\r\n?/g, '\n')` 兼容 Windows Git `autocrlf`。
  - 自动化影子 Git 仓库若因超时杀掉 `git add` 留下 0 字节 `index.lock`，Git 永远不会自动清理导致后续全部失败；超 `2×timeout` 的陈旧锁需自动清理。macOS 大量并发 `git status` 传 `-c core.preloadIndex=false` 避免内核 VFS `lstat` 锁竞争。
