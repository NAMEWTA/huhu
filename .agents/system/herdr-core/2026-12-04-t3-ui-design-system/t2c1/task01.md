# task01.md Issue #22 设计系统：全面梳理、spec 与确认原型

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/manifest.tsv
- terminal_address — t2c1
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2c1；Lead 为 `t2br`
- 当前任务 — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c1/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c1/report01.md
- 业务 Change — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system（本任务的全部业务产物写在这里）
- Lead 回告方式 — 回执发布后在终端最后输出一行 `DONE t2c1 task01`，然后等待
- 工作目录 — /home/wta/projects/huhu（主检出 `main`，基线 `ee8eb4b6`）；不开 worktree、不切分支、不提交（Lead 审核后统一提交）
- 接续依据 — 无

## 目标

用户原话：读取 Issue #22，创建新的 Change，把这个设计系统 Issue 全面梳理，生成 spec 和**完整的原型**，让用户能够**直观地确认整体设计改动是否符合要求和想法**。你负责文件与原型的实现，Lead 做最终审核，之后交用户确认。

Issue 已拉取：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/source/issue-22.md`（正文）与 `issue-22.json`（原始 JSON，无评论）。Issue 中图片均为上游公开链接，需要时下载到 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/source/images/` 并在 `source/README.md` 记录出处 URL（网络失败就记录缺口，不阻塞）。

本任务是**确认阶段**：只写 Change 文档与原型，不改产品代码（`packages/`、`plugins/`、`apps/`、`tests/` 一律不动）。plan/tasks 待用户确认原型后由 Lead 另行安排，本次不写。

## 必读与必用技能（按顺序加载，按其方法执行）

1. 项目规则 `/home/wta/projects/huhu/AGENTS.md`、工作方式 `/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`、开发资料导航 `/home/wta/projects/huhu/.agents/dev/AGENTS.md`、`/home/wta/projects/huhu/.agents/dev/changes/AGENTS.md`。
2. `dev-intake` — 把 Issue 整理成 `brief.md`（来源、事实、目标、范围、已有决定、缺口）。
3. `dev-ui-design` — 从现有页面、CSS、token、组件提取 huhu 当前设计事实，做差距审计。注意该技能目录下有用户尚未提交的新资料（`references/visual-refinement.md`、`assets/visual-refinement/` 等），**只读不改**，需要时按其方法使用。
4. `dev-spec` — 写 `spec.md`。
5. `dev-prototype` — 按 `references/change-prototype.md`（确认原型方法）与 `references/design-evidence.md` 做原型与 `prototype-review.md`。
6. `zh-modern-web-guidance` — 写任何 HTML/CSS/JS 之前先执行 search 与 retrieve（容器查询、对话框/popover、焦点、prefers-reduced-motion、表格、深色模式等相关条目），Electron 能力按桌面端捆绑的 Chromium 核对，Web 端按 Baseline Widely available。
7. 既有设计资料：`/home/wta/projects/huhu/.agents/dev/notes/context/design-system.md`、`/home/wta/projects/huhu/.agents/dev/notes/errors/css-layering-and-refactor-pitfalls.md`；上一轮已确认原型与动效设计（风格与结构可参考）：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/`（`design.md`、`prototype/`、`prototype-review.md`）与 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`。

参考源码（复用优先，只读）：
- T3 Code 固定提交 `5c9b36d97d1b41777f054ab7707557b455fa5771` — `/home/wta/projects/huhu/temp/sources/t3code-pin-5c9b36d`（Lead 正在下载解包，文件 `.source-commit` 存在即就绪；若仍为空，先用 `/home/wta/projects/huhu/temp/sources/t3code-latest`（`9c5dea3b`，2026-11-30）阅读，并在文档中把引用统一写成 Issue 给出的 `5c9b36d` 固定 URL，凡是只在 latest 核对过的数值注明“仅在 9c5dea3 核对”）。
- huhu 当前代码以 `main` `ee8eb4b6` 为准。Issue 的调查基线是 `9b054b1`；凡 Issue 引用的 huhu 数值（tokens、btn.css、data.css、DataTable、automations.css、shell.css、主题、motion.tsx、BrandMark、AppShell 等）逐项在 `ee8eb4b6` 重新核对，变化的列入差异。

## 产物（全部在 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/）

1. `brief.md` — dev-intake 简报。
2. `research.md` — **全面梳理**（这是用户最看重的部分之一）：
   - 按 Issue 六节逐条拆解：每一条要求 → T3 上游证据（固定提交 URL + 文件:行）→ huhu 当前实现（文件:行、源码值，必要时写 computed 预期）→ 目标值或设计决定 → 归属层（`packages/ui` / `packages/workbench` / `plugins/<id>`）→ 例外与理由。
   - 间距/字阶/圆角/表面/状态色的**组件角色映射表**（行内图文、行内容起点、组距、页边距、表格单元格、工具栏……），标出哪些已有 token 可直接用、哪些需要新增共享值（须有真实调用方）。
   - **图标图谱登记**：在仓库中真实检索全部内置模块入口与重复动作（插件注册、功能栏、设置导航、工具条、行操作、FileIcon、AgentIcon），逐个登记“现有图、上游类似动作、采用图、尺寸、中文可访问名称、状态、所在位置、替代/保留理由”。不要只抄 Issue 的起点表。
   - 现有局部硬编码值清单（Issue 第 5 节点名的 automations.css、shell.css 等，以及你检出的同类）逐处给出“共享 / 保留例外”的建议，不做全仓批量替换。
   - 四套主题（claude/apple/notion/vercel，明暗）在圆角、阴影、字族上的差异与“共享结构 + 主题决定具体值”的落点。
   - 页面接入矩阵（Issue 第 5 节“页面接入顺序”）与风险。
3. `design.md` — 设计方案：分层落点、组件 API/变体（按钮尺寸档、图标槽、设置组/行、表格密度、嵌套圆角推导规则、组合接缝、菜单/命令面板/Tooltip、开关/分段/标签、空态、对话框）、动效时序（沿用 MotionProvider 120/180/144/200/220ms，对照 T3 值）、虎虎动物动效（−5° 侧头 180ms 一次、减少动态静态、隐藏不播、包在现有 `<img>` 外层），每节就近引用原型对应文件与选择器/函数。
4. `decisions.md` — 已有决定（Issue 已定的、根 AGENTS.md 的“未发布不兼容”等）与**需要用户拍板的开放问题**（逐条给推荐与理由，不替用户决定）。
5. `spec.md` — 可认领实施与验收的行为规格：范围/非范围、各组件与页面的可观察行为、状态矩阵、触摸 44×44、无障碍名称、减少动态、四主题、宽度矩阵（现有 10 个桌面宽度 + 320/390/819/820/1280/1440）、DataTable 199/200/201 虚拟化阈值、性能预算（P95 ≤100ms 等，标为后续测量）、视觉基线命令 `pnpm visual:baseline t3-ui` / `visual:compare t3-ui`、Issue 全部“可观察的完成条件”逐条映射为验收条目（编号）。被替换的样式/代码同批删除。
6. `reuse.md` — 复用台账：每项复刻来源的固定提交 URL、huhu 现有可复用实现、采用方式。
7. `prototype/` — **完整可交互的确认原型**（见下节）。
8. `prototype-review.md` — 按 dev-prototype 模板：入口、打开方式、版本指纹（`node /home/wta/projects/huhu/.agents/skills/dev-prototype/scripts/fingerprint.mjs /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype`，输出不要写进 prototype 目录）、需求覆盖表（每条需求 → 原型场景/控件/CSS/JS 定位）、walkthrough、模拟边界、你实际做过的检查、**待用户确认**的事项。确认结论留空，绝不写“用户已确认”。
9. `source/README.md` — 来源说明（Issue URL、拉取时间、两个固定提交、图片出处）。

## 原型要求（用户要“直观确认整体设计改动”）

- 入口 `prototype/index.html`，`file://` 直接双击可用；全部 CSS/JS/SVG/字体本地化，不依赖 CDN 或开发服务器。
- **使用 huhu 真实设计来源**：从 `packages/ui/src/styles/tokens.css`、`themes.generated.css`、相关 `components/*.css` 复制所需片段到原型（注明来源文件），品牌图用 `assets/brand/huhu-mark.svg` 等真实资产，图标用 Lucide 原始 SVG（从仓库 `node_modules` 中的 lucide 包取，注明版本）。保持 huhu 的布局、导航（56px 功能栏、侧栏、标签栏、原生窗控位置）、密度与中文文案，不要换成 T3 的外观或品牌。
- 演示区与业务界面分开：一条顶部/侧边“演示控制条”提供：主题（4 套 × 明暗）、密度（默认/紧凑/触摸）、字号（用户可选上下限）、减少动态开关、视口预设（320/390/819/820/1280/1440）、**“当前 huhu / 目标设计”对照切换**（或并排），以及**测量标注开关**（叠加显示图标与文字、标题与说明、表格单元格、双表、设置组五种距离及数值）、重置。
- 必须覆盖的场景（每个都能实际操作，状态真实变化）：
  1. 工作台外壳 + 首页/欢迎：顶栏、功能栏、命令面板（搜索、方向键、Enter、Esc 回焦点、快捷键列对齐）、模块切换；**虎虎欢迎态侧头动效**：正常、静态（减少动态）、首/中/末帧并排，进入欢迎视图只播一次、重渲染/悬停不重播，可“重新进入欢迎视图”复播。
  2. homecli 工具区：Space/会话列表行（固定图标槽、弹性标题、尾部元信息、hover/focus 出现行操作、触摸可直接发现、长中文标题截断可读全名）、标签（关闭占原槽位、关闭后焦点回到可继续的标签）、PanelBottom/PanelRight 面板开关（打开态持续底色）、Maximize2/Minimize2 专注模式、路径 Copy→Check（约 1000ms 复原）与失败可重试、ChevronDown 展开旋转、Pin/PinOff。
  3. SSH 工具条（主机、SFTP 入口）与同排按钮/输入/下拉/搜索上下边齐。
  4. 设置：设置侧栏（Palette/Keyboard/Settings2 等图名成对）、设置组 12px 外框 + 直角行、行容器 ≥32rem 才左右两列（容器查询，拖窄面板可演示上下排列）、开关（轨道 200ms/拇指 150ms/按住伸展）、Segmented、保存失败恢复原值并说明原因。
  5. 自动化运行记录 + 账本流水**双表**：表头 40px、单元格 8px、数字右齐等宽、操作列预留、最后一行无重复底线、两表外边界 24px；空/加载/失败/筛选无结果/正常 各状态；行数可切 199/200/201 演示虚拟化阈值（可用简化模拟，注明）。
  6. Notes 文档表格阅读区（14px、7.2/12px、表头 600、首末列贴齐段落边线）。
  7. 组件样板页：按钮全尺寸（普通 36/32、紧凑 28、微型 20）× 普通/hover/focus-visible/pressed(0.97，弹出触发器不缩)/selected/disabled/loading/成功/失败；组合按钮共享接缝；嵌套圆角（外 8 内 7 等）放大查看；菜单行、Tooltip、对话框（200ms，0.98↔1）、抽屉、空态（紧凑/整页）、卡片。
  8. **图标图谱页**：research.md 登记的全部真实入口与动作，按模块/动作分组，显示图形、尺寸（16/14/12、功能栏 18）、可见按钮盒与 44×44 命中层可视化、中文名称、状态、保留/替换理由。
  9. 手机 H5 视口（320/390）下上述关键页面的排列与触摸目标。
- 交互行为写成小型状态模块（纯函数/reducer + render），无框架亦可；模拟数据明确标注、有真实长度（长中文标题、混排路径、金额、时间）；不连接任何真实服务。
- 页面内不要混入调试说明；每个场景旁可有简短“看这里”提示（可折叠），对应 spec 条目编号。
- 自检：可以用仓库已安装的 Playwright 自带 Chromium 写一个**临时**无头脚本（放 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/`，不提交）打开 `file://` 入口、切换每个场景/主题/视口、收集 console 错误与资源加载失败，必要时截图到同目录自查；运行时用锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock <命令>`，运行前确认 `MemAvailable` ≥ 12 GiB。不跑任何项目测试、构建、E2E、visual 命令。

## 读写范围

- 可读 — 整个仓库、`temp/sources`、上游公开网页。
- 可写 — `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/**`、`/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/**`、本回执。
- 禁止 — 产品代码、`.agents/skills/**`（含用户未提交的 dev-ui-design 改动）、`.agents/dev/context/team/**`、其他 Change/archive、`.agents/system/` 下除本回执外的文件；不提交、不推送、不切分支；不用 `pkill`/`killall` 按名匹配结束进程。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report01.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 文件较多时可分批写，但每份文档须完整，不留“TODO/待补”占位；做不到的写入缺口并说明。
5. 回执先写临时稿 `report01.md.tmp`，核对后 `ln report01.md.tmp report01.md && rm report01.md.tmp` 发布。
6. 发布后在终端输出 `DONE t2c1 task01` 并等待。上下文过高时自行 /compact 后继续。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c1
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c1/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c1/report01.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<产物清单（路径）、原型入口与场景列表、指纹、zh-modern-web-guidance 实际检索的条目、自检脚本与结果（console 错误数、截图目录）、T3 源码实际核对用的提交、未完成项与缺口>

## 需要用户拍板的问题

<从 decisions.md 摘要>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```
