# 离线原型与验证记录

[打开总览](prototype/index.html) · [建议顺序](README.md) · [组合验收](spec.md) · [任务依赖](plan.md)

## P2 候选

2026-12-29 · 待用户评审。打开[总览](prototype/index.html)，点「打开 Agent 看板」，沿[建议顺序](README.md#建议走查顺序)处理订单任务 #27。P2 只共享当前文档内的模拟状态。无真实终端、模型、系统剪贴板、目录读写或远程请求。

| 离线入口 | 本目录 `prototype/` SHA-256 |
| --- | --- |
| [总览](prototype/index.html) | `3d85e5cdabba9f0a0b2a39c7abdb0bb2018b85ebd8fffeae2cfaf274f455da57` |
| [C1 · HomeCLI](../2026-12-27-homecli-unified-ai-herdr-substrate/prototype/index.html) | `9877d87053f2c138c029d8ff64d3d2270faf7dddc69616d05be5e1d5c1c57ca8` |
| [C2 · AI 网关](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/prototype/index.html) | `6b7d8329736e41e174ab4f2fec79a62c930ede02ed79f0b19aa12328d7069cf3` |
| [C3 · 长期记忆](../2026-12-27-standalone-long-term-memory-plugin/prototype/index.html) | `5b73cf1de6ed535a3be0126e2e5d109a65a31427fb0a73f045530d071d24f5eb` |
| [C4 · 任务](../2026-12-27-tasks-omni-inbox-issue-console-refactor/prototype/index.html) | `4d53e4ec527481b62aff86ed3766c266230c5cc00b1bdac8f5adec4039c237ac` |

五个入口共同引用 [shell.js](prototype/shell.js)、[ui.css](prototype/ui.css)、[workbench.js](prototype/workbench.js)、[workbench.css](prototype/workbench.css) 与五份 `view.js`。单个摘要不含目录外依赖，必须同时核对五项。C0 和 C5 仍用原独立页。C5 引用的 `shell.js` 与 `ui.css` 内容不变，旧 P1 总目录摘要仅适用于原快照。

### 视觉与交互依据

- 对照[现有工作台截图](../../../../../docs/screenshots/gateway.png)、[设计规范](../../notes/context/design-system.md)和 P1 的四套主题变量。保留工作台标签栏、窄图标栏、命名按钮、列表行与底部状态。C1 检视区用 310 像素，主区放不下图和检视时分步显示。窄屏改纵向关系，触控保留 44 像素操作目标。示例工具图标用文字标记，未加载外部资源。
- [总览导航](prototype/view.js)的 `overview` 只用于走查。`workbench.js` 中的 `order`、`navigate` 和 `renderWorkbench` 维持同一问题、派发、版本和业务阶段。不同浏览器标签页彼此独立。C1、C2、C3、C4 各自的 `prototype-review.md` 记录操作入口、源码和缺口。
- 采用 [dev-ui-motion 的 copy-roll](../../../../skills/dev-ui-motion/assets/components/buttons/copy-roll/guide.md) 实用节奏。检查过成功、直接交互接管回放和减弱动效。`copyPreview` 固定宽度，只有页内复制区更新后才显示成功。离开页面放弃过时反馈。保留 180 ms 的轻微上移，不移植演示回放、自动循环或系统剪贴板写入。
- `workbench.css` 中 `inspect-in` 随选择进入，`rise` 用于短反馈，工作灯只提示两次。使用 Modern Web Guidance 的 motion、responsive-design、form-factor-adaptation，尊重系统及原型减弱动效设置。按钮提供文字与焦点，图形之外保留列表操作。

### 实际检查和范围

使用 Windows 检出 `bc18ff470` 上的原型工作区差异，从本地 HTML 在无头 Chromium 运行。脚本、截图和临时浏览器资料在 D 盘。测试证据保留在下方临时目录。

- 首轮 `smoke.cjs` 检查五个页面后发现 HomeCLI 左树没有接入、窄屏图节点被截断，已接回工作区树并改成纵向布局。动效示例首次用 Tab 没有接管回放，改为在回放中直接点击按钮，确认回放中止。
- 首轮组合 `journey.cjs` 中，普通会话、任务操作与布局检查通过。网关撤权后可见查询被拒绝，但 DOM 仍含之前已关闭对话框中的清单，导致文本块数量断言失败。关闭时清理对话框内容，同时修正窄屏目录按钮挤压标题和清单列不齐。
- `recheck.cjs` 走通两轮追问、撤销与再次结案、8 秒到期后补提和去重。应用未开启 MCP 时同一获权主体仍可查询，暂停授权及引擎离线均得到明确拒绝。脚本以 `node <脚本路径>` 执行。1440 × 900、1100 × 750、820 × 750、390 × 844 和 320 × 724 下检查所有一级分区，主容器未见意外横向溢出。390 像素另测深色、Notion 触摸密度、返回焦点和减弱动效。`review-01.png` 至 `review-04.png`、`review-06.png` 为桌面关键状态，`narrow-*.png` 为窄屏对应画面。
- `recheck.cjs` 唯一未通过的断言沿用原始制表符比对已转为表格的自定义模式清单。检查 `first-home.png` 后改为逐格读取地址、派发文件及状态，原始清单仍按完整 TSV 单独比对。`confirm.cjs` 定向重跑 HomeCLI 和键盘场景通过，包括两条派生、方向键与 Esc、Chromium 模拟中文输入法组合、切换任务保留草稿、提交、清空关闭的对话框和重置。
- 浏览器复验后只删除 C1 脚本空行上的一个空格，通过 `git diff --check` 并重算候选和快照摘要。另一项单测正在运行，未并行补跑重复的整组浏览器检查。

- 浏览器检查只覆盖这批样本。未验证所有主题与辅助技术组合、真实跨机协作或所有故障恢复路径。未运行产品单测、产品 E2E、构建、安装包或设备验收。

### 快照和复核

本机临时目录 `temp/skills-hub/dev/2026-12-27-huhu-next-architecture-program/` 下，`prototype-candidate-02/` 保存按同级目录组织的候选，`prototype-candidate-02.zip` 是同内容的便携副本。含两个独立入口在内共 17 个文件，已核对七个目录的工作区与快照指纹、压缩包完整性和 HTML 引用。解压到同一目录后打开 `2026-12-27-huhu-next-architecture-program/prototype/index.html`。`plan-check-p2/` 保存检查脚本与截图。使用 `node .agents/skills/dev-prototype/scripts/fingerprint.mjs <目录>/prototype --expect <上述摘要>` 分别核对。恢复时保留各同级目录名。P2 未获用户确认，未实施产品。

## 历史候选 P1

以下是 12 月 27 日的历史记录，其中的文件链接指向当前版本。查原内容请用 P1 快照。

2026-12-27 在 Windows 当前工作区走查。七个目录为同一批候选，均待用户确认。点击示例内的批准、发布、撤销或完成只改变该页样本。所有跨页跳转重新初始化，页面不访问真实资料库、设备或远程服务。

| 入口 | 候选 | 资源目录 SHA-256 | 定位 |
| --- | --- | --- | --- |
| C0 [实机反馈](../2026-12-25-issue-2026-12-23-fixes/prototype/index.html) | v5 | `1200920c59aabe87742d4a8f98d34fa7f657880435ddabc0fd928277fd0d33b5` | [场景与范围](../2026-12-25-issue-2026-12-23-fixes/prototype-review.md) |
| C1 [HomeCLI](../2026-12-27-homecli-unified-ai-herdr-substrate/prototype/index.html) | P1 | `bf37c9462091e5d1855a43b16c18813a3a183c32539d4c1874ed47bbfa53673d` | [场景与范围](../2026-12-27-homecli-unified-ai-herdr-substrate/prototype-review.md) |
| C2 [AI 网关](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/prototype/index.html) | P1 | `d03817201a1a03b4ed825e97ec103bcab5481afebbaf3f452c943fec03a56133` | [场景与范围](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/prototype-review.md) |
| C3 [长期记忆](../2026-12-27-standalone-long-term-memory-plugin/prototype/index.html) | P1 | `f0baa0f37206d200285f4a77809e76d35e42118ed28c2f7ee4d53c9f3dbc3817` | [场景与范围](../2026-12-27-standalone-long-term-memory-plugin/prototype-review.md) |
| C4 [任务](../2026-12-27-tasks-omni-inbox-issue-console-refactor/prototype/index.html) | P1 | `393046c68c0773275876563f9abddd733862a90515f66936bd80ac46b111f69a` | [场景与范围](../2026-12-27-tasks-omni-inbox-issue-console-refactor/prototype-review.md) |
| C5 [远程访问](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/prototype/index.html) | P1 | `175404cb399f14a4da1cc11b2efc4f2c25067b62e92a8e06b8e9d10db068ba80` | [场景与范围](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/prototype-review.md) |
| 总览 [总编排](prototype/index.html) | P1 | `781c438d824d50f73a33a3b5e9287aeb0b60d7586f97cea19fa55ce7a0d71742` | 见下方 |

## 本地复核

- 工作区基于 `1b0c84e2c`，只打开本批 HTML。无头 Chromium 以 1366 × 850 运行 7 组桌面走查，390 × 844 运行 7 组窄屏走查。末轮通过 14 组，失败 0，跳过 0，无页面异常和 HTTP(S) 请求。已退出浏览器。
- 首轮 13 组中 11 组通过。总览测试重复定位收起后隐藏的按钮，改为分别点击收起、展开。C0 导入对话框无法响应 Esc，改为原生 `dialog` 后验证焦点返回，复验 13 组通过。随后补窄屏账单与设置、宽窄导航回焦和设备移除验证。检查截图后修正标题拥挤、抽屉入口和切换主题时按钮颜色短暂不清晰。
- [总览脚本](prototype/view.js)验证六个链接数量、工作台和跨端筛选、收放和切换明暗。[公共脚本](prototype/shell.js)与[样式](prototype/ui.css)用于总览和 C1 至 C5，走查覆盖主导航、深色窄屏和切换到 Notion 触控密度。未逐一组合全部主题、密度和辅助技术。C0 独立样式保留对照场景。
- 按 Modern Web Guidance 核对原生对话框、焦点、响应式布局和减少动态效果。参考项目 `dev-ui-motion` 折叠示例，单独开合一次后 `aria-expanded` 返回 false。这里只验证文档原型。未执行产品单测、产品 E2E、构建、Android 测试或设备实测。其他平台按约放行，未实跑。
- 实际命令为在仓库根执行 `node temp/skills-hub/dev/2026-12-27-huhu-next-architecture-program/plan-check/check.cjs`。脚本及演示截图是本机临时证据，使用现有 Playwright 无头浏览器。场景和结果分别记录在上表链接中，不依赖脚本也可人工走查。

## 固定与恢复

本机快照保存在 `temp/skills-hub/dev/2026-12-27-huhu-next-architecture-program/prototype-candidate-01/`。快照按七个同级目录保存，已逐个核对摘要。恢复时在独立目录保持这些相对路径，打开总览。手工复核使用 `node .agents/skills/dev-prototype/scripts/fingerprint.mjs <成员目录>/prototype --expect <上表摘要>`。以后如替换共用脚本或样式，重新核对所有受影响的页面。工作区原件、验证脚本与快照均未提交或推送。

仅用户明确认可的版本和场景可标记确认。后续在对应成员记录日期、具体反馈来源、范围及资源版本，保留旧确认依据。未确认的体验不进入对应产品界面实施。
