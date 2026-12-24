# t1gy · Wave 1 合并后修正独立 Diff 审查

**REQUEST_CHANGES。** 本次追加修正有三处可达行为问题。再次执行保险箱锁定后仍可能保留已经输入的主密码，停用 stdio 来源时在途取消被后置到许可落盘之后，档案引用例外也纳入了类型字段模板。三处在 `a4a190e3e` 均仍成立。以下是静态反例，未声称已在本机复现。另列写入范围与运行证据，不将缺证计作产品故障。

## 固定范围

- 已核对主检出 `topic.md`、`manifest.tsv`、`HC_TERMINAL_ID=t1gy`、当前用户及两个检出的 `git status --short --branch`。派单为 active 的 `t1gy/task03.md`。本次由同一独立审查者依次核对规格和规范，未派发。
- Windows 整合检出为 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-integration`，分支 `feat/workbench-delivery-integration`。比较 `93f1da5fa9f119e61cad325baa9b2ee67411c31a..6bbeae09f2e25749c32a3892aacc4fedbc9524d7`。目标树为 `7dc93b818756b2bb293094b405b8b3d1705df3d7`。复核点为 `a4a190e3ea43e696263e3464df6e663187f1db19`。两次 `git merge-base` 均为对应范围左端。
- 共五个提交 `f428289f4`、`1d88ad00e`、`1c19c7e82`、`346f96d9a`、`6bbeae09f`，21 文件、+100/−74。`git diff --check` 无输出。按提交对象读取差异和消费方，排除主检出与整合树所有已改和未跟踪内容。没有访问 A12 实施现场。A11 及其他已批准实现只用于核对相关路径。
- 依据为 Change A 的 `spec.md:7–35`、`plan.md:24–35,80–84`、`tasks/02*–10*` 和 `evidences/10-engine-vault-and-transport-hardening.md`。A10 回执在目标之后入库，取复核点版本。下文行号默认指 `6bbeae09f`，复核点行号另标。遵守本单禁止运行脚本的限制，Modern Web Guidance 采用本机已有指南文件的静态检索和读取，核对 CSS 层、焦点、动效与控件语义，未执行 npx 或项目脚本。

## 规格

### F1 · 高 · 已在解锁页时再次锁定，刚输入的主密码仍可提交

**契约。** `spec.md` 第一节和 `tasks/05*:6,13,21` 要求锁定立即清敏，保留正常解锁等待及认证失败时的输入。第一次锁定事件到达后新输入的密码，应能跨过同一次锁定的状态回补。

**可达路径。** 在已初始化且已锁定的同一实例上打开保险箱，输入主密码但不提交。通过工作台搜索与命令执行“立即锁定保险箱”，等待成功提示和状态回读，保持当前页。此时即使锁定代次已经推进，密码框仍保留旧值，冷却为零时可以直接按解锁。用夹具密码可核对输入值和提交按钮，不需要读取真实密码。

- `plugins/safe/src/ui/index.tsx:11` 注册全局命令。`useSafeStatus.ts:59–94,107–130` 在没有已解锁视图时仍可从 `safe.status` 取得会话并执行锁定。已锁定时不登记待清视图，`!locked && pending` 也不会让解锁页退出。
- `plugins/safe/src/engine/index.ts:207–210` 核对当前会话，允许已锁状态再次锁定。`safe.ts:287–301` 对手动锁定仍递增 generation 并发事件。`packages/workbench/src/engine-client/query.ts:156–164` 会刷新状态。
- `plugins/safe/src/ui/SafeModule.tsx:98–100,137–159,280–281,315–351` 改成仅以 instanceId 作为解锁框 key。同实例的新锁定仍复用保存 pw 的组件，新渲染的提交回调却已携带新代次。密码框遮罩不会清除受控值。基线在代次回读后会重挂载。个人详情页仍按双标识隔离，未发现此处改动使旧详情重新出现。
- `plugins/safe/test/personal-workspace.test.tsx:1051–1065,1114–1127` 分别覆盖已解锁详情清理和事件后的状态回补，缺少带输入的第二次锁定。新增用例的事件代次为 50，随后状态为 51，也没有直接覆盖生产端先递增再发布同一代次的顺序。

**复核与修正。** `a4a190e3e` 的 `SafeModule.tsx:156–158,364–386`、`useSafeStatus.ts:100–108,137–151`、`engine/safe.ts:335–348` 仍保留该路径。建议以一次真实锁定为清敏边界，区分新请求、新锁定事件和同一事件的状态回补。补测首次锁定 G→G+1 后输入、同代回补保留、再次锁定 G+2 清空并禁用提交、重复旧事件不干扰新输入，保留认证失败与切换实例断言。

### F2 · 高 · 停用已授权 stdio 来源时，在途取消被本机许可写入阻塞

**契约。** `tasks/09*:6,8,15` 要求旧授权失效、在途与新调用及时拒绝。修正启用时先刷新目录而许可尚未推进的竞态有依据，但停用也被改成相同顺序。

**可达路径。** 使用可写库和已授予本机执行许可、已启用并发布的 stdio 来源。让普通 MCP HTTP 客户端发出一个已送达、等待响应的调用。停用该来源，在来源文件写成之后、`mcp-source-approvals.json` 的写入完成之前暂停后者。此时另一读取可见 enabled=false，旧请求的撤销信号和连接关闭仍需等待许可写入结束。若上游持续等待，旧调用可继续占用连接并延迟拒绝。基线 `plugins/mcp/src/engine/index.ts:342–344` 先使连接失效。

- 真实许可路径见 `apps/engine/src/boot.ts:439–443`。`plugins/mcp/src/engine/index.ts:334–346` 在两种切换方向都先提交来源，再 await 许可推进，最后才 invalidate 和取消 OAuth。吞掉写入异常不能消除等待。
- `plugins/mcp/src/engine/store.ts:99–115,150–168,189–201` 在同配置、原授权精确匹配时会实际异步写本机文件。停用只改变 enabled 和 revision，满足这条分支。`runtime.ts:139–157,250–254,430–442,592–595,658–668` 通过失效通知复核访问、停止连接并中止请求。`routing.ts:41–52,139–191` 的周期检查只适用于任务委派，普通会话不会借此提前中止。
- 新请求读到 disabled 后会被拦截，旧请求返回时也有 verify。这里确认的是取消和关闭延迟，未证明旧结果被成功交付、权限扩大或上游已执行动作可以撤销。P3 用例只覆盖启用后发布。

**复核与修正。** `a4a190e3e` 的 `engine/index.ts:464–475`、`store.ts:186–201,228–248`、`runtime.ts:522–531,749–750,821–830`、`routing.ts:203–205,243–247` 顺序相同。建议停用提交后立即使旧连接和等待失效，启用仍在匹配许可推进之后发布。用受控写入等待点验证，解除等待前旧请求已中止、新调用拒绝，解除后再查状态。另测写入失败、重新启用与配置变化重授，不能以重发验证未知结果。

### F3 · 中 · 档案候选把类型字段模板也当作记录或附件

**可达路径。** 新建一个名称唯一、尚无任何记录的档案类型，例如“校样往来”。在普通笔记输入 `@校样往来`。新建类型已经写入 `.huhu/notes/archives/校样往来/index.md`，此项会进入候选并可作为 wikiLink 写入。创建少量类型后，空查询的最近项也可包含这些模板。

- `packages/contracts/src/archives.ts:3–15` 将类型下的 index.md 定义为字段模板，记录文件是再下一层的 index.md。`plugins/notes/src/engine/archives/service.ts:133–145,215–224` 创建模板并刷新索引。`packages/kernel/src/capabilities/vault.ts:171–178` 返回经当前主体过滤的索引。
- `packages/workbench/src/resources/candidates.ts:28–34` 只看相对段数，二段目录可以是记录，二段文件却也一并放行。`useReferenceIndex.ts:25–55` 同时用于 search、exists 和 pages。`plugins/notes/src/ui/documents/NoteEditorSurface.tsx:278–290`、`packages/editor/src/rich/at-reference.ts:87–93,115–124` 可将该路径写成链接。紧凑编辑器及任务引用也共用这份列表，见 `ArchivesViews.tsx:763–788`、`plugins/tasks/src/ui/TaskReferences.tsx:65–78`。
- `plugins/notes/src/ui/NotesModule.tsx:372–379` 已明确区分搜索可达文件与模板元数据。当前例外超过本次“档案记录与附件”的说明。可确认候选扩张，未证明绕开后端权限、读到秘密或产生自动外发。

**复核与修正。** `a4a190e3e` 的 `candidates.ts:34`、`useReferenceIndex.ts:29–63`、`contracts/src/archives.ts:18`、`archives/service.ts:253–255` 和 `NotesModule.tsx:482–487` 仍能串起该路径。按条目种类和层级区分记录目录与文件，二段文件不随记录目录放开，保留记录正文、合法附件和普通用户目录。补测仅有模板、同名用户目录、嵌套附件、内部文件及实际选择后保存和重开。

## 规范

**N1 · 范围需 Lead 确认。** `plan.md:24–35,80–84` 将唯一写入边界用于防止并行冲突。A06 的 `tasks/06*:8` 和 A10 的 `tasks/10*:8` 均未列入 `packages/workbench/src/resources/candidates.ts` 及 `packages/workbench/test/resources.test.ts`。A10 回执第 9 行已将档案修正列为整合动作，原 E05 也是可追溯依据。应单列为 Lead 跨票修正，并收窄 F3。不能从票内清单直接推断 Lead 未获授权或发生了并行冲突。

Vault 清单、锁文件与两份单测也超出 A10 逐项列出的生产目录，但分别是同一依赖清理及现有验证的类型修正。对应 E2E 和冷启动预期属于整合门禁。未见无关依赖升级、兼容分支、修改 OK 上游、删除用户数据、扩大默认外发授权或改动 A08 账本实现。未要求重审其他整票。

### 21 文件逐项核对

表中同一组下的短路径沿用首列目录。前述 F1–F3 为实际语义变化。

| 序号 | 路径与行号 | 判断 |
| --- | --- | --- |
| 1 | `apps/desktop/electron.vite.config.ts:45–51` | 仅 renderer 增加 cssTarget，保留两项压缩。未改 JS 目标、HTML、CSP、Babel 或 Web 配置。影响整份桌面 CSS，单条图片复跑不能证明全部动效等价 |
| 2 | `packages/editor/src/editor.css:81–124` | 七处去掉祖先选择器，实际降低特异性。仍在 modules 层，匹配标记保留文档容器，查找栏保留 focus-visible、disabled 和状态样式。核对 `rich/RichMarkdownEditor.tsx:620–651`、`rich/editor-marks.ts:76` 及真实 OkRoot，未找到非编辑器同名控件受污染的路径。残余风险为渲染级联 |
| 3 | `packages/kernel/src/server/ws-workbench.ts:157–191` | 创建时闭包捕获 created，复用时引用同一对象。旧实现同一次连接也未再改写 scope。未改变主体键、abort 注销、帧释放、末个客户端过期或重放过滤 |
| 4–5 | `packages/vault/package.json:18–27`、`pnpm-lock.yaml` 的 Vault importer、packages 与 snapshots | 移除直接 8.0.0 和类型 4.0.3。代码与脚本未见直接导入，其他依赖仍使用的 5.0.1 保留。未换写盘实现 |
| 6–7 | `packages/vault/test/operations.test.ts:329–350,820`、`packages/vault/test/vault.test.ts:354–370,444–445,476,580–581,691–692,723,786–787` | 显式 Promise 持有原 resolve/reject，保留异步停点与恢复。递归枚举显式 utf8 与原默认一致，未删除树快照、租约断言或参数组 |
| 8–9 | `packages/workbench/src/resources/candidates.ts:28–34`、`packages/workbench/test/resources.test.ts:79–88` | 见 F3。旧夹具唯一内部负样本 state.json 还在，但由全前缀排除改为单路径，不能发现其他内部路径误入。新增正例使用 searchCandidates，实际补全另走 useReferenceIndex，应断言允许集合并补真实消费方 |
| 10 | `plugins/mcp/src/engine/diagnostics.ts:79–85` | 仅显式标注 boolean，未改变多行、密钥和延续行的脱敏判定 |
| 11 | `plugins/mcp/src/engine/index.ts:334–346` | 启用顺序有修复依据，停用见 F2 |
| 12 | `plugins/mcp/src/engine/network.ts:101–115` | 请求输入类型显式化，已构造 URL 用 href 作为相对跳转基址。逐跳目标核验、同源、方法和跳数限制都在 |
| 13 | `plugins/mcp/src/engine/routing.ts:139–191` | 取消 Promise 仍由同一拒绝函数驱动，三处 race、发送前后 verify、撤销原因和 finally 清理均保留。F2 在通知时机 |
| 14 | `plugins/mcp/test/mcp-sources.test.ts:1704–1710` | data 改可选链，缺失时 undefined 仍不能通过 RUN_UNKNOWN，连接启动次数和重连断言未弱化 |
| 15–16 | `plugins/safe/src/ui/SafeModule.tsx:138–145`、`plugins/safe/test/personal-workspace.test.tsx:1114–1127` | 见 F1。增加状态回补测试，未删既有清敏用例 |
| 17 | `plugins/tasks/src/engine/local-drafts.ts:15–40` | 只补读写描述。desktopOnly、禁止暴露、资源结构、幂等性和本机目录未变，未改变 Web 草稿归属 |
| 18 | `tests/e2e/workflows/mail.spec.ts:294–304,366–378` | 命名发件箱 dialog 排除背景同名文章和按钮。逐地址结果、原投递、隐藏标识、一次提交和一次投递仍在。消除严格选择器歧义 |
| 19 | `tests/e2e/workflows/mcp-aggregation.spec.ts:742–756` | 新增等待“停用来源”按钮，实际由 `McpSourcesPanel.tsx:551–552` 的 enabled 决定。保留真实客户端目录与调用断言，未引入固定睡眠。未覆盖停用交错 |
| 20 | `tests/e2e/workflows/plugin-cold-start.spec.ts:17–19,96–122` | `plugins/mcp/huhu-plugin.json:7` 默认启用，`src/ui/index.tsx:31–43` 有主栏贡献。变更的是发布后精确集合，首帧与请求挂起时依然要求空集合，调度默认三插件不变。seen 是累计观测，不能单独证明最终按钮可用 |
| 21 | `tests/e2e/workflows/safe-tags.spec.ts:762–773` | `CommandPalette.tsx:367–376,410–442` 中结果为独立 AnchoredPopover 下的命名 listbox，由 combobox 的 aria-controls 指向。改定位与结构一致，仍点真实命令并轮询锁定及解锁回读。未覆盖再次锁定 |

## 运行证据与 Lead 复验

主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/wave1-e2e/` 的下列文件均以 `.out.log` 结尾。对照 A10 回执，统计按首跑与复跑分列，日志本身未逐份绑定完整 SHA。不能由此推定目标或复核点整套一次通过。

- **邮件**　`a04-a10-mail` 首跑 7 过、17 失败，含缺浏览器可执行文件。`a04-mail-graph-web` 5 过、2 个严格定位失败，`fix-mail-graph-web` 7 过。另 10 条按回执受 Windows 凭据环境阻塞，日志可见保存或对话框失败，未独立确认每条的系统错误原因。交干净 Windows 环境复验，保留用户凭据。
- **编辑器与桌面**　`a06-editor-parity` 25 过，含查找、组合输入和 CRLF，`a06-u04-notes` 6 过。`a06-viewers-archives-comments` 27 过、2 失败，E05 候选缺失及图片透明度实得 1。`fix-arch-e05`、`fix-viewers-img` 各 1 过。回执记载 build、check:ok-css 和类型门禁通过，本次未生成或检查新产物。Lead 在整合候选上按计划复核桌面压缩 CSS、Web 对照、降动效、键盘焦点及查找与批注叠加。
- **MCP 与冷启动**　`a09-mcp-agg` 10 过、2 失败、1 跳过。P3 目录为空，U08 未找到 SSH 保存提示，`fix-mcp-p3-u08` 2 过，不能把 U08 归因于来源许可顺序。`a09-gateway` 5 过、1 跳过。补桌面 OAuth、G8.2 及 F2。`a10-cold-start` 因多出 mcp 失败，`fix-cold-start` 1 过。
- **其余证据**　`a05-safe-shell` 1 过、`a05-safe-tags` 10 过、`a07-tasks-conflict` 3 过、`a08-ledger` 7 过、`a10-public-host` 和 `a10-pkg-export` 各 1 过。Safe 45/45 与 MCP 52/52 为回执记录，未独立运行。
- **尚未闭环**　邻近 `w1-alignment-01/out.log:8–16,19–25,54–63` 有 9 过、2 失败，含组合 02 通过。H03 切换语言未找到 Add comment，T2 按原 Key 恢复正文超时。请 Lead 核对后续同候选复验记录，缺失时定向复跑 `knowledge/i18n-zh-hans.spec.ts` 与 `workflows/h5-navigation.spec.ts` 对应用例。未把这两次失败归因于本次 21 文件。

**复验优先级。** 先补 F1 二次锁定和 F2 停用交错，再补 F3 引用正反例与 E05，最后对照上述失败、跳过和平台限制收齐证据。本单没有验证额度，未执行脚本、单测、E2E、构建、性能或桌面取证，无本次启动的后台验证。只交回本报告，未改产品、其他文档或 Git 提交。

规格轴共 3 项，最高为高。规范轴共 1 项跨票范围待确认，未认定并行违规。

REQUEST_CHANGES
