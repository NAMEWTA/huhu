# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task14.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task14.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report14.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\ 下的 04-notes.md、02-shell.md、03-home.md、15-system.md 和 17-integration.md（由 Lead 维护）
- 执行结果 — done（完成 task13 接入并提交桌面用例，待 Lead 实机验收）

## 成果与运行指针

本机 Windows Core，已核对 HC_TERMINAL_ID=t1d8、topic.md 和 manifest.tsv 活动行。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui，基准 e0a08f97d1518d4e61711a9121d14fd88ab5d6be。按派发设置 TEMP、TMP、NPM_CONFIG_CACHE 和 git -c core.symlinks=false。按列名路径分三次提交，提交后工作区干净。观察从本终端交回，无附件，未改业务报告。前端实施前已按主树 zh-modern-web-guidance 执行 Modern Web Guidance 的 search 与 retrieve。

### 提交文件

1. 4178e574e49b820cbd0e7c760682921af3e34c48 单独接入父组件。全仓调用点中，唯一生产入口从笔记模块传入 shell、dispatch、vaultRef、holdOpenPaths 和 remapSelected。
   - plugins/notes/src/ui/NotesModule.tsx
2. 685d2c100abf25665da4ece6f4e195d77c39948e 将 navigation 改为必填。列表编辑、类型改名、详情编辑统一走真实导航，删除原来缺少导航时的打开回调。测试夹具使用完整上下文，补充类型标签已关闭时改名仍保留当前记录且不重开类型页的用例。
   - plugins/notes/src/ui/archives/ArchiveBrowser.tsx
   - plugins/notes/src/ui/archives/ArchivesViews.tsx
   - plugins/notes/src/ui/archives/typeChange.ts
   - plugins/notes/test/archive-browser.test.tsx
3. 04a26e31ec3b481db6d6a648aeadff6c4d858329 新增独立 Electron 开发构建用例。复用 launch、插件选择和引擎读回夹具。启动页使用独立的新用户目录。未用原型、模拟页面或跳过失败。
   - tests/e2e/workflows/p7-shell.spec.ts

按主树 U17 的入口键编写 11 条用例，共 72 个场景。以下是代码覆盖范围，实机采集数为 0。

| 组别 | 入口数 | 操作与恢复 |
| --- | ---: | --- |
| U02 启动、窗口 | 4 + 6 | 三页导览、完成和跳过归焦，窗口下限、导航收放、宽屏恢复 |
| U03 空库、工作台 | 2 + 30 | 空库取消编辑，山海工作室与今日任务，快捷操作、菜单、草稿、布局备份损坏、筛选、隐藏恢复、计时和习惯重开读回 |
| U15 外观 | 8 + 2 + 3 | 四主题明暗、减少动效和两档密度、12 与 18 px 及大字号目录，检查引擎与界面状态、重开及恢复默认值 |
| U15 设置、健康中心 | 13 + 4 | 8 个系统页和 5 个插件页，资料库描述、行号、时区恢复，远程访问取消，真实诊断、事件和通知筛选清除、定位存储 |

## 阻碍与接续

task13 的父组件范围阻碍已解除。产品设置原生最小宽度 820。窗口用例先核对原生限制，再在同一 Electron 渲染页设置 819 和 800 的内容视口，JSON 分开记录请求尺寸、实测内容视口及原生窗口。后两项不能用作原生窗口小于 820 的证据。

采集开关仅控制写盘。开启后每个入口写入 HUHU_P7_DIR 下的 <入口键>.png 和 <入口键>.json。JSON 含 PNG SHA256、窗口和视口、系统及运行时版本、缩放、DPR、主题、明暗、密度、动效、字号、控件矩形和焦点。请使用独立新目录，避免混入旧结果。场景使用隔离资料库及真实创建的测试数据，未逐项复刻参考数据。开发构建运行结果、逐图对照和完整业务验收均待 Lead 记录。

## 未运行的验证

Lead 独占额度。本终端未运行单测、E2E、类型检查、lint、安装、构建、打包或视觉取证。未生成 PNG 或 JSON。请 Lead 在具备该提交的 Windows 开发构建上按资源约束串行执行，验收时一并查阅 report13.md 的其余回归指针。

~~~powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run plugins/notes/test/archive-browser.test.tsx
pnpm exec vitest run plugins/notes/test/archive-directory.test.ts
pnpm exec vitest run plugins/notes/test/shell-state.test.ts
pnpm exec vitest run plugins/notes/test/doc-tabs.test.ts
pnpm e2e tests/e2e/workflows/archives-tabs.spec.ts -g 'U04 类型字段冲突|E04|E05'
pnpm e2e tests/e2e/workflows/u04-notes.spec.ts -g 'U04 档案子目录跨页同名|U04 子目录写入失败|U04 张三改字段和正文'
$env:HUHU_P7_CAPTURE = '1'
$env:HUHU_P7_DIR = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration' ('p7-shell-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
pnpm e2e tests/e2e/workflows/p7-shell.spec.ts
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/17-integration.md)。
