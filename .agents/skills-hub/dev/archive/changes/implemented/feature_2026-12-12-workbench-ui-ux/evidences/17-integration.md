# 17 · 工作台逐页对照

[原票](../tasks/17-integration.md) · [已确认设计](../prototype-review.md) · [参考采集脚本](../source/p7-reference.mjs)

## 2026-12-15 Windows 混合输入设备复核

在 `fa9c20f65` 和本次工作区上，用同一台 Windows 设备、隔离桌面和临时资料库分别采集 Electron。P7 取此 Change 确认的原型。使用 Claude 浅色、普通密度、14px、DPR 1，主视口为 1440 × 900。下表单位为 CSS px，卡片位置从窗口顶部起算。

| 测量项 | P7 | 修改前 | 修改后 |
| --- | ---: | ---: | ---: |
| 功能栏宽 | 37 | 53 | 37 |
| 功能栏按钮边长 | 28 | 44 | 28 |
| 功能栏图标边长 | 15 | 18 | 15 |
| 内容区顶部 | 80 | 160 | 80 |
| 状态栏高 | 28 | 47 | 28 |
| 欢迎卡高 | 46 | 64 | 46 |
| 摘要上沿 | 199.6 | 308 | 199.6 |
| 任务卡上沿 | 311.6 | 420 | 311.6 |
| 专注计时字号 | 42 | 40 | 42 |
| 任务侧栏默认宽 | 220 | 272 | 220 |
| 知识库左栏搜索框前后间隔 | 8 | 12 | 8 |

- 这台设备同时报告 `(pointer: fine)` 和 `(any-pointer: coarse)`，支持 10 个触点。普通界面按主指针设置尺寸。粗主指针或用户选择触摸密度时，功能栏继续使用 53 / 44 / 18。图标按命中框居中。滑动操作保留触屏检测。
- 15 个模块逐一打开，按顺序复核各自 15 个功能栏 SVG 的 x、y、宽和高，225 个外框均在 P7 的 0.5px 容差内。各页内容起点 80，状态栏高 28。另看 1280、1024、820、390、320 五档宽度，文档横向溢出均为 0。390 和 320 是渲染视口，Electron 原生窗口下限仍为 820。
- 任务与笔记的左右卡间距为 12。习惯卡仍需主动添加。在默认看板添加后，卡片排在专注右方，两者上沿均为 647.6。自定义看板只在末行右侧有空间且无交叠时使用该位置。
- 对照页收录 23 个视图、60 张截图，支持并排、原始像素及叠图。已逐项解码并验证透明度切换。原型的模拟数据、窗口工具、已开标签和可选卡片与实机不同。收件箱、插件中心、能力网关等沿用真实功能分区。本轮覆盖首屏与相关交互，未重走全部 276 个入口，也未对每个页面做全图像素相等断言。
- 本机对照页及几何读数位于 `temp/skills-hub/dev/2026-12-12-workbench-ui-ux/pixel-1215/` 的 `compare.html` 和 `geometry.json`。原始截图及测试日志位于 `temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/pixel-1215/`。其中 `before/ref-*.png` 为原型，`before/*.png` 中同名无前缀文件为修改前，`checked/*.png` 为修改后。

**验证范围**　Windows 隔离桌面。四个文件共 27 个单测通过，见 `u0` 至 `u3`。迭代期间 `tasks3`、`core5`、`pages5`、`flow6` 合计 22 个不同 E2E 用例通过，最后一轮间距调整后复跑其中 6 个。最终 `pnpm build`、`@huhu/workbench-app` 类型检查和 `pnpm lint` 均通过。未运行全仓类型检查、全量单测、全量 E2E、打包或其他平台验证。

## 2026-12-14 联合验收

2026-12-14，Windows。设计参考与产品截图已配对，操作与内容差异另行核验。脚本检查 P7 指纹、目录和场景键。每次用独立浏览上下文在本机 Chromium 158.0.8127.18 打开指定入口。设备像素比 1，窗口和移动场景量取内部设备区域。

原件位于 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/17-integration/p7-2026-12-14T09-29-56-809Z/。以场景键命名 PNG，reference.ndjson 记录 SHA256、界面参数和控件矩形。276 张图共 268 种哈希，工作台与习惯卡片、默认主题和 Web 等入口可能共用同一初始画面。保留每个入口，不合并验收。

以下为实际产品复核路径。结果依次为 win-pairs-4 中最后一次同配置采集的目录后缀（省略 win-p7- 和 /product）、原尺寸像素差异占比、唯一同名控件数。坐标、命中区与摘要查 pairs.ndjson。不同业务内容或未走完的操作保留差异，图像配对不代表通过。触屏仿真不计实体设备。

## U02 · 启动

新用户目录，尚未打开资料库。[检查起点](../../../../../../../../tests/e2e/workflows/u02-shell.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [选择资料库](../prototype/index.html#start) | 启动桌面，暂不打开资料库 | 1440 × 900 | claude light · default · 14px | shell · 95.16% · 3 |
| [导览 · 资料库](../prototype/index.html#start-tour) | 工作台导览 | 1440 × 900 | claude light · default · 14px | shell · 91.14% · 3 |
| [导览 · 收件箱](../prototype/index.html#start-tour-inbox) | 工作台导览 → 下一页 | 1440 × 900 | claude light · default · 14px | shell · 90.45% · 3 |
| [导览 · 知识库](../prototype/index.html#start-tour-notes) | 工作台导览 → 第三页 | 1440 × 900 | claude light · default · 14px | shell · 90.47% · 3 |

## U03 · 空资料库

新建空资料库，保留默认卡片。[检查起点](../../../../../../../../tests/e2e/workflows/u03-home.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [首次使用](../prototype/index.html#empty) | 打开空资料库 | 1440 × 900 | claude light · default · 14px | shell · 38.34% · 27 |
| [编辑默认卡片](../prototype/index.html#empty-edit) | 自定义 | 1440 × 900 | claude light · default · 14px | shell · 42.97% · 27 |

## U03 · 工作台

工作台，含可编辑布局与今日任务。[检查起点](../../../../../../../../tests/e2e/workflows/u03-home.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [继续今天的工作](../prototype/index.html#home) | 打开山海工作室 | 1440 × 900 | claude light · default · 14px | shell · 40.62% · 28 |
| [快捷操作 · 加号展开](../prototype/index.html#home-quick) | 工作台右下角 → 快捷操作 | 1440 × 900 | claude light · default · 14px | shell · 42.14% · 28 |
| [切换资料库](../prototype/index.html#home-switch) | 标题栏 → 山海工作室 | 1440 × 900 | claude light · default · 14px | shell · 94.68% · 28 |
| [通知](../prototype/index.html#home-notifications) | 右上角 → 通知 | 1440 × 900 | claude light · default · 14px | shell · 83.43% · 28 |
| [命令面板](../prototype/index.html#home-command) | Ctrl + K | 1440 × 900 | claude light · default · 14px | shell · 85.66% · 22 |
| [快速捕获](../prototype/index.html#home-capture) | Ctrl + Shift + N | 1440 × 900 | claude light · default · 14px | shell · 63.30% · 28 |
| [新建进入知识库](../prototype/index.html#home-new) | 新建 → 知识库 | 1440 × 900 | claude light · default · 14px | shell · 31.90% · 27 |
| [打开功能标签](../prototype/index.html#home-open-tab) | 标签栏 → 打开功能标签 | 1440 × 900 | claude light · default · 14px | shell · 48.47% · 22 |
| [专注模式](../prototype/index.html#home-focus) | 专注模式 | 1440 × 900 | claude light · default · 14px | shell · 47.73% · 9 |
| [主按钮悬停](../prototype/index.html#home-hover) | 将鼠标指向新建 | 1440 × 900 | claude light · default · 14px | shell · 40.62% · 28 |
| [键盘焦点](../prototype/index.html#home-keyboard) | Tab → 自定义 | 1440 × 900 | claude light · default · 14px | shell · 40.62% · 28 |
| [自定义布局](../prototype/index.html#home-edit) | 自定义 | 1440 × 900 | claude light · default · 14px | shell-r2 · 44.60% · 29 |
| [恢复布局备份](../prototype/index.html#home-backup) | 自定义 → 恢复布局备份 | 1440 × 900 | claude light · default · 14px | shell-r2 · 69.16% · 29 |
| [恢复默认布局](../prototype/index.html#home-reset) | 自定义 → 恢复默认布局 | 1440 × 900 | claude light · default · 14px | shell-r2 · 68.53% · 29 |
| [添加卡片](../prototype/index.html#home-catalog) | 自定义 → 添加卡片 | 1440 × 900 | claude light · default · 14px | shell-r2 · 47.35% · 29 |
| [卡片背面与参数](../prototype/index.html#home-params) | 自定义 → 添加卡片 → 专注 → 参数 | 1440 × 900 | claude light · default · 14px | shell-r2 · 48.96% · 29 |
| [输入与焦点](../prototype/index.html#home-input) | 自定义 → 添加卡片 → 搜索“任务” | 1440 × 900 | claude light · default · 14px | shell-r2 · 65.72% · 29 |
| [目录筛选](../prototype/index.html#home-catalog-filter) | 自定义 → 添加卡片 → 搜索“专注” | 1440 × 900 | claude light · default · 14px | shell-r2 · 65.63% · 29 |
| [无匹配卡片](../prototype/index.html#home-catalog-empty) | 自定义 → 添加卡片 → 搜索“未安装的卡片名称” | 1440 × 900 | claude light · default · 14px | shell-r2 · 73.75% · 29 |
| [任务卡设置](../prototype/index.html#home-config) | 自定义 → 设置 我的任务 | 1440 × 900 | claude light · default · 14px | shell-r2 · 69.67% · 29 |
| [隐藏任务卡](../prototype/index.html#home-hidden) | 自定义 → 我的任务 → 隐藏 | 1440 × 900 | claude light · default · 14px | shell-r2 · 47.26% · 27 |
| [恢复隐藏卡片](../prototype/index.html#home-catalog-restore) | 自定义 → 隐藏我的任务 → 添加卡片 → 搜索任务 | 1440 × 900 | claude light · default · 14px | shell-r2 · 75.09% · 27 |
| [离开前处理草稿](../prototype/index.html#home-leave) | 自定义 → 隐藏任务卡 → 切换知识库 | 1440 × 900 | claude light · default · 14px | shell-r2 · 78.10% · 27 |
| [无法读取备份](../prototype/index.html#home-invalid) | 自定义 → 恢复布局备份 → 选择损坏样例 | 1440 × 900 | claude light · default · 14px | shell-r2 · 95.75% · 29 |
| [今天的任务](../prototype/index.html#home-today) | 我的任务 → 今天 | 1440 × 900 | claude light · default · 14px | shell-r2 · 39.89% · 28 |
| [专注计时](../prototype/index.html#home-timer) | 开始专注 | 1440 × 900 | claude light · default · 14px | shell-r2 · 39.07% · 28 |
| [暂停专注](../prototype/index.html#home-pause) | 开始专注 → 暂停 | 1440 × 900 | claude light · default · 14px | shell-r2 · 39.15% · 27 |
| [确认重置](../prototype/index.html#home-reset-timer) | 开始专注 → 暂停 → 重置 | 1440 × 900 | claude light · default · 14px | shell-r2 · 66.27% · 27 |
| [今日习惯](../prototype/index.html#home-habits) | 滚动到习惯卡 | 1440 × 900 | claude light · default · 14px | shell-r2 · 45.93% · 29 |
| [日常工作台](../prototype/index.html#home-return) | 关闭欢迎卡片 | 1440 × 900 | claude light · default · 14px | shell · 42.01% · 26 |

## U04 · 知识库

已授权的笔记、Wiki、记忆与档案。[检查起点](../../../../../../../../tests/e2e/workflows/u04-notes.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [资料与文件树](../prototype/index.html#notes) | 打开知识库 | 1440 × 900 | claude light · default · 14px | knowledge · 32.10% · 30 |
| [编辑笔记](../prototype/index.html#notes-editor) | 旅行书单.md | 1440 × 900 | claude light · default · 14px | knowledge · 79.72% · 37 |
| [阅读模式](../prototype/index.html#notes-read) | 旅行书单.md → 阅读 | 1440 × 900 | claude light · default · 14px | knowledge · 79.70% · 37 |
| [源码模式](../prototype/index.html#notes-source) | 旅行书单.md → 源码 | 1440 × 900 | claude light · default · 14px | knowledge · 79.76% · 37 |
| [文件](../prototype/index.html#notes-all) | 文件 | 1440 × 900 | claude light · default · 14px | knowledge · 32.10% · 31 |
| [星标](../prototype/index.html#notes-favorites) | 星标 | 1440 × 900 | claude light · default · 14px | knowledge · 31.85% · 27 |
| [日记](../prototype/index.html#notes-daily) | 日记 | 1440 × 900 | claude light · default · 14px | knowledge · 32.17% · 27 |
| [标签](../prototype/index.html#notes-tags) | 标签 | 1440 × 900 | claude light · default · 14px | knowledge · 31.91% · 28 |
| [Wiki](../prototype/index.html#notes-wiki) | Wiki | 1440 × 900 | claude light · default · 14px | knowledge · 67.94% · 22 |
| [记忆](../prototype/index.html#notes-memory) | 记忆 | 1440 × 900 | claude light · default · 14px | knowledge · 40.04% · 21 |
| [档案分类](../prototype/index.html#notes-archives) | 档案 | 1440 × 900 | claude light · default · 14px | knowledge · 57.58% · 29 |
| [通讯录](../prototype/index.html#notes-directory) | 档案 → 通讯录 | 1440 × 900 | claude light · default · 14px | knowledge · 56.06% · 30 |
| [档案字段与文件](../prototype/index.html#notes-person) | 档案 → 通讯录 → 张三 | 1440 × 900 | claude light · default · 14px | knowledge · 57.28% · 31 |
| [新建笔记](../prototype/index.html#notes-new) | 新建笔记 | 1440 × 900 | claude light · default · 14px | knowledge · 85.61% · 30 |
| [新建文件夹](../prototype/index.html#notes-new-folder) | 新建文件夹 | 1440 × 900 | claude light · default · 14px | knowledge · 92.80% · 30 |
| [从模板新建](../prototype/index.html#notes-template) | 从模板新建 | 1440 × 900 | claude light · default · 14px | knowledge · 90.69% · 30 |
| [文档菜单](../prototype/index.html#notes-context) | 右键旅行书单.md | 1440 × 900 | claude light · default · 14px | knowledge · 36.30% · 31 |
| [JSON 文本](../prototype/index.html#notes-json) | 参考资料 → 点位.json | 1440 × 900 | claude light · default · 14px | knowledge · 82.94% · 35 |
| [PDF 校样](../prototype/index.html#notes-pdf) | 参考资料 → 路线图校样.pdf | 1440 × 900 | claude light · default · 14px | knowledge · 82.80% · 37 |
| [在 PDF 中查找](../prototype/index.html#notes-pdf-find) | 参考资料 → 路线图校样.pdf → 查找 | 1440 × 900 | claude light · default · 14px | knowledge · 80.46% · 36 |

## U05 · 任务

含任务、已完成项和目标目录的列表。[检查起点](../../../../../../../../tests/e2e/workflows/tasks-ux06.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [接下来](../prototype/index.html#tasks) | 打开任务 | 1440 × 900 | claude light · default · 14px | knowledge-r2 · 60.27% · 25 |
| [筛选分类和任务](../prototype/index.html#tasks-filter) | 筛选分类和任务 | 1440 × 900 | claude light · default · 14px | knowledge-r2 · 90.50% · 25 |
| [新建文件夹](../prototype/index.html#tasks-folder-new) | 新建文件夹 | 1440 × 900 | claude light · default · 14px | knowledge · 93.00% · 25 |
| [新建任务](../prototype/index.html#tasks-create) | 新建任务 | 1440 × 900 | claude light · default · 14px | knowledge · 85.51% · 25 |
| [任务详情](../prototype/index.html#tasks-detail) | 任务详情 | 1440 × 900 | claude light · default · 14px | knowledge-r2 · 65.53% · 25 |
| [已完成](../prototype/index.html#tasks-completed) | 已完成 | 1440 × 900 | claude light · default · 14px | knowledge-r2 · 37.93% · 22 |
| [日历](../prototype/index.html#tasks-calendar) | 日历 | 1440 × 900 | claude light · default · 14px | knowledge-r2 · 55.04% · 24 |
| [选择录入位置](../prototype/index.html#tasks-target) | 选择录入位置 | 1440 × 900 | claude light · default · 14px | knowledge · 64.47% · 25 |
| [完成与撤销](../prototype/index.html#tasks-undo) | 完成与撤销 | 1440 × 900 | claude light · default · 14px | knowledge-r2 · 62.98% · 26 |
| [项目文件夹](../prototype/index.html#tasks-folder) | 山海计划 | 1440 × 900 | claude light · default · 14px | knowledge · 70.35% · 29 |
| [文件夹操作](../prototype/index.html#tasks-folder-menu) | 山海计划 → 文件夹操作 | 1440 × 900 | claude light · default · 14px | knowledge · 72.06% · 26 |
| [任务关系图](../prototype/index.html#tasks-graph) | 山海计划 → 关系图 | 1440 × 900 | claude light · default · 14px | knowledge · 63.01% · 23 |
| [搜索无结果](../prototype/index.html#tasks-empty) | 搜索 → 当前目录没有的任务 | 1440 × 900 | claude light · default · 14px | knowledge · 30.19% · 21 |
| [收起导航](../prototype/index.html#tasks-collapse) | 收起导航 | 1440 × 900 | claude light · default · 14px | knowledge · 55.77% · 24 |

## U06 · 收件箱

待整理、已整理与归档条目，获准写入目标。[检查起点](../../../../../../../../tests/e2e/workflows/inbox-u06.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [待处理](../prototype/index.html#inbox) | 打开收件箱 | 1440 × 900 | claude light · default · 14px | knowledge-r2 · 36.82% · 26 |
| [筛选](../prototype/index.html#inbox-filter) | 筛选 | 1440 × 900 | claude light · default · 14px | knowledge-r2 · 88.14% · 27 |
| [展开完整编辑](../prototype/index.html#inbox-create) | 展开完整编辑 | 1440 × 900 | claude light · default · 14px | knowledge-r2 · 88.76% · 25 |
| [选中条目](../prototype/index.html#inbox-read) | 周五之前确认展架尺寸 | 1440 × 900 | claude light · default · 14px | knowledge-r2 · 61.70% · 29 |
| [编辑收集条目](../prototype/index.html#inbox-edit) | 选择展架记录 → 编辑收集条目 | 1440 × 900 | claude light · default · 14px | knowledge-r2 · 89.54% · 29 |
| [转为任务](../prototype/index.html#inbox-task) | 选择展架记录 → 转为任务 | 1440 × 900 | claude light · default · 14px | knowledge · 82.35% · 29 |
| [转为笔记](../prototype/index.html#inbox-note) | 选择展架记录 → 转为笔记 | 1440 × 900 | claude light · default · 14px | knowledge · 86.49% · 29 |
| [转为档案](../prototype/index.html#inbox-archive) | 选择展架记录 → 转为档案 | 1440 × 900 | claude light · default · 14px | knowledge · 79.02% · 30 |
| [批量操作](../prototype/index.html#inbox-bulk) | 勾选收集记录 | 1440 × 900 | claude light · default · 14px | knowledge · 40.53% · 29 |
| [已整理](../prototype/index.html#inbox-organized) | 已整理 | 1440 × 900 | claude light · default · 14px | knowledge · 41.93% · 21 |
| [已归档](../prototype/index.html#inbox-archived) | 已归档 | 1440 × 900 | claude light · default · 14px | knowledge · 33.90% · 21 |

## U07 · 账本

启用账本，有账本和测试账户。[检查起点](../../../../../../../../tests/e2e/workflows/ledger-ux10.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [收支总览](../prototype/index.html#ledger) | 打开账本 | 1440 × 900 | claude light · default · 14px | domains-r2 · 61.61% · 37 |
| [记一笔](../prototype/index.html#ledger-create) | 记一笔 | 1440 × 900 | claude light · default · 14px | domains-r2 · 75.01% · 37 |
| [新建账本](../prototype/index.html#ledger-new-book) | 新建账本 | 1440 × 900 | claude light · default · 14px | domains-r2 · 90.46% · 29 |
| [调整总览卡片](../prototype/index.html#ledger-arrange) | 调整总览卡片 | 1440 × 900 | claude light · default · 14px | domains-r2 · 78.21% · 37 |
| [财务笔记](../prototype/index.html#ledger-journal) | 财务笔记 | 1440 × 900 | claude light · default · 14px | domains-r2 · 82.15% · 37 |
| [流水](../prototype/index.html#ledger-records) | 流水 | 1440 × 900 | claude light · default · 14px | domains-r2 · 60.73% · 35 |
| [账户](../prototype/index.html#ledger-accounts) | 账户 | 1440 × 900 | claude light · default · 14px | domains-r2 · 37.35% · 33 |
| [预算](../prototype/index.html#ledger-budgets) | 预算 | 1440 × 900 | claude light · default · 14px | domains-r2 · 35.34% · 32 |
| [固定收支与贷款](../prototype/index.html#ledger-recurring) | 固定收支与贷款 | 1440 × 900 | claude light · default · 14px | domains-r2 · 41.91% · 32 |
| [日历](../prototype/index.html#ledger-calendar) | 日历 | 1440 × 900 | claude light · default · 14px | domains-r2 · 58.03% · 33 |
| [报表](../prototype/index.html#ledger-reports) | 报表 | 1440 × 900 | claude light · default · 14px | domains-r2 · 47.03% · 31 |
| [账本设置](../prototype/index.html#ledger-books) | 账本设置 | 1440 × 900 | claude light · default · 14px | domains-r2 · 48.62% · 30 |
| [导入与恢复](../prototype/index.html#ledger-backups) | 导入与恢复 | 1440 × 900 | claude light · default · 14px | domains-r2 · 44.41% · 31 |
| [新增账户](../prototype/index.html#ledger-account-new) | 账户 → 新增账户 | 1440 × 900 | claude light · default · 14px | domains-r2 · 90.00% · 33 |
| [新增字典条目](../prototype/index.html#ledger-dictionary-new) | 账户 → 新增字典条目 | 1440 × 900 | claude light · default · 14px | domains-r2 · 93.22% · 33 |
| [新增预算](../prototype/index.html#ledger-budget-new) | 预算 → 新增预算 | 1440 × 900 | claude light · default · 14px | domains-r2 · 90.83% · 32 |
| [新建固定收支](../prototype/index.html#ledger-recurring-new) | 固定收支 → 新建固定收支 | 1440 × 900 | claude light · default · 14px | domains-r2 · 82.80% · 32 |
| [导入账单](../prototype/index.html#ledger-import) | 流水 → 导入账单 | 1440 × 900 | claude light · default · 14px | domains-r2 · 90.13% · 35 |

## U08 · 邮件

隔离邮箱和本地邮件缓存。[检查起点](../../../../../../../../tests/e2e/workflows/mail-ux10.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [会话列表](../prototype/index.html#mail) | 打开邮件 | 1440 × 900 | claude light · default · 14px | domains-r2 · 74.21% · 29 |
| [联系人时间线](../prototype/index.html#mail-contact) | 选择最后一条会话 | 1440 × 900 | claude light · default · 14px | domains-r2 · 79.87% · 27 |
| [阅读邮件](../prototype/index.html#mail-read) | 林可 → 周五的校对安排 | 1440 × 900 | claude light · default · 14px | domains-r2 · 67.45% · 28 |
| [搜索邮件](../prototype/index.html#mail-search) | 搜索邮件 | 1440 × 900 | claude light · default · 14px | domains-r2 · 90.01% · 29 |
| [写信](../prototype/index.html#mail-compose) | 写信 | 1440 × 900 | claude light · default · 14px | domains-r2 · 71.79% · 29 |
| [添加邮箱](../prototype/index.html#mail-account) | 添加邮箱 | 1440 × 900 | claude light · default · 14px | domains-r2 · 83.47% · 24 |
| [草稿](../prototype/index.html#mail-drafts) | 草稿 | 1440 × 900 | claude light · default · 14px | domains-r2 · 100.00% · 26 |
| [发件箱](../prototype/index.html#mail-outbox) | 发件箱 | 1440 × 900 | claude light · default · 14px | domains-r2 · 100.00% · 26 |
| [邮件设置](../prototype/index.html#mail-settings) | 邮件设置 | 1440 × 900 | claude light · default · 14px | domains-r2 · 87.92% · 29 |
| [离开写信](../prototype/index.html#mail-discard) | 写信 → 输入主题 → Esc | 1440 × 900 | claude light · default · 14px | domains-r2 · 84.54% · 29 |

## U09 · HomeCLI

隔离 Core，两项目、工作树与授权历史。[检查起点](../../../../../../../../tests/e2e/agents/u09-homecli.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [工作空间](../prototype/index.html#homecli) | 打开 HomeCLI | 1440 × 900 | claude light · default · 14px | sessions-r10 · 65.76% · 23 |
| [新建会话](../prototype/index.html#homecli-new) | 新建会话 → 程序、目标、打开位置 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 75.27% · 26 |
| [机器管理](../prototype/index.html#homecli-machines) | 机器与连接状态 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 90.53% · 26 |
| [工作区操作](../prototype/index.html#homecli-space-menu) | 沿海步道 → Space 操作 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 75.55% · 26 |
| [新建工作区](../prototype/index.html#homecli-space-new) | 本机 → 新建 Space | 1440 × 900 | claude light · default · 14px | sessions-r10 · 83.24% · 26 |
| [新建 Git 工作树](../prototype/index.html#homecli-worktree-new) | 沿海步道 → 新建工作树 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 89.90% · 27 |
| [分支工作树](../prototype/index.html#homecli-worktree) | 沿海步道 → feature/map → 历史 | 1440 × 900 | claude light · default · 14px | sessions-r4 · 67.01% · 26 |
| [同路径的另一台机器](../prototype/index.html#homecli-remote) | 工作室 Linux → 预览站 → 历史 | 1440 × 900 | claude light · default · 14px | sessions · 68.94% · 27 |
| [终端与标签](../prototype/index.html#homecli-terminal) | 沿海步道 → 终端 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 57.93% · 25 |
| [左右分屏](../prototype/index.html#homecli-split) | 终端 → 向右分屏 → Shell | 1440 × 900 | claude light · default · 14px | sessions-r10 · 70.19% · 25 |
| [嵌套三窗格](../prototype/index.html#homecli-panes) | 左右分屏 → 右侧向下分屏 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 72.30% · 25 |
| [放大窗格](../prototype/index.html#homecli-zoom) | 分屏 → 放大窗格 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 57.46% · 25 |
| [收起或结束会话](../prototype/index.html#homecli-close) | 分屏 → 关闭标签 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 86.96% · 25 |
| [工作区命令](../prototype/index.html#homecli-commands) | 终端底部 → 命令 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 78.19% · 27 |
| [跨工作区 Agent 树](../prototype/index.html#homecli-agents) | 工作区侧栏 → Agents | 1440 × 900 | claude light · default · 14px | sessions · 79.09% · 26 |
| [预览子任务](../prototype/index.html#homecli-peek) | 整理步道导览 → 核对地图编号 | 1440 × 900 | claude light · default · 14px | sessions · 87.40% · 26 |
| [等待输入的 Agent](../prototype/index.html#homecli-waiting) | Agents → 审阅地图校样 | 1440 × 900 | claude light · default · 14px | sessions · 97.55% · 26 |
| [全部会话](../prototype/index.html#homecli-all) | 全部会话 → 按工作区分组 | 1440 × 900 | claude light · default · 14px | sessions · 69.06% · 24 |
| [需要处理](../prototype/index.html#homecli-pending) | 需要处理 → 等待输入与未读完成 | 1440 × 900 | claude light · default · 14px | sessions · 85.08% · 24 |
| [未归属的会话](../prototype/index.html#homecli-unassigned) | 全部会话 → 未归属 → 归入 | 1440 × 900 | claude light · default · 14px | sessions · 88.05% · 25 |
| [工作目录会话历史](../prototype/index.html#homecli-history) | 沿海步道 → main → 历史 | 1440 × 900 | claude light · default · 14px | sessions-r4 · 68.64% · 26 |
| [项目会话历史](../prototype/index.html#homecli-project) | 历史 → 项目 | 1440 × 900 | claude light · default · 14px | sessions-r4 · 68.79% · 26 |
| [机器会话历史](../prototype/index.html#homecli-machine-history) | 历史 → 整台机器 | 1440 × 900 | claude light · default · 14px | sessions-r4 · 68.73% · 26 |
| [筛选 Agent 和分组](../prototype/index.html#homecli-history-filter) | 历史 → 显示与筛选 | 1440 × 900 | claude light · default · 14px | sessions-r4 · 89.68% · 26 |
| [按对话内容查找](../prototype/index.html#homecli-history-search) | 历史 → 搜索旧码头 | 1440 × 900 | claude light · default · 14px | sessions-r4 · 68.44% · 26 |
| [历史详情与首条指令](../prototype/index.html#homecli-history-detail) | 历史 → 北入口无障碍路线 | 1440 × 900 | claude light · default · 14px | sessions-r4 · 69.68% · 25 |
| [在原目录恢复](../prototype/index.html#homecli-resume) | 历史详情 → 在原目录恢复 | 1440 × 900 | claude light · default · 14px | sessions · 78.93% · 23 |
| [分支为新会话](../prototype/index.html#homecli-fork) | 历史详情 → 分支为新会话 | 1440 × 900 | claude light · default · 14px | sessions · 79.46% · 23 |
| [定位活动会话](../prototype/index.html#homecli-live) | 历史 → 整理步道导览 → 定位终端 | 1440 × 900 | claude light · default · 14px | sessions · 58.98% · 21 |
| [部分对话可读](../prototype/index.html#homecli-partial) | 历史 → 旧码头补拍计划 | 1440 × 900 | claude light · default · 14px | sessions-r4 · 69.36% · 25 |
| [来源缺失与受限恢复](../prototype/index.html#homecli-missing) | 历史 → 归档的访谈摘录 | 1440 × 900 | claude light · default · 14px | sessions-r4 · 70.30% · 25 |
| [文件](../prototype/index.html#homecli-files) | 打开工作目录工具 → 文件 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 51.95% · 23 |
| [变更](../prototype/index.html#homecli-changes) | 变更 → 工作区 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 55.14% · 23 |
| [Git 提交图谱](../prototype/index.html#homecli-commits) | 变更 → Git 提交 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 59.07% · 24 |
| [变更审阅](../prototype/index.html#homecli-review) | 审阅 → 查看差异或添加意见 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 54.89% · 24 |

## U10 · 远程连接

隔离主机、已知主机和双终端。[检查起点](../../../../../../../../tests/e2e/ssh/u10-remote.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [主机概况](../prototype/index.html#ssh) | 打开远程连接 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 57.48% · 25 |
| [快速连接](../prototype/index.html#ssh-quick) | 快速连接 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 73.99% · 25 |
| [新建主机](../prototype/index.html#ssh-create) | 新建主机 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 81.46% · 25 |
| [传输中心](../prototype/index.html#ssh-transfer) | 传输中心 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 86.60% · 18 |
| [更多操作](../prototype/index.html#ssh-host-more) | 更多操作 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 59.85% · 26 |
| [新建规则](../prototype/index.html#ssh-rule) | 新建规则 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 93.82% · 21 |
| [编辑主机](../prototype/index.html#ssh-edit) | 编辑 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 81.52% · 25 |
| [首次连接确认](../prototype/index.html#ssh-trust) | 工作室 · 资料站 → 连接 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 87.85% · 19 |
| [终端与 SFTP 会话](../prototype/index.html#ssh-session) | 连接资料站 → 信任并连接 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 78.76% · 23 |
| [SSH 命令](../prototype/index.html#ssh-palette) | 主机目录 → 命令 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 81.18% · 22 |
| [授权](../prototype/index.html#ssh-settings-grants) | 主机目录 → 设置 → 授权 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 76.21% · 29 |
| [已知主机](../prototype/index.html#ssh-settings-known) | 主机目录 → 设置 → 已知主机 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 56.96% · 29 |
| [跳板路由](../prototype/index.html#ssh-settings-routes) | 主机目录 → 设置 → 跳板路由 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 70.73% · 29 |
| [密钥](../prototype/index.html#ssh-settings-keys) | 主机目录 → 设置 → 密钥 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 46.19% · 29 |
| [会话日志](../prototype/index.html#ssh-settings-logs) | 主机目录 → 设置 → 会话日志 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 53.42% · 29 |
| [快捷命令](../prototype/index.html#ssh-settings-shortcuts) | 主机目录 → 设置 → 快捷命令 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 61.22% · 29 |
| [监控与工作区模板](../prototype/index.html#ssh-settings-tools) | 主机目录 → 设置 → 监控与工作区模板 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 41.72% · 29 |
| [分组管理](../prototype/index.html#ssh-settings-directory) | 主机目录 → 设置 → 分组管理 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 49.65% · 28 |
| [设备与连接](../prototype/index.html#ssh-settings-device) | 主机目录 → 设置 → 设备与连接 | 1440 × 900 | claude light · default · 14px | sessions-r3 · 69.02% · 29 |

## U11 · 自动化

可用目标、测试计划及其发生记录。[检查起点](../../../../../../../../tests/e2e/workflows/automations-ux09.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [计划目录](../prototype/index.html#automations) | 打开自动化 | 1440 × 900 | claude light · default · 14px | domains-r2 · 63.81% · 25 |
| [筛选计划](../prototype/index.html#automations-filter) | 筛选计划 | 1440 × 900 | claude light · default · 14px | domains-r2 · 93.69% · 25 |
| [新建计划](../prototype/index.html#automations-create) | 新建计划 | 1440 × 900 | claude light · default · 14px | domains-r2 · 78.35% · 25 |
| [触发记录](../prototype/index.html#automations-history) | 触发记录 | 1440 × 900 | claude light · default · 14px | domains-r2 · 35.67% · 23 |
| [运行结果](../prototype/index.html#automations-results) | 运行结果 | 1440 × 900 | claude light · default · 14px | domains-r2 · 32.95% · 22 |
| [暂停自动运行](../prototype/index.html#automations-pause) | 暂停自动运行 | 1440 × 900 | claude light · default · 14px | domains-r2 · 90.83% · 26 |
| [计划详情](../prototype/index.html#automations-detail) | 打开首条计划 | 1440 × 900 | claude light · default · 14px | domains-r2 · 71.45% · 26 |
| [计划操作菜单](../prototype/index.html#automations-actions) | 通用提醒 → 更多操作 | 1440 × 900 | claude light · default · 14px | domains-r2 · 70.27% · 26 |

## U12 · 插件中心

本地插件目录和已停用模块。[检查起点](../../../../../../../../tests/e2e/workflows/plugin-center-layout.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [已安装](../prototype/index.html#plugins) | 打开插件中心 | 1440 × 900 | claude light · default · 14px | domains-r5 · 49.11% · 17 |
| [任务插件详情](../prototype/index.html#plugins-detail) | 已安装 → 任务 | 1440 × 900 | claude light · default · 14px | domains-r5 · 57.41% · 17 |
| [发现插件](../prototype/index.html#plugins-discover) | 发现插件 | 1440 × 900 | claude light · default · 14px | domains-r5 · 54.02% · 19 |
| [运行时](../prototype/index.html#plugins-runtime) | 运行时 | 1440 × 900 | claude light · default · 14px | domains-r5 · 58.61% · 17 |
| [权限与依赖](../prototype/index.html#plugins-permissions) | 权限与依赖 | 1440 × 900 | claude light · default · 14px | domains-r5 · 55.53% · 16 |
| [按名称筛选](../prototype/index.html#plugins-filter) | 搜索账本 | 1440 × 900 | claude light · default · 14px | domains-r5 · 66.61% · 18 |
| [没有匹配的插件](../prototype/index.html#plugins-empty) | 搜索不存在的插件 | 1440 × 900 | claude light · default · 14px | domains-r5 · 43.27% · 20 |
| [恢复默认配置](../prototype/index.html#plugins-restore) | 恢复插件默认 | 1440 × 900 | claude light · default · 14px | domains-r5 · 77.81% · 17 |

## U12 · 能力网关

测试资料库和受控能力配置。[检查起点](../../../../../../../../tests/e2e/workflows/gateway-availability.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [服务概览](../prototype/index.html#gateway) | 打开能力网关 | 1440 × 900 | claude light · default · 14px | domains-r3 · 55.42% · 26 |
| [配置本机端口](../prototype/index.html#gateway-config) | 配置端口 | 1440 × 900 | claude light · default · 14px | domains-r3 · 75.56% · 26 |
| [Resources](../prototype/index.html#gateway-resources) | Resources | 1440 × 900 | claude light · default · 14px | domains-r3 · 57.14% · 28 |
| [Templates](../prototype/index.html#gateway-templates) | Templates | 1440 × 900 | claude light · default · 14px | domains-r3 · 57.18% · 28 |
| [Prompts](../prototype/index.html#gateway-prompts) | Prompts | 1440 × 900 | claude light · default · 14px | domains-r3 · 55.62% · 28 |
| [CLI](../prototype/index.html#gateway-cli) | CLI | 1440 × 900 | claude light · default · 14px | domains-r3 · 70.07% · 22 |
| [服务端](../prototype/index.html#gateway-server) | 服务端 | 1440 × 900 | claude light · default · 14px | domains-r3 · 58.47% · 22 |
| [桌面宿主](../prototype/index.html#gateway-desktop) | 桌面宿主 | 1440 × 900 | claude light · default · 14px | domains-r3 · 66.69% · 21 |
| [添加服务](../prototype/index.html#gateway-source) | 添加服务 | 1440 × 900 | claude light · default · 14px | domains-r3 · 80.00% · 24 |
| [导入 JSON](../prototype/index.html#gateway-import) | 导入 JSON | 1440 × 900 | claude light · default · 14px | domains-r3 · 85.02% · 24 |

## U13 · 保险箱

临时保险箱与合成条目。[检查起点](../../../../../../../../tests/e2e/workflows/safe-tags.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [初始设置](../prototype/index.html#safe) | 打开保险箱 | 1440 × 900 | claude light · default · 14px | domains-r3 · 23.61% · 20 |
| [解锁后](../prototype/index.html#safe-list) | 完成演示初设 | 1440 × 900 | claude light · default · 14px | domains-r3 · 40.47% · 20 |
| [一个条目多个账号](../prototype/index.html#safe-multi) | 打开多账号示例 → 地图印刷 → 林可 · 校对 | 1440 × 900 | claude light · default · 14px | domains-r3 · 60.45% · 27 |
| [新建条目](../prototype/index.html#safe-new) | 个人条目 → 新建条目 → 新增账号 | 1440 × 900 | claude light · default · 14px | domains-r3 · 72.92% · 20 |
| [一次录入两个账号](../prototype/index.html#safe-batch) | 新建条目 → 新增账号 → 分别填写 | 1440 × 900 | claude light · default · 14px | domains-r3 · 72.95% · 20 |
| [编辑条目](../prototype/index.html#safe-entry-edit) | 地图印刷 → 编辑条目 | 1440 × 900 | claude light · default · 14px | domains-r3 · 81.46% · 27 |
| [新增账号](../prototype/index.html#safe-account-new) | 地图印刷 → 新增账号 | 1440 × 900 | claude light · default · 14px | domains-r3 · 74.16% · 27 |
| [编辑账号](../prototype/index.html#safe-account-edit) | 林可 · 校对 → 编辑账号 | 1440 × 900 | claude light · default · 14px | domains-r3 · 74.23% · 27 |
| [搜索命中第二个账号](../prototype/index.html#safe-search) | 个人条目 → 搜索旧码头 → 地图印刷 | 1440 × 900 | claude light · default · 14px | domains-r3 · 60.41% · 27 |
| [删除最后一个账号](../prototype/index.html#safe-last-account) | 个人相册 → 删除账号 | 1440 × 900 | claude light · default · 14px | domains-r3 · 83.41% · 26 |
| [标签管理](../prototype/index.html#safe-tags) | 保险箱 → 管理标签 | 1440 × 900 | claude light · default · 14px | domains-r3 · 90.90% · 20 |
| [新增标签](../prototype/index.html#safe-tag-add) | 管理标签 → 新增标签 | 1440 × 900 | claude light · default · 14px | domains-r3 · 92.27% · 20 |
| [访问记录](../prototype/index.html#safe-logs) | 保险箱 → 访问记录 | 1440 × 900 | claude light · default · 14px | domains-r3 · 43.27% · 19 |
| [手动锁定](../prototype/index.html#safe-locked) | 锁定 → 填入演示口令 | 1440 × 900 | claude light · default · 14px | domains-r3 · 20.62% · 18 |

## U14 · 版本历史

本机临时 Git 库与包含分支的提交历史。[检查起点](../../../../../../../../tests/e2e/workflows/versioning-ux11.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [文件历史](../prototype/index.html#versioning) | 打开版本历史 | 1440 × 900 | claude light · default · 14px | sessions · 30.17% · 24 |
| [保存版本与比较](../prototype/index.html#versioning-diff) | 输入“校对前” → 保存当前版本 | 1440 × 900 | claude light · default · 14px | sessions · 56.62% · 27 |
| [Git 变更与提交图谱](../prototype/index.html#versioning-git) | Git | 1440 × 900 | claude light · default · 14px | sessions-r10 · 46.63% · 22 |
| [同步](../prototype/index.html#versioning-sync) | 同步 | 1440 × 900 | claude light · default · 14px | sessions-r10 · 73.42% · 20 |

## U15 · 健康中心

测试资料库与可恢复诊断。[检查起点](../../../../../../../../tests/e2e/workflows/ux-system-settings.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [尚未检查](../prototype/index.html#health) | 打开健康中心 | 1440 × 900 | claude light · default · 14px | shell-r3 · 49.95% · 25 |
| [运行诊断](../prototype/index.html#health-report) | 运行检查 | 1440 × 900 | claude light · default · 14px | shell-r3 · 50.07% · 25 |
| [事件日志](../prototype/index.html#health-logs) | 事件日志 | 1440 × 900 | claude light · default · 14px | shell-r3 · 41.72% · 24 |
| [通知](../prototype/index.html#health-notifications) | 通知 | 1440 × 900 | claude light · default · 14px | shell-r3 · 44.75% · 24 |

## U15 · 设置

隔离设置及启用的模块。[检查起点](../../../../../../../../tests/e2e/workflows/ux-system-settings.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [外观](../prototype/index.html#settings) | 打开设置 | 1440 × 900 | claude light · default · 14px | shell · 53.82% · 33 |
| [当前资料库](../prototype/index.html#settings-vault) | 当前资料库 | 1440 × 900 | claude light · default · 14px | shell · 64.61% · 24 |
| [编辑器](../prototype/index.html#settings-editor) | 编辑器 | 1440 × 900 | claude light · default · 14px | shell · 64.70% · 26 |
| [日期与时间](../prototype/index.html#settings-date-time) | 日期与时间 | 1440 × 900 | claude light · default · 14px | shell · 40.41% · 25 |
| [快捷键](../prototype/index.html#settings-shortcuts) | 快捷键 | 1440 × 900 | claude light · default · 14px | shell · 52.59% · 25 |
| [网页与远程访问](../prototype/index.html#settings-host-access) | 网页与远程访问 | 1440 × 900 | claude light · default · 14px | shell · 60.86% · 25 |
| [数据与存储](../prototype/index.html#settings-data) | 数据与存储 | 1440 × 900 | claude light · default · 14px | shell · 56.78% · 25 |
| [关于](../prototype/index.html#settings-about) | 关于 | 1440 × 900 | claude light · default · 14px | shell · 67.78% · 25 |
| [保险箱](../prototype/index.html#settings-safe) | 保险箱 | 1440 × 900 | claude light · default · 14px | shell · 37.90% · 31 |
| [版本与同步](../prototype/index.html#settings-versioning) | 版本与同步 | 1440 × 900 | claude light · default · 14px | shell · 48.57% · 31 |
| [SSH 设置](../prototype/index.html#settings-ssh) | SSH 设置 | 1440 × 900 | claude light · default · 14px | shell · 52.18% · 31 |
| [智能体](../prototype/index.html#settings-homecli) | 智能体 | 1440 × 900 | claude light · default · 14px | shell · 63.13% · 32 |
| [自动化](../prototype/index.html#settings-automations) | 自动化 | 1440 × 900 | claude light · default · 14px | shell · 35.64% · 31 |

## U02 · 窗口尺寸

按尺寸调整桌面内容视口。[检查起点](../../../../../../../../tests/e2e/workflows/ux-shell-workbench.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [1440 × 900](../prototype/index.html#window-1440) | 工作台 → 调整窗口至 1440 × 900 | 1440 × 900 | claude light · default · 14px | shell · 40.29% · 26 |
| [1280 × 800](../prototype/index.html#window-1280) | 工作台 → 调整窗口至 1280 × 800 | 1280 × 800 | claude light · default · 14px | shell · 39.22% · 25 |
| [1024 × 768](../prototype/index.html#window-1024) | 工作台 → 调整窗口至 1024 × 768 | 1024 × 768 | claude light · default · 14px | shell · 40.48% · 25 |
| [820 × 680](../prototype/index.html#window-820) | 工作台 → 调整窗口至 820 × 680 | 820 × 680 | claude light · default · 14px | shell · 38.15% · 17 |
| [819 × 680](../prototype/index.html#window-819) | 工作台 → 调整窗口至 819 × 680 | 819 × 680 | claude light · default · 14px | shell · 38.17% · 17 |
| [800 × 680](../prototype/index.html#window-800) | 工作台 → 调整窗口至 800 × 680 | 800 × 680 | claude light · default · 14px | shell · 38.33% · 17 |

## U15 · 外观主题

在外观设置中选择主题与明暗。[检查起点](../../../../../../../../tests/e2e/workflows/ux-system-settings.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [Claude · 浅色](../prototype/index.html#theme-claude-light) | 设置 → 外观 → Claude → 浅色 → 工作台 | 1440 × 900 | claude light · default · 14px | shell · 40.33% · 25 |
| [Claude · 深色](../prototype/index.html#theme-claude-dark) | 设置 → 外观 → Claude → 深色 → 工作台 | 1440 × 900 | claude dark · default · 14px | shell · 40.22% · 25 |
| [Apple · 浅色](../prototype/index.html#theme-apple-light) | 设置 → 外观 → Apple → 浅色 → 工作台 | 1440 × 900 | apple light · default · 14px | shell · 40.04% · 25 |
| [Apple · 深色](../prototype/index.html#theme-apple-dark) | 设置 → 外观 → Apple → 深色 → 工作台 | 1440 × 900 | apple dark · default · 14px | shell · 40.22% · 25 |
| [Notion · 浅色](../prototype/index.html#theme-notion-light) | 设置 → 外观 → Notion → 浅色 → 工作台 | 1440 × 900 | notion light · default · 14px | shell · 30.04% · 25 |
| [Notion · 深色](../prototype/index.html#theme-notion-dark) | 设置 → 外观 → Notion → 深色 → 工作台 | 1440 × 900 | notion dark · default · 14px | shell · 40.16% · 25 |
| [Vercel · 浅色](../prototype/index.html#theme-vercel-light) | 设置 → 外观 → Vercel → 浅色 → 工作台 | 1440 × 900 | vercel light · default · 14px | shell · 14.86% · 25 |
| [Vercel · 深色](../prototype/index.html#theme-vercel-dark) | 设置 → 外观 → Vercel → 深色 → 工作台 | 1440 × 900 | vercel dark · default · 14px | shell · 40.07% · 25 |

## U15 · 交互密度

在外观设置中选择密度。[检查起点](../../../../../../../../tests/e2e/workflows/ux-system-settings.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [紧凑 · 减少动效](../prototype/index.html#density-compact) | 设置 → 外观 → 减少 → 紧凑 → 工作台 | 1440 × 900 | claude light · compact · 14px | shell-r2 · 40.04% · 25 |
| [触摸 · 减少动效](../prototype/index.html#density-touch) | 设置 → 外观 → 减少 → 触摸 → 工作台 | 1440 × 900 | claude light · touch · 14px | shell-r2 · 21.82% · 25 |

## U15 · 字号

外观字号与工作台目录。[检查起点](../../../../../../../../tests/e2e/workflows/ux-system-settings.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [12 px](../prototype/index.html#font-12) | 设置 → 界面字号 12 → 工作台 | 1440 × 900 | claude light · default · 12px | shell-r2 · 37.70% · 25 |
| [18 px](../prototype/index.html#font-18) | 设置 → 界面字号 18 → 工作台 | 1440 × 900 | claude light · default · 18px | shell-r2 · 43.76% · 25 |
| [大字号卡片目录](../prototype/index.html#font-18-catalog) | 设置 → 界面字号 18 → 工作台 → 自定义 → 添加卡片 | 1440 × 900 | claude light · default · 18px | shell-r2 · 49.93% · 26 |

## U16 · 网页端

独立浏览器连接已授权本机服务。[检查起点](../../../../../../../../tests/e2e/workflows/web-host.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [网页工作台](../prototype/index.html#web) | 打开网页预览 | 1440 × 900 | claude light · default · 14px | web-r2 · 21.56% · 34 |
| [网页录入](../prototype/index.html#web-tasks) | 任务 → 快速录入 | 1440 × 900 | claude light · default · 14px | web-r2 · 25.56% · 26 |

## U16 · 触屏

独立 Web 的触屏仿真，按入口切换模块。[检查起点](../../../../../../../../tests/e2e/workflows/ui09-touch-targets.spec.ts)

| P7 入口 | 操作路径 | 参考视口 | 主题 · 密度 · 字号 | 产品结果 |
| --- | --- | --- | --- | --- |
| [工作台 · 390](../prototype/index.html#phone-390) | 调整为 390 × 844 | 390 × 844 | claude light · default · 14px | web-r2 · 39.07% · 13 |
| [工作台 · 320](../prototype/index.html#phone-320) | 调整为 320 × 640 | 320 × 640 | claude light · default · 14px | web-r2 · 36.86% · 12 |
| [工作台 · 768](../prototype/index.html#phone-768) | 调整为 768 × 1024 | 768 × 1024 | claude light · default · 14px | web-r2 · 20.68% · 19 |
| [导航抽屉](../prototype/index.html#phone-drawer) | 左上角 → 功能导航 | 390 × 844 | claude light · default · 14px | web-r2 · 21.28% · 13 |
| [移动导览](../prototype/index.html#phone-tour) | 导航抽屉 → 工作台导览 | 390 × 844 | claude light · default · 14px | web-r2 · 58.38% · 13 |
| [编辑卡片](../prototype/index.html#phone-edit) | 自定义 | 390 × 844 | claude light · default · 14px | web-r2 · 53.40% · 20 |
| [添加卡片](../prototype/index.html#phone-catalog) | 自定义 → 添加卡片 | 390 × 844 | claude light · default · 14px | web-r2 · 33.37% · 20 |
| [翻面看参数](../prototype/index.html#phone-params) | 自定义 → 添加卡片 → 专注 → 参数 | 390 × 844 | claude light · default · 14px | web-r2 · 42.85% · 20 |
| [通知](../prototype/index.html#phone-notifications) | 通知 | 390 × 844 | claude light · default · 14px | web-r2 · 74.02% · 13 |
| [快捷操作 · 触屏](../prototype/index.html#phone-quick) | 手机工作台 → 快捷操作 | 390 × 844 | claude light · default · 14px | web-r2 · 48.21% · 14 |
| [知识库 · 触屏](../prototype/index.html#phone-notes) | 导航抽屉 → 知识库 | 390 × 844 | claude light · default · 14px | web-r2 · 77.70% · 7 |
| [任务 · 触屏](../prototype/index.html#phone-tasks) | 导航抽屉 → 任务 | 390 × 844 | claude light · default · 14px | web-r2 · 19.73% · 5 |
| [收件箱 · 触屏](../prototype/index.html#phone-inbox) | 导航抽屉 → 收件箱 | 390 × 844 | claude light · default · 14px | web-r2 · 90.42% · 6 |
| [账本 · 触屏](../prototype/index.html#phone-ledger) | 导航抽屉 → 账本 | 390 × 844 | claude light · default · 14px | web-r2 · 59.90% · 4 |
| [邮件 · 触屏](../prototype/index.html#phone-mail) | 导航抽屉 → 邮件 | 390 × 844 | claude light · default · 14px | web-r2 · 50.80% · 6 |
| [HomeCLI · 触屏](../prototype/index.html#phone-homecli) | 导航抽屉 → HomeCLI | 390 × 844 | claude light · default · 14px | web-r3 · 57.66% · 6 |
| [远程连接 · 触屏](../prototype/index.html#phone-ssh) | 导航抽屉 → 远程连接 | 390 × 844 | claude light · default · 14px | web-r2 · 67.06% · 5 |
| [自动化 · 触屏](../prototype/index.html#phone-automations) | 导航抽屉 → 自动化 | 390 × 844 | claude light · default · 14px | web-r2 · 54.38% · 8 |
| [插件中心 · 触屏](../prototype/index.html#phone-plugins) | 导航抽屉 → 插件中心 | 390 × 844 | claude light · default · 14px | web-r2 · 36.59% · 7 |
| [能力网关 · 触屏](../prototype/index.html#phone-gateway) | 导航抽屉 → 能力网关 | 390 × 844 | claude light · default · 14px | web-r2 · 61.87% · 11 |
| [保险箱 · 触屏](../prototype/index.html#phone-safe) | 导航抽屉 → 保险箱 | 390 × 844 | claude light · default · 14px | web-r2 · 39.45% · 6 |
| [版本历史 · 触屏](../prototype/index.html#phone-versioning) | 导航抽屉 → 版本历史 | 390 × 844 | claude light · default · 14px | web-r2 · 31.96% · 6 |
| [健康中心 · 触屏](../prototype/index.html#phone-health) | 导航抽屉 → 健康中心 | 390 × 844 | claude light · default · 14px | web-r2 · 31.24% · 6 |
| [设置 · 触屏](../prototype/index.html#phone-settings) | 导航抽屉 → 设置 | 390 × 844 | claude light · default · 14px | web-r2 · 50.23% · 6 |
| [条目下的账号 · 触屏](../prototype/index.html#phone-safe-accounts) | 个人条目 → 地图印刷 | 390 × 844 | claude light · default · 14px | web-r2 · 32.22% · 8 |
| [账号详情 · 触屏](../prototype/index.html#phone-safe-detail) | 地图印刷 → 林可 · 校对 | 390 × 844 | claude light · default · 14px | web-r2 · 43.28% · 8 |
| [工作目录历史 · 触屏](../prototype/index.html#phone-homecli-history) | HomeCLI → 历史 | 390 × 844 | claude light · default · 14px | web-r3 · 43.67% · 9 |
| [会话详情 · 触屏](../prototype/index.html#phone-homecli-detail) | 历史 → 北入口无障碍路线 | 390 × 844 | claude light · default · 14px | web-r3 · 54.02% · 8 |
| [Agent 导航 · 触屏](../prototype/index.html#phone-homecli-agents) | HomeCLI → 展开导航 → Agents | 390 × 844 | claude light · default · 14px | web-r3 · 45.18% · 5 |
| [任务详情](../prototype/index.html#phone-task-detail) | 导航抽屉 → 任务 → 首条详情 | 390 × 844 | claude light · default · 14px | web-r2 · 53.00% · 4 |
| [设置二级导航](../prototype/index.html#phone-settings-nav) | 导航抽屉 → 设置 → 展开设置导航 | 390 × 844 | claude light · default · 14px | web-r2 · 28.51% · 7 |

## 桌面启动与工作台用例 · 交回待验

[原票](../tasks/17-integration.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report14.md)

2026-12-14。已核对派遣、提交范围和 git show --check。4178e574e 和 685d2c100 已将档案改名接入真实导航。04a26e31e 提交 11 个桌面用例，按 72 个入口编写，尚未实测。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## 知识、任务和收件箱对照用例 · 交回待验

[原票](../tasks/17-integration.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1db/report03.md)

2026-12-14。已核对派遣、提交范围和 git show --check。3e947b793 提交 45 个真实桌面入口的定向操作与读回。代码已交回，产品结论待实测。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## 终端、远程连接与版本历史 · 交回待验

[原票](../tasks/17-integration.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report15.md)

2026-12-14。已核对派遣、提交范围和 git show --check。c95ed2567 提交会话入口、提交图与远程连接往返用例，实机证据待补。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## Windows 取证入口与比对规则

使用独立空输出目录 HUHU_P7_DIR 和 HUHU_P7_CAPTURE=1，对 tests/e2e/workflows 下 p7-shell、p7-knowledge、p7-domains、p7-sessions、p7-web 各 .spec.ts 文件逐一运行 pnpm e2e，指定 --workers=1 --retries=0。真实产品或隔离夹具的前提见对应脚本。挂载失败、取消、内容条件不同或不完整的操作留作缺口。HomeCLI 抽屉出现“全部会话”不能代表已核对 Agents 列表。

用 [p7-compare.mjs](../source/p7-compare.mjs) 顺序传入参考目录、空缺的新报告目录、各次产品 PNG 和同名 JSON 所在目录。保留同键多次尝试。核对参考图摘要，检查视口、DPR、主题、明暗、密度、字号和像素宽高。配置一致时统计原尺寸 RGBA 差异和两端唯一同名控件的参考区域差异，列出实际坐标与宽高差。像素读数用于定位。业务数据、控件语义、命中区、动效、取消和读回仍须逐项核对。截图生成及像素相似均不能单独签收。

### Windows 浏览器和桌面分组首轮

win-p7-web 16/17，win-p7-web-r2 17/17，详情见 [U16](16-web.md)。win-p7-domains 0/6，原生 Electron 未设置 Playwright 视口，实际 1440 × 900，已按内容区实测尺寸校验。win-p7-domains-r2 3/6，账本、邮件、自动化通过。插件切换残留退出层，网关夹具未启用 MCP，保险箱使用了错误的导航标识。win-p7-domains-r3 2/3，网关、保险箱通过。win-p7-domains-r4 已通过切换，停在搜索框的错误角色，改为按标签查找。原件各自保留，未取得完整结果的页面不据此计通过。

### 首批配置与几何核对

win-pairs-1 读取 win-p7-web-r2、win-p7-knowledge 及 r2、win-p7-shell 及 r2、win-p7-domains-r2/r3/r5、win-p7-sessions 及 r2。250 个键，306 个尝试，305 个配置一致。window-819 的 PNG 宽度不同，未计算像素。缺失 26 项含 19 项 SSH、5 项历史、2 项健康中心。首轮只说明采集范围，包含中断试验和内容不同项。win-p7-web-r2 的 phone-homecli-agents 已能展开，但仅有空会话，顺序与历史入口有偏差，交由 U09 再处理。

### Windows 全部入口的图片索引

原型指纹复查一致。在 p7-2026-12-14T11-04-28-478Z 按原始摘要复用同尺寸图片，对居中半像素导致 820 像素截图的 window-819 重新拍摄。只改变外侧浏览器宽度 1 像素，内部仍为 819 × 680。win-pairs-2 增加 win-p7-shell-r3、win-p7-sessions-r3、win-p7-sessions-r4，win-pairs-3 再加入 726b03082 的 win-p7-web-r3。后者 276 个键、350 次采集、350 次环境一致，报告 index.json 和 pairs.ndjson。桌面双仓、三分栏的图可能来自未走完的流程，未签收。

### Windows 三栏重连后复核

沿用 P7 参考 p7-2026-12-14T11-04-28-478Z，win-pairs-4 增补 win-p7-sessions-r6 至 r10，276 个键齐全，432 次采集环境一致。上表使用同键最后一次匹配。r10 的两项会话流程完整通过，三栏草稿、光标与返回对象见[组合 03](../../process_2026-12-13-program-system-alignment/evidences/03-sessions.md)。像素差异包括本机粗指针的 44px 触控目标与参考图桌面控件的大小差异、实际测试数据和字体。图像来自分批产品版本，后续改动按影响复验，不能当作所有键在最终版本上达到像素一致。

### 旧 A09 和现行走查补验 · 2026-12-15

联合原件 freeze-c1732515f。a09-native、a09-fixture、a09-mail 逐组核对六个旧原型的固定指纹。初次缺图像工具、Windows PowerShell 不支持原输出命令，分别补齐便携版 ImageMagick 并校验摘要、改用编码后的同一 UTF-8 内容。原构建通过 18 项。临时凭据环境 SSH 通过，邮件两个宽度的主题定位在时间线出现多处，改为详情标题后 2/2。共留 25 张 pair.png，抽查 390 邮件详情可见主题与回执。A09 是历史比较，P7 入口结论仍按上表。

21-walk 首轮 30/45。8 项依赖凭据，另有窄屏版本、工具面板和筛选关闭流程。walk9-ui 4/7，补齐 820 的窗口边界、面板实际容器阈值和账本关闭等待。walk9-fixture 邮件四宽均通过，SSH 四宽均连上回环主机但宿主缺少 POSIX script，无法保持测试 shell。

walk9-graph-iso 与 walk9-ssh-iso 在隔离桌面分别通过 4/4，见 [14](14-versioning.md) 与 [10](10-remote.md)。21-walk 共 45 个用例按最后一次实测核齐，37 项原生，8 项测试凭据。屏幕静态比较、业务通过和帧预算分别计。
