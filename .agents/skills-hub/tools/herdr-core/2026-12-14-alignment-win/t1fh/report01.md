# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1fh
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fh\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fh\report01.md
- 业务验收报告 — 无。本票只交回派发回执，未编辑业务报告。
- 执行结果 — done（实施已交回，Windows 验收待 Lead 串行执行）

## 成果与运行指针

- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki
- 分支 — alignment/wiki
- 基准 — f1f70fe928f76a0603feb6bdfea52b790b6ac051
- 提交 — 4e328f7c6573927fb9583fabed95972db7f122a2（仅本票 16 个文件，提交后工作树干净，未合并、未推送）
- 首轮只读证据 — D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-program-system-alignment\integration\windows-1214\freeze-f1f70fe92\11-all-e2e
- 按 errors-current.json 的 loc 和 sub 对照 report.json、results/<sub>/error-context.md 及相关 trace.zip。以下行号均来自首轮，覆盖 knowledge 下 12 项和 workflows 下 2 项。观察随本回执交回，无附件。
- 前端依据 — 已按主树 zh-modern-web-guidance 执行 Modern Web Guidance 的 search 和 retrieve，参考键盘焦点、滚动容器与尺寸约束。对照桌面 Electron 44.9.1 / Chromium 152 和 Web Baseline Widely available，沿用项目抽屉导航与引擎就绪方法。

### 首轮失败与改动

| 首轮位置（相对 tests/e2e） | 处理与保留的断言 |
| --- | --- |
| knowledge/editor-s3-properties.spec.ts:19 | 首轮 zip 属性控件截获正文点击。文档模式下将属性区最大高度定为编辑区的 50%，溢出时独立纵向滚动，给正文留出编辑空间。单测约束样式，S3 增加 16 个字段，核对滚动至末字段后正文仍在视口、点击后实际获焦，以及属性和正文的落盘字节、撤销、重做。 |
| knowledge/compact-inbox.spec.ts:354、494 | Windows 窗口下限 820 会阻止 760 窄屏。仅在测试窗口下调下限，窄屏从抽屉进入，检查分栏与推入、原行焦点、弹窗标题焦点、草稿和空值报错。 |
| workflows/inbox-long-list.spec.ts:16 | 分开观察 820 时外壳收起导航而收件仍分栏、760 时推入详情。保留千条列表、三密度、键盘、批选与原尾行 DOM 节点返焦。 |
| workflows/workbench-knowledge.spec.ts:226 | 以 760 内容宽度从抽屉进入，保留转笔记、处理后详情、返回列表焦点和已整理记录检查。 |
| knowledge/editor-parity-closeout.spec.ts:614 | 懒加载图片处于 pending，先将所在段落滚入视口，再检查实际可见和自然宽度，编辑、阅读、重开共用相同断言。 |
| knowledge/explorer-first-listing.spec.ts:30 | 首轮插桩后未等到引擎，随后退出超时。缩短插桩副本路径，复用 openApp 隔离启动和 engineReady 诊断，在笔记模块内等新建入口可用。保留同批门控、真实首轮根响应、文件树和行断言。 |
| knowledge/preview-html.spec.ts:29 | 富文本切换后编辑按钮未稳定获焦。先悬停代码块和编辑按钮，确认按钮实际获焦再用键盘 Enter 进入。保留源码焦点、全部模板、沙箱、编辑和重开检查。 |
| knowledge/journey.spec.ts:331 | 档案搜索与档案类型搜索重名，限定档案列表内的精确输入框，保留搜索词、原行返焦和三种排序操作。 |
| knowledge/layout-tab-menu.spec.ts:134、8 | U01 用空态标题区分同文案面包屑。B01 复用显式 20_000 ms 的 engineReady。另补齐 knowledge/theme-ok-tokens.spec.ts 的 F08 等待，该项不计入首轮失败数。 |
| knowledge/memory-maintenance.spec.ts:173 | 整理原因可能先于调度终态写入。在原 25_000 ms 内同时等 no-op、waiting-time 和零调用，暂停后按同一 jobId、planId 回读，核对单次发布与中心回执。 |
| knowledge/wiki-first-build.spec.ts:9 | 首轮默认轮询先超时。核对构建、成功清单、同一任务提交及再次构建的回执。按真实来源修订核对引用，显式读取原文并比对全文，保留失效来源拒读、独立来源和并发草稿不落盘检查。 |
| knowledge/wiki-maintenance.spec.ts:10 | 首轮轮询结束时 lastSuccessful 仍为空。重建排除上次成功编号，核对人工保存产生的中间修订和面板默认值，再主动选择初版恢复。检查人工段落保留、重建内容移除、新修订产生和撤权后恢复被拒绝（NOT_FOUND）。 |

两条 Wiki 用例共用 knowledge/wiki-build.ts，沿用同组异步构建的 48_000 ms 轮询预算，要求最近尝试和成功版本属于同一次构建、来源处理数完整、失败和跳过均为零，并取得 compile / committed 回执。保留各用例原 90_000 ms 总时限。未改性能门槛、共用 helpers 或 vendor。

### 提交文件

- packages/editor/src/editor.css
- packages/editor/test/document-layout.test.ts
- tests/e2e/knowledge/compact-inbox.spec.ts
- tests/e2e/knowledge/editor-parity-closeout.spec.ts
- tests/e2e/knowledge/editor-s3-properties.spec.ts
- tests/e2e/knowledge/explorer-first-listing.spec.ts
- tests/e2e/knowledge/journey.spec.ts
- tests/e2e/knowledge/layout-tab-menu.spec.ts
- tests/e2e/knowledge/memory-maintenance.spec.ts
- tests/e2e/knowledge/preview-html.spec.ts
- tests/e2e/knowledge/theme-ok-tokens.spec.ts
- tests/e2e/knowledge/wiki-build.ts
- tests/e2e/knowledge/wiki-first-build.spec.ts
- tests/e2e/knowledge/wiki-maintenance.spec.ts
- tests/e2e/workflows/inbox-long-list.spec.ts
- tests/e2e/workflows/workbench-knowledge.spec.ts

## 阻碍与接续

实施无阻碍。首轮记录无法单独判定首次列举启动超时是否由长路径或启动环境导致，也无法确定 HTML 预览切换后失焦的具体时序。请重点观察引擎启动诊断、键盘焦点与 Wiki 回执，若再现请保留对应 trace。属性区 50% 是本次布局取值，单测只检查样式约束，实际滚动和焦点由 S3 验收。

### 未运行项

按 task01.md 的 Lead 独占验证约定，未运行任何验证、安装或构建。新增单测、定向及全量 E2E、类型检查、lint、打包和视觉核验均无本轮通过结论。

### 待 Lead 串行验证

在整合检出按主树资源门槛逐条执行，Playwright 使用 1 个 worker。如整合版本已有最新构建，可直接复用。首次列举读取 out，需确保包含本次更改。

```powershell
pnpm exec vitest run packages/editor/test/document-layout.test.ts
pnpm build
pnpm e2e tests/e2e/knowledge/editor-s3-properties.spec.ts -g 'S3：属性显示'
pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g 'MO02 收件箱宽屏分栏|MO03 收件箱新建弹窗'
pnpm e2e tests/e2e/workflows/inbox-long-list.spec.ts -g 'UX08 千条收集'
pnpm e2e tests/e2e/workflows/workbench-knowledge.spec.ts -g 'MO02：窄屏转为笔记'
pnpm e2e tests/e2e/knowledge/editor-parity-closeout.spec.ts -g 'B02 同一混合笔记'
pnpm e2e tests/e2e/knowledge/explorer-first-listing.spec.ts -g '首次挂载与新建完成同批'
pnpm e2e tests/e2e/knowledge/preview-html.spec.ts -g 'HTML 代码块和全部起始模板'
pnpm e2e tests/e2e/knowledge/journey.spec.ts -g 'MO08 档案列表'
pnpm e2e tests/e2e/knowledge/layout-tab-menu.spec.ts -g 'B01：标签页就地右键|U01 工作台 12'
pnpm e2e tests/e2e/knowledge/theme-ok-tokens.spec.ts -g 'F08：四主题'
pnpm e2e tests/e2e/knowledge/memory-maintenance.spec.ts -g 'W08 自动归档达到双门槛'
pnpm e2e tests/e2e/knowledge/wiki-first-build.spec.ts -g 'M09a Wiki'
pnpm e2e tests/e2e/knowledge/wiki-maintenance.spec.ts -g 'M9b Wiki'
```

## Lead 验收


Lead 已核实交回范围、提交 4e328f7c6573927fb9583fabed95972db7f122a2 和差异检查。定向验证与集中验收由 Lead 在整合时执行，见整体编排 Windows 第三十六轮起的记录及组合 04。
