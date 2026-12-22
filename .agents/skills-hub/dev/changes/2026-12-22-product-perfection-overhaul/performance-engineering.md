# 极限性能压榨与稳定性工程手册（Performance & Stability Engineering）

> 严格依据对抗性审查结论（K01、K03–K06、K09–K11、M08–M09、M13、F01–F18、F49–F59）修订。所有性能数字均区分**源码/产物已证事实**与**待 E1–E3 实测目标上限**；凡涉及安全、授权、单写者锁、持久化回执与受限检索评分的优化，均以**行为与安全不变量 100% 等价**为绝对前提。

---

## 一、前端产物、双宿主安全边界与冷启动优化（解决 K11 / F01–F03 / F55 / F57）

| 优化项 | 已证现状（`81ed9dc1d`） | 安全合规的重构方案 | 验收与边界 |
| --- | --- | --- | --- |
| **1. 开启 Desktop 渲染器压缩**（可独立先行验证） | `apps/desktop/electron.vite.config.ts:41-44` 未设 `minify`，`electron-vite` 默认 `minify = false`；本机已有 `out/renderer` 入口引用 22 JS + 2 CSS 共 **9,583,088 B**（主包 `index-ByZ6bpKd.js` 4,027,082 B / 104,090 LF） | 显式启用 `build.minify: true` 与 `cssMinify: true`；在相同提交上实测正式打包前后磁盘字节与 E1 解析耗时 | 不改变任何路由、CSP、preload 或业务行为；同步跑 `pnpm check:ok-css` 校验所有桌面 CSS 分块 |
| **2. 单构建图 + 双薄入口（严守 K11 双宿主信任边界）** | `apps/desktop/package.json:12-14` 先构 `apps/web/dist` 再构 `out/renderer`，`electron-builder.yml:12-22` 同时打包两份；两者 `index.html` 在 `connect-src`/`frame-src`/viewport/入口上不同，桌面经 `huhu-app://workbench` + `window.huhuHost` + 受控 Vault 媒体 Range 服务，Web 经同源登录与公开路由 | **禁止共用同一份 HTML 或引入破坏 CSP 的内联 `<script>`！** 复用 `scripts/workbench-vite-options.ts:19-22` 建立单次共享构建图，输出**两套独立薄入口（桌面 `desktop.html` 与 Web `web.html`）与独立 CSP**：<br>• 桌面仅由 `huhu-app://` 提供桌面入口，保留 `sandbox`、`contextIsolation`、来源校验、独立恢复页与受控媒体处理；<br>• Web 仅通过 `web-assets.ts` 资产清单暴露公开所需 chunk，绝不暴露 preload、桌面入口或回环能力；<br>• 首帧主题初始化改用**受 CSP 允许的同源静态小脚本**（缓存坏值或不可用安全回退，Vault 设置为真值）；<br>• 同批同步 `apps/desktop/src/main/index.ts:177,345`（`index.html` 映射）、`engine-supervisor.ts:190`、`serve.ts:30`、`apps/server/scripts/package.mjs:44`、`apps/server/bin/huhu:6` 与 `packages/kernel/src/server/web-assets.ts:11-30,68-78`（入口与公开目录映射），确保新文件名不落空 | 必须同时检查 `app.asar` 与 `extraResources`（`check-asar-contents.mjs` 不覆盖后者）；验证桌面离线、桌面托管 Web、Linux 独立包无桌面依赖、深链刷新、懒块缺失、PDF/emoji/字体与 HTML 预览 |
| **3. 插件与页面级动态分包** | `packages/workbench-app/src/workbench.tsx:6-16` 静态导入全部 10 内置插件（6 个 `defaultEnabled: false`；`LedgerChart` 已 lazy，入口 JS 无 ECharts）；`LaunchPage` 与 `WebLogin` 未与主工作台拆分 | `LaunchPage`/`WebLogin` 独立轻入口；全部 10 插件与次级系统页经可静态分析的字面量 `import()` 懒加载（按应用层登记表驱动，见 [architecture-and-code-audit.md](./architecture-and-code-audit.md)）；`xterm.css` 与 `JetBrains Mono` 随终端/代码按需加载；核心中文子集按需评估 `<link rel="preload">` | 入口 JS **≤ 600 KB gzip**、入口 CSS **≤ 120 KB 原始字节**（按宿主、无库/登录/恢复 Home/直达 Notes 分列实取字节与字体，不把首屏请求挪后就称消失） |
| **4. 精确消除启动期冗余等待** | `apps/desktop/src/main/index.ts:545-554,586-589` 阻塞等 `startup` 避免选择页与工作台同时闪出；`main.tsx:38-64` 另有路径/代次复核与并发读 `endpoint`；`Dashboard.tsx` 用 `useEffect` 测宽 | 保留“选择页与工作台互斥”与路径/代次核对不变量；优化握手顺序减少重复 IPC 往返；`Dashboard` 容器测宽改 `useLayoutEffect` 消除首帧空网格 | 经 E1 实测对比冷启（空白配置 / 冷进程恢复 / 热重连）实际毫秒变化 |

---

## 二、React 运行时、实时订阅与视图保活（解决 K05 / F08–F09 / F49）

### 2.1 首屏零漏变更去重（取代粗暴删除首次补偿与焦点刷新）
- **原方案反例（K05）**：若先完成 HTTP 读取，紧接着发生变更，随后 WS 才连上，而 `ws-workbench.ts:169-186` 首次 `hello` 只发当前序号不重放此前的变更；此时若盲目删除首次补偿并关闭 `refetchOnWindowFocus`，UI 将长期滞留旧值！
- **正确协议设计**：
  1. **单一 `EngineClient` + 订阅先行（或带水印快照）**：删除 `workbench.tsx:227,369-377` 重复创建的独立 `EngineClient` 与缓存外 `settings.get`；客户端启动时**先建立 `/ws/events` 订阅并进入短暂事件缓冲（或由聚合引导接口 `workbench.bootstrap` 返回 `{ subject, epoch, seq, data }`）**，对比 WS `hello` 的 `epoch/seq`：**完全一致且无缺口时免重拉；出现任何缺口、断线重连、系统休眠唤醒、离线恢复、事件淘汰、令牌更换或注销登录时，强制精准补偿重拉！**
  2. **逐字段鉴权聚合**：`workbench.bootstrap` 必须按调用者主体逐项核对插件启用状态与权限，**插件停用或无权必须返回显式状态，绝不可伪装为 `0`**。
  3. **窗口焦点恢复策略**：仅在 WS 健康连接且未错过心跳时跳过无谓焦点重拉；一旦 WS 曾断连、休眠唤醒或处于降级轮询态，恢复焦点立即补齐。

### 2.2 精准订阅、保活安全边界与条件轮询治理
1. **Zustand 细粒度选择器**：`AppShell.tsx:169` 与 `CommandPalette.tsx:58` 改为原子选择器；关闭态 `CommandPalette` 跳过计算；侧栏拖拽预览改用 CSS 变量直写，避免拖拽期整树重渲染。
2. **明确范围的视图保活与 LRU（修正 F49 & K05）**：
   - 现状 `AppShell.tsx:366-405` 仅对已访问 `home`、`tasks`、`notes` 及已打开终端（`ssh`/`homecli`）有保活特例，并非全模块无限挂载。
   - 统一采用应用层声明式 `keepAlive` 策略 + `content-visibility: hidden` + `inert`（独立 Web 配 `@supports not` 回退 `display: none`）：
     - **先走离开守卫**：切换前必须执行原模块 `leaveGuard`，用户取消则停留在原页；
     - **名额计数与第 5 页去向（解决 K05）**：非终端保活总上限为 **4 个已挂载视图（包含当前活跃页，即当前页 + 最多 3 个非活跃页）**；打开第 5 页时优先按 LRU 释放最久未用且无未保存/在途保护的视图；**若 4 个名额全部受保护（均有脏稿、看板未结事务或在途保存），先弹出结算提示请用户选择保存/放弃某一个可释放页；若用户取消或拒绝结算，则留在原页并精准还焦触发点**，绝不静默丢弃保护页或突破上限！活动终端（`ssh`/`homecli`）独立记账不被淘汰，并完整保留 `AppShell.tsx:368-405` 中 Notes 与 Home 的协同态；
     - **安全与失权即时清理**：**Safe 锁定或切换、权限撤销或注销登录时，同步清空内存、DOM、独立 Portal 与 React Query 缓存**（`inert` 与 `content-visibility: hidden` 不会自动清除敏感 DOM、停定时器或断远端会话，必须显式联动！）。
3. **分类治理全库失效与有条件轮询（修正 F09）**：
   - 全仓核实有 9+ 处全库失效（含 `versioning/useCall.ts:12,15`），逐一替换为精确前缀/实体键失效（仅连接重置与换库保留全库清理）；
   - **不盲目一刀切删除条件轮询**：`DocumentSession.ts:1162-1180`（仅脏稿且无在途写时防断流冲突）、`TaskDispatchPanel.tsx:151-159`（仅 `busyTask`）、`McpSourcesPanel.tsx:78-86`（仅 OAuth 登录中）、`SafeModule.tsx:89-94`（仅解锁态 `safe.status` 断流兜底）与 `MailModule.tsx:324-336`（阅读/搜索态 + 30s 本地相对时间）分别转为**事件主推 + 断流兜底校准**；隐藏页停掉无用定时与绘制，确保无活跃任务空闲期不产生非必要轮询（单列必要的撤权、租约、心跳、邮件和恢复流量）。

---

## 三、Engine / Kernel / Vault / SQLite 核心性能优化（解决 K01 / K09 / K10 / F04–F07 / F50–F51）

### 3.1 启动枚举、单写者锁与随包技能红线（解决 K09 / F04）
1. **单写者锁释放顺序严禁反转**：`packages/vault/src/vault.ts:70-88,197-232` 先获锁再写 `writer.pid`，关闭时**必须继续保持持锁删除 `writer.pid`，并在 `finally` 中释放锁**（若先释放锁再删 PID，竞争打开者 B 刚写入的 PID 会被 A 误删！）。同时补全获锁后写 PID 失败、`boot.ts` 各阶段中途失败与重复关闭的所有权回滚，确保旧实例绝不清理新实例记录。
2. **合并启动期三处枚举但不丢外部变更**：
   - 现状 `boot.ts:242-246,844-868` 存在 `index.build()` 枚举、`watcher.start()` 经 `snapshot.ts:21-54` 对入选单链接可读 ≤1 MiB 文件算 SHA-256 截 16 位、`index.reconcile()` 补扫枚举到订阅间修改。
   - **正确改造**：先订阅原生监听器并开启启动缓冲队列 → 执行**单次共享枚举**（文件身份有效时跳过全库内容读取哈希，改在变动比较或同大小同时间戳疑点时按需算哈希，**绝不以 inode 相同推断内容未变**）→ 用启动缓冲队列差分补齐枚举期间到达的外部修改 → 异步分片刷新索引；`VaultIndex` 支持首建期间响应 `cancel()` 并在 `shutdown()` 显式关闭 SQLite。
3. **随包技能核验不可用版本号跳过（K09）**：遵循 `workbench.md:45` 与 `apps/engine/src/bundled-skills.ts:14-26`，每次可写开库与桌面重连均须核对清单内文件字节并保留清单外文件、异常上报健康中心；优化方式改为消除开发态双重读取哈希及将非阻塞同步移至 `ready` 后异步串行队列（且不干扰健康状态上报）。

### 3.2 受限检索 BM25 等价方案与规则复用（解决 K01 / F05–F06）
- **不可破坏的安全与评分铁律**：
  1. `packages/vault/test/search-restricted.test.ts:19-49,56-80` 要求受限检索结果与**仅包含可见文档的索引**在候选集、BM25 词频/文档长度、分数、排序、同分与截断上完全一致。因此**严禁**用“全局 FTS5 查 Top-K 后过滤”！
  2. `packages/kernel/src/dispatcher.ts:658-704` 的进入处理器前、提交前、返回响应与重放多点权限复核不可合并成“单次入口快照沿用全请求”！
- **合规加速方案**：
  1. **可见语料等价检索**：持久化全文语料表至 `.huhu/cache/search.sqlite`，**仅当存在连续未中断的变更证据时才增量复用；停机期间若无法证明连续性（如可能发生同大小同时间戳改写），标记为未追平并校验内容或重建（解决 K09）**；对于未启用门控或全可见主体直接查主 FTS5；对于受限主体，按`(主体可见集合代次)` 维护**隔离的可见语料分区索引 / 增量文档统计（或受限短周期按需分区，随内容变更与撤权同步失效销毁）**，并在 0/1/10/50/100% 可见度下与纯可见重建索引逐条验证 BM25 等价性；持久化全文副本纳入本机访问保护与遗忘墓碑清理。
  2. **规则描述安全复用（修正 F05）**：`packages/kernel/src/knowledge-access.ts:131-176,187-232,287-292` 已缓存部分匹配描述；**注意 `dispatcher.ts:161-163,537-565,704` 的两次投影位于 `await` 两侧且重放路径会绕过 `execute()`，并非无条件纯冗余**——因此严禁盲目删除其一，只允许在证明同一 `guard` 版本与内容未被修改且非重放绕过时复用不可变规则描述，完整保留进入前/提交前/交付前/重放的多点主体、凭据、用途、授权、删除代次、真实路径与文件身份校验。

### 3.3 `SemanticRepository` 读模型、`PlanDatabase` 边界与高频缓存（解决 K10 / F07 / F50–F51）
- **`SemanticRepository` 内存索引**：按 `kind` 维护版本化内存读模型，由写入回调与 `VaultWatcher` 增量维护，**完整保留** `repository.ts:80-97` 的未来 schema 版本只读保护、`ID_CONFLICT` 冲突检测与 `157-165` 条件写入语义。
- **`PlanDatabase`（解决 K10/F50/F51）**：
  - 经核查，`packages/vault/src/package/package.ts:33-48` 与 `package.test.ts:92`、`sync.test.ts:270` **明确排除计划数据库**，且 `plan-database.ts:173-207` 与 `registry-plan-store.test.ts:508` 显式拒绝 WAL、校验 sidecar 并强制 `DELETE` 模式；同时 `plan-database.ts` 有 **22 条显式索引（含 2 条 UNIQUE）**，`plan-scheduler.ts:194-231` 的 4 路 UNION 含挂起恢复与两处 `INDEXED BY plans_wall_clock`，另查 `pendingOccurrences`。
  - **结论**：本阶段**保留计划数据库排除规则、现有 `DELETE` 日志模式与 `INDEXED BY` 索引语义**；仅优先落地零语义风险的优化（复用预编译 `Statement`、合并同类只读扫描、添加重入保护与仅在证明覆盖挂起恢复/`pendingOccurrences`/时区变化/休眠唤醒的等价测试后才优化唤醒间隔）；若未来评估切 WAL，单列独立等价设计与 `backup` 影响评审。
- **高频配置与展示元数据轻缓存（严格限定边界，解决 K12）**：仅对**展示用途**元数据（如 `PluginPreferences` 列表展示、`readSettingsFile` 只读读取、`toJsonSchema` 静态描述、`WebListener` 网卡展示）使用按写入与 stat 失效的轻缓存，消除 `plugins.list` 双重哈希与重复解析；**严禁将简单 mtime/stat 或静态根路径缓存用于外部插件准入、能力执行、撤权判断或写前真实路径校验（`external.ts:250-265,510,818-826`、`exposure.ts:49-64,77-80`、`write.ts:147-150`）**——安全与写前路径仅允许复用具备加密内容摘要或单调版本证明的结果，外部包内容一经改动强制重信，在途失权调用立即拒绝；`knowledge-zh.json`（83.4 KB）改首次调用懒加载。

---

## 四、五类存储与恢复强制验收表（解决 K03–K06 / K09–K10）

凡涉及持久化、缓存或运行态存储改造，每一类均须在以下 **7 种故障条件**下实测验证：**① 原库可写、② 原库只读且目录可写（不持写锁）、③ 介质只读或普通目录回退、④ Windows 文件句柄占用、⑤ 磁盘空间不足、⑥ 进程中途崩溃中止、⑦ 重启重开回读**，断言错误可见、无越权写、恢复结果与用户原意一致：

| 数据分类与源码依据 | 权威真源与失效策略 | 必测故障与恢复验收要求 |
| --- | --- | --- |
| **1. 自动化计划与执行**（`plan-scheduler.ts:36-43,194-231,423`） | 原库唯一计划库（不在 scratch 建第二套）；保留唯一索引、时区、错过窗口、挂起及任务归属 | 临近到期改时区、休眠恢复、主机重连、插件启停、等待重试、`running`/`unknown` 重启、部分批次失败均不漏领不重执；外部动作在事务外完成，单计划失败不吞同批 |
| **2. 账本及附件**（`plugins/ledger/src/engine/store.ts:121-146`） | 若 Q8 选现有 JSON 真源，SQLite 仅为版本匹配的纯派生投影（按库/账本/源版本/业务日/时区失效）；只读无缓存直读原文档或用隔离临时索引 | 账本写成功而索引失败、附件缺失、切日、索引重建或导入中断后，余额、转账双边、去重、贷款和附件均准确可核对；清缓存绝不删账本 |
| **3. FTS 与语义索引**（`search.ts`、`vault-index.ts`、`repository.ts`） | 文件系统为唯一真源；索引严格绑定内容与权限版本界线；无权、坏库或未追平时绝不返回旧结果；持久化副本纳入本机访问保护与遗忘清理 | 首建中断与断电后仅发布完整代次；清缓存后与受限语料基准 100% 一致；换库、同 ID 副本、外部改名与遗忘墓碑恢复不串数据 |
| **4. 意图回执、幂等与审计**（`idempotency.ts:45-165`、`operation-receipts.ts:24-98`、`boot.ts:347,469,738-745`） | **严格分治**：① `IdempotencyStore`（已有 24h TTL 与 `compact`）管普通幂等；② `OperationReceipts`（绑定 Vault 实例的 `invocation-intents.ndjson`）为**不可随意丢弃的业务回执**；③ `stateDir` 通知与 `runtime` 审计各有保留边界；只读时绝不凭 scratch 授权外部写 | 日志尾损、写后掉线、磁盘满、锁忙清晰区分“已拒绝”与“结果未知”；主事件循环禁同步长等待掩盖超时；关库先停接单、结算和关句柄，再释放锁；无法判定结果时先查原回执、阻止换键重复执行（遵循 `AGENTS.md:19`） |
| **5. 邮件消息缓存**（`message-cache.ts:51-93,626-638`） | 区分可从远端重抓的正文缓存 vs 不可丢失的用户草稿、发件事实、同步进度与未读/通知水位 | 远端已删、超缓存预算、首次重抓和中途离线有清晰可见说明；旧信回流不误报新信；未知发送不重复发送；清缓存绝不清用户草稿 |

---

## 五、稳定性与并发漏洞精准修补（修正 F10–F18）

| # | 准确问题定性（剔除夸大） | 精准修复方案与验收 |
| --- | --- | --- |
| **S1** | `ws-workbench.ts:78-90,123-128,154-166` 的理论帧重放预算为 256 会话 × 4 MiB = 1 GiB（另会话寿命为 24h，独立于单缓冲字节上限），且断开后保留重放、嵌套循环广播（修正 F10） | 维护 `scope.clients: Set<WebSocket>` 实现按活连接精准投递；断连超短宽限期释放大帧缓冲仅留轻量水位（重连超窗口指示同步）；`EventReplay` 改 O(1) 环形缓冲 |
| **S2** | `idempotency.ts:134-165` 已有 24h 与 `compact`，但 `idempotency` 与 `operation-receipts` 在歧义追加后置 `damaged` 需重启核验 | 分别治理：保留两者不同生命周期与损坏安全停写语义（绝不盲目放行歧义写），对瞬态 Windows 文件锁增加有界安全探测与清晰恢复指引，**绝不给持久意图加短 TTL 或当作可删缓存** |
| **S3** | `home.ts:94-106` 与 `system.ts:632-657` 同步写临时文件+改名无 `await` 交错，但固定 `.pid.tmp` 仍存在多实例/重入/陈旧读改写风险 | 使用唯一临时后缀并统一经 `stateDir` 原子写原语与版本校验串行化 |
| **S4** | `capability-http.ts:51-80` 429/400/413 返回字符串 `error`，导致 `client.ts:129-138` 读出 `undefined` 丢失结构化 `code/message/retryable`（并非抛 `TypeError`），且非 web 限流桶按 `caller` 共享 | 全 HTTP 状态统一标准 `CapabilityResult` 错误信封（覆盖非 JSON、401 冻结、已拒绝与写结果未知）；限流桶按主体隔离 |
| **S5** | `boot.ts` 已在部分阶段有清理，但 `watcher.start()` 等中途异常仍缺故障注入回滚；`VaultIndex` 首建不可取消；`EventBus.publish` 空 `catch` 吞订阅错误 | 补全全阶段倒序回滚（**保持 `Vault.close` 持锁删 PID 再释放锁，见 K09**）；`VaultIndex` 支持首建取消与显式关库；`EventBus` 记录订阅异常至诊断日志 |
| **S6** | `packages/vault/src/package/package.ts:169-226` 同步 `readFileSync + unzipSync`（单文件 200 MiB / 总上限 4 GiB） | 改为流式 ZIP 解压并保留全部体积/路径/清单校验、取消清理与原子发布（实际内存峰值由 E2 实测） |
| **S7** | `EngineSupervisor.whenReady` 仅登记 `resolve`；`HerdrClient` 信用重排与残片 `Buffer.concat`；CLI `ssh-files.ts` 从 0 重送块（服务端按摘要去重但浪费带宽）；`notifications`/`gateway-audit` 满额重写；`TransferHandles` 无容量上限；`TaskMcpCredentials` 每令牌独立定时器 | 逐项收敛：`whenReady` 停机/崩溃拒绝等待者；合并单信用计时器与分块缓冲；CLI 续传从 `upload.offset` 起跳保留源摘要/意图/回执校验；`TransferHandles` 限容但不静默驱逐在途传输；`TaskMcpCredentials` 共享定时器不延迟撤权 |
| **S8** | `dispatcher.ts:635-681` 与 `boot.ts:268-276` 已接入部分取消，但仍有若干长循环与插件启停路径未接通 `AbortSignal` | 逐一补全未接通边界，并严格区分“取消前端等待”“停止未提交工作”与“已生效写入回查回执”三类验收 |
