# M11 全部交互、质量与交付验收

[实施票](../tasks/M11-workbench-release.md)

## 实施记录

实施提交 `bbb50789`、`015f14f4` 与回归补充 `52662504`。homecli 合并及 #18 正式名称切换为 `8f3996fa`，remote 父提交 `c2fb7714` 包含 `fa029f80`。双方使用逐字相同的 `NATIVE_HISTORY_SERVICE` 合同。工作台入口、目录用途继承、选文锚点和来源反查已实施。Lead 在统一候选逐项验收。实现核对使用确认原型 `a6d49fdd799b6f52ae6e5ebfcbd456c99830b9ce77d8377ffb90d84b483a327a`。 [原型走查记录](../prototype-review.md) · [原型固定版本](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/prototype/index.html)

| 界面 | 本轮核对与实施 |
| --- | --- |
| 全部资料、记住、审核 | 保留原文编辑和文件树、YAML 标签及受管属性。文档详情新增按准确路径查询的来源页，显示修订、hash、用途、覆盖和待接纳状态，桌面所有者可登记文件、调整用途或重新接纳。选文记住前先结算当前笔记，并随记忆记录来源身份、准确修订与锚点。候选详情复用版本差异组件，批量操作先列出逐条审核项，执行时复核选定的准确修订及证据。更正接受原因和生效时间，支持明确并存，冲突保留输入。 |
| 知识检索和核心 | 命令面板可按输入直接打开知识检索，使用当前 Vault 与主体。记忆内提供 auto、原文、Wiki、记忆及会话检索，显示已用路径、覆盖、时点、向量降级与准确版本侧栏。需要证据时显式读取其修订。L0 显示预算和引用，移出核心通过 CAS，验证快照及导航发生变化，记忆仍可读取和检索。 |
| Wiki 首页、页面、构建和来源 | 核对 Wiki 来源跳转、人工区、构建覆盖和最后成功/最近尝试、版本对比和恢复。来源侧栏反查引用该原件的获准 Wiki 修订与关联记忆。合并后对 M9b 的混合集复测，17 份文本和 1 份 PDF，首批积压 5。初次 19 次模型调用（17 次提取，831 ms），新增反证只提取 1 份、重核 1 个主题，总计 3 次模型调用（975 ms）。计时含轮询和文件操作，模型使用合成响应。 [M9b 独立候选日志与说明](M09b-wiki-maintenance.md) |
| 计划、技能与 Agent | 核对共享自动化计划和发生记录、技能固定 hash 与暂停状态、CLI/MCP 指南。Agent 接入页支持用当前权限诊断、试取有界上下文并打开能力网关。M7b 补丁 `cf959fa3` 将额度等待与持久失败重试分开，附记见 [M7b](M07b-consolidation.md)。 |
| 遗忘、恢复和导出 | 核对墓碑、进度和恢复隔离入口。组合 3 的用例验证原文先可分享、系统回收站外部还原、墓碑仍拦截检索和导出，用户原件保留。包内验证保留受管历史和工作区定义，过滤本机凭据、会话及启动申请。 |

### Linux 定向验证

| 核对 | 结果 |
| --- | --- |
| 类型检查 | `@huhu/contracts`、`@huhu/plugin-notes`、`@huhu/kernel`、`@huhu/engine`、`@huhu/vault`、`@huhu/plugin-agent-guide`、`@huhu/workbench` 各自退出 0。Notes 在最后的工作台改动和回归补充后复跑。 |
| `plugins/notes/test/knowledge-ingestion.test.ts`、`plugins/homecli/test/history-evidence-window.test.ts` | 10、8 例通过。含三 provider 夹具、原生工具回执和超过 8 个来源的自动摄入巡回。 |
| `plugins/notes/test/knowledge-recall.engine.test.ts`、`plugins/notes/test/knowledge-wiki.engine.test.ts` | 各 6 例通过。含准确来源路径、L0 CAS、来源反查 Wiki 修订、增量工作和证据拦截。 |
| `plugins/notes/test/domain-exposure.engine.test.ts` | 13 例通过。保留原能力 55 项的默认关闭断言，并核对新增 47 项以及 23 项显式可开放清单。 |
| `plugins/notes/test/knowledge-forget.engine.test.ts`、`packages/vault/test/package.test.ts` | 3、19 例通过。验证恢复与清理、受管版本与 homecli 文件的导入导出边界。 |
| `packages/workbench/test/palette.test.ts`、`packages/workbench/test/shortcuts.test.ts` | 4、2 例通过。命令面板的真实打开行为在组合 2 中待验。 |
| `plugins/notes/test/knowledge-maintenance.test.ts`、`plugins/notes/test/knowledge-maintenance.engine.test.ts` | M7b 补丁的 7、1 例在合并前通过。三个额度等待日保持失败次数，到预算恢复后提交。 |

命令统一使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm`，包检查为 `--filter <包名> run typecheck`，每次单测为 `exec vitest run <单文件>`。原始日志在 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M11-workbench-release/`，门禁摘要为 `homecli-checks.tsv` 和 `palette-checks.tsv`。初跑的重复导入、记录数预期、核心测试夹具及可选查询类型问题均有通过的复跑；各日志保留原始退出值。

### 交 Lead 在统一候选运行

| Spec | 用例 |
| --- | --- |
| `tests/e2e/knowledge/knowledge-combined.spec.ts` | M11 组合 2 同名双机历史撤权后，MCP 与 CLI 仍按同一准确版本读取 Wiki；M11 组合 3 系统回收站还原后墓碑继续约束查询、Wiki 与导出 |
| `tests/e2e/knowledge/wiki-first-build.spec.ts` | M09a Wiki 构建可查看准确来源并保留并发编辑草稿 |
| `tests/e2e/knowledge/wiki-maintenance.spec.ts` | M9b Wiki 从版本面板恢复受权修订并保留人工段落 |
| `tests/e2e/knowledge/session-persistence.spec.ts`、`tests/e2e/knowledge/session-flush.spec.ts`、`tests/e2e/knowledge/theme-ok-tokens.spec.ts` | H01 关闭无编辑笔记零次保存，单次输入只保存一次，重开读取同一内容；C06 停放恢复读盘在途时保留富文本组合输入，条件保存仍保护磁盘新版；F08：四主题的明暗色、紧凑与减少动效 |
| `tests/e2e/workflows/web-share.spec.ts`、`tests/e2e/workflows/mcp-aggregation.spec.ts` | Web 分享：两份邀请和三个浏览器会话，单份撤销与看板保存重开；其余知识协议见组合 2 与 M10 |

### Vault 与目录用途验收补充

- `ac5c4b5a` 在来源设置加入 Vault／目录用途表，文件详情显示继承范围，文件覆盖可还原。用途关闭沿祖先级联，文件明确设置的用途优先。
- 权威写入复用 M3 的修订 CAS。合成 Engine 覆盖目录与 Vault 首次规则、目录边界、自动发现、文件覆盖和恢复、重开、四类调用者以及 Wiki、受管记忆、数据包和 Git 投影。在共享锁内逐文件执行 `volta run --node 24.22.1 pnpm exec vitest run <文件>`。目录 Engine、Catalog、摄取、授权 Engine、Kernel 各通过 2、4、10、2、3 例。同一锁内对 `@huhu/contracts`、`@huhu/kernel`、`@huhu/plugin-notes` 运行 `pnpm --filter <包名> run typecheck`，均退出 0。原始记录见本票 M11 附件目录的 `task08-*.log`。
- 待 Lead 运行 `tests/e2e/knowledge/vault-purpose.spec.ts`「M11 目录用途继承和撤回同时约束桌面、邀请 Web、CLI 与 MCP」。 本轮未运行 Electron / 邀请 Web E2E、构建、打包或全量套件。Windows/macOS、真实 SSH／密钥和真实远程 HC 未验证（用户自测）。
- 界面复用现有 `DataTable`、`Dialog`、`Field` 与 `Select`。相关指南记录在 M11 附件的 `task08-web-retrieve.log`。
- 补交 `fbc71cf6`。手动摄取只写回原始记录的覆盖和断点，目录用途仍在读取时计算。恢复继承、摄取和撤回的连续旅程、目录 Engine 2 例、摄取 10 例、Contracts 与 Notes 类型检查均通过。同次提交恢复两个共享文件中暂存位置错移的语句。

### task09 选文高亮与来源反查

实施提交 `a919970d`。选文记忆储存稳定笔记身份、准确来源引用、原句及有界上下文。重开文档后，富文本、阅读及源码模式通过编辑器装饰显示已记住的选区。原句在修订中仍可定位时更新显示位置，遇到改写或歧义时提示失效。遗忘同时抑制选中文本，撤销证据用途时来源反查结果消失。

源文件详情的「关联记忆」以 `knowledge.search` 的 `sourcePath` 和 `view: "memory"` 查询，匹配当前获准原件及其证据引用，沿用权限、墓碑与分页。点击后读取准确的记忆修订。另一份笔记出现同样的原句时，来源反查保持按文件身份匹配。

锚点和 Markdown 匹配沿用 R-24，呈现文本的索引与定位沿用 R-47。正文用语义 `<mark>` 及状态文本表达。存在受管目录时，通用改名受既有授权限制，本轮重定位回归通过真实 `notes.save` 修订正文。[复用台账](../../../../../../../../docs/upstream/ledger.md)

| Linux 定向门禁 | 结果 |
| --- | --- |
| `plugins/notes/test/knowledge-source-passages.test.ts` | 3 例通过，覆盖 LF/CRLF、YAML 同词、Markdown 格式与重复原句。 |
| `plugins/notes/test/knowledge-source-passages.engine.test.ts` | 2 例通过，覆盖 Engine 重开、正文改动、失效、原句遗忘与证据用途撤销。 |
| `packages/editor/src/rich/remembered-passages.test.ts` | 2 例通过，覆盖跨格式和段落的装饰、歧义与改写保护。 |
| `plugins/notes/test/comments.test.ts` | 29 例通过。 |
| `@huhu/contracts`、`@huhu/editor`、`@huhu/plugin-notes` | 包级类型检查退出 0。 |

命令使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <单文件>` 或同锁下的 `pnpm --filter <包名> run typecheck`。原始日志在 M11 附件目录，文件名以 `task09-` 开头。

交 Lead 运行 `tests/e2e/knowledge/remembered-passages.spec.ts` 的「M11 已记住原句在重开后高亮，来源侧栏可反查记忆并提示选区失效」。Windows/macOS、真实 SSH 与密钥、真实远程 HC machine 和 release 打包未验证（用户自测）。

### 第七批知识库 E2E 复查

- 状态 — 实施完成，待 Lead 复跑。修复提交 `4655572f`。本检出执行 `git merge --no-edit main`，快进到 `1e3ac2d5` 后修复。
- `e2e-7a-5` 的 MCP 夹具调用返回 Fetch `Response`。目录用途用例按 HTTP 200 检查传输，并继续核对继承时的成功正文与撤回后的 `NOT_FOUND`。邀请 Web 的 Playwright `APIResponse` 保持其 `ok()` 用法。
- `e2e-7a-6` 的组合 2 轨迹显示修订号同时出现在侧栏的元数据行和 YAML 正文。断言现匹配带 `Wiki` 标签和分隔符的修订行，继续点击证据并核对原句。
- `e2e-7a-6` 的组合 3 轨迹等待裸 `Memories` 路径。树适配器以尾斜线表示目录。用例复用 `treeFolder` 展开所读记忆的目录，再以准确文件路径打开；受管属性只读、XDG Trash 还原、墓碑、Wiki 和 ZIP 断言均保留。
- 持共享验证锁使用 Node 24.22.1。逐文件运行 `pnpm exec vitest run <文件>`，目录用途、Wiki、遗忘 Engine 分别通过 2、6、3 例。运行 `pnpm --filter @huhu/editor exec vitest run -c vitest.vendor.config.ts src/vendor/open-knowledge/app/src/components/file-tree-adapter.test.ts`，通过 41 例。两份 spec 的 TypeScript 语法检查通过。改动限根目录的 E2E spec，无包级类型检查适用。原始日志与轨迹摘录见 M11 附件的 `task09-t242-*`。
- Lead 复跑 `tests/e2e/knowledge/vault-purpose.spec.ts`「M11 目录用途继承和撤回同时约束桌面、邀请 Web、CLI 与 MCP」以及 `tests/e2e/knowledge/knowledge-combined.spec.ts` 的组合 2 和组合 3。本轮未运行 Electron、邀请 Web E2E、构建、打包及全量套件。Windows/macOS、真实 SSH／密钥及远程 HC 未验证（用户自测）。

### 全量 Vitest 与静态检查复查

状态 — 实施完成，待 Lead 验收。检出同步到 `main@0babd8fe`。以 Lead 的 `main@6c19d729` 全量 Vitest 日志为线索，四份文件均在 Linux 逐文件复现，合计 13 例失败。

| 定向 Vitest | 单跑结果与修复 |
| --- | --- |
| `packages/contracts/test/knowledge.test.ts` | 13 通过／1 失败 → 14 通过。发现层断言更新为正式的 43 项能力，继续检查 MCP 名称唯一性和每项输入、输出的 JSON Schema 转换。 |
| `packages/vault/test/vault-index.test.ts` | 17 通过／5 失败 → 22 通过。按 U03 将夹具标签放进 YAML `tags`，覆盖字符串和数组，继续校验改名、增量刷新、搜索和反链。正文中的 `#正文词` 仍是正文。 |
| `plugins/versioning/test/knowledge-history-probe.test.ts` | 1 通过／1 失败 → 2 通过。Git `--follow` 将新文件识别为相似笔记的复制。时间线读取 NUL 分隔的状态和路径，在复制提交记录目标路径并停止，真实改名仍可追溯。生产清理回归覆盖完全相同正文，验证只清理目标和真实别名、保留另一篇的历史。 |
| `apps/desktop/test/engine-supervisor.test.ts` | 1 通过／6 失败 → 7 通过。Electron app mock 补齐 `getAppPath`，分别断言开发和安装环境传入的向量资源路径，原有退出、附件、OAuth 和系统删除断言保留。 |

- 提交 — 三组夹具 314cd3ea、影子 Git 94353e4c、静态检查 3e12f682。
- 定向补充回归另通过 41 例，含影子历史、Notes 召回／真实 CLI 与 MCP SDK／遗忘／Wiki、Editor 装饰与文件树、Kernel 知识授权。
- 修复 Lead 列出的 oxlint、Knip、stylelint、CSS 层级与类名归属问题。Notes 声明固定的 `tsx@4.23.15` 测试依赖并经包入口解析，锁文件仅增加 Notes 的 importer 依赖。Vault 相对路径正则有一处带原因的行级 `no-control-regex` 例外，保留对 C0 控制字符的拒绝。
- Editor 在现有 `@layer modules` 定义并生成 `.editor-remembered-passage`，两种编辑模式继续用 `<mark>`，同步 E2E 选择器。已查阅 Modern Web Guidance 的 `css` 和 `highlight-text-ranges`。
- Linux 单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <单文件>`。同锁、同 Node 对 `@huhu/contracts`、`@huhu/vault`、`@huhu/plugin-versioning`、`@huhu/desktop`、`@huhu/editor`、`@huhu/kernel`、`@huhu/plugin-notes` 逐包 `pnpm --filter <包名> run typecheck`，全部退出 0。改动文件的 `pnpm exec oxlint -c oxlint.json <文件…>` 和两份 CSS 的 stylelint 通过。原始日志见 M11 附件 `task10-t242-*`。
- Lead 在整合候选复跑全量 Vitest、lint、Knip 和 `tests/e2e/knowledge/remembered-passages.spec.ts`「M11 已记住原句在重开后高亮，来源侧栏可反查记忆并提示选区失效」。Worker 未运行这些检查及构建、打包。Windows/macOS、真实 SSH／密钥、远程 HC machine 与 release 打包未验证（用户自测）。

### 最终候选 Notes 类名与测试依赖

- 状态 — 实施完成，待 Lead 验收。检出快进到包含格式化的 `main@90936598`。
- `562c12da` 将 Notes 的 20 个类名统一到 `notes-` 前缀，覆盖清单中的 35 处 CSS 选择器，同步 TSX 引用和 Wiki 首次构建的 Playwright 选择器。反向替换类名后，CSS 与候选基线逐字相同。
- `d6e14084` 将内联的 `createRequire(...).resolve("tsx")` 改为可静态识别的 `require.resolve("tsx")`。使用本机 Knip 的调用解析器直接比对该文件，旧写法未产生依赖记录，新写法记录了 Notes 测试直接使用的 `tsx`。正式清单与锁文件继续声明同一测试依赖 `tsx@4.23.15`。`pnpm install --frozen-lockfile` 退出 0。
- Linux 持共享验证锁并使用 Node 24.22.1。逐文件 `pnpm exec vitest run <文件>`，`plugins/notes/test/knowledge-context-client.engine.test.ts` 1 例通过，`plugins/notes/test/explorer-deps.test.ts` 11 例通过。`pnpm --filter @huhu/plugin-notes run typecheck`、改动文件的 oxlint 与 oxfmt、`notes.css` 的 stylelint 均退出 0。
- `node scripts/check-css-classes.mjs` 已清除 Notes 告警，候选上仍报告 `plugins/ssh/src/ui/WorkspaceLayout.tsx:36` 的 `ssh-workspace-tabstrip` 缺失定义。原始日志见 M11 附件目录 `task11-t242-*`。
- Lead 在合并后的候选复跑全仓 lint 和 Knip，以及 `tests/e2e/knowledge/wiki-first-build.spec.ts`「M09a Wiki 构建可查看准确来源并保留并发编辑草稿」。Windows/macOS、真实 SSH／密钥、真实远程 HC machine 与 release 打包未验证（用户自测）。

### 最终候选全量 E2E 知识域复查

- 状态 — 六例的 spec 修订已提交，待 Lead 复跑。H06/F10 的资源回归仍待实际对象保留证据。同步基线为 `main@cc6b4b6f`。
- `25428a8b` 修订隐藏路径旅程、两种草稿重开场景、首页最近笔记、命令面板按身份打开和详情关联六例。保持原有磁盘、授权、身份、键盘导航和版本写入断言。A02 的双链从已出现 DOM 改为等待目标解析完成后按 Enter，待候选排除产品侧导航回归。
- `f179fbb4` 在原 F10 监听器或 DOM 节点预算超限时附加 `leak-dom-counters.json`，输出文档计数与滞留的脱离 DOM 根。原候选 100→200 轮增加 2,000 个 JS 监听器及 18,800 个 DOM 节点，各编辑器的活跃实例计数已归零。原 200 轮默认值和各预算断言保留。
- 持共享锁、Node 24.22.1 逐文件检查。Vendor Wiki 激活、Workbench 命令面板、Notes 文档会话、文件树依赖与 PDF 生命周期依次通过 12、4、119、11、3 例。四份 spec 的定向 oxlint 和 oxfmt 均通过。日志、原 trace 摘录和回告用例清单见 M11 附件 `task12-t242-*` 与 `report12.md`。
- Lead 先以 `LEAK_ROUNDS=20 pnpm e2e tests/e2e/knowledge/leak.spec.ts -g 'H06 / F10'` 定位保留对象，修复后按默认 200 轮验收。其余六例在整合后的 Linux 候选复跑。Windows/macOS、真实 SSH／密钥、真实远程 HC machine 与 release 打包未验证（用户自测）。

### 最终候选复跑后的 A02 与 F10 接续

- Lead 在 `main@70102ff1` 复跑，C06 两例及工作流三例均通过。A02 的 Wiki chip 停在 `unresolved`，确认进入产品修复。Explorer 与编辑器都更新 OK 共享页面缓存，Explorer 缺少 `/api/pages` 宿主路由，因此会发布空页面集合。
- `e18b4ca6` 为 Explorer 增加从获准 Markdown 清单生成的页面路由。页面与文档清单并发读取时复用同一次请求，`hiddenPaths` 仍只用于树列举。新增回归先证实旧路径返回空集合，修正后通过，继续核对隐藏目录不显示、全路径双链仍解析以及读请求只执行一次。
- F10 的 20 轮确认监听器增长 160（预算 50）。`leak-dom-counters.json` 已从 Lead 的 `c3-e2e-leak20` 轨迹 ZIP 提取。脱离 DOM 的根主要是 20 棵 Notes 文档及 41 棵 TabStrip 标签项。汇总只能识别被保留的对象类别，保留路径待堆快照。`9a0db337` 将诊断 JSON 另写为独立文件，增加按需堆快照输出。
- Node 24.22.1 持共享锁逐文件验证。Host Files、Host Fetch Scope、Vendor Wiki 激活和 Notes Explorer 依次通过 20、6、12、11 例。Editor 包级 typecheck 和三份变更文件的 oxlint、oxfmt 通过。原始结果位于 M11 附件 `task12-followup-*`。
- Lead 在包含修复的候选复跑 `tests/e2e/knowledge/journey.spec.ts` 的 A02/A03/OP-D11 用例。在 F10 诊断候选执行 `LEAK_ROUNDS=20 LEAK_HEAP_SNAPSHOT=1 pnpm e2e tests/e2e/knowledge/leak.spec.ts -g 'H06 / F10'` 并回传本机堆快照路径。F10 产品根因与默认 200 轮验收待完成。

### F10 过渡节点泄漏修复

- Lead 的 `c5-leak-heap` 在产品基线 `ee2be0d7` 重现 20 轮增长 160 个监听器（预算 50）。堆中二者共用的保留路径为 React Aria 3.53.1 的 `transitionsByElement` Map → 模式指示器或标签关闭按钮 → 脱离 DOM 的笔记或标签子树。提取的根路径见本票附件 `task12-heap-retainers.log`。原快照留在 Lead 的 `c5-leak-heap` 结果目录。
- `38c6612c` 将修复应用到 React Aria 现有发行包的 ESM、legacy-module 和 CJS。保持监听至同元素最后一个属性完成或取消。过渡活跃期间观察 DOM 移除，主动清理脱离节点、监听器及已无须等待的回调，过渡清空后断开观察器。锁文件仅增加既有 3.53.1 的补丁哈希及引用。 [复用台账](../../../../../../../../docs/upstream/ledger.md#u02-共享日期组件)
- 两个新增回归在原发行包上均失败。打补丁后，Node 24.22.1 下持共享锁运行 `pnpm exec vitest run packages/ui/test/date-fields.test.tsx`，11 例全部通过。UI 包级 typecheck、变更文件的定向 oxlint 和 oxfmt，以及冻结锁文件离线安装均通过。原始日志见本票附件 `task12-heap-*`。
- 待 Lead 安装补丁依赖、重建统一候选后复跑 `tests/e2e/knowledge/leak.spec.ts` 的 H06 / F10 默认 200 轮。A02 仍按 Lead 安排复跑。

### 待统一候选验收与用户自测

- 目录继承的实现与待跑 E2E 见上文「Vault 与目录用途验收补充」。
- Worker 未运行 Electron 或邀请 Web E2E、三平台安装包、全量套件。Lead 需复跑同一候选的 U01–U15、窄窗与中文输入、主题与焦点、草稿与断连恢复。组合用例已写入，结果待运行。
- K24 的冻结原文基线与 M9b 的混合库各自有数据。相同候选中 raw、Wiki、auto 的引用正确率、过期率、缺口率、更新成本、时延和资源对照仍待采集。
- Windows x64、macOS arm64、release 安装包、真实 SSH 主机与密钥、真实远程 HC machine 及其真实模型质量，未验证（用户自测）。

### 验收矩阵逐项索引

先前里程碑结果绑定各自候选。表中的 Lead 项须在统一候选复核。

| 编号 | 证据与待验内容 |
| --- | --- |
| A01 | [M04](M04-unified-read-memory.md) 跨 CLI/MCP 的同一 Markdown 与桌面保存分两例；task09 验证选文锚点重开恢复；Lead 对照同实体与离线。 |
| A02 | [M02](M02-publication.md) 快照发布/重建；[M04](M04-unified-read-memory.md) 精确读与新鲜度。 |
| A03 | [M02](M02-publication.md) CAS；[M08](M08-time-forget-restore.md) 时间线；M11 更正冲突保稿，三方并发待 Lead。 |
| A04 | [M02](M02-publication.md) 持久回执；[M03](M03-authorization.md) 当前权限投影和重放。 |
| A05 | [M02](M02-publication.md) knowledge-publication 持久发布故障注入与重开。 |
| A06 | [M01](M01-sources-governance.md) knowledge-catalog 坏 YAML、未来 schema、移动与碰撞。 |
| A07 | [M01](M01-sources-governance.md) 未接纳字段；[M03](M03-authorization.md) 资源授权旁路回归。 |
| A08 | [M02](M02-publication.md) 只读拒绝持久写；[M03](M03-authorization.md) 获邀 Web 与治理。 |
| A09 | [M02](M02-publication.md) 清索引重建；[M08](M08-time-forget-restore.md) 治理与墓碑恢复，整候选复测。 |
| A10 | [M02](M02-publication.md) OperationLog 保留期与重建；[M08](M08-time-forget-restore.md) 物理清理的权威边界。 |
| A11 | [M05](M05-evidence-ingestion.md) 自动条件与撤权后拒收，[M07a](M07a-knowledge-plans.md) 计划启停。 |
| A12 | [M04](M04-unified-read-memory.md) 候选接纳/拒绝；[M07b](M07b-consolidation.md) 原证据替换；Lead 审核 UI。 |
| A13 | [M05](M05-evidence-ingestion.md) 文本注入隔离；[M07b](M07b-consolidation.md) 整理候选审查。 |
| A14 | [M05](M05-evidence-ingestion.md) 会话同根；[M07b](M07b-consolidation.md) Wiki 与原文同根；[M09b](M09b-wiki-maintenance.md) 同内容复用。 |
| A15 | [M05](M05-evidence-ingestion.md) 回声、非用户提示及工具回执边界；[M07b](M07b-consolidation.md) 引用使用信号。 |
| A16 | [M07b](M07b-consolidation.md) 锁定核心、更正与替换；Lead 运行 memory-maintenance.spec.ts。 |
| A17 | [M04](M04-unified-read-memory.md)/[M10](M10-skills-clients.md) 有限上下文和累计预算；M11 核心视图。 |
| A18 | [M04](M04-unified-read-memory.md) 准确版本与证据窗口；[M05](M05-evidence-ingestion.md) 脱敏；[M09a](M09a-first-wiki.md) Wiki 引用侧栏；task09 来源反查和选文自动重定位。 |
| A19 | [M05](M05-evidence-ingestion.md) 205 条/4 MiB 三 provider 夹具；实际远端未验证（用户自测）。 |
| A20 | [M05](M05-evidence-ingestion.md) checkpoint/追加/轮转及 #19 05 固定原生窗口夹具。 |
| A21 | [M06](M06-hybrid-search.md) 授权候选前筛；Lead 运行 hybrid-search.spec.ts。 |
| A22 | [M00](M00-baseline.md) 冻结词法；[M06](M06-hybrid-search.md) 本地混合检索；Lead 补候选中文定位与输入法。 |
| A23 | [M00](M00-baseline.md) BM25 固定排名；[M06](M06-hybrid-search.md) RRF 和向量分组。 |
| A24 | [M06](M06-hybrid-search.md) knowledge-search-index 撤权期间丢弃延后 embedding。 |
| A25 | [M06](M06-hybrid-search.md) 空间变更、精确余弦与离线词法降级。 |
| A26 | [M06](M06-hybrid-search.md) rebuild 变更、取消和旧代次保全。 |
| A27 | [M05](M05-evidence-ingestion.md) evidence-ingestion 脱敏、旧引用与分页守卫；task09 验证撤销证据用途后反查隐藏、遗忘抑制选文。 |
| A28 | [M03](M03-authorization.md) 权限边界、Web/CLI/MCP 交叉验证；[M05](M05-evidence-ingestion.md) 历史隔离。 |
| A29 | [M08](M08-time-forget-restore.md) knowledge-forget.engine 双时态与迟到更正。 |
| A30 | [M07b](M07b-consolidation.md) 不同作用域/有效区间；[M08](M08-time-forget-restore.md) 重叠更正与共存。 |
| A31 | [M03](M03-authorization.md) 重放、[M05](M05-evidence-ingestion.md) 游标、[M08](M08-time-forget-restore.md) 旧修订与墓碑。 |
| A32 | [M08](M08-time-forget-restore.md) 清理步骤与备份；M11 组合 3 验证 read/search/L0/Wiki/share。 |
| A33 | [M05](M05-evidence-ingestion.md) 提取撤权；[M06](M06-hybrid-search.md) 向量 fence；[M08](M08-time-forget-restore.md)/[M09b](M09b-wiki-maintenance.md) 发布守卫。 |
| A34 | [M08](M08-time-forget-restore.md) Linux 回收站与恢复权限；M11 组合 3；Git 签收见 [M09b](M09b-wiki-maintenance.md)。 |
| A35 | [M08](M08-time-forget-restore.md) 本地备份恢复与隔离重授权；三平台未验证（用户自测）。 |
| A36 | [M08](M08-time-forget-restore.md) 即时阻断与清理；[M10](M10-skills-clients.md) 技能撤权/遗忘通过；M11 组合 2/3。 |
| A37 | [M03](M03-authorization.md) 共享读取和受管资源保护，含模块停用；[M08](M08-time-forget-restore.md) 包/历史。 |
| A38 | [M03](M03-authorization.md) 资源组 revision/CAS，交错 SSH/知识配置由 Lead 组合 4。 |
| A39 | [M10](M10-skills-clients.md) 确实调用 CLI/SDK，过期、换身份、失败与旧响应丢弃。 |
| A40 | [M08](M08-time-forget-restore.md) 清理报告；[M10](M10-skills-clients.md) 接入说明列出外部副本和在途请求。 |
| A41 | [M07a](M07a-knowledge-plans.md) 共享计划；Lead 运行 knowledge-plans.spec.ts。 |
| A42 | [M07a](M07a-knowledge-plans.md) 月份计划、重启不自建与暂停手动；[M07b](M07b-consolidation.md)。 |
| A43 | [M07a](M07a-knowledge-plans.md) 防旧 lease；[M07b](M07b-consolidation.md) 处理重试/等待额度；[M02](M02-publication.md) 持久发布。 |
| A44 | [M07a](M07a-knowledge-plans.md) 模型与材料预算；[M07b](M07b-consolidation.md) 失败重试/DLQ；[M09a](M09a-first-wiki.md) 部分覆盖。 |
| A45 | [M09b](M09b-wiki-maintenance.md) 重审路由、增量和 no-op，签收见该票与 wiki-maintenance.spec.ts。 |
| A46 | [M09a](M09a-first-wiki.md) 旧来源阻断；[M09b](M09b-wiki-maintenance.md) fence/增量；M11 组合 2。 |
| A47 | [M09a](M09a-first-wiki.md) 未保存草稿与三方 override；Lead 运行 wiki-first-build.spec.ts。 |
| A48 | [M09a](M09a-first-wiki.md) 准确证据；[M09b](M09b-wiki-maintenance.md) 版本恢复时复核授权。 |
| A49 | [M07b](M07b-consolidation.md) 同根引用；[M09a](M09a-first-wiki.md) Wiki 发布和 [M09b](M09b-wiki-maintenance.md) 去重。 |
| A50 | [M07a](M07a-knowledge-plans.md) 取消/退出与计划；[M07b](M07b-consolidation.md) 受管运行统一 Automations。 |
| A51 | [M10](M10-skills-clients.md) knowledge-skills.engine 精确 hash、撤权、外部草案不可见。 |
| A52 | [M10](M10-skills-clients.md) 技能约束与导出过滤；[M08](M08-time-forget-restore.md)/[M09b](M09b-wiki-maintenance.md) Git 受管排除。 |
| A53 | [M02](M02-publication.md) 回执；[M04](M04-unified-read-memory.md)/[M10](M10-skills-clients.md) CLI 可在 MCP 关闭时调用；M11 组合 2。 |
| A54 | [M03](M03-authorization.md) 模块停用与授权交集；[M10](M10-skills-clients.md) 工具/资源发现。 |
| A55 | [M04](M04-unified-read-memory.md)/[M10](M10-skills-clients.md) 真实 CLI/SDK；M11 组合 2/3。真实 provider/远端未验证（用户自测）。 |
| A56 | U01–U03 界面基线、M11 新面板与正文标记；Electron/获邀 Web、窄窗、主题、IME 交 Lead。 |
| A57 | [M00](M00-baseline.md) 两规模固定词法、[M06](M06-hybrid-search.md) 向量及资源基线；同候选冻结语料完整指标待 Lead。 |
| A58 | [M00](M00-baseline.md) Linux utilityProcess 载入、[M06](M06-hybrid-search.md) 本地混合检索；三平台安装包未验证（用户自测）。 |
| A59 | [M00](M00-baseline.md)/[M01](M01-sources-governance.md)/[M06](M06-hybrid-search.md)/[M08](M08-time-forget-restore.md)/[M09a](M09a-first-wiki.md)/[M09b](M09b-wiki-maintenance.md)/[M10](M10-skills-clients.md) 源码固定提交链接，见 docs/upstream/ledger.md。 |
| A60 | M11 持锁定向核验；同候选全量及 worker/检出回收由 Lead。 |
| A61 | [M08](M08-time-forget-restore.md) 清理本机影子历史/对象/快照；[M09b](M09b-wiki-maintenance.md) 同步排除和远端边界。 |
| A62 | [M04](M04-unified-read-memory.md) 工具/资源/bootstrap 累加预算；[M05](M05-evidence-ingestion.md) 窗口；[M10](M10-skills-clients.md) CLI/SDK 生命周期。 |
| A63 | [M05](M05-evidence-ingestion.md) 注入隔离；[M07b](M07b-consolidation.md) 整理证据门槛；[M10](M10-skills-clients.md) 技能敏感数据检查。 |
| A64 | [M07b](M07b-consolidation.md) cite 使用与同根；[M10](M10-skills-clients.md) 复跑 Recall 确认重建失效。 |
| A65 | [M04](M04-unified-read-memory.md)/[M10](M10-skills-clients.md) 工具/资源/prompt 共享预算；Lead 运行 task-journey.spec.ts 受控工具。 |
| A66 | [M08](M08-time-forget-restore.md) 遗忘 Wiki 原句并留人工内容；[M09b](M09b-wiki-maintenance.md) Git 排除；M11 组合 3。 |
| A67 | [M01](M01-sources-governance.md) 碰撞预览、接纳取消；[M03](M03-authorization.md) 停用仍保护。 |
| A68 | [M03](M03-authorization.md) governance.spec.ts；Lead 复核两个受限 Web 身份、事件/草稿和重连。 |
| A69 | [M03](M03-authorization.md) 回执与重放；[M08](M08-time-forget-restore.md) 删除门槛；Lead 同候选复核写后撤权。 |
| A70 | [M08](M08-time-forget-restore.md) knowledge-forget.engine 包恢复与 share 策略；M11 组合 3。 |
| A71 | [M07a](M07a-knowledge-plans.md) 确认同回执与手动一次；[M07b](M07b-consolidation.md) 额度等待后恢复。 |
| A72 | [M09b](M09b-wiki-maintenance.md) Git 同步导出及待推祖先；M11 share 入口核对。 |
| K01 | [M01](M01-sources-governance.md) Notes ID 移动、同内容座标和原件；[M05](M05-evidence-ingestion.md) 附件/会话。 |
| K02 | [M01](M01-sources-governance.md) coverage 与格式失败；[M05](M05-evidence-ingestion.md) 长材料门槛，[M09b](M09b-wiki-maintenance.md) 部分覆盖。 |
| K03 | [M04](M04-unified-read-memory.md) 原文/记忆；[M07b](M07b-consolidation.md) Wiki/原文同根；M11 组合 2。 |
| K04 | [M01](M01-sources-governance.md) 嵌套 Wiki 进入现有 Vault；[M09a](M09a-first-wiki.md) 编译/侧栏；[M09b](M09b-wiki-maintenance.md) 回滚与同步。 |
| K05 | [M04](M04-unified-read-memory.md) 离线原文及 CLI/MCP 开关；[M07a](M07a-knowledge-plans.md) 未配置模型诊断；M11 Agent 面板。 |
| K06 | M11 组合 2 指定真实 SDK/CLI 的 discover、auto、Wiki 与准确原文。 |
| K07 | [M04](M04-unified-read-memory.md)/[M10](M10-skills-clients.md) 自省工具及知识资源/bootstrap；M11 组合 2。 |
| K08 | [M09a](M09a-first-wiki.md) 并发编译保护与单 publication；[M02](M02-publication.md) 一写入者。 |
| K09 | [M09a](M09a-first-wiki.md) 故障、取消和 manifest；[M09b](M09b-wiki-maintenance.md) 部分覆盖及续处理。 |
| K10 | [M09b](M09b-wiki-maintenance.md) 新证据重审旧主题；Lead 运行 wiki-maintenance.spec.ts。 |
| K11 | [M09b](M09b-wiki-maintenance.md) 原文改主题和 no-op 审计；Lead 运行 wiki-maintenance.spec.ts。 |
| K12 | [M09a](M09a-first-wiki.md) 并发/源变更；[M08](M08-time-forget-restore.md) 遗忘；[M09b](M09b-wiki-maintenance.md) 根据输入集合再核。 |
| K13 | [M01](M01-sources-governance.md)/[M02](M02-publication.md) 后台发现与恢复；[M04](M04-unified-read-memory.md) 新鲜度预算；[M08](M08-time-forget-restore.md) 还原。 |
| K14 | [M09a](M09a-first-wiki.md) stale 与 required/allow_stale；M11 搜索路由提示。 |
| K15 | [M08](M08-time-forget-restore.md) 原句撤销保留独立支持；[M09b](M09b-wiki-maintenance.md) 重新编译/同步验证。 |
| K16 | [M09a](M09a-first-wiki.md) 人工与生成分区、保护未保存草稿；[M09b](M09b-wiki-maintenance.md) 回滚治理。 |
| K17 | [M01](M01-sources-governance.md) 精确修订锚点；[M04](M04-unified-read-memory.md)/05 准确读取；M11 组合 2。 |
| K18 | [M05](M05-evidence-ingestion.md) fork/原句；[M07b](M07b-consolidation.md) 同根；[M09b](M09b-wiki-maintenance.md) 内容缓存按 hash。 |
| K19 | [M08](M08-time-forget-restore.md) 本机清理和入口阻断；[M10](M10-skills-clients.md) 原句导出过滤；M11 组合 3。 |
| K20 | [M02](M02-publication.md) 原子发布；[M09a](M09a-first-wiki.md) 同一 manifest；[M09b](M09b-wiki-maintenance.md) 回滚产生受控新发布。 |
| K21 | [M04](M04-unified-read-memory.md)/[M10](M10-skills-clients.md) Agent Guide 与 bootstrap；[M05](M05-evidence-ingestion.md) 隔离输入，[M09a](M09a-first-wiki.md) 受模板约束的 USAGE。 |
| K22 | #19 05 双机 fixture 与 [M05](M05-evidence-ingestion.md) consumer；M11 组合 2；真实远端及 provider 未验证（用户自测）。 |
| K23 | U03 editor-s3-properties 与 system-deletion；M11 组合 3。 |
| K24 | [M00](M00-baseline.md) 固定语料与模型预算；候选 raw/Wiki/auto 对照及完整指标待 Lead。 |
| U01 | [M04](M04-unified-read-memory.md) unified-recall.spec.ts 保存事实/实际 Markdown；task09 的选文重开与正文高亮交 Lead 在同一候选运行。 |
| U02 | [M05](M05-evidence-ingestion.md) 摄取与来源撤权；[M07b](M07b-consolidation.md) 提案复核；[M04](M04-unified-read-memory.md) 拒绝防重复与 M11 审核对照。 |
| U03 | [M08](M08-time-forget-restore.md) 有效时点/获知时点；M11 更正输入、冲突后保稿与时间线。 |
| U04 | [M02](M02-publication.md) CAS；U03 文档属性；[M09a](M09a-first-wiki.md) 草稿保全；M11 更正冲突与主线测试。 |
| U05 | [M04](M04-unified-read-memory.md)/[M10](M10-skills-clients.md) snapshot/read/cite；[M05](M05-evidence-ingestion.md) 会话证据；M11 知识检索、核心视图和来源侧栏反查关联记忆。 |
| U06 | [M09a](M09a-first-wiki.md) 准确来源；[M09b](M09b-wiki-maintenance.md) 增量导航；Lead 运行 wiki-first-build 和 wiki-maintenance。 |
| U07 | [M08](M08-time-forget-restore.md) 遗忘/清理/备份；[M10](M10-skills-clients.md) Skills；M11 组合 3。 |
| U08 | [M03](M03-authorization.md) 治理及目录继承 CAS；M11 目录继承组合用例已写入；[M05](M05-evidence-ingestion.md) 同名历史；M11 组合 2，Web 双身份交 Lead。 |
| U09 | [M07a](M07a-knowledge-plans.md)/[M07b](M07b-consolidation.md) 统一计划、暂停手动运行和删除后保持；Lead 运行 knowledge-plans。 |
| U10 | [M02](M02-publication.md) 索引删除重建；[M08](M08-time-forget-restore.md) 恢复隔离；组合 3 的系统回收站还原。 |
| U11 | [M07b](M07b-consolidation.md) 双独立经验产草案；[M10](M10-skills-clients.md) 哈希绑定；Lead 运行 skill-review。 |
| U12 | [M10](M10-skills-clients.md) 真实 CLI/SDK；M11 Agent 接入/查询和组合 2。 |
| U13 | [M09a](M09a-first-wiki.md) 原文献；[M09b](M09b-wiki-maintenance.md) 新材料主题路由；Lead 运行 wiki-maintenance。 |
| U14 | [M09a](M09a-first-wiki.md) stale fallback；[M09b](M09b-wiki-maintenance.md) 影响范围增量；M11 路由与降级解释。 |
| U15 | [M09a](M09a-first-wiki.md) wiki-first-build 草稿与准确来源；[M09b](M09b-wiki-maintenance.md) override 和受控版本恢复。 |

## Lead 验收

**Linux 整合候选通过；三平台安装包与真实模型对照待用户自测**（2026-12-01，Lead）`main@544b6629` 统一候选：`c12-static.log`（lint/knip/format/devevidence/ok-patches/sync-version/notices 全 0）、`c12-typecheck.log`（25 包串行 0 错误）、`c12-build.log`（含 `check:ok-css` 0 错误）、全量 Vitest（`c12-vitest.log` + `544b6629` 2783/2783 通过）、Vendor Vitest（`c12-testvendor.log` 526 文件 9148/9148 通过）。E2E：`c12-e2e-combined.log`（组合 2、组合 3 通过）、`c12-e2e-grants.log`（M03 授权通过）、`c12-e2e-u09-1.log`（U09 知识库 18/18 通过）、`c8-e2e-leak200.log`（F10 200 轮 2/2 通过）、`c7-e2e-journey.log`（A02/A03/OP-D11 2/2 通过）、`c4-e2e-f07.log`（F07 15/15 通过）、`c2-e2e-knowledge-{1..4}.log` 与 `c3-e2e-{rest,ux}.log` 全知识库用例通过。未验证（用户自测）：Windows x64 / macOS arm64 / Linux x64 release 安装包、§22.2 真实模型 raw/Wiki/auto 正式对照、真实远程 HC machine。
