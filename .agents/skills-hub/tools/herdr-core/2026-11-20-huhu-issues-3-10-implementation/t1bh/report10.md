# task10 · 5a83942b 生产组合独立复审

冻结对象 `5a83942bb63676c6955416d9fc297c0bd996b217`。生产 Boot 已装配外部任务扫描。报告 09 的两项 Safe ZIP 失效场景现在会拒绝发布。普通新开 Pi 在支持版本下得到原生 ID。仍有三个 P2，分别涉及扫描受理落盘前撤权、Pi 同意图回放及 Mail 跨写者快照。结论按冻结源码、组合日志及定向重跑分别取证。 [成员交付](../t1bw/report01.md) [上一轮复核](report09.md)

## P2

### 外部扫描的授权复查与发生发布之间仍有窗口

首次手动受理在探测返回后进入规则锁，重查令牌、工具选择和精确规则版本，再冻结候选。随后 `persist` 只把路径、内容与 `expectedVersion:null` 交给异步 `VaultFiles.write`，最终写入没有撤权或 signal 守卫。若在通过复查后、首份发生实际发布前撤销 bearer 或关闭能力，写入仍可完成，接下来的 `run(id)` 仍能把冻结项交给 Tasks，响应末尾才再次拒绝。本来已经落盘的发生应继续收尾；这个交错发生在落盘之前。最短验收是在合成 Vault 将首笔发生写暂停在发表前，撤权后放行，分别核对回执、发生数和 Tasks 输入数。现有实测只将撤权放在探测等待期。 [授权实现](../../../../../../plugins/automations/src/engine/task-scan-tools.ts#L102) [受理与响应](../../../../../../plugins/automations/src/engine/task-scan-occurrences.ts#L99) [发生持久化](../../../../../../plugins/automations/src/engine/task-scan-occurrences.ts#L253) [Vault 发布路径](../../../../../../packages/vault/src/write.ts#L52) [现有在途夹具](../../../../../../plugins/automations/test/task-scan-occurrences.test.ts#L391)

### 已提交的 Pi 意图可能因二次能力探测失败而无法回放

已登记原生 ID 的普通 Pi 以同一 request ID 重交时，先读取原记录并验证输入，但仍重新探测 `--help`。即使配置和请求没变，一次探测超时或暂时拿不到帮助也会返回未跟踪启动参数，`executionHash` 因缺少原 `--session-id` 而变化。之后先比较新 hash，再进入原 attempt 对账，结果可为 `IDEMPOTENCY_MISMATCH`。这阻断原会话确认，不会再启动第二个进程。最短验收为受控探测首次报告支持，Core 已收到第一次启动；同 request ID 重交时让帮助探测返回失败，核对回读同一 Pane 或继续原 ACK 对账。冻结提交中的稳定帮助回放用例没有覆盖该交错。 [新 Pi 解析与降级](../../../../../../plugins/agent-cli/src/engine/index.ts#L74) [准备启动](../../../../../../plugins/agent-cli/src/engine/sessions.ts#L313) [executionHash](../../../../../../plugins/agent-cli/src/engine/sessions.ts#L433) [对账顺序](../../../../../../plugins/agent-cli/src/engine/sessions.ts#L450) [现有稳定回放](../../../../../../tests/e2e/shell.spec.ts#L1399)

### Mail 整包仍可能在独立写者新增引用时漏收附件

现在每个预检已知 Mail 对象都必须在包中出现，且实际 SHA 必须等于摘要文件名。它没有固定产生这些引用的草稿和发件记录字节。只读 Engine 可在预检时得出旧附件集合 A。原写者随后给草稿添 B 并保留 A。导出读到新草稿，过滤条件仍只收 A，最终 A 的路径和哈希检查全部通过，包中缺 B。预检集合为空时也可能发生。最短验收为两个隔离 Engine，在只读导出已摘取引用后由原写者提交新增附件，再放行 ZIP；包必须完整对应一代或拒绝。已有独立写者夹具修改的是 Safe，不能覆盖 Mail 引用快照。 [生产过滤与核验](../../../../../../apps/engine/src/boot.ts#L172) [Mail 引用预检](../../../../../../plugins/mail/src/engine/drafts.ts#L74) [逐路径读取](../../../../../../packages/vault/src/package/package.ts#L59) [两 Engine 构成](../../../../../../packages/vault/src/vault.ts#L187) [现有 Safe 交错夹具](../../../../../../plugins/mail/test/draft-attachments-engine.test.ts#L47)

## #5/#6 外部任务扫描的生产组合

- **实际身份与目录。** Boot 预先登记八项描述，并调用生产 TokenTable。CLI 的 caller/subject 来自本机 bearer，MCP stdio 和使用同一 MCP bearer 的 MCP HTTP 可以重交同一意图，两个独立 HTTP token 则各有自己的 subject。MCP HTTP 取用 HTTP bearer 时保留 HTTP 主体，并仍受 transport 的 MCP 服务代 signal 约束。专用工具只接受 cli/mcp/http，调用时另查活态主体与 Vault 工具选择，已读取的旧目录不赋予调用权。草稿新建及编辑为 write，按版本启用及运行各是 execute，默认关闭。静态描述与活动 handler 绑定；停用后保留目录元数据。 [Boot 目录](../../../../../../apps/engine/src/boot.ts#L130) [生产身份回调](../../../../../../apps/engine/src/boot.ts#L407) [令牌主体](../../../../../../packages/kernel/src/server/tokens.ts#L52) [MCP 服务代](../../../../../../packages/kernel/src/server/http-app.ts#L105) [专用描述](../../../../../../plugins/automations/src/engine/task-scan-tools.ts#L23)
- **写入与调度。** 新建只保存停用草稿，编辑拒绝活动规则。手动运行要求已启用及精确版本，意图绑定物理 Vault 和认证 caller/subject。按原意图重交核对原规则和版本，可读回或补齐原发生，不重新筛选。规则写盘发布事件，生产订阅重建 Scheduler；下一时点按已启用版本冻结名单，交由 Tasks 同一受理链。停用和删除只影响以后定时触发。只读预览调用 `svc.preview` 并带回所用版本，不执行 CLI 探测。范围仍是扫描已有 Agent 任务，Space/provider/目标来自各任务。外部模板与终端的创建、编辑和启用留在完整 D02 余项。 [调度与事件](../../../../../../plugins/automations/src/engine/index.ts#L154) [规则工具注册](../../../../../../plugins/automations/src/engine/index.ts#L324) [精确手动受理](../../../../../../plugins/automations/src/engine/task-scan-occurrences.ts#L99) [Scheduled 受理](../../../../../../plugins/automations/src/engine/task-scan-occurrences.ts#L258)
- **真实运输与替身。** 组合用例实际用了生产 Boot 的描述登记、TokenTable、Dispatcher、CLI、MCP HTTP、独立 stdio 客户端及 HTTP bearer，真实 Scheduler 的用例确实跑过已有 Croner。夹具替换了时钟、探测结果和 Tasks 执行器，保留任务受理逻辑。MCP 两种传输合计一次合成执行器输入，不代表新规则路径实际启动 Core/provider；成员报告的真实 Core 回归另测 Tasks 和已获批终端路径。 [生产测试装配](../../../../../../plugins/automations/test/task-scan-occurrences.test.ts#L38) [实际 Scheduler 场景](../../../../../../plugins/automations/test/task-scan-occurrences.test.ts#L235) [成员覆盖](../t1bw/report01.md)

## Gateways 和 ZIP 发布边界

- `.huhu/gateways.json` 由同一个大小写不敏感的 `localState` 规则在导出枚举和导入恢复时剥离。旧包包含 `.huhu/Gateways.json` 时，目标 Vault 也不载入其中的 bearer 哈希、令牌身份和 MCP 服务开关。源文件保留。工具开放策略是独立数据，可保留策略而不继承认证身份。Vault 测试有新导出和旧包导入用例。 [网关装配](../../../../../../apps/engine/src/boot.ts#L200) [包排除和导入](../../../../../../packages/vault/src/package/package.ts#L24) [导入过滤](../../../../../../packages/vault/src/package/package.ts#L173) [包夹具](../../../../../../packages/vault/test/package.test.ts#L43)
- Safe 在预检记录所需路径和 SHA，完成后重验该版本的 keyring/manifest。实际条目按写入的字节计算 SHA；在写 ZIP 清单和最终 rename 前，逐一校验所有预期路径与摘要。大小写和 junction 漏收现在明确报错，没有把改名路径自动规范化为可成功导出的格式。独立只读 Engine 遇到已捕获 Safe 代被改变时拒绝混代，初次组合中通过的 Windows 夹具校验目标 ZIP 和 `.partial` 均无残留，稳定代可再导出。普通缺失或损坏的预检 Mail 对象也会因无匹配 SHA 而拒绝，独立写者产生新 Mail 引用的缺口见 P2。 [Safe 路径及 SHA](../../../../../../plugins/safe/src/engine/store.ts#L278) [版本重验](../../../../../../plugins/safe/src/engine/store.ts#L429) [包最终核验与清理](../../../../../../packages/vault/src/package/package.ts#L88) [Windows 交错实证](../../../../../../plugins/mail/test/draft-attachments-engine.test.ts#L47)
- 目标绝对路径、ZIP 后缀、目标既存及 Vault 内部路径的入口拒绝保持。目标存在性目前只在入队前检查，最终 rename 未重新防止抢占同一文件名。继承的同名并发发布及最终文件 SHA 回读仍未定向验收。 [路径检查与成品 SHA](../../../../../../packages/kernel/src/capabilities/package.ts#L60) [最终 rename](../../../../../../packages/vault/src/package/package.ts#L99)

## Pi、窗口与 SSH 的调用边界

- **Pi 正常新建与预览。** 普通首次启动由 Vault/Space/request ID 派生稳定 ID；支持 `--session-id` 且没有用户历史参数冲突，才注入 argv 和持久会话记录。旧无绑定意图不会突然补参数，受保护环境、冻结配置派遣和显式历史恢复继续走各自入口。预览不分配此 ID，也不因此调用帮助探测。有 ID 的新 Pane 以后看到匹配的历史行会显示「可能已在运行」并阻止恢复/分支。精确定位仍需要物理文件证据。不支持选项及显式自定义历史参数的 Pi 继续正常启动，其原生历史防重不由此增强。冻结提交中的桌面用例启动实际 Pi，断言稳定重交同一会话，再手写普通启动的合成 JSONL 来检验活动匹配。当前精确日志尚未运行至该用例。普通新会话真实生产 JSONL 的模型往返、帮助瞬态失败及旧无绑定回执的迁移未由该场景验证。 [ID 决策](../../../../../../plugins/agent-cli/src/engine/sessions.ts#L313) [普通预览](../../../../../../plugins/agent-cli/src/engine/sessions.ts#L411) [参数合成](../../../../../../plugins/agent-cli/src/engine/launch.ts#L157) [能力探测](../../../../../../plugins/agent-cli/src/engine/detect.ts#L88) [真实宿主与合成 JSONL](../../../../../../tests/e2e/shell.spec.ts#L1399)
- **窗口。** Main 的标题栏状态按 BrowserWindow 注册及关闭清理，IPC 要求可信工作台主框架和仍登记的窗口。启动页和 Workbench 共用标题栏；恢复页面只用当时配色和原恢复通道。Renderer 先订阅再读初始状态，忽略迟到快照。窗口关闭与应用退出共用原落盘路径；Vault 切换排队，不并发启动两个 Engine。检查范围为这些调用方和时序，没有重新验收布局或不同平台。 [原生状态边界](../../../../../../apps/desktop/src/main/window-chrome.ts#L38) [关闭及恢复](../../../../../../apps/desktop/src/main/index.ts#L201) [Vault 切换](../../../../../../apps/desktop/src/main/index.ts#L299) [标题栏订阅](../../../../../../packages/workbench/src/shell/WindowTitleBar.tsx#L6)
- **SSH。** 挂载文件会话绑定原连接和 Shell。导航先准备，返回时复查 prompt revision、连接及当前导航，限时 token 只提交一次；当前 Pane 切换/卸载会取消前端请求。桌面属性写和编辑保存复用每个远程路径的队列，SFTP 移动独立复查远端修订；SFTP v3 没有 inode CAS，不能据此承诺服务器侧事务。前置 H6.Windows 记录的是回环 SFTP、Git Bash 和夹具中的管道，双栏交换首次失败来自沿用设备左/右偏好；改断言后的同序重跑通过。原生 PTY 作业控制、Zsh 实机及冻结候选的组合 E2E 分别看对应证据。 [会话准备与提交](../../../../../../plugins/ssh/src/engine/file-sessions.ts#L93) [同路径写入](../../../../../../plugins/ssh/src/engine/file-sessions.ts#L124) [UI 取消和提交](../../../../../../plugins/ssh/src/ui/FilesPanel.tsx#L98) [前置 H6.Windows 证据](../../../../dev/archive/changes/implemented/feature_2026-11-19-issue-7-ssh-module/verification/H6.2-H6.4-file-follow-windows.md)

## 日志归属

- `combined-real-tools-snapshot.log` 首次组合 **42 通过、1 失败**。失败为撤权响应 `{error:"会话不可用"}` 与期望 `PERMISSION_DENIED` 结构不符。Mail 附件 7 项及 Vault 包 15 项在该运行通过。冻结源码已把公共 HTTP 401 改成类型化响应，CLI/stdio 适配保留业务码。同路径 `production-transport-pi.log` 定向重跑 **15 通过、45 跳过**，原 bearer 双主体及撤权场景通过。该日志开始于提交时间前，是修复邻近证据。其 Pi 部分为单测，普通 Pi 桌面 E2E 另见冻结门禁。 首次失败（历史位置 `../../../../../temp/issue-baseline/combined-real-tools-snapshot.log`，本次未取得原件） 修复重跑（历史位置 `../../../../../temp/issue-baseline/production-transport-pi.log`，本次未取得原件） [HTTP 响应](../../../../../../packages/kernel/src/server/capability-http.ts#L68) [CLI 解析](../../../../../../apps/cli/src/commands/call.ts#L54)
- 精确门禁的 lint、typecheck、format、knip 和构建均通过，构建标识 `5a83942`。截至 08:27 正在执行 Windows golden roundtrip，尚无剩余 Windows 测试、组合 E2E 或安装器结果。 精确门禁（历史位置 `../../../../../temp/issue-baseline/5a83942b-window-candidate.log`，本次未取得原件）

本次仅使用冻结 Git 对象、规格和已有证据，唯一写入为本报告。
