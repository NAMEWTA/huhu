# 工作台整批交付证据

## 2026-12-30 01:40 · 顾问复核：q815a 终态、分支核对与 11 插件口径对齐

只读复核主检出 `178e2d92ab048bb509e7deffc2fc0567fcd325e4`、三个额外工作树及 D 盘运行原件（零产品代码修改）。

- **分支与指纹复核**：[分支登记](branches.tsv)共 845 条唯一分支头，本地整合线 `178e2d92a` 含 **845/845**，远端整合线 `4002c21b5` 含 **836/845**，本地及远端 `main`（`e39ebed98`）均含 **396/845**（尚差 449 条待终验合回）。A 原型 `32a9bf4d`（8 文件）与 B2 原型 `60eba7ee`（14 文件）SHA-256 现场复核一致；`sync-version.mjs --check` 为 `0.0.23`；`check-development-evidence.mjs` 58 项变更、731 对票据与报告通过。
- **`q815a` 预演终态（在 `wt-owner-ssh-26` 上基于 `178e2d92a` 叠加 15 文件差异执行，尚未提交合入）**：
  - `q815a-deadline` 7/7、`q815a-slot` 5/5、`q815a-mixed` 1/1 通过。
  - `q815a-automations`（28/28 文件）：**220 过 / 0 败 / 0 跳过**，JSON SHA-256 `04680bac9b6fb0235b3edf14fce017f5b6065b1d99f0bfad1ca0014466fec8ce`。
  - `q815a-notes`（84/84 文件，01:08:26 结束，耗时 4,176.12s）：**938 过 / 3 败 / 2 跳过**，JSON SHA-256 `1413c493e6b615990c617235ad80ce96fed7731b8747155dc9b0457452718901`。原 Wiki 混合资料集失败已修复（`knowledge-wiki.engine.test.ts` 15/15 全绿）；剩余 3 败均为 D 盘 SATA 机械盘下的持久化/启动等待超时（`knowledge-ingestion.test.ts:563` 的 `firstJob`、`knowledge-publication.test.ts:185`、`reference-create.engine.test.ts:36`），详见 [A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md)。
- **内置插件口径对齐**：整合线已于 `43da770f5` 合入独立内置插件 `tools`（默认禁用），当前内置插件登记与清单门禁实际核验 **11 插件、688 能力无漂移**（替代早期 A11 记录的 10 插件 / 684 能力）。
- **核心架构与 SLO 审查结论**：见 [工作台独立审查](review.md) 与 [最新交接](handoff.md)。

## 2026-12-29 23:46 · 任务与自动化预演

整合 `761cc9851da1bba24b55e56a714a29d368310f9c`，登记 845 条分支头，本地整合线均包含。当前本地主线和远端跟踪主线各含 396、396 条。未做正式推送。任务与自动化两个插件共 917 过、0 败、2 跳过。知识库首轮 19 项失败和 2 项跳过另列。见 [A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md) 与 [A23 目录复验](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md)。

## 2026-12-29 22:34 · 远端首败与本机三插件

[最新整合 CI](https://github.com/NAMEWTA/huhu/actions/runs/52464691186) 对应 `4002c21b5`，9 个已运行的实机分片共 63 次失败、53 个不同用例，另有三项第一片前置失败和一项来源校验失败。分片数据与恢复方法见 [A23](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md)。当前 `5b9e50a6e` 已调整错放的跨项目证据，保留原件。自动化插件在 `d4b597fe1` 212 过、1 败，见 [A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md)。

## 2026-12-29 22:13 · 任务插件整组首败

`d4b597fe1be89d48b18c242bd8a845d038b07856` 在 Windows D 盘独立桌面完整收集任务插件 35 个文件，658 过、46 败、2 跳过。分类、时限和报告摘要见 [A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md)。保留同版自动化与知识库串行排期。

## 2026-12-29 22:00 · 首建索引对照

`d4b597fe1be89d48b18c242bd8a845d038b07856` 的干净预演树在 D 盘独立桌面执行 6 次 2,001 篇新库诊断，A、B 各 3 过，0 败。核对实际线程选择和主线程打开次数，数据不足以变更门槛。详见 [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)。严格冷启仍失败。

## 2026-12-29 21:56 · 断订后恢复

`fix/notes-reconnect-selection-20261229` 起点 `d87e2a6e8dc89a5d4e8cfcc4d55b23dec51e9cf3`。第一亲 `728339d308ff8f00d7aad2a83d24eca892942028`，第二亲 `1b084e4b48ca3b049bc4a04cd3714fe182d684a4`，合并 `d4b597fe1be89d48b18c242bd8a845d038b07856`，树 `ca276f7e5642a7eae370c26140e6eb81cb028d4e`。88 项定向通过，预演树另验 66 项，实机 2/2。见 [B06](../2026-12-22-git-graph-and-vault-files/evidences/06-agents-tree.md)。[登记](branches.tsv)的最终提交整合线含 844 条，主线两端各 396 条，远端整合线含 836 条。

## 2026-12-29 21:50 · 看板与目录

`fix/single-card-glint-20261229` 由 `5b2cf0d8a39f362486b25504bc256bb100d3781f` 分出。第一亲 `d87e2a6e8dc89a5d4e8cfcc4d55b23dec51e9cf3`，第二亲 `d912956f78deaeed0976392fdc892e3b064e7fe8`，合并 `178a8a487be7ab0d0c09b60f0eb94b8536dd07cc`，树 `cbe2c3c3788987bb1a071252a329bfcd3d09f0f2`。37 过、实机 2 过、轨迹 1 过，预演树另验 19 过和 5 过。首败与测量边界见 [A18](../2026-12-22-product-perfection-overhaul/evidences/18-command-palette-q2a-dynamic-island-and-motion.md)。[登记](branches.tsv)的最终提交整合线含 843 条，主线两端各 396 条，远端整合线含 836 条。

## 2026-12-29 21:41 · 同一主体撤权与规模夹具

`fix/notes-restore-authority-20261229` 从 `aa2b01d7c2902bbc2703e2fec3a1abd749630988` 分出。第一亲 `54ec8aa5fc0b167d56f9486a889b497edee06f9a`，第二亲 `29a891618250a6bacd40f5cbdbc5d8dcfb9fcd2c`，合并 `ca1ef0b9b619fd292901a3a2e39bb3b6c40c52e9`，预演与提交树 `ebf808e7f3cfd7769e9e575701da6bbb9ef4693e`。定向 82 过、桌面 3 过，合并前另验 52 过和实机 1 过。见 [B06](../2026-12-22-git-graph-and-vault-files/evidences/06-agents-tree.md) 和 [A23](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md)。[登记](branches.tsv)的最终提交在整合线、主线、本机远端主线和远端整合线分别包含 842、396、396、836 条。未进行云端验收。

## 2026-12-29 21:33 · 邮件同步进度

整合线 `903eaf6f96b7848cbf0e55bcf4bd4ee08191ed4a`，与 Windows 独立桌面运行的 11 文件逐个比对。保留 4 次反例，最终单测 12 过、实机 2 过，0 败、0 跳过。详见 [A18](../2026-12-22-product-perfection-overhaul/evidences/18-command-palette-q2a-dynamic-island-and-motion.md)。分支登记未变，整合线含 841 条，主线两端各 396 条。

## 2026-12-29 21:04 · 搜索取消与回焦

`fix/workbench-search-input-20261229` 由 `0e39033ea394c810bf7bf786148ddb4c85757855` 分出，最终 `7bf835eb91fb318473fa1f81020ee351bf6f4041`，为 `7fcd3fe375d249ba983bd58ec9081c120f62c41f` 的第二亲，第一亲 `aa2b01d7c2902bbc2703e2fec3a1abd749630988`。核对预演树与合并树相同和 16 份文件哈希，定向 72 过、64 未选，合并前另验 46/46，两次独立桌面各 3/3。首败、命令及限制见 [A18](../2026-12-22-product-perfection-overhaul/evidences/18-command-palette-q2a-dynamic-island-and-motion.md)。按[登记](branches.tsv)整合线含 841 条，`main` 和 `origin/main` 各含 396 条，`origin/integrate/workbench-completion-20261226` 含 836 条。按本地跟踪引用核对，尚未推送。

## 2026-12-29 20:52 · 工作台文件与任务的组合验证

Windows x64，D 盘独立桌面，`2e68a9d91` 加六个文件。`test/workbench-vault-journeys-20261229` 从 `bb2b54c435e56d908f61a73978b804f8a876a17f` 分出。最终 `d7b3b53a49fe3d217fee02c5cc1202fad68cd781` 为合入 `b933a4e0a672aa9be0e3fdd4cfe802443fd30dee` 的第二亲，第一亲 `2e68a9d914560864b06264b996c76e9ca4857ed3`。合并前后核对各文件和测试报告 SHA-256。按[分支登记](branches.tsv)，整合线含 840 条，跟踪引用 `main`、`origin/main` 各含 396 条，`origin/integrate/workbench-completion-20261226` 含 836 条。未向远端推送。

首轮 `w783-journeys` 通过 2 项，受邀 Web 看不到 `.agents`。`w784-b06` 核到知识访问层返回 `NOT_FOUND`。`w784b` 至 `w784d` 证实桌面策略重置后只展示保护元数据，树中重开需明确恢复草稿。`w784e` 捕获跨身份闪现。`w784g-b06` 已排除旧树与注销前本人可见内容，最终画面正确，但新主体一度看见旧主体的标题和路径。`q785-red` 重现恢复了前一人的标签。改用当前资料库和受邀主体的草稿范围区分浏览器标签，保持桌面原有行为。`w785-journeys` 3/3。

最终差异定向通过 71/71，合并前复验 29/29。包含编辑入口和标签导航职责。格式、lint、文件规模、Notes 与根测试类型、`pnpm build` 通过。另以 `pnpm e2e tests/e2e/workflows/versioning-ux11.spec.ts tests/e2e/knowledge/agents-display-scope.spec.ts tests/e2e/knowledge/note-timeline.spec.ts -g 'B04 组合 1 纯推送确认在途换目标|B06 组合 2 受邀端不能查看技能|B05 B11 组合 3 从任务比较未保存稿' --workers=1` 复验。`w785b-journeys` 与 `w786-journeys` 各 3/3，零重试和跳过，报告摘要分别为 `67c8cc475b75d84247b4e6e618d26ad8c074ac485334ade6ade8f0d4d5eb6eed` 和 `a9839f96a2db240dce1cba835a93e0d46e0ae1505dfc7ab887bea8baf332e83e`。合成资料库和本地 Git 目标，未动真实凭据。仅验证所选路径。

## 2026-12-29 20:22 · UX12、减动与邮件

`e502fb93c` 的 41 项输入走查一次全过。`a42bf225b` 的定向单测 46/46、独立桌面与 Web 操作 5/5。见 [A18](../2026-12-22-product-perfection-overhaul/evidences/18-command-palette-q2a-dynamic-island-and-motion.md)。账号与目录同步的计时边界、搜索和卡片聚光待核对。`perf/vault-first-stage-reservation-20261229` 已按双亲和受测文件回读，确认无占用和保留文件后回收。

## 2026-12-29 20:06 · 首个暂存文件持久登记

`perf/vault-first-stage-reservation-20261229` 自 `d89b5b6c6845774f77e052575c0b8e8ec26ee1e6` 分出，最终 `48e90bd787760d79758136641fb536743e5e28cf` 作为第二亲合入 `e502fb93cf1da230a355a751852358f05613da04`，第一亲 `bb2b54c435e56d908f61a73978b804f8a876a17f`。逐文件核对测试前后 SHA-256、合并树和成员提交。按[分支登记](branches.tsv)整合线含 839 条，跟踪引用核对 `main` 396 条、`origin/main` 396 条、`origin/integrate/workbench-completion-20261226` 836 条。尚未推送。

[A10](../2026-12-22-product-perfection-overhaul/evidences/10-engine-vault-and-transport-hardening.md) 最终差异 169/169，合并前核心文件再验 41/41，限时不变。[A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) 两档新库的技能日志各减少两次刷盘，2,000 篇严格冷启 9,324 ms，首页超标。`perf/editor-ondemand-frontmatter-20261229` 已核对双亲记录和检出占用后回收。

## 2026-12-29 19:47 · 编辑器属性按需加载

[A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) 的 `q767` 定向单测 413 过、`w767` 实机 17 过。首轮规模检查失败。调整后编辑器 774 行，`w772` 在合并树复跑相同的 17 项均通过。上游 1,600 份文件重放一致。独立复核确认两种加载顺序都保留 Escape 回焦与用户主动移焦。纯正文添加属性前不再下载 YAML 解析库。直达笔记 JS gzip9 为 1,264,845 B，CSS 为 394,206 B，仍超预算。

`perf/editor-ondemand-frontmatter-20261229` 从 `24ad070ab623cfc4fa56322df691124c6cddece9` 分出，最终 `072eb4da783cbc7c6ccb4eab1b79534dbdc1ceb7` 作为第二亲合入 `f4df5553628bcf6ec91b778789021e397c26811a`，第一亲 `d89b5b6c6845774f77e052575c0b8e8ec26ee1e6`。合并差异逐文件等于受测内容。按[分支登记](branches.tsv)整合线含 838 条，跟踪引用核对 `main` 396 条、`origin/main` 396 条、`origin/integrate/workbench-completion-20261226` 836 条。尚未推送。

## 2026-12-29 · 受管根与普通目录混合检索

[A12](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) `86e8b7e4b`，空规则目录 200 篇检索由 600 次身份核验降至 0 次。普通动态策略仍为 600 次。独立审查后补充混合目录，定向去重 51/51。万篇全部可见的性能目标仍待验证。

## 2026-12-29 · 键盘交接与分片清单

`24ad070ab`。[A18](../2026-12-22-product-perfection-overhaul/evidences/18-command-palette-q2a-dynamic-island-and-motion.md) 在 F22 双宿主首败后 1/1，桌面和 375px 触控 2/2。[A23](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md) 的四片联合与同版普通清单逐项相等，共 275 个文件、1644 个用例。全量执行另验。

## 2026-12-29 · 工具凭据、跨设备同步与原请求核对

将内置 Tools 的 DeepSeek 凭据接入当前 Vault 的 `ModuleCredentials`。手输可只用一次，保存、替换、删除均须显式操作。桌面和 Web 只读状态与版本。其他设备替换后保留本地输入，确认新版本后才可覆盖。仅存原意图与回执标识以供断线核对，按物理资料库实例隔离。同一 ID 的副本互不占用。结果未知时按原键查询，无回执也不自动重发。受管 Git 同步纳入 `tools.deepseek`。手工暂存边界、SSH 设备指纹与保险箱独立口令不变。付费外部服务由桩代替。

Windows x64，D 盘独立桌面。`q730` 首轮工作区 1 过 5 败，刷新和同步各 4 过 1 败。`q732-catalog` 两个真实启动超 5 秒，按同文件其他启动场景给这两项 60 秒，`q734-catalog` 5/5。`q735` 发现只读夹具预期错误和克隆深路径过长。修订只读期望，克隆沿用产品的 `core.longpaths`。`q736` 只读使用仍返回输入错误，修复后 `q737-boot` 4/4。

独立审查追加三组反例。`q739-workspace` 10 过 3 败，`q739-boot` 4 败，`q739-race` 2 败。补齐物理实例隔离、明确受理前拒绝、读密钥期间及收到答复前发生外部替换的版本复查。`q740` 工作区 13、工具 5、真实引擎 4、Git 同步和拉取时序 7 全过。`q741` 只再扩展 E2E，桌面构建和独立 Web 构建通过，390×568 触控 Web 替换与桌面草稿确认 1/1。根测试 TypeScript 和受影响包分次通过，未计全仓 typecheck。

`q743` 首次合并预检按文件执行 `node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1`。工作区 13、查询刷新 5、同步权限提示 1（`-t` 未选 103）、工具 5、清单 75、真实引擎 4、版本同步 7 通过。另测 `module-credential-host`，设备目录恢复 1 过，ZIP 重新分配 ID、无设备目录、密钥不可用 3 项超时。`q745-pack` 保持用例和时限不变，4/4，四项 20314、3280、6889、3492 ms。首败仍列入全量稳定性复查。

复审发现明确拒绝后等待刷新时卸载工具页会留下永远没有回执的意图。`q745-reopen` 三个场景全部复现。改为收到确定结论先清理该意图，再刷新读态。停用场景在重新启用后以已完成操作做阳性对照，再查被拒请求。`q746` 工具页 16/16、真实引擎 4/4、受影响格式、lint、工具及根测试类型、`pnpm build`、独立 Web 构建通过。`pnpm e2e tests/e2e/workflows/tools-credential.spec.ts --workers=1` 1/1，报告 SHA-256 `f7853bbfbc4f6defbba427a72271ce8bbf3970e8079a25246f0b8fe064dbe958`。各轮实测范围不累加。

`fix/tools-credential-20261229` 从 `c6b02a6fb` 分出，先前 `457762060` 保留在父链。最终 `6cc0b5d2a4195a78ae374c4d055078927415961c` 在 `bdc312bea7df9f32a3ad4cca6b283f9ba0dc7b23` 作为第二亲合入 `integrate/workbench-completion-20261226`，第一亲 `bdf8bc66258405ca037c379f2d40eb18f2f06dda`。合并树与 `q746` 的 28 份受测文件逐一相同。详见[分支登记](branches.tsv)。整合线包含全部 837 条，按本地和跟踪引用分别计入 `main` 396 条、`origin/main` 396 条、`origin/integrate/workbench-completion-20261226` 836 条。未推送，仍需两端主线终验。

## 2026-12-29 · 首用样式、词典和 B09 矮窗

[A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) `6949b9dc6` 常规构建根 14/14。`7a0fc76b7` 词典首败 3 项，复验 20/20，重建后 5/5。直达笔记仍超预算。[B09](../2026-12-22-git-graph-and-vault-files/evidences/09-batch-paths.md) `cc94288d2` 的菜单与长文件名实机 3/3。上述均为本地定向验收，未使用远端工作流。

## 2026-12-29 · 源码规模与分片校验

[A23](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md) `c6b02a6fb`。行数、分片、样式与 ASAR 四组脚本 7/7、21/21、48/48、24/24。固定旧 28 个文件均降至 950 行以内，最大 947。实际清单在临时缺 `safe.lock` 时退出 1，字节恢复后 11 插件、688 能力通过。定向 Vitest 136 项分两轮适用，保留四处数量断言与两处时间累计首败。

Windows D 盘构建桌面、共图 Web、独立 Web。两条控件样式用例在没有显式构建目录时均被跳过，A14 正在补实跑。Linux 专属包测试、当前四分片与终验仍未签。`origin/main` 回读 `e39ebed98`，远端整合线 `4002c21b5`，没有新增远端分支。

## 2026-12-29 · 文件显示规则

[B07](../2026-12-22-git-graph-and-vault-files/evidences/07-display-ignore.md) `2b55852c5`、`95004cada`。设置与树共用写入和回读条件，旧授权的成功与失败都不能更新新界面。不可写时禁用新菜单，已开的旧菜单不借用新授权。`q714` 110/110，`q715` 84/84，两版各自构建后 `w714-hide` 与 `w715-hide` 各 2/2。上游 1598 文件逐字节重放一致。保留额外全依赖类型探测的 676 条 vendor 诊断、四个菜单首败和正式分工程类型复验。两版数据分列，不累计为整票验收。

## 2026-12-29 · 首页与独立窗口的实取记录

- [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) `3f1db00bc`、`668dd3393`、`5a015cf68`。Windows 独立桌面 `w706-ssh` 6/6，`q707-skin` 22/22，`w707-ui` 5/5。五条适用的独立首开中，桌面无库与恢复首页、Web 登录与恢复首页达到 JS 和 CSS 字节预算。Web 直达笔记仍达 1298360 B gzip JS 和 394206 B 原始 CSS。过渡路径与独立首开分别留存。
- A23 对 `e39ebed98` 至 `5a015cf68` 的源码检查 `q708-sizes` 发现内置 UI 注册表 508 行、笔记资源树 504 行，均超过 500 行上限。拆分前先复核规则提交。B07 `q709-access-red` 三项失败，独立复审补出 `q712-menu-red`、`q712-editor-red`、`q712-read-red` 共四项失败。覆盖失效菜单、旧授权上的设置页成功与失败回执、缺少读取权限。修复后 `q713` 五个定向测试文件 110/110，尚需核对编辑器上游补丁与双入口行为。

## 2026-12-29 · 真实目录事务和四种模块样式

- [A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md) `034ae36e3`。14 个原有场景中 13 通过、0 失败，1 个符号链接权限不足跳过。记录 `q691` 的 9 项超时和 `q693` 的真实刷盘测量。复验最长 19.274 秒，仍需同提交全量复核。
- [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) `0d6909f7a`。`q699` 共 59 项、三种产物、样式冲突检查、两项类型检查和 `w699-ui` 5 项通过。独立 Web 必须单独构建，确认中断详情样式后可键盘重试。桌面恢复首页 CSS 125524 B、Web 登录到首页 125392 B、直达笔记 396316 B，继续按实际入口取证。

## 2026-12-29 · 备份回执、模块色表与目录发布

- [B14](../2026-12-22-git-graph-and-vault-files/evidences/14-storage-layout.md) `f62322e67` 修复同批撤权后接收旧路径及失败提示丢失。40 项定向与 3 项桌面场景通过，权限快速变化用受控查询序列验证。
- [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) `1c53de833`。132 项定向、3 项桌面和 Web 场景、桌面构建与类型通过。桌面恢复首页 CSS 130836 B，Web 登录后进首页 130704 B，Web 直达笔记 396987 B。入口仍超预算，未签收。
- [A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md) `f62322e67` 干净 Windows D 盘验收树复现 3 过、11 超时。独立复核及两次分组实验后保留同一资料库内的原始顺序。执行时限与实际性能分别记录。

## 2026-12-29 · 文件定位、备份提示和索引目录核验

- `76fdda92d` 的 [B07](../2026-12-22-git-graph-and-vault-files/evidences/07-display-ignore.md) 和 [B09](../2026-12-22-git-graph-and-vault-files/evidences/09-batch-paths.md) 覆盖显示规则冲突重试、单锚点定位、邀请 Web、万条目录与 200 条规则，分别列出桌面和 Web 的取证条件。
- `71151b81c` 的 [B15](../2026-12-22-git-graph-and-vault-files/evidences/15-card-settings.md) 增加实际保存空布局、重载和重新添加，核对源任务与原文件。
- `7d26867bf` 与 `b66760e4e` 的 [B14](../2026-12-22-git-graph-and-vault-files/evidences/14-storage-layout.md) 复验只读入口、备份提示、包回执。第二轮三个真实桌面场景均通过，选择器同批撤权另有失败。
- `c15f34374` 的 [A12](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) 保留六次路径核验并限制线程使用原生句柄。定向 90 过，1 跳过。同步读取的交替实验不代替启动和端到端检索预算。

## 2026-12-29 · D 盘定向回归与独立复核

- [A22](../2026-12-22-product-perfection-overhaul/evidences/22-versioning-explicit-git-sync-and-backup-polish.md) `58ed17c0d`、`f724ce08e`。历史独立回读、初始化异常和清理时序，最后整文件 19/19。
- [B07](../2026-12-22-git-graph-and-vault-files/evidences/07-display-ignore.md) `c20b3e547`。普通文件改名和同名目录规则隔离，两份整文件 56 过，1 项相对符号链接受 Windows 创建权限限制。
- [B13](../2026-12-22-git-graph-and-vault-files/evidences/13-time-arc.md) `cc088ac25`、`85bce091e`。两小时回拨、秒和毫秒、账本及提醒年界，最终定向四文件 80/80。

各次使用独立验收树、合成库，文件散列与对应提交一致。以上为不同基线上的分项复验，未合并计为统一候选通过。

## 2026-12-29 · 依赖、清理回执和同一整合头的复验

当前测试提交 `f1bb10b0f0ac1b295f720af4d6033f173fb89751`，其父提交 `bc18ff470` 仅补本机控制测试。[A23](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md) 记录了首次从 `e39ebed98` 对照发现的两个超限和复验，源码 2030 份、零违规。[A10](../2026-12-22-product-perfection-overhaul/evidences/10-engine-vault-and-transport-hardening.md) 三份完整单测 131/131。[A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) 根构建、编辑器样式和独立 Web 构建通过。[A24](../2026-12-22-product-perfection-overhaul/evidences/24-docs-skills-sync-and-final-acceptance.md) 四窗口单独走版本流程 4/4，有唯一写入和库主回读。[A18](../2026-12-22-product-perfection-overhaul/evidences/18-command-palette-q2a-dynamic-island-and-motion.md) 输入 108 组，完整走查 30 过、2 败、9 跳过。余下 11 个不同场景同版分次复验取得通过记录，最后的索引和检查点回读见 [B03](../2026-12-22-git-graph-and-vault-files/evidences/03-working-tree.md)。

[A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md) 知识目录 3 过、11 超时，遗忘 3 过、1 超时。[A22](../2026-12-22-product-perfection-overhaul/evidences/22-versioning-explicit-git-sync-and-backup-polish.md) 完整历史 18 过、1 超时。仍需独立审查。A 的 24 票勾选 73/81，B 的 15 票勾选 32/47。原票勾选随时对照本页逐项记录检查，不能据此签收未过的回归或全批。

12:38 和 13:42 刷新远端，回读 2 个分支和 23 个远端标签，逐个引用一致。按[登记表](branches.tsv)的 836 个唯一分支复算路径。778 个分支头等于合并提交第二亲，57 个由第二亲祖先链带入，`92e02850a` 为第一亲链已有基点。`f1bb10b0f` 和 `origin/integrate/workbench-completion-20261226` 的 `546575934` 各包含 836 条，`main` 和 `origin/main` 的 `e39ebed98` 各含 396 条，差 440 条。13:04 回读 [main 普通 CI](https://github.com/NAMEWTA/huhu/actions/runs/51878149489) 仍为失败，[正式版 v0.0.23](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.23) 未变。未推送、未发版。

## 2026-12-29 · 新库、保存、输入与回读

`c3ccbadd1`、`a975fcf89` 的区别为七处交付记录和一处测试助手。真实桌面冷启动、插件重启和四个窗口首败见 [A24](../2026-12-22-product-perfection-overhaul/evidences/24-docs-skills-sync-and-final-acceptance.md)，技能 11 份逐字节一致和刷盘量见 [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)，单次请求和库主回读见 [B05](../2026-12-22-git-graph-and-vault-files/evidences/05-note-timeline.md)。日志整文件 29/29，独立多文件操作仍有超时，见 [A10](../2026-12-22-product-perfection-overhaul/evidences/10-engine-vault-and-transport-hardening.md)。12:01 远端刷新成功，登记包含数量不变。

## 2026-12-29 · 版本与知识库互相刷新

`c3ccbadd1` 调整保存命名版本后的查询范围。首败和回归验证见 [A22](../2026-12-22-product-perfection-overhaul/evidences/22-versioning-explicit-git-sync-and-backup-polish.md)、[B05](../2026-12-22-git-graph-and-vault-files/evidences/05-note-timeline.md)。`6cb4f6684` 的文件日志诊断见 [A10](../2026-12-22-product-perfection-overhaul/evidences/10-engine-vault-and-transport-hardening.md)。

## 2026-12-29 · 初建技能目录与版本保存首败

`ba45e6479` 工作区的空文件授权、失锁和回滚见 [A10](../2026-12-22-product-perfection-overhaul/evidences/10-engine-vault-and-transport-hardening.md)。`3387d8fc8` 的 108 组输入和 41 项业务走查见 [A18](../2026-12-22-product-perfection-overhaul/evidences/18-command-palette-q2a-dynamic-island-and-motion.md) 与 [B03](../2026-12-22-git-graph-and-vault-files/evidences/03-working-tree.md)。手机宿主仍需复验，独立审查与同版终验未完成。

## 2026-12-29 · 手机导航几何与开库测量

`3387d8fc8`，手机标题和四个导航控件复验通过，首败与三次结果见 [B03](../2026-12-22-git-graph-and-vault-files/evidences/03-working-tree.md)。`2c9244430` 实际进程内 SQLite 配置、两档刷盘与就绪耗时见 [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)。

## 2026-12-29 · 登记回执与手机走查

`b9f9a2364` 真实 SQLite 事务、旁路回滚、并发暂停与四包类型检查见 [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)。`3d0d5ee79` 的输入连跑及两次首败见 [A24](../2026-12-22-product-perfection-overhaul/evidences/24-docs-skills-sync-and-final-acceptance.md)、[A18](../2026-12-22-product-perfection-overhaul/evidences/18-command-palette-q2a-dynamic-island-and-motion.md) 与 [B03](../2026-12-22-git-graph-and-vault-files/evidences/03-working-tree.md)。`2c9244430` 的 Windows 根构建通过。

## 2026-12-29 · 九个模块的输入及场景退出

`673bc5915` 入口 108/108，UX12 首次 32/41。`928b027fa` 复查 15/16，新增失败原样单跑 1/1。详见 [A24](../2026-12-22-product-perfection-overhaul/evidences/24-docs-skills-sync-and-final-acceptance.md)、[A18](../2026-12-22-product-perfection-overhaul/evidences/18-command-palette-q2a-dynamic-island-and-motion.md)、[A05](../2026-12-22-product-perfection-overhaul/evidences/05-safe-master-pw-gc-and-legacy-removal.md)。另有 [A14 冷启分段](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)，运行时和端到端时长仍不达标。

## 2026-12-29 · 全新技能目录与 Windows 目录包

`673bc5915` 独立桌面解包版 9+2 成功，提交号末位不符 1 例按预期拒绝。目录别名先败后过，日志刷盘从 33 次降至 28 次，未证明整程提速。2000 篇冷启动 C/D 盘 4748/12379 ms，D 盘账本停用和启用分别 365/334 ms，仍失败。详见 [A10](../2026-12-22-product-perfection-overhaul/evidences/10-engine-vault-and-transport-hardening.md)、[A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) 和 [A24](../2026-12-22-product-perfection-overhaul/evidences/24-docs-skills-sync-and-final-acceptance.md)。

## 2026-12-29 · 图谱首次加载失败

`fb5693efb` 三例均缺少第二次请求。`7841d85b0` 独立桌面和无头 Web 实跑 12/12，0 跳过与重试。详见 [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)。冷启动与字节超标仍单列。

## 2026-12-29 · 解包版权限回读和分支复核

`73989d0eb` 本机 Windows 非发布目录包通过 ASAR 投影核对。常规打包 9/9，额外 W05–W06 浏览器卡片读写退化 2/2。详见 [B15](../2026-12-22-git-graph-and-vault-files/evidences/15-card-settings.md) 和 [A24](../2026-12-22-product-perfection-overhaul/evidences/24-docs-skills-sync-and-final-acceptance.md)。

09:26 全量刷新远端分支与标签，23 个远端标签逐个一致。两端整合线 836/836，第二亲直接 778、第二亲历史 57、基点 1，异常 0。两端 main 同为 `e39ebed98`，396/836，尚缺 440。远端整合线仍为 `546575934`。普通 [CI](https://github.com/NAMEWTA/huhu/actions/runs/51878149489) 未重跑，[定时运行](https://github.com/NAMEWTA/huhu/actions/runs/52288354396) 不用于抵扣。

## 2026-12-29 · Web 差异样式、终端、邮件与图谱复验

Windows x64，干净验收检出串行运行，每例单 worker、无重试、无跳过。各表对应各自的提交。详见 [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)、[A20](../2026-12-22-product-perfection-overhaul/evidences/20-terminals-homecli-and-ssh-virtual-sftp-split.md) 和 [A21](../2026-12-22-product-perfection-overhaul/evidences/21-daily-plugins-mail-ledger-safe-plugins-center.md)。

`63db1f752`。P06 两种宽度 1280、390 均经回环邀请加入、修改、保存和重访。跨设备局域网仍未验。笔记差异首败保留。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w554-a14 | 3 | 1 | 0 | `b53a11b2bec1840fd390a94e7e6342d533195a7f50f63986fc1fdec6f1ba03da` |
| w554-bash | 1 | 0 | 0 | `afc4edded6f78445f05c46122f0536bd43de004522560c1fe6fad8de5b460553` |
| w554-p06 | 2 | 0 | 0 | `d03de25a74eb997915cc895433498302a258a13f0225c6ca54adbb07bb269814` |

`869752210`。笔记原地重试、文件对照和知识面板恢复通过，另核本地 Pi 与历史分页、邮件。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w556-a14 | 4 | 0 | 0 | `0a45736f49d523701f3d43d100852840ba6c4087c4ae4da3d709e342cf733c60` |
| w556-compare | 2 | 0 | 0 | `0fcb3f07ee740079ffdae17369098d744971081d135c2cb66fd24cd716c0a19c` |
| w556-pi | 1 | 0 | 0 | `8a27396caa1a1e8244348661256a03fb2c65dd914c60b01ade1c7e95f658eb96` |
| w556-hist-mail | 2 | 0 | 0 | `a6c2c53ec39250220b47a29b3b4986167052a96309e60cc6f22aeefc9cd3fdca` |

`1f0d369f8`。补测版本历史和 HomeCLI 首败后跨入口恢复，二者均未重取样式。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w557-a14 | 0 | 2 | 0 | `86414f87750802e3a8dfb3dc2933452c8207d64d768d5d314b1fd0fc79b1022c` |

`b6131249f`。共用差异加载器后 10/10。B01–B03 窄屏图谱核对改名、分父、同路径暂存提交、同步范围、第二客户端预览与取消冲突均通过。入口字节预算仍失败。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w559-a14 | 6 | 0 | 0 | `4892faa82e020f9c3aa8a6ff5d8a653c93bfb82bcac93819005e2d7669fefff9` |
| w559-compare | 2 | 0 | 0 | `8ffdeb11ff2c69435d975acd83dc5d85ccdf0714b1325dcd79eef47db5ca94d4` |
| w559-route | 2 | 0 | 0 | `8e553047045ba42f8c9e771bd0f51b713eb1d53453ddf8889220da1dcc8f9fb9` |

## 2026-12-29 · 51 项首败对照与冷启动

按 `final488-e2e` 的文件、标题与实际用例逐一对照。49 项同名定向通过，1 项 B05 改名后通过，另 1 项冷启动仍失败。B05 保留 H2 命令的一次撤销、磁盘回读，外部全文替换后另核撤销与重做均不再可用。此前的 387 个跳过和进程回收超时单列，跨提交结果不能替代整套。

`63db1f752` 的根构建、编辑器 CSS 检查和 Web 构建均过。Windows 独立桌面，单 worker。详见 [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) 与 [A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md)。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w552-cold-c | 0 | 1 | 0 | `f570bb9fbb2696c71abff2bcc70b923308a7b796e59cbd0f62ff8414901d0965` |
| w552-cold-d | 0 | 1 | 0 | `bec9c09de71b39e4c9a3132d64e21927d39074837efc118b6c92a3440cef64c7` |
| w552-audit | 2 | 0 | 0 | `2921d64d5d445511808477196077947ec22e972177ca3ab205ecef2fc5425524` |
| w552-memory | 3 | 0 | 0 | `855c5e307c8eaad5f054db830b01e5bf4f725f190194a08327ec00e5ff68f74a` |

任务 CLI、遗忘记录、草稿清理及两组回收站还原复验通过。M11 还核对了分享包中的记忆原件和独立笔记字节，遗忘后前者和有关正文不再导出，后者原样保留。

## 2026-12-29 · 首轮 51 项失败的定向复验

Windows，独立桌面，每组 `pnpm e2e` 指定文件及用例，单 worker，无重试。以下两份补录在 `cb967e201` 完成。前者覆盖 HomeCLI 协议重连、A17、U03、跨宿主专注结算、A15 和阅读表。后者新建档案并从 Web 回读正文、目录及同类原件。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w541-workflow | 6 | 0 | 0 | `4749d88ffaa308a6fa343238c9e878ebfe0c9677008cfe21dd85d1013c971214` |
| w541-archives | 1 | 0 | 0 | `0d828c847d1d4c7368f7e16c2dc3dd35d9821b2403c87e5379e9e35cc3241b74` |

`c08600fc1` 的 `final544-build`、`final544-check-ok-css` 和 `web-544` 均通过。在同一干净检出复验如下。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w544-embed | 1 | 0 | 0 | `e454180381417c56aeef1b82a6d32b850cd442c0a81398476201b8d5496dab39` |
| w544a-audit | 0 | 1 | 0 | `a0de8e5caa7bff651f2ccd8363af50cd3c82e4c778a2574898903b3c286f8559` |
| w544-close-d | 1 | 0 | 0 | `0de6876928ed408265a30e97eeb7cc8ee20a6c5a3503e0b69e3123fcc7d31617` |
| w544-shell-d | 2 | 0 | 0 | `34bb51064dd262b91c8b991d12348dfe33349bd1c6eadab7121f959fe003c472` |
| w544-stage1 | 4 | 0 | 0 | `3947ba5ea71ce63a44db3a1f424bd841f7009e3766556e3a66ce054f9746a879` |
| w544-audit | 20 | 1 | 0 | `5aa460e3bd810268c5572d524b831cc0e2a8b12501d1031e3c83fd3aeb8a6231` |

- Embed 重开、失焦关闭、重载仍阻止外链。快速退出检查保留窗口、释放交互，再次退出并结束子进程。D 卷导览、同步双副本、四项动效截图通过。
- 截图复验一项仍在等「返回文档」，当时已在文档视图。删除、还原、两次拒读、清理及重建都已通过。另一项工作目录切换后仍在等 CLI 核对受理能力，5 秒时控件尚未启用。其余 20 项含 HomeCLI、SSH、网关、Wiki、时区和自动化通过。
- 仍有冷启动超标。各提交的局部结果不能替代同一候选的整套验收。

## 2026-12-29 · 第一轮针对界面失败的复验

Windows 干净的验收检出 `cb967e201`，`final541-build` 根构建、`final541-check-ok-css`、`web-541` 独立 Web 构建均过。独立桌面单 worker，无重试。只列本轮实际选中项。

| 运行 | 过 / 败 / 跳 | 回读 |
| --- | --- | --- |
| `w541-doc` | 3 / 0 / 0 | 组合 2 技能工作稿与受限可见集合、手机端 Wiki 与记忆切换、SSH 搜索 90 项和收起后滚动条拖动。 |
| `w541a-audit` | 0 / 1 / 0 | 删除前假设受管记忆出现在普通目录，5 秒始终无该项。管理路径在 `.huhu/knowledge/wiki`，应以授权的单读验证存在，目录快照另核对隔离。 |
| `w541-exit-d` | 0 / 1 / 0 | 延后首页样式通知，发出退出，保存期间首页挂载。首轮收到 stay、同编号释放并恢复交互，资料库可读。再次退出关闭成功，清理再次访问已销毁的进程，报 TypeError。 |
| `w541-perf` | 2 / 1 / 0 | 导览完整落点、手动同步与双副本冲突通过。C 卷 2,000 篇笔记新库 3554 ms 超限，后续启停和常驻值未取到。 |
| `w541-editor` | 8 / 1 / 0 | 插入 Embed 后来源框聚焦，Esc 回到编辑器，Enter 重开后失焦并关闭。检查 Tiptap focus 的下一帧行为。 |
| `w541-wiki` | 3 / 0 / 0 | 隐藏及重启恢复、自动归档门槛、原句高亮与来源回查。 |

## 2026-12-29 · Windows 自有测试与同步复查

`c9c7952d4` 的 [自有测试](../2026-12-22-product-perfection-overhaul/evidences/24-docs-skills-sync-and-final-acceptance.md) Node 210/210，Vitest 7422 过、4 败含 2 超时、134 跳，另 1 项工作进程通信异常。`72697337e` 首批 8 个文件 77/77，追加 5 个文件 31/31，合计 108/108。独立复核见[审查结果](review.md)。

同步入口 `w530-sync-c` 通过，预加载诊断未生效。首次追加检查在执行前因行号校验中止，未写入产物。`w536-sync-c2` 至 `c4` 为同一原版生成文件加分类计数的诊断，3 次独立合成库均完整结束，首次和后续共 6 次提交的候选树、旧 HEAD、推送清单和排除清单一致。生成文件每次恢复至 `0bdc69483f203c9e4179b85861036df67ee473dfd9843784e9dc18f52d088ad4`。原首次确认失败仍待解释。未绕过权限或改键重发。

## 2026-12-29 · 完整 Windows E2E 首轮结束

`c9c7952d414e9198f74b49ed0788e6fa7110d9e2`，独立且干净的验收检出。`final488-e2e`，独立桌面，`pnpm e2e --forbid-only --workers=1 --reporter=list,json`，单 worker、无重试。00:55 至 06:19，1,633 项，1,195 过、49 执行失败、2 用例超时、387 跳，退出 1。超时为手机浏览器 Notes 切换与启动页导览。另有 1 次 60 秒 worker 回收超时，最后一例是导览。最低可用物理内存 34.217 GiB，C 和 D 卷最低可用 42.205、219.657 GiB。NTFS 无 inode 计数。JSON SHA-256 `fb43371418a4d286285de1887b9f70baa69eb9f59463d474c56350da6ed0c66b`。

[各项首败和修正](handoff.md)。同版分卷复验 `w526` 各一项，冷启动两盘均超 3000 ms。C 盘导览通过，D 盘关窗及回收超时。D 盘同步成功并回读两个客户端，C 盘首次确认仍拒绝。未重新发送未知结果。首轮 51 项失败与超时未用复验冲销，跳过的指定环境、性能与包内场景单列。待核对自有套件、修复后复验、平台与性能门槛。

## 当前审核入口

[A 的 24 张原票与报告](../2026-12-22-product-perfection-overhaul/evidence.md) · [B 的 15 张原票与报告](../2026-12-22-git-graph-and-vault-files/evidence.md) · [最近一轮验证](handoff.md) · [组合验收](spec.md) · [独立审查](review.md)

## 合并核验

[分支登记表](branches.tsv)仅登记名称、完整提交、合并点及进入主线或整合线的节点。按名称和提交共同识别，重复检出同一提交计一次。用 `git show -s --format="%H %P" <merge>` 检查双亲。早期组合分支应沿第二亲回查原头，不能将祖先关系误报成直接双亲。表内仅作起点的提交用短横标出。

2026-12-28 以实际父链逐行核对 836 个登记头，778 个直接作为第二亲，57 个经后继提交进入第二亲，基点 `92e02850a` 在第一亲链。整合线 `3cd5ddc0f` 与 15:41 经 GitHub API 回读的远端整合线 `546575934` 各含 836/836。本地及远端 main 均在 `e39ebed98`，各含 396/836，余下 440 个须在整合线验收、双亲合入及主线推送后再核对。最终刷新远端，逐条执行 `git merge-base --is-ancestor <tip> main` 和 `git merge-base --is-ancestor <tip> origin/main`。

## 两卷图谱与双资料库复验

Windows x64 独立桌面，`639cf5c36c3e42a0873822499be04d6df24bc87b` 干净检出，同版桌面与 Web 构建。沿用下节中 w388 各组的命令与临时卷，各组单 worker、无跳过或重试。总计 16 次执行，含 C 盘再次运行的 3 项。实际临时 Git、资料库、执行身份和读写回执一并核实。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w391-g1 | 6 | 0 | 0 | `6a55a3114bd89985c980e1bfeb0a9ceec887bb524aca3d0f1ab6521a2be18e48` |
| w391-g1c | 3 | 0 | 0 | `fd861bf4c10ab0fa3cbebddb6c5b177141d230935efee3dbbf9e4aeefd8429d5` |
| w391-scopegit | 2 | 0 | 0 | `12b59c81bcd3d1662444c42c885916c90b62de71d24d1c00f477ba72246cb83d` |
| w391-refs | 5 | 0 | 0 | `7dc2b3a214ef6b136a02b1828f78b50499459cf3be594635394a27857e06ac88` |

图谱与工作区的对应动作见 [B01](../2026-12-22-git-graph-and-vault-files/evidences/01-graph-navigation.md)、[B02](../2026-12-22-git-graph-and-vault-files/evidences/02-commit-diff.md)、[B03](../2026-12-22-git-graph-and-vault-files/evidences/03-working-tree.md)、[B04](../2026-12-22-git-graph-and-vault-files/evidences/04-push-and-sync.md)。跨版本的前次失败继续保留。

## 真实构建和操作回读

2026-12-28，Windows x64 独立桌面，干净提交 `f6a692e081fc5834e5f05680f03a9c7614b2779b`。桌面与 Web 同提交重建。w388 采用下节对应的 w384-g1、w385-scopegit、w385-refs 命令。g1 在 D 卷，g1c 在 C 卷，后者筛选中去掉“B04 纯推送”。wp389 两组运行 `pnpm e2e:packaged tests/e2e/packaged/packaged.spec.ts`，分别筛选“看板两张卡片”和“原生监听发现|CLI 版本|通知从顶部中央展开|创建笔记并保存”。均单 worker、无重试或跳过。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w388-g1 | 5 | 0 | 1 | `420d06f4efca8258580430d406187df50bd93d44fc510eae0662ae4628453a86` |
| w388-g1c | 2 | 1 | 0 | `35c09cc63d98d69fba6f59539caf00f61d6e46b3f47aea6576f6ff6754671105` |
| w388-scopegit | 2 | 0 | 0 | `d5767eab979bd898d9bb4e5c13195947309819f26fe4f91de9f9f35c4abae61f` |
| w388-refs | 5 | 0 | 0 | `dcc2a4745f927758b707142723d874532699b5c602366563f453cffdc0280eb8` |
| wp389-card | 1 | 0 | 0 | `da1747284a2db549c3cbd6c5599bfd8d524c725e340b496aac26f79692d12b54` |
| wp389-smoke | 4 | 0 | 0 | `687a615000afda0d2a5f01fd42f0164afa2410545ea1d4be43f98ab0c4672752` |

图谱首次失败和两卷重测分别保留，见 [B04](../2026-12-22-git-graph-and-vault-files/evidences/04-push-and-sync.md)。解包目录首次运行的程序和 ASAR 哈希见 [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)。安装器、其他平台及正式发布另验。

## 组合旅程复核

Windows x64，2026-12-28。`75c7f1b82ce89ab5556118a6a5d7843ef8788080` 干净检出，桌面与 Web 构建点 `28c4c815c`，两者之间仅六个 E2E 文件有差异。Windows 独立桌面单作业。每行以 `pnpm e2e` 调用，路径省去公共的 tests/e2e/ 和 .spec.ts。筛选表达式整体作为一个参数。各组附加 `--forbid-only --workers=1 --reporter=list,json`。本地原件在 `temp/skills-hub/dev/2026-12-26-delivery-0948/` 同名前缀下。只用合成资料与本地 Git 远端。w384-g1 的临时目录在 D 卷，其余在 C 卷。

| 批次 | 路径和筛选 | 过 / 败 | Playwright JSON 的 SHA-256 |
| --- | --- | ---: | --- |
| w384-g1 | workflows/versioning-graph-integration workflows/versioning-ux11 -g B01–03 从窄屏图谱&#124;B04 只推送&#124;B04 纯推送&#124;B03 部分暂存和提交基线漂移 | 3 / 3 | `495b466bd67f928b6cdbc86af2cf323b4d876af5ead44106d182df1d9aa407d4` |
| w385-refs | workflows/versioning-graph-content workflows/versioning-graph-edges workflows/versioning-write-receipt workflows/git-discard-worktree | 5 / 0 | `30aedc5eedc51c0cddc9dc7f78d781cdbc371027a93553bfd1762429fa81753f` |
| w385-scope | knowledge/agents-display-scope knowledge/agents-files knowledge/attachment-authority workflows/notes-web-display-tags | 8 / 0 | `68deab86496c339164c1b5e567d1fd48178e9c511c1e5b4edf32b6cac52b3396` |
| w385-paths | knowledge/explorer-keyboard knowledge/attachment-viewer knowledge/attachment-retry -g B08 标签浮层&#124;B09 五项路径&#124;B09 Web&#124;B06 根技能&#124;B10 | 7 / 0 | `f9e4d13bfc63c3cffd0998d1d5a2d4263c373ee51b6acdc3911d7ba833ae2092` |
| w385-doc | knowledge/note-timeline knowledge/timeline-authority | 8 / 0 | `8060492ead2245a74f10c0ded099cbb988876a34bbfe17e99b8a907419219a16` |
| w385-links | workflows/task-journey workflows/task-reference-create workflows/task-reference-revoke workflows/task-web-links-and-reminders -g B11 | 5 / 0 | `7eadd51cdcfbe2cb7e5ecb2648af043bdf9aab8e399be1f3ab1acc2596ca10a1` |
| w385-time | workflows/tasks-layout workflows/tasks-motion-combo workflows/automation-tasks-chain -g B12&#124;B13&#124;组合 3 | 6 / 0 | `4a944a302ac370d09216c2a1d8f0e07c9d1b1344ef74d746b7a8dbcdadfa694b` |
| w385-scopegit | workflows/versioning-explicit-scope | 1 / 1 | `9df11a7611b5a46de40fbf7db29c5f84cf66dd7259a95f9c1617c7c37b94e6ac` |
| w385-looks | workflows/versioning-graph-appearance knowledge/vault-files-appearance | 2 / 0 | `ead21ac568da97f0d497e28977555de7a980b28e80171d7a42c8c34127271d5b` |
| w385-rules | knowledge/display-rule-scale | 1 / 0 | `a10a44f7908cbdcd18a418f3478c9eff7f04c20083f7b1c0a32c0a95c58dc1f0` |
| w385-graph | workflows/versioning-graph-viewport，HUHU_GRAPH_PERF=1 | 2 / 0 | `72d37cb23e4bc7b85f03f984a63d9d2408b5810681c148c6268fcf9bfcc79487` |

以上 52 项中 48 过、4 败，无跳过、重试或整例超时。四处首次断言均在 5000 ms 时仍未得到目标结果。图谱、推送及部分暂存见 [B04](../2026-12-22-git-graph-and-vault-files/evidences/04-push-and-sync.md)。账本显式范围见 [A22](../2026-12-22-product-perfection-overhaul/evidences/22-versioning-explicit-git-sync-and-backup-polish.md)。另有 [B14](../2026-12-22-git-graph-and-vault-files/evidences/14-storage-layout.md) 和 [B15](../2026-12-22-git-graph-and-vault-files/evidences/15-card-settings.md) 的同版 8 项全部通过。独立分项记录与 A24 全量终验分开。

## 39 票开发核对

勾选数按原票更新。A14 的冷启动对照已采集，性能指标仍未达标。以下为各提交的分项结果，统一候选尚未终验。首次失败及补验以成员报告和最新交接为准。

| 票 | 原票勾选 | 分项证据与待办 |
| --- | --- | --- |
| [A01 采集冷启动、大库热操作与交互空闲性能基线（E1–E3）](../2026-12-22-product-perfection-overhaul/tasks/01-perf-baselines-e1-e3.md) | 4/4 | 已采样。旧端 81ed9dc1d 长文与 eaf77a8f0 两级目录对照各 20/20。72e459533 深目录回读超时已复跑通过。保留历史超时和取消跳过。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/01-perf-baselines-e1-e3.md) |
| [A02 桌面渲染器开启压缩与 Babel 编译精准过滤](../2026-12-22-product-perfection-overhaul/tasks/02-desktop-minify-and-babel-scope.md) | 4/4 | 部分。cad96c923 双构建成功，实取分宿主登记。待最终同版。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/02-desktop-minify-and-babel-scope.md) |
| [A03 前置最小共享 UI 原语、清零过时 CSS 基线与迁出 git-history](../2026-12-22-product-perfection-overhaul/tasks/03-shared-ui-primitives-and-css-baseline.md) | 3/3 | 部分。六个文件 21/21，生产 lint 及移除规则反证通过。待同版终验。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/03-shared-ui-primitives-and-css-baseline.md) |
| [A04 邮件富文本双轨发信、大信占位按需拉取与 K06 未知发信回查](../2026-12-22-product-perfection-overhaul/tasks/04-mail-richtext-oversized-and-outbox-recovery.md) | 4/4 | f1bb10b0f H5 390 保存后首轮未看到时间筛选器，新合成库复验回环 IMAP、默认时间和旧邮件通过。K06 等原有依据见分项记录。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/04-mail-richtext-oversized-and-outbox-recovery.md) |
| [A05 保险箱改密双框校验、移除 legacyRing、安全对象 GC 与代次清敏](../2026-12-22-product-perfection-overhaul/tasks/05-safe-master-pw-gc-and-legacy-removal.md) | 4/4 | 工作台 16/16、个人 101/101、职责 3/3。c9c7952d4 真实锁定与回执 19/19。待整批复核。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/05-safe-master-pw-gc-and-legacy-removal.md) |
| [A06 知识库三视图统一内联查找、纯文本视图补齐与编辑器稳定性修复](../2026-12-22-product-perfection-overhaul/tasks/06-notes-inline-find-plaintext-and-editor-fixes.md) | 3/3 | 分项。9301c344e 目录及首次列举 6/6，空树与标签筛选的临时命名已补测。6f9a7f95e 编辑器往返 256/256，82be8685b 真实 Wiki 保存和回读成功。1c59f72fa 及 5bd222264 补跨版本撤销、恢复、重连与遗忘，ea742a711 就绪 36/36 及精确遗忘 1/1。aadc16aa4 大文档、属性与字节 6/6。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/06-notes-inline-find-plaintext-and-editor-fixes.md) |
| [A07 待办任务可视化冲突对比、保存分域与按宿主隔离离线草稿](../2026-12-22-product-perfection-overhaul/tasks/07-tasks-visual-conflict-and-host-drafts.md) | 3/3 | 部分。真实草稿重开、断线与未决写入 5/5，关系图与撤权组合原时限复跑通过。待同版终验。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/07-tasks-visual-conflict-and-host-drafts.md) |
| [A08 账本跨页 5 秒单删撤销持有者与 Q8-A 派生读模型索引](../2026-12-22-product-perfection-overhaul/tasks/08-ledger-cross-page-undo-and-q8a-derived-index.md) | 3/3 | 部分。3 项换连接回查旧夹具失败，真实输入修复后删除 58/58，工作台跨连接 15/15。实际回执与撤销仍需最终同版。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/08-ledger-cross-page-undo-and-q8a-derived-index.md) |
| [A09 MCP 脱敏 stderr、按源网络策略、配置指纹重授与三页签精修](../2026-12-22-product-perfection-overhaul/tasks/09-mcp-redacted-stderr-policy-and-reauth.md) | 3/3 | 定向通过。f02392ae8 桌面回环 OAuth、窄窗和大字号 2/2，工具目录、停用与恢复 5/5。分享和显式同步已核对，待同版。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/09-mcp-redacted-stderr-policy-and-reauth.md) |
| [A10 内核、Vault 与传输底座等价加固](../2026-12-22-product-perfection-overhaul/tasks/10-engine-vault-and-transport-hardening.md) | 3/3 | e502fb93c 新建树的首项授权、失锁与回滚等 169/169，合并树另核 41/41。全量待验。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/10-engine-vault-and-transport-hardening.md) |
| [A11 应用层内置插件统一登记契约、离线清单校验与 120 列格式基线](../2026-12-22-product-perfection-overhaul/tasks/11-builtin-plugin-registry-and-format-baseline.md) | 4/4 | 部分。注册、清单和启动 108/108。原 10 插件 684 能力无漂移；`43da770f5` 接入独立 `tools` 插件后，A23 已在 `c6b02a6fb` 核实 **11 插件 688 能力无漂移**。待全量门禁。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/11-builtin-plugin-registry-and-format-baseline.md) |
| [A12 受限检索可见语料 BM25 等价索引、读模型与安全边界缓存](../2026-12-22-product-perfection-overhaul/tasks/12-restricted-search-bm25-and-read-models.md) | 4/4 | 86e8b7e4b 空规则目录和混合路径 51/51。0f092cc79 的 L3 同驱动 255/255，四个非空档热调度 p95 为 63.76、550.72、2033.91、3753.27 ms，超 25 ms。空规则不能代替全可见复验。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) |
| [A13 首连 WS 订阅先行去重、细粒度订阅与 4 槽安全保活 LRU](../2026-12-22-product-perfection-overhaul/tasks/13-ws-subscribe-first-and-safe-keepalive.md) | 3/3 | 定向通过。d3ba3add8 四槽、SSH 与 HomeCLI 和保险箱快返 11/11，e22cac033 清敏、换身份等单测 13/13。六态桌面工作集仍超限，归入 E3 继续处理。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md) |
| [A14 单构建图双薄入口、10 插件全量按需分包与 ASAR/CSP 核验](../2026-12-22-product-perfection-overhaul/tasks/14-single-graph-dual-entry-and-lazy-chunks.md) | 2/4 | f4df55536 首页两项字节达标。直达笔记 JS gzip9 1,264,845 B、CSS 394,206 B 仍超预算。e502fb93c 严格冷启 9,324 ms，首页超标。Linux 服务端待验。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) |
| [A15 Design System v2 七级字阶、Q3-A 四主题材质色温与 Q3-Mono-A 等宽字体](../2026-12-22-product-perfection-overhaul/tasks/15-design-system-v2-themes-and-typography.md) | 3/3 | Windows 定向通过。c516846b8 主题 79/79、生成一致、250 份 CSS 审计、两端三字号与 SSH 回环，桌面与 Web 构建和样式检查通过。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/15-design-system-v2-themes-and-typography.md) |
| [A16 CSS 零债务拆解、活重复/死类核实收敛与 1920px 外缘滚动修复](../2026-12-22-product-perfection-overhaul/tasks/16-css-architecture-cleanup-and-outer-scroll.md) | 3/3 | 4d18fef49 两端键盘、几何与缩放 11/11，模式名空间 6→34 px，需 26 px。c9c7952d4 断点样式和文稿滚动、焦点 2/2。待整批复核。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/16-css-architecture-cleanup-and-outer-scroll.md) |
| [A17 壳层 Q1-A/Q5-A/Q6-A/Q7-A、启动页 Q4-A、独立 Web 登录、无桥接恢复页与首页工作室](../2026-12-22-product-perfection-overhaul/tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) | 4/4 | 定向。桌面标题栏、受管示例、Web 登录与身份隔离、恢复和工作室按分项回查。93e78b192 恢复 6/6、示例与浏览器草稿 24/24。bc65aa2a9 窄窗工作室和十二标签 2/2。cffaf924d 修复设置无目标切库，切库、启动、Web 导览及路由 13/13。待同版。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) |
| [A18 命令面板 Q2-A、通知灵动岛手势修正与 12 类裁剪微动效及 Wave 3 视觉实机复核](../2026-12-22-product-perfection-overhaul/tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | 2/3 | 178a8a487 单卡边光、触屏和快捷新建 5/5，约 60 Hz 扫过两场景无双亮。另验邮件和 SSH。E3 全套与并排原型待核。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/18-command-palette-q2a-dynamic-island-and-motion.md) |
| [A19 知识库、待办任务与自动化体验精修、性能治理及 11 个超大文件拆解](../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) | 2/3 | 11 份均低于 950 行。`761cc9851` 任务 704 过、2 跳过。预演 `q815a`（未合入）：自动化 220/220 全绿、Wiki 15/15 全绿、知识库 938 过 / 3 败 / 2 跳过（剩 3 项 D 盘机械盘等待超时）。补齐 3 项并合入后可签收。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md) |
| [A20 HomeCLI 与 SSH 严格隔离精修、5,000 行虚拟 SFTP 及 10 个超大文件拆解](../2026-12-22-product-perfection-overhaul/tasks/20-terminals-homecli-and-ssh-virtual-sftp-split.md) | 3/3 | f1bb10b0f Web 820 的测试终端首轮未就绪，单独复验同会话切换和响应通过。cb967e201 复验 SSH 搜索及收起后拖动、HomeCLI 协议重连通过。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/20-terminals-homecli-and-ssh-virtual-sftp-split.md) |
| [A21 邮件、账本、保险箱与插件中心体验精修、K06 开关收口与超大文件拆解](../2026-12-22-product-perfection-overhaul/tasks/21-daily-plugins-mail-ledger-safe-plugins-center.md) | 3/3 | d6dcebef4 卸载绑定安装实例。68b364e8d 开关、到期交付等 6/6，粗指针及邮件 2/2。首次邮件进程超时，二次 216/218，77e05923d 修复回调端口及取消。47780cfab 八个入口均低于 950 LF，三插件 549/549，中心 23/23。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/21-daily-plugins-mail-ledger-safe-plugins-center.md) |
| [A22 版本与备份：K02 显式 Git 同步预览勾选、受控历史还原与文件拆解](../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) | 3/3 | f1bb10b0f 四窗口保存与回读 4/4，完整历史 18/19。f724ce08e 初始化和并发读取回收调整后历史 19/19。待同候选复查。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/22-versioning-explicit-git-sync-and-backup-polish.md) |
| [A23 全仓 TypeScript 覆盖收口、行数 Ratchet 门禁、合规校验整合与 CI 4 分片提速](../2026-12-22-product-perfection-overhaul/tasks/23-repo-gates-ts-coverage-and-ci-sharding.md) | 2/3 | 903eaf6f9 规模正反例 7/7，2065 文件、365763 LF，原 28 个均达标。其他合规与跨平台核验待收口。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md) |
| [A24 公开文档与随包技能同步及单一验收工作树全量三平台整合验收](../2026-12-22-product-perfection-overhaul/tasks/24-docs-skills-sync-and-final-acceptance.md) | 1/4 | e502fb93c 四窗口 UX12 一次 41/41。c9c7952d4 全量首败保留，统一候选仍待验。 [逐项记录](../2026-12-22-product-perfection-overhaul/evidences/24-docs-skills-sync-and-final-acceptance.md) |
| [B01 进入项目提交图并浏览拓扑](../2026-12-22-git-graph-and-vault-files/tasks/01-graph-navigation.md) | 2/3 | c9c7952d4 图谱成本 192/192，逐页命中 265/265。受邀 Web 跳父、刷新、重载与重连通过。待平台组合。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/01-graph-navigation.md) |
| [B02 从提交选文件和比较父版本](../2026-12-22-git-graph-and-vault-files/tasks/02-commit-diff.md) | 2/3 | c9c7952d4 真实图选文件 64/64，操作前后 Git 快照一致。5fd82a7be 断线撤权换主体与浅克隆 2/2。待完整矩阵。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/02-commit-diff.md) |
| [B03 在图和右栏暂存并提交](../2026-12-22-git-graph-and-vault-files/tasks/03-working-tree.md) | 2/3 | e502fb93c 四窗口版本操作随整组一次通过，历史 390 像素超时保留。W、D、P 待验。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/03-working-tree.md) |
| [B04 分清纯推送和受控同步](../2026-12-22-git-graph-and-vault-files/tasks/04-push-and-sync.md) | 2/3 | b933a4e0a 确认在途换目标后旧批准拒绝，重验只推新目标。另有 3bc938296 的拒收与写后核对。待同版矩阵。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/04-push-and-sync.md) |
| [B05 在原编辑器比较当前文件](../2026-12-22-git-graph-and-vault-files/tasks/05-note-timeline.md) | 2/3 | b933a4e0a 从任务比较笔记时外改，返回恢复反向选区并显式核对版本。f1bb10b0f 四窗口回读。待同版矩阵。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/05-note-timeline.md) |
| [B06 在文件树访问根 .agents](../2026-12-22-git-graph-and-vault-files/tasks/06-agents-tree.md) | 2/3 | d4b597fe1 同址重连及浏览器前进、后退 88 项单测通过，单项撤权和换主体实机 2/2。待同版矩阵。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/06-agents-tree.md) |
| [B07 在插件设置维护逐行忽略规则](../2026-12-22-git-graph-and-vault-files/tasks/07-display-ignore.md) | 2/3 | c9c7952d4 万项保存与清空 64/64，热轮 p95 为 678.1、710.8 ms。95004cada 只读菜单和授权单测 84/84、实机 2/2。待同版组合。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/07-display-ignore.md) |
| [B08 标签按需上浮并精简工具栏](../2026-12-22-git-graph-and-vault-files/tasks/08-tree-tools.md) | 2/3 | 分项。89b593d64 八组触控通过，含长标签滚动、精确筛选与回焦。待同版组合。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/08-tree-tools.md) |
| [B09 复制整个选区并定位原件](../2026-12-22-git-graph-and-vault-files/tasks/09-batch-paths.md) | 2/3 | cc94288d2 五选、长名称、两种路径和定位通过，两种尺寸加 A06 菜单共 3/3。另见 c9c7952d4 Web 和撤权。待同版 F/P/U。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/09-batch-paths.md) |
| [B10 直接弹图并居中无预览操作](../2026-12-22-git-graph-and-vault-files/tasks/10-attachment-viewer.md) | 2/3 | 分项。89b593d64 八组触控通过，含原图与适应、信息栏、返回目录与无预览。82be8685b 关联跳转和受邀 Web 在途、离线撤权 3/3。待同版组合。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/10-attachment-viewer.md) |
| [B11 修复任务正文的假缺页](../2026-12-22-git-graph-and-vault-files/tasks/11-task-links.md) | 2/3 | b933a4e0a 从任务跳入未保存稿并处理外改，任务正文与版本未变。待同版矩阵。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/11-task-links.md) |
| [B12 让贴边提醒浮层完整可用](../2026-12-22-git-graph-and-vault-files/tasks/12-reminder-layout.md) | 2/3 | 分项。13602d6f4 补 390×568 受邀 Web 末行触控和取消回焦，原失败已复验通过。待同版矩阵。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/12-reminder-layout.md) |
| [B13 一次拖动覆盖全天](../2026-12-22-git-graph-and-vault-files/tasks/13-time-arc.md) | 4/5 | c9c7952d4 热拖动首帧 30/30，预览 p95 14.2 ms。85bce091e 跨年、零年与提醒等 80/80。待同版矩阵。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/13-time-arc.md) |
| [B14 修正数据与存储四个分区](../2026-12-22-git-graph-and-vault-files/tasks/14-storage-layout.md) | 2/3 | b261ed80c 受邀 Web 授权变更与重建 2/2。f62322e67 同批权限变化和失败反馈单测 40/40，存储实机 3/3。待故障与同版组合。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/14-storage-layout.md) |
| [B15 卡片设置分组和草稿回读](../2026-12-22-git-graph-and-vault-files/tasks/15-card-settings.md) | 2/3 | 673bc5915 解包版 9+2 通过，错误提交已拒绝。71151b81c 同名卡片移除、空布局、原任务与重开回读 1/1。待同版安装后与跨平台矩阵。 [逐项记录](../2026-12-22-git-graph-and-vault-files/evidences/15-card-settings.md) |
