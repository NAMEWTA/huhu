# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2s9
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2s9/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2s9/report05.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-workbench-ui-ux/evidences/02-shell.md（Lead 维护）
- 执行结果 — done

## 成果与运行指针

在 /home/wta/projects/huhu 独立只读审查。wta-ubuntu 默认 Core，HC_TERMINAL_ID=t2s9。用 git log、git show、git grep -n、git show <提交>:<路径> | nl -ba 核对 alignment/ui 的 c0a57c74f6df9d0e6725184eaa427a0740717b3a..d70c7535599efd233a990d7d2e7754c5f5ff3e26，恰含下列三笔。依据 U02、U09、J10、J15、J17–20、组合计划及 report03，按 dev-review 分轴。已在 /tmp 用 modern-web-guidance search 'dialog keyboard focus drawer'、retrieve navigation-drawer,dialog,menu 核对交互。以下为静态反例，未实跑，观察随回执交回。

### 3aea5f3a6 · U02 外壳

- **规格轴，中，跨断点可吞掉已确认的抽屉导航。** packages/workbench/src/shell/AppShell.tsx:328–334、475–490、500–509、513–533 把打开动作延迟到 onClosed。820px、正常动效下选另一模块或导览，退场未完成就扩到 821px。抽屉 key 改变，packages/ui/src/components/SlideDrawer.tsx:198–216、230–241 卸载时取消 finish，外壳同时清空回调，原动作没有执行。建议区分取消与已选定的导航，跨断点时释放模态后只执行一次，继续走离场检查。tests/e2e/workflows/u02-shell.spec.ts:107–130 在变宽前已 Esc 关闭，未测该序列。
- **规格轴，低，窄屏页签可见性与展开状态不一致。** AppShell.tsx:194、580、623–629 和 shell.css:867–886。561px 聚焦页签后缩到 560px，:focus-within 保留可见页签，按钮仍报已收起。反向将焦点放在展开按钮再放宽，按钮 display:none，未见向活动页签移交焦点。建议联测键盘跨越 560，并统一实际可见状态与 aria-expanded。
- **规范轴**。SlideDrawer.tsx:48–54 和 shell.css:843 同取 ≤820。QuickCapture.tsx:31–56、110–125 按插件、能力、只读状态筛动作并防重复提交，workbench-app/src/workbench.tsx:430–446 按连接代次重挂。未发现直接越权。固定版本未找到 notes.new 的命令注册，依 U03/U04 交接约定列为接入待验。

### a6b635a64 · U01 图谱与浮层修正

- **规格轴**。report03 四个原反例均有对应修正。packages/ui/src/components/CommitGraph.tsx:165–170、208–219、335–337、355 扩页并等结果归焦，显式选择文件锁定提交。AnchoredPopover.tsx:224–234 检查已打开的后代层。git-history/read.ts:145–147 区分拒读。未发现原反例仍可直接成立。
- **规范轴及剩余风险**。保留加载器身份、中止与逐侧授权。跨页会直接请求 1000 行。若列表重载失败，CommitGraph.tsx:208–221、308–318、342–347 的 result 已存在但没有 data，展开态仍打开且详情不挂载，归焦标志却被清空。建议用第 100 行跳父后让历史请求失败，再重试，检查焦点、错误可读性及窄栏返回。commit-graph-selection.test.tsx:129–162 只测扩页成功。此为待验风险，未断言实际焦点落点。

### d70c75355 · U09 终端和历史

以下位置相对 plugins/homecli/src。

- **规范轴，高，本机历史未把列表修订绑定到实际读取。** ui/history/catalog.ts:92–117、236–250，HistoryDetail.tsx:24–34。详情先查列表再读文件，搜索对话直接读。engine/index.ts:890–901、995–1001 只对外部工具或启动强制比较修订，桌面 readSelectedHistory 没传 expectedRevision。engine/history/scanner.ts:223–237、244–267 的物理身份不含内容修订。在查到 R1 后原地追加同 ID、同 cwd 的 R2 消息，再让桌面读取继续，旧标题或时间下可出现新正文。建议宿主在提供 historyRevision 时对打开前后都校验，失配撤掉结果，补两次调用之间改写的反例。根与物理身份仍会核对，未发现跨授权根读取或启动绕过。
- **规格轴，中，整机视图在其他项目工作树核对失败后仍可错归目录。** ui/history/catalog.ts:57–78、167–195、215–223。当前 A，另有 B 根 /b，B 的嵌套工作树 /b/linked。让 B 的 worktree.list 失败、主根历史成功。catch 仅加提示，rootsFor 仍加入 B 主根，/b/linked/src 会被标成 B 主根记录，丢失 checkoutRoot。engine/index.ts:642–661 主根查询允许子目录。对本机 Pi 分支，ui/history/HistoryPanel.tsx:284会显示主根，HomecliModule.tsx:709–725 据此构造启动目标，engine/index.ts:916–917 对 Pi 分支直接以该根为 cwd。建议无法确定最具体归属时隔离该项目，不把未知当无工作树，补主根成功而子树枚举失败用例。
- **规格轴，中，远端拖到边缘仍只会新开标签。** ui/history/HistoryPanel.tsx:154–175、234–236、286–290 允许拖动，远端 plan 仅有 tab，识别出的方向被丢弃。ui/TargetHistory.tsx:17–31 与 engine/target-workspaces.ts:315–333 最终固定 tab。可用已连接远端的可恢复记录拖到已有终端左缘检查确认框。宿主只支持标签时应在拖放前说明限制，避免承诺方向或转本机执行。
- **规范轴其余结论**。ui/HomecliModule.tsx:428–435、2645–2665 和 WorkbenchChanges.tsx:41–55 将库、连接、Core、机器、Space 修订、检出及仓库纳入选择隔离，离线远端不回落本机。ui/history/catalog.ts:202–210、224–232 对远端来源及分页拒权有检查。tests/e2e/agents/u09-homecli.spec.ts:14–73、80–126 覆盖本机 53 条、取消和 Web 嵌套分屏，不能替代真实双机同路径、撤权及远端启动核验。

## 阻碍与接续

无审查阻碍。建议优先复核本机历史修订和工作树归属。仅交回执，未改检出、源码、P7 或业务验收。

### 未运行的验证

Lead 独占名额。本轮未跑测试、构建、安装、项目检查、服务器或截图。建议 Lead 在对应整合版本按资源限制逐项串行执行。

- pnpm exec vitest run <文件>，每次一个。packages/workbench/test/app-shell-motion.test.tsx、packages/workbench-app/test/workbench-plugin-filter.test.tsx、packages/ui/test/commit-graph-selection.test.tsx、packages/ui/test/commit-graph.test.ts、packages/ui/test/anchored-popover.test.tsx、plugins/homecli/test/history-catalog.test.ts、plugins/homecli/test/workspace-canvas.test.tsx、plugins/homecli/test/workbench-motion.test.tsx。
- pnpm e2e tests/e2e/workflows/u02-shell.spec.ts -g 'U02'
- pnpm e2e tests/e2e/agents/u01-commit-graph.spec.ts -g 'U01'
- pnpm e2e tests/e2e/agents/hc10-change-graph.spec.ts -g 'hc10 工作区图谱'
- pnpm e2e tests/e2e/agents/u09-homecli.spec.ts -g 'U09'

## Lead 验收


独立复核交回，已分别写入 [U02](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/02-shell.md)、[U01](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/01-controls.md) 和 [U09](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md)，待修复与复验。
