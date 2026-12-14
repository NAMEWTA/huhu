# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dx`
- task — `task10.md`
- 执行结果 — 三域的控件、菜单和对应夹具已提交。列明仍需核心接口或检测器处理的部位，交 Lead 集成复验。
- 检出 — `/home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment`，自 `760caa60` 建立 `batch/seven-ops-core-controls`。交付 HEAD `25063bc3752b5187f9553eaf8cf6462889c64b97`。

## 交付提交

- `f37c3ff5`、`23b74f7b` 将三域普通选择框、文字按钮和图标按钮迁到核心控件。保留原生表单提交、焦点引用、禁用条件、文件路径与数据标识。带业务缩进、列宽或多字段内容的按钮保留其编排。
- `9d6069f2`、`1b5fd3b8`、`bc3bc420` 将 HomeCLI Space、分栏和终端剪贴板菜单，以及 SSH 主机目录、主机侧栏、文件与工具菜单接到共享浮层。SSH 保留混合勾选、Space 切换后保持菜单、Enter 或点击关闭、外点和 Escape 回焦。HomeCLI 剪贴板仍在用户点击期间发起读取，原会话租约继续控制输入。
- `3ba970e8`、`95007aa5`、`73795e9d` 复用核心紧凑尺寸、危险样式、按钮按下态、骨架和菜单外观。SSH Escape 检查共享浮层；HomeCLI 差异行使用主题色，服务端行为与原 ANSI 数据路径继续沿原入口。
- `1ddacb1e`、`bfed4f99`、`e99f419e` 同步新版菜单角色、浮层以及 SSH 中文吞吐单位，保留原业务结果和取消断言。新增终端菜单键盘回焦断言。
- `89fa7685` 修正 SSH 确认框的必需子节点和模板 Shell 集合的字符串类型。独立提交 `ad73ef77` 条件展开 Safe 账号按钮的 `ref` 与 SSH 确认的 `description`，对应 Lead 精确可选属性日志。
- `25063bc3` 区分 SSH Web 旅程的公开 Host 与连接状态，显式给 HomeCLI 受控测试传入 Web 编译契约所需的空令牌。正式启动入口 `serve.ts` 交 Lead。

## Safe 保存与首次搜索

- 单测控制新建后目录读取时序。修复前，目录答复到达会把焦点从用户刚聚焦的搜索框挪到新账号标题，测试 15/16。修复 `e2300793` 后，仅当焦点仍属于发起操作时的节点或落在页体时才移到标题。测试继续走按名称搜索、打开条目、修改手机号、保存并保持搜索与密码保留请求。
- Lead 在 `3fdac771` 重跑，失败已出现在首次创建后的第 38 行。trace 的保存点击结束于 102226.984 ms，首次 `fill` 开始于 102227.666 ms，随后读回空值。trace 包含测试调用和失败快照，缺少当时活动节点与原生 `input` 事件，未证实曾经写入后再被清空。 [第二轮日志](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/controls-receipts.log:158)
- 源码上编辑器等引擎写入回执后才关闭原生模态。定向单测确认写入挂起期间表单仍处于 `open` 和忙态。当前 Playwright 的 `fill` 通过显式 `inert` 检查后尝试聚焦，再使用键盘插入文本；原生模态施加的背景惰性不体现在显式属性里。独立提交 `dfbf562d` 以编辑器关闭、页面出现保存回执和实际聚焦作为输入前置条件，再检查首次值、后续保存后的值和实际手机号。原 trace 的两个时序可能性由这些断言拆开，桌面实证待 Lead 复跑。Lead 已单独处理同文件后面的剪贴板倒计时数字正则。

## 交核心与检测器

通过生产依赖图和现有 CSS 诊断函数复核本域。以下为当前提交位置。表中的业务布局与行为继续由原域持有。共享能力不足处交核心处理。

| 位置 | 仍需处理的语义 |
| --- | --- |
| `plugins/homecli/src/ui/homecli.css:45` | 保活终端标签的密度契约。共享 TabStrip 缺少对应高度档。 |
| `plugins/homecli/src/ui/homecli.css:113,121` | 对话框业务正文中的说明和影响清单间距。 |
| `plugins/homecli/src/ui/homecli.css:415,419,423,432,435` | 历史行尾入口在悬停、键盘进入和触屏下的显示与命中区。需要共享行尾交互或检测到业务组合。 |
| `plugins/homecli/src/ui/homecli.css:591,671` | Shell 自有图标在深色下反相，设置折叠箭头尊重减少动效。 |
| `plugins/homecli/src/ui/workbench-tools.css:2,8,11,248,850` | 辅栏进入、终端等待状态的有限次数脉冲、披露箭头旋转。需要共享动效入口或识别状态语义。 |
| `plugins/homecli/src/ui/workbench-tools.css:374,475,538,539` | Space 身份色在浅深模式中的适配，以及强制色下保留选中边界。 |
| `plugins/homecli/src/ui/workbench-tools.css:792,793,865` | 目录复制入口的触屏命中区，以及工作树提示关闭后让出下一次 Escape。 |
| `plugins/homecli/src/ui/workbench-tools.css:899–907,911–915,918–920` | Space 视图使用横向滚动、下划线和测量指示条。共享 Segmented 缺少这个导航样式与溢出契约。 |
| `plugins/homecli/src/ui/workbench-tools.css:1033–1037,1147` | 机器连接符号复用主题语义并兼容系统强制色；机器弹窗在窄屏保留目标地址和控件可读宽度。 |
| `plugins/homecli/src/ui/AgentIcon.tsx:15` | 文字候补按已分配图标盒等比缩放。 |
| `plugins/safe/src/ui/safe.css:46,194` | 锁定与解锁内容使用共享入口动效，账号表单网格列允许在窄宽度缩小。 |
| `plugins/ssh/src/ui/ssh.css:50,112,113,180` | 主机信任对话框动作可换行，长认证/导入/转发表单独立滚动，高级字段组保持间距。 |
| `plugins/ssh/src/ui/workbench.css:2,8,117,178,1013` | 连接状态动效、行尾连接入口及监控采样柱的比例更新。 |
| `plugins/ssh/src/ui/workbench.css:227,343,406,829,830` | 侧栏起始对齐、主机筛选控件收缩、路由辅助文本选择器排除 Badge、命令结果全宽对齐。 |
| `plugins/ssh/src/ui/WorkspaceCanvas.tsx:309` | 原生 HTML 拖放手柄携带 SSH 分栏标识并同步键盘可用的独立分栏操作。核心普通 Button 的受限接口缺少实际拖动事件。 |
| `plugins/ssh/src/ui/FileWorkspace.tsx:326` | 新标签页使用真实链接，保留 URL、鼠标中键和浏览器菜单。核心图标控件缺少链接变体。 |

## 已验证

- 按全机资源锁串行运行定向文件。HomeCLI `workbench-motion.test.tsx` 49/49，Safe `personal-workspace.test.tsx` 16/16。
- SSH `workbench-motion.test.tsx` 13/13，`floating-menu.test.tsx` 8/8，`files-panel.test.tsx` 5/5，`ssh-panels.test.tsx` 8/8。合计 99 项通过。部分夹具控制台保留 React `act` 与 JSDOM `<search>` 提示。
- 69 个改动 TS/TSX 文件通过语法解析，`git diff 760caa60...HEAD --check` 通过。以生产依赖图读取的原 CSS 诊断函数复核三域，剩余 60 条 CSS 诊断见上表。全仓门禁待 Lead。

## 待 Lead 验证

- 在包含 `dfbf562d` 和 Lead 倒计时正则修复的制品上重跑 `tests/e2e/workflows/ops-ux11.spec.ts` 的桌面保险箱与四主题普通终端旅程，再跑独立 Web 窄屏 SSH 旅程。Lead 在基线 `760caa60` 已跑通 `tests/e2e/ssh/lifecycle.spec.ts` 的 mo10 窄窗、回焦与终端保留 1/1。
- SSH 定向实跑 `tests/e2e/ssh/host-records.spec.ts` 的 A01 目录、复制主机、删除前引用，`prototype-workbench.spec.ts` 的分栏和 P05 回焦，以及 `independent-runtime.spec.ts` 的 Exec 原入口。HomeCLI 复验 `tests/e2e/agents/homecli-terminal-canvas.spec.ts` 的 A6 中断与终止和 `homecli-machines.spec.ts` 的远程会话恢复；独立终端窗口与四主题持久输出按 UI06 验收。
- 本票未运行 Electron 或独立浏览器 E2E、构建、包检查、截图、全仓 lint 和类型检查。完整 UI08 审计、核心接口缺口与机制裁决交 Lead。
