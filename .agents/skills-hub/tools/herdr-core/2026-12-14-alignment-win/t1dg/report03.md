# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dg
- task — task03.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dg\task03.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dg\report03.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-13-program-system-alignment/evidences/02-workbench.md（交回时未建，原票 tasks/02-workbench.md，由 Lead 维护）
- 执行结果 — done（组合 02 两条 Playwright 用例已提交，未运行，待 Lead 在 Windows 候选上验收）

## 成果与运行指针

已核对本机默认 Core 的 HC_TERMINAL_ID、topic.md 和 manifest.tsv，条目为 t1dg / task03.md / active。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui，基准 cc611e606bbb88caa41014d611eaed5648f326a6，提交 33e9d49b20478eb97270b2d746be4e4c8c9b7b78。唯一文件为 tests/e2e/workflows/alignment-workbench.spec.ts。提交后 git -c core.symlinks=false status --short 为空。未改产品、其他用例、依赖、业务报告或清单，未合并、推送或清理。终端交回，无附件。

按主树组合票、共同规格第 3 节、七项 01 及对应 U04、U05、U06 入口对照实现。已按主树 zh-modern-web-guidance 检索断线恢复、离线操作并读取 local-network-access。用例复用 openApp、withPluginChoices、public-workbench、session-slow-bridge、抽屉与文件树 helper。每例使用隔离资料库、随机回环端口和临时 Web 授权，桌面在 finally 中关闭，浏览器由 Playwright fixture 回收。未新增开关、跳过或固定等待。链路和断言说明如下，均待执行。

### 新增标题与断言

1. **组合 02 收件转换重试后在窄屏返回原任务，断线回放一次并拒绝撤权后的离线写入**
   - 桌面快速捕获，选择子分类。仅在真实 inbox.convert 成功后丢弃第一次回执。核实请求须为相同收件 ID、相同 target、resume 为 true、fields 为空。以首个成功回执的目标 ID、任务 origin.captureId、版本和列表唯一性核对重试。桌面和 Web 核对已整理状态、计数和原任务入口。
   - 授权 Web 从 390px 的已整理卡片进入原任务，经 Chromium IME 合成中文，跨 819、820、821、820、390px 保持 ID、焦点和草稿。断开网络与事件流，桌面在同分类前插新任务，核对 lastSeq 和创建事件一次回放。保存后对照回执、桌面 tasks.read 和文件。九点检查返回按钮，核对列表顺序、父分类、关系图节点和边，返回列表重开原 ID。
   - 再次断线，从实际失败的 tasks.update 取得请求体，恢复后用桌面新建任务确认订阅有效。撤销该 Web Key 后检查失效提示、详情退出、重送原请求返回 401、版本未变、后续桌面创建事件未进入旧页面。
2. **组合 02 收件转自定义档案，重名不覆盖、重试不重复，Web 从来源读回正文、子目录和附件**
   - 独立收件转通讯录。重名时核对来源版本、待处理状态与既有 index.md。改名成功后丢回执再核实，检查原目标目录、正文、档案数。桌面改字段和 Markdown，在校样子目录创建普通文件、上传 JSON 附件、新建笔记并返回。
   - Web 从已整理打开同一档案，核对字段、旧正文和新增段落。对照档案界面、vault.list、vault.readRange、磁盘内容和文件树路径。桌面回到来源后再验关联，撤权后读附件须返回 401。

两例均把合成收件 ID 和目标标识写入 Playwright 的 inbox.convert annotation。断网使用浏览器离线模式与代理的真实事件流，代理不生成业务事件。撤权后重送由测试驱动，覆盖原会话的拒绝结果。

### 已有独立用例映射

以下相对 tests/e2e，未标目录的文件在 workflows 下。仅为源码定位，不计入本轮通过项。

- u03-home.spec.ts 的「U03 新库经快捷操作打开任务表单」「U03 快捷操作逐项展开、中途逆放和记账取消」「U03 触屏跨断点保留选项」覆盖桌面默认、启用和停用、已启用的手机加号。ux-shell-workbench.spec.ts 的「UX04 公开 Web」和「U16 触屏底行加号保持命中」覆盖壳层断点与底栏。
- knowledge/compact-inbox.spec.ts 的 H05 收件转任务、已有任务输入与 IME、MO02 窄屏返回归焦及计数。inbox-u06.spec.ts 的 U06 快速捕获、非默认档案、预检后抢名或改模板、cap-uxmotion0 到 cap-uxmotion1。p7-knowledge.spec.ts 的「P7 U06 → U05」「P7 U06 → U04 转档案」保留桌面取证流程。
- task-journey.spec.ts 的「前置解锁、有效截止与循环拒绝」，tasks-layout.spec.ts 的「父分类聚合与批选」「分类轨道与关系图共用依赖」，h5-navigation.spec.ts 的「U16 网页任务草稿」「T2 会话失效后按原 Key 显式恢复正文」。external-task-web.spec.ts 的「CLI 与 MCP 创建的待办即时进入 Tasks」覆盖丢回放后的重连刷新，web-host.spec.ts 的「两把 Key 与三个会话」「F06 浏览器刷新前询问」覆盖分 Key 撤权与恢复。
- u04-notes.spec.ts 的「U04 张三改字段和正文」「U04 子目录写入失败」覆盖受限附件、重名、返回和写失败。archives-tabs.spec.ts 的 E03–E05 及 knowledge/session-archives.spec.ts 的手动保存、慢桥和关闭取消覆盖文件树、共享 index.md 会话与附件查看。

## 阻碍与接续

### 剩余缺口

- 无提交阻碍。Lead 需核对候选中两条实际结果，特别是 Windows 触屏模拟的 IME、返回命中与焦点、断线回放次数、旧会话退出和 Web 文件树展开。新用例固定启用插件，仍需联合核对同一手机加号从默认到启用再停用的全过程。合成输入在切宽前提交，未覆盖真实系统输入法合成中切宽。
- 事件断言限定于该 Web 会话观察到的任务创建事件。附件权限检查为授权读与整把 Key 撤销后的拒读。其他事件种类、多 Key 隔离、细粒度权限及长时间观察仍由 Host 和授权专项核对。两例均为本机回环与模拟触摸，未提供真机、物理断网或逐帧证据。
- 原七项 01 仍须保留 cap-uxmotion0 → cap-uxmotion1、约 100 ms 切窄和返回宽屏、暗色 task-detail-close-2 等原触发。按 U17 单独验正常、逆向打断和减少动效，保留输入时刻、选中 ID、反馈帧、可编辑和读回证据。UX12 千条任务、账本和收件箱整组沿用原夹具及协议。

### 未运行项

按 task03 的验证禁令，未运行新旧 E2E、单测、类型检查、lint、格式检查、构建、安装、打包、视觉截图或性能验证。没有测试通过结论或运行产物。

### 待 Lead 验证命令

先整合本提交，按主树 AGENTS.md 核对全机独占额度、内存、磁盘及同候选桌面与 Web 构建。以下在主树串行跑新文件，两条可分别用「收件转换重试后在窄屏返回原任务」或「收件转自定义档案」定位。原 UX12 另按七项 tasks/01-web.md 的专用时段和环境运行，保留原始断言。

~~~powershell
Set-Location -LiteralPath 'D:\Document\code\huhu'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
$run = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-program-system-alignment\tasks\02-workbench' ('win-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run
git -c core.symlinks=false rev-parse HEAD | Set-Content -Encoding UTF8 "$run\head"
git -c core.symlinks=false status --short | Set-Content -Encoding UTF8 "$run\changes"
pnpm.cmd e2e tests/e2e/workflows/alignment-workbench.spec.ts -g '组合 02' --workers=1 --retries=0 --trace=off --reporter=list --output "$run\results" 2>&1 | Tee-Object -FilePath "$run\run.log"
~~~

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/06-inbox.md)。
