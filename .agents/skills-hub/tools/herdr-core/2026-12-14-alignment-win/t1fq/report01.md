# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1fq（Windows 本机默认 Core，外部 Lead 从终端和回执收取）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fq\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fq\report01.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-13-program-system-alignment/evidences/{01-knowledge,02-workbench,03-sessions}.md，另见同级 Change 2026-12-13-seven-integrated-verification/evidences/03-acceptance.md（V03）和 2026-12-08-whole-system-performance/evidences/{04-task-detail-and-lists,06-web-h5-and-event-delivery}.md。由 Lead 维护。
- 执行结果 — done（独立只读审查完成。hc02 有一处断言覆盖退步，建议补回后签收。固定提交的大库专项失败，主树修订用例后已有通过记录。）

## 成果与运行指针

已核 HC_TERMINAL_ID、topic.md、manifest.tsv 的 t1fq / task01.md / active。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，alignment/e2e-recheck，HEAD 2e43e55686c59757e1fbee9674a26071207466ac，仅用于定位。唯一交付文件为本回执，无附件、无代码提交。

两轴顺序核对同一净差异。主树 D:\Document\code\huhu 下执行 git -c core.symlinks=false diff 2a2c62f3e52fe2b79ed6c0a8a159874280c5deda 3dffbba2f976e0b8c7fd9b712767efde3c35619a -- apps packages plugins tests scripts。左端为 merge-base，35 文件，+543 / −88，scripts 无净改动。下列代码行号按右端 git show，排除工作区改动。比对主树 program.md 第 39–41 轮、spec.md §1–5、validation.md:11–13,41–42、上述实证、Wiki S7/S8、工作台 J10/J11 及 P7 确认记录和原型源码（prototype 树 bdeb76c5bc32c74793a6abeccbc3338036e1de29）。回查本主题 t1fj、t1fk、t1fm、t1fn 两份、t1fp 回执。原件前缀为主树 temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/，下称 F8 = freeze-3dffbba2f，F7 = freeze-92ea5b2a9。均为既有运行记录。

## 规格轴

### 固定版本阻断 · 十万文件树专项失败，后续工作区有条件通过

F8/17-huge/head 对应右端，exit 1，run.log:20–36。tests/e2e/knowledge/huge-vault.spec.ts:44–68 在点击第二个目录后要求 45 秒内显示 20,801 个文件且标明未完整统计，实得 801 个文件、103 个文件夹。后续独立索引检出条目 24999 和落盘未执行。F8/probe-huge/run.log:15–46,85 同版诊断能看到根和分区请求、800 项返回，但点击后至最后采样目标 aria-expanded 始终 false，未见 flat 的 vault.list 请求。不能用单页提速抵销这个失败，也没有证据证明本 diff 引入了失败。

- 直接证据。helpers/tree.ts:4–5,19–20 的 treeRows 包含目录本身。目录路径带末尾斜杠，见 tests/e2e/knowledge/explorer-keyboard.spec.ts:214。原例 :45,56 的前缀可以命中父行。plugins/notes/src/ui/explorer/filesDeps.ts:39–41,75–87 在最多 10 × 2,000 条取完后通知计数，ResourceTree.tsx:84–87,117–125 的计数更新不能证明虚拟树布局稳定。这里经 packages/editor/src/host/explorer.tsx:81–92,137 接入 OK 树，非本次 HomeCLI 的共享 FileTree。vendor/open-knowledge/app/src/components/FileTree.tsx:1605–1610 和 use-file-tree-listing.ts:182–189 由新增的展开路径启动加载。
- 最小处理。第一层等实际文件行并在布局稳定后定位，第二层一次普通点击后要求目标确实展开，核查是否发出首个分页请求，保留 45 秒、20,801、不完整标记、末项引用和磁盘读回。若稳定可见的行仍未展开，先查点击命中路径和模型展开事件。仅在已发请求后查每页授权耗时。不得靠重点击或加时通过。

**后续取证，未计入右端。** F8/huge-ready 的 head 仍为 3dffbba2f，exit 0，run.log:15–17 为 1/1。回读时主树未提交的 huge-vault.spec.ts:45–62 已改用 treeFileRows、布局稳定后再点击和 aria-expanded=true，保留计数、超时及后段引用。符合上面的最小处理方向。请 Lead 将本次执行对应的用例差异和原件绑定，在包含修订的候选复验。单凭 head 不能把旧用例改记为通过，亦不能确定点击失效的唯一根因。

### 需补回的门槛 · hc02 对预览后自然滚动位置的检查被覆盖

tests/e2e/agents/homecli-machines.spec.ts:1054–1068,1085–1088。基准 :1051–1057 在 Enter 选中并打开预览后直接取 scrollTop 并要求正值。右端在 ArrowUp 之前查正值，预览后先用脚本滚到底再取正值。若 Enter 导致列表跳回顶部，脚本会修正现场，后续返回工作树的等值比较仍可通过。这是可直接判定的测试覆盖缺口，未据此认定产品已跳回顶部。t1fp 建议的独立基线可以保留，但需在 :1066 之前先对自然状态断言 scrollTop > 0，并在 ArrowUp 后核对 readme 在视口内。更直接的做法是去掉补滚，待预览布局稳定后记录自然位置，沿用原返回比较。

F8/11-hc/run.log:15–18 两条通过，exit 0。hc02 确实在任何补滚前验证了真实 End、末行持焦、非占位、进入视口及正滚动量，随后用键盘选择并读到对应内容。packages/ui/src/components/FileTree.tsx:146–164 只对 ShadowRoot 内可见键盘焦点的非占位行做 nearest 滚入，有卸载清理。上述缺口仅限进入预览这一段。

### 其余重点核对

- **知识包。** t1fj 混合权限误报在此差异已修正。packages/kernel/src/capabilities/package.ts:119–136,263–285,305–325 先筛受保护区域和主体 export，再让 plugins/notes/src/engine/knowledge/package.ts:83–110 登记哈希。原先被拒 B 会进入必核集合，现已排除。仍核发布序号、允许项哈希、当前授权及领取和逐块传输的 stamp。apps/engine/test/knowledge-package.test.ts:18–31,65–118 从真实 Web 主体核对保存与下载清单、正文和数量，B 仅 recall 时不入包，补权后入包，撤权拒绝发布及旧句柄领取，压缩前改写失败且无残包。组合 01 的 dev-7eaf33526/red-0 与 green-0 至 4 共 13 条通过为早版定向证据，不外推所有 S8。
- **分页。** packages/kernel/src/capabilities/vault.ts:181 仍传 allowPath。packages/vault/src/list.ts:49–60,99–137 仅全普通文件按同一 1:名称键越过游标。收集每一项仍检查 allow、保护状态与文件类型，读到下一可见项才返回上一项游标。末页重查前段后再按完整键排序和统计，目录、链接混排仍完整处理。test/list.test.ts:33–125 覆盖改权、增加文件、末页和链接。F7/list-pair 的 25,000 项同页对照仅支持局部收益。未见跨页缓存授权、改用本地化排序或泄露被拒项总数。
- **任务与触控。** plugins/tasks/src/ui/TaskDetail.tsx:139–161,220 只在结束编辑且焦点掉到 body 时接回标题，tasks.css:187–189 保留字段滚动边距。tasks-layout.spec.ts:173–179 仍验证 Escape 关闭并回焦。packages/ui/src/components/SwipeActionRow.tsx:123–168,200–230,280–294 区分尺寸变化、鼠标按下、真实触摸位移和滑动尾击，保留展开时首击收起。workflows/t3-ui-06-modules.spec.ts:39–74 仍要求可见同 ID、标题完整入视口、一次可信未取消点击、详情 ID、返回回焦及五秒前后状态。F8/11-fixture/argv、run.log:15–17 的 1/1 只计 fixture-f8-a 测试凭据副本，不能证明 Windows 原生凭据可用。
- **抽屉。** SlideDrawer.tsx:251–262 让可横滚日历独占本次横滑。ui09-calendar-targets.spec.ts:19–42,53–76,106–134 仍取 44px、九点、距边 2px、可信触控事件、全月和业务结果，108px 分段更细，另等 scrollend。F7/11-touch/run.log:18–29 含五档日历、U05 与 U16。ssh/prototype-workbench.spec.ts:220–247,267–282 两层 Escape 与独立页签仍在，回宽按 ConnectionWorkspace.tsx:214,267 验 split 与原路径。819、820 各自开关和回焦再到 821，t1fj 遗漏已补，F7/11-ssh820 通过。P05 仅凭据副本。
- **中断。** plugins/homecli/src/engine/launch-binding.ts:5–8、sessions.ts:1300–1315、target-workspaces.ts:520–524 共用一次中断，观察 2 秒，保留输入权检查和目标信号，kill 仍单独处理。HomecliModule.tsx:798–805 清旧提示。agents/homecli-terminal-canvas.spec.ts:211–253 经预览放回原会话，仍需同一 PID 在 60 秒前台命令后响应、原终端 running、取消回焦和确认后退出。F8/11-hc 的 A6 可证明本机路径，不能外推远端。hc02 使用模拟机器。
- **Pi。** tests/e2e/shell.spec.ts:1838–1965 用唯一选中空间 ID、父文件和新原生 ID 区分分支，已占用栏旁向右恢复，先激活分支再换空间。仅明确的两种修订过期提示才经 UI 刷新，实际定位只点一次。验原分栏 ID、活动状态、原终端、两条绑定、替换后新 historyId 和拒绝定位、恢复与再分支，独立 requestId 消除重放歧义，普通启动仍验幂等。F7/pi6 为原生 Pi + Core 定向通过。未证明换机或实包 SSH。

## 规范轴

未见新增兼容通道、绕开宿主、修改用户全局 Git 配置或放宽性能数值。按主树 Modern Web Guidance 用本地缓存 1.0.4 离线 search、retrieve 核对键盘聚焦、滑动、抽屉和触控。按 program.md 的 Electron 44.9.1 / Chromium 152 和共享 Web Baseline 区分，新增 scrollend 等待位于 Chromium 测试端，未把它加为产品必需条件。未做视觉一致性签收。

- Windows 范围。agents/hc10-change-graph.spec.ts:14–17 仅给测试仓固定换行，不能证明 autocrlf=true 的行为。homecli-machines.spec.ts:1168–1171 转义 Windows 路径。u01-commit-graph.spec.ts:32–39 保留 End 和 600。knowledge/preview-html.spec.ts:107–116 增等已保存。shell.spec.ts:4052–4059 保留聚焦输入和值。workflows/gateway-availability.spec.ts:27–31、ux-system-settings.spec.ts:251–261 收紧活动层和名称。t3-ui-01-controls.spec.ts:271–298 在各按钮实际存在的状态测 44px 与九点。ui09-focus-token.spec.ts:105–121 对任务标题单独验内缩量随焦点宽度变化，其他值仍逐项比较。
- 性能口径。tests/e2e/perf-note-journey.ts:15,47–57,120–129 实际写入 30 条独立锚点，每条一段含两段补充的正文，未创建独立回复。改核所有锚点、正文与 anchored，perf.spec.ts:839–875 删除失实的回复元数据，没有减少样本，不证明多回复场景。program.md:3 报首实例退出需干预，仍待闭环。plugins/tasks/test/activity-reconciliation.test.ts:42–54,107–135,158–176 仅在停机建样期间替换单个实例的新建写入，独占写并用真实 Store，测量重新 boot，三档各五轮未变。F7/20-f11-r2 仅启用 BENCH，未设 HUHU_F11_ASSERT_ACTIVITY，不能报每轮读取 <25 通过。性能 04 记录最大档首轮 70,010 次读取，不能只报热中位数。
- **可选加强，非已复现缺陷。** shell.spec.ts:1874–1893,1922–1948 可在定位前后按会话 ID 比较两条 running 绑定、终端代次并验新空间零新增。替换样本按 nativeSessionId 精确取唯一行，同时核旧引用失效，避免 entries[0] 受同名或排序影响。SwipeActionRow.tsx:283–294 的 press 在点击或取消清理，鼠标行内按下、行外抬起未生成行内 click 时可能遗留，导致 :149 跳过下次缩放校正。先补该序列的定向用例，复现后仅对已结束的鼠标按压清理，保留触摸尾击拦截。

## 阻碍与接续

只读交付无阻碍。待 Lead 绑定 huge-ready 对应用例、补回 hc02 预览前后检查并按影响复验。组合验收和打包仍归 Lead。真实凭据依赖按主树 validation.md 单列，不把本机条件缺失记作通过。

**本轮未运行项**　依 task01 未跑任何验证、单测、E2E、性能探针、类型检查、lint、截图、安装、构建或打包。未联网、未再派发、未修改业务报告、代码或清单。未合并、提交、推送或清理。

**待 Lead 串行验证命令**　遵守主树资源门槛，按影响选取，同一候选和对应产物，每次一项。环境沿用派发单及原 argv，测试开关仅对当项启用。已有同版有效结果可引用。以下为命令建议，不代表已执行。

~~~powershell
pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g "hc02 文件标题工作树入口" --workers=1 --retries=0
$env:HUHU_E2E_HUGE_VAULT="1"
pnpm e2e tests/e2e/knowledge/huge-vault.spec.ts --workers=1 --retries=0
pnpm exec vitest run packages/vault/test/list.test.ts
pnpm exec vitest run apps/engine/test/knowledge-package.test.ts
pnpm exec vitest run packages/ui/test/swipe-action-row.test.tsx
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts:108 tests/e2e/workflows/ui09-calendar-targets.spec.ts tests/e2e/workflows/h5-navigation.spec.ts:180 tests/e2e/ssh/prototype-workbench.spec.ts:255 --workers=1 --retries=0
pnpm e2e tests/e2e/agents/homecli-terminal-canvas.spec.ts:198 --workers=1 --retries=0
$env:HUHU_PI_HISTORY_E2E=(Get-Command pi.cmd).Source
pnpm e2e tests/e2e/shell.spec.ts -g "在 Windows 原生 Pi" --workers=1 --retries=0
$env:HUHU_NOTE_PERF="1"
$env:HUHU_NOTE_PERF_SAMPLES="20"
pnpm e2e tests/e2e/perf.spec.ts -g "F09 笔记旅程 · many-comments" --workers=1 --retries=0
~~~

原生凭据可用时在隔离库执行 pnpm e2e tests/e2e/workflows/t3-ui-06-modules.spec.ts:16 tests/e2e/ssh/prototype-workbench.spec.ts:75 --workers=1 --retries=0。若使用对应候选的新测试凭据副本，沿用 F8/11-fixture/argv 的 --config 方式，只登记副本结论。

## Lead 验收

Lead 已核实交回范围、提交 2e43e55686c59757e1fbee9674a26071207466ac 和差异检查。定向验证与集中验收由 Lead 在整合时执行，见整体编排 Windows 第四十二轮起的记录及组合 04。
