# Stage 1 候选全量 E2E 归因与修复 · knowledge-viewers

- 任务 — `t27y/task01.md`，执行者为 `HC_TERMINAL_ID=t27y`。共享根为 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`。
- 工作树 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency`，候选 `214c808b9e87ead2aeceba67417a7b069af11243`，对照 `662f6b8f`。
- 执行结果 — `done`。11 项均已归因，A 类 7 项，C 类 4 项。只修改 8 个 E2E spec。7 个定向单测文件共 151 项通过，8 个文件的 `oxfmt --check` 与限定路径 `git diff --check` 通过。Playwright 复验由 Lead 执行。
- 原始证据 — [候选 E2E 日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/e2e.log) · [失败附件目录](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/tr-e2e) · [打包 TLS 错误](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/dist.log:24)。

## 逐项结果

| 编号 | 分类 | 根因及修订 | 改动文件 | 定向单测 |
| --- | --- | --- | --- | --- |
| 3 | C | 候选检出当时缺少 `apps/desktop/resources/knowledge-vector/linux-x64/vec0.so`。`apps/desktop/src/main/engine-supervisor.ts:199` 传资源根，`packages/vault/src/index/knowledge-vector.ts:18` 拼接扩展路径，加载失败后在第 69 行返回 `exact-cosine`。日志中命中、作用域和 generation 与预期一致，只有后端名不同。入口、向量实现和用例与 main 相同。Lead 已补齐两个检出，两个扩展文件 SHA-256 一致（`c6cc9fa91c6b69487798bdfb22ca46238d5e83eb227c679040c15edb335a21b5`）。 | 无 | `packages/vault/test/knowledge-hybrid-search.test.ts` 4/4，指定已补齐的桌面资源根，分别验证扩展缺失时回退和真实 `sqlite-vec` 后端。 |
| 4 | A | `plugins/tasks/src/ui/TaskEditor.tsx:298` 将字段放进单个主列，`plugins/tasks/src/ui/tasks.css:133` 限制紧凑弹窗宽度，与 Tasks 确认原型 `prototype/actions.js:123` 的单栏一致。旧断言对已移除的 `.hu-form-aside` 取边界。新断言在 1280×800 和 720×800、125% 缩放下检查字段实际纵向排列、无横向溢出、底栏可达、必填提示与 Esc 回焦。 | `tests/e2e/knowledge/layout-tab-menu.spec.ts:243` | `plugins/tasks/test/tasks-module.test.tsx` 51/51。 |
| 5 | C | `plugins/notes/src/ui/KnowledgeMemory.tsx:817` 的命名 `section` 在快照里是 `region "记忆详情"`，已正确显示「发布准备检查」。mo08 的这处实现与旧定位在 main 已并存。将定位改为命名区域，保留证据、来源定位、重开高亮及选区失效断言。 | `tests/e2e/knowledge/remembered-passages.spec.ts:30` | `plugins/notes/test/knowledge-detail-pane.test.tsx` 6/6。 |
| 6 | C | `plugins/notes/src/ui/KnowledgeSkills.tsx:262` 的命名 `section` 在快照里是 `region "技能审核详情"`，已正确显示「本地检查」。实现和旧定位在 main 相同。将定位改为命名区域，保留证据读取、固定 hash、工作副本与撤证断言。 | `tests/e2e/knowledge/skill-review.spec.ts:33` | 同 #5，共用该次 6/6 结果。 |
| 7 | C | `apps/desktop/src/renderer/main.tsx:9` 先应用共享 profile 的缓存外观，`apps/desktop/src/renderer/workbench.tsx:308` 在客户端就绪后异步读取 Vault 设置。旧用例在应用设置前采样，失败的 5 个值逐一对应 Vercel 深色切到 Claude 浅色，其余根变量相同。启动顺序及旧用例与 main 相同。预置该 Vault 的 Notion 深色，等待根节点外观就绪，分别比较编辑器和浮层加载后的根变量，并检查控件样式隔离。 | `tests/e2e/knowledge/theme-ok-tokens.spec.ts:145` | `packages/ui/test/theme.test.ts` 44/44。 |
| 17 | A | `plugins/notes/src/ui/viewers/viewers.css:23` 按图片详情的全幅布局隐藏文件树，`plugins/notes/src/ui/viewers/ImageAndUnknown.tsx:121` 返回图片目录后恢复。旧用例在 PNG 详情里点击隐藏的 SVG 树行。改从图片目录打开 SVG，核对实际解码宽度与原有脚本隔离结果，再返回文件树打开二进制，并在五类文件上检查系统打开入口。 | `tests/e2e/workflows/acceptance.spec.ts:2241` | `plugins/notes/test/image-view.test.tsx` 24/24。 |
| 18 | A | `plugins/notes/src/ui/viewers/viewers.css:23` 同时隐藏知识库标签栏。档案图片走统一查看器，旧用例在图片详情中直接点隐藏的档案标签。先经「返回图片目录」恢复同一附件缩略图焦点，再点档案标签并确认选中，保留三类附件路径、预览与笔记双链、档案反链断言。 | `tests/e2e/workflows/archives-tabs.spec.ts:315` | 同 #17，共用该次 24/24 结果。 |
| 22 | A | `packages/workbench/src/resources/SystemDeleteDialog.tsx:92` 和第 106 行按新紧凑确认样式显示「永久删除？」和「回收站不可用。此操作无法撤销。」。两次拒收都检查对话框名称、警示与目标路径，保留取消回焦与文件内容、旧修订拒绝及最终删除断言。 | `tests/e2e/workflows/vault-commit.spec.ts:103` | `packages/workbench/test/system-delete-dialog.test.tsx` 12/12。 |
| 23 | A | `packages/workbench/src/command-palette/CommandPalette.tsx:343` 按确认原型 `prototype/workbench.js:200` 渲染文本结果，快照已有「图标手册 图标手册.pdf」选项。新用例从另一笔记搜索并打开四种文件，逐项匹配结果路径、打开后的标签身份与本地图标。树、标签、引用、详情的图标和零外部请求断言保留。 | `tests/e2e/workflows/viewers.spec.ts:614` | `packages/workbench/test/command-palette-search.test.tsx` 10/10。 |
| 24 | A | `plugins/notes/src/ui/viewers/viewers.css:23` 在第二次从树打开甲图后隐藏树。用可见的返回和缩略图重走交替切换，再由恢复的树打开超限图。两张 PNG 使用不同像素宽度，同时核对文件身份与读到的图像。保留折叠、键盘、原图焦点、超限与减少动效断言。 | `tests/e2e/workflows/viewers.spec.ts:684` | 同 #17，共用该次 24/24 结果。 |
| 25 | A | `plugins/notes/src/ui/viewers/viewers.css:23` 在断言图片标签图标后仍隐藏树中无扩展名行。先返回图片目录恢复树，再继续原有标签图标检查及 20 轮 PDF／HTML 节点计数。 | `tests/e2e/workflows/viewers.spec.ts:773` | 同 #17，共用该次 24/24 结果。 |

定向单测逐文件使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>` 串行执行。向量单测另外将 `HUHU_KNOWLEDGE_VECTOR_RESOURCES` 指向 `/home/wta/projects/huhu-program-work/apps/desktop/resources`。启动时系统可用内存约 23 GiB，各级 cgroup 无有限内存门槛。相关分区余 136 GiB，空间占用 52%，inode 占用 16%。

## 需 Lead 运行的 E2E

| 编号 | spec | `-g` 用例名 |
| --- | --- | --- |
| 3 | `tests/e2e/knowledge/hybrid-search.spec.ts` | `M06 真实桌面向量召回限定作用域，来源修订变更后立即排除旧命中` |
| 4 | `tests/e2e/knowledge/layout-tab-menu.spec.ts` | `U01 125% 缩放下宽窄窗口的任务单栏表单、必填项与底栏可达` |
| 5 | `tests/e2e/knowledge/remembered-passages.spec.ts` | `M11 已记住原句在重开后高亮，来源侧栏可反查记忆并提示选区失效` |
| 6 | `tests/e2e/knowledge/skill-review.spec.ts` | `M10 工作台审核固定技能 hash，修改工作副本与撤证有可见状态` |
| 7 | `tests/e2e/knowledge/theme-ok-tokens.spec.ts` | `OP-D05：加载 OK 样式保持根变量，并在编辑器和浮层隔离控件重置` |
| 17 | `tests/e2e/workflows/acceptance.spec.ts` | `知识库查看器：文本 / JSON（带语法诊断）/ 图片 / SVG 直接查看，二进制只有元信息；都有“用系统应用打开”` |
| 18 | `tests/e2e/workflows/archives-tabs.spec.ts` | `E05 档案附件使用统一查看器，笔记 @ 引用与档案反链使用真实相对路径` |
| 22 | `tests/e2e/workflows/vault-commit.spec.ts` | `F04 获邀 Web 在系统拒收后可取消，按同一修订确认才永久删除` |
| 23 | `tests/e2e/workflows/viewers.spec.ts` | `F06：树、标签、引用与详情的本地图标一致，搜索打开对应文件` |
| 24 | `tests/e2e/workflows/viewers.spec.ts` | `图片查看器：折叠头图保留返回，返回图片目录恢复缩略图焦点，两张图轮流打开不串图，超限图有稳定说明` |
| 25 | `tests/e2e/workflows/viewers.spec.ts` | `F10（查看器部分）：反复打开 / 关闭 PDF 与 HTML，DOM 里的 pdfViewer / iframe 不持续增长` |

## 未完成或不确定

- 11 个真实桌面或获邀 Web 结果待 Lead 串行复验，包括 M06 在 Electron 子进程中实际加载 SQLite 扩展，以及 E05 的图片目录焦点和档案标签恢复。OP-D05 的主题竞态归因来自启动顺序和失败值的逐项匹配，候选轨迹没有设置响应时间。
- 已阅读 11 份失败上下文、其中可用的可访问性快照、`test.trace` 的步骤及相关源码。对应附件目录没有截图，11 份 trace ZIP 也只有测试步骤、源文件和文本附件，无页面帧。截图对照仍缺原始证据。
- 未运行 E2E、构建、打包、类型检查、lint、knip 或新增截图采集。工作树的这 8 个 spec 交 Lead 整合。

### Modern Web Guidance

我核对了命名区域、弹窗焦点、表单布局和主题作用域的指南，按现有的可访问名称、几何约束和样式作用域修订测试。

## Lead 验收
