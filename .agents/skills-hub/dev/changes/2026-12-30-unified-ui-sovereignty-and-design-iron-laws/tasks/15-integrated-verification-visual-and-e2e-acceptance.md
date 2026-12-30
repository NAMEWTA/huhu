# 15 单一候选版本全量串行验收、同版采样双基线对比、随包打包与 E2E

- **规格**：[spec.md](../spec.md) 全部 S1–S10 与 AC01–AC18；[plan.md](../plan.md) 完整规格覆盖矩阵与实时资源准入
- **交付**：Lead 回收所有临时实施 worker 后，在**单一整合候选版本**上严格按本机资源硬上限串行运行全部静态门禁（空 `out/` 源码检验在先）、类型检查、源码行数、死代码、**根 `pnpm build` + 独立 `pnpm --filter @huhu/web run build` 三份构建投影与产出 HTML 9 层序校验**、OK-CSS、全量单元测试（14 项根 Node + Vitest）与 CI 单跑 `check-ordinary-e2e-workflow.test.mjs`、双宿主 Playwright E2E、文件级冻结同版采样器命名 `visual:compare`（常规四主题 + 独立 `--a09` 双真实 SHA 对比）、冻结性能基线回归对比以及独立随包技能打包/摘要/隔离库同步核验，交付同名 **`evidences/15-integrated-verification-visual-and-e2e-acceptance.md`** 与根 **`evidence.md`**，并完成全部资源回收复核。
- **直接依赖**：
  - [13](13-multi-surface-parity-and-effect-audit-zero-debt.md)：原子门禁切换、14 项根 `test` 清单与全仓零债清零完成
  - [14](14-docs-skills-and-agents-md-overhaul.md)：文档、技能与终态 `doc-examples.test.mjs` 复核完成
  - 迁移前由 Lead 用**文件级冻结同版采样器**（含预登记 `old`/`candidate` 扫描根配置与文件 SHA-256 摘要）在保留旧构建上采集的命名视觉基线（`ui-sovereignty-r1` 与独立 `--a09`）及冻结性能基线均已就绪
- **边界**：
  - 由 **Lead 独占串行执行**；验收期间严禁另行派发 worker 或并行启动任何验证/构建。
  - **开工前现场实时准入检查（不沿用历史快照）**：记录现场去重 Huhu 会话/进程数（≤ 7）、`git worktree list --porcelain` 全部检出归属（≤ 4）、仓库/缓存/产物/临时卷逐卷磁盘余量（≥ 40 GiB 且 ≤ 85%，NTFS 注明无 inode 指标）、空闲物理内存（≥ 20 GiB）、无其他运行中重负载任务、无残留测试/Electron/浏览器/开发服务器进程。
  - 截图、日志、性能原始样本与视觉 diff 原件存 `temp/skills-hub/dev/2026-12-30-unified-ui-sovereignty-and-design-iron-laws/`（不入 Git），并建立 `.visual/<name>` 与 `temp/...` 双向索引；票证据严格使用同名文件 `evidences/15-integrated-verification-visual-and-e2e-acceptance.md`，全 Change 通过后才汇总根 `evidence.md`。

## 串行验证顺序与通过判据

在同一候选提交 SHA / 工作区差异上逐项串行执行（遇失败必须保留首个失败证据与修复依据，修复后复验受影响项与完整候选）：

1. **全量静态门禁、格式、行数与死代码**：
   - `pnpm lint`（`oxlint -c oxlint.config.ts .` + `check-lint-rules.mjs` [含生产等价与 23 次独立单规则撤回反证] + `check-import-graph.mjs` [含全仓无环与不可自我屏蔽注释审计] + `stylelint` [含 needless/invalid-scope disables] + `check-css-governance.mjs` + `check-ui-colors.mjs` + `check-plugin-manifests.mjs` + `check-surface-parity.mjs` + `check-homecli-terminal-boundary.mjs`）
   - `pnpm format:check`
   - `pnpm check:source-size`（59 个拆解文件入 Git 跟踪后 0 违规、未改 `a11Baseline`、`RichMarkdownEditor.tsx` ≤ 774 未增）
   - `pnpm knip`（0 孤立文件、0 未用导出、0 僵尸依赖）
2. **全仓类型检查**：
   - `pnpm typecheck`（`--workspace-concurrency=1`，含 vendor 类型、`client-runtime` 双根、`oxlint-plugin-huhu` 严格根、`typecheck-supplemental.mjs`、全包 `tsc --noEmit` 与 `primitive-props.type-tests.tsx` 负测）
3. **双入口 + 独立 Web 三份构建投影、主进程纯度、产出 HTML 9 层序与多跳 OK-CSS 碰撞守护（解决 R3 B5/M4）**：
   - 先串行运行根 `pnpm build`（产出桌面与嵌入 Web 两份投影 + `renderer-projection.mjs` 从 Web 根遍历全边含条件分支零触达桌面源码 + 桌面 main/preload 构建元信息零 React 核验 + `pnpm check:ok-css` 新 5 层多跳与 `vendor.ok-properties` 下 A=0/B=0/C=0 且构建产物确含预期来源层）；
   - 紧接串行运行 **`pnpm --filter @huhu/web run build`**（对齐 `.github/workflows/ci.yml:99–101` 与 `scripts/check-ordinary-e2e-workflow.test.mjs:30–32,134–139`，产出独立 Web `apps/web/out/renderer-graph/renderer-graph.json` 与 `out/standalone`）；
   - 核验三份投影均来自**同一候选 SHA**、分别记录各产物来源/SHA/首个有效 9 层 `@layer` 声明，并复核三类反证（空 `out/` 目录允许第 1 步源码 lint 通过、产出缺失或层序被改时构建失败、旧 SHA 残留产物不可顶替）。
4. **全量单元测试与 CI 工作流单测（核对实际发现清单与执行数 · 解决 R3 M1/M2）**：
   - 运行 `pnpm test`（根终态显式 **14 项** `node --test --test-concurrency=1` 脚本单测 [5 原地更新 + 5 保留 + 4 新增，含 `doc-examples.test.mjs` 与 `ok-css-build.test.mjs`] + Vitest `maxWorkers <= 3`，核对实际发现清单覆盖 `oxlint-plugin-huhu`、`client-runtime`、`ui`、`tests/integration/`、11 个插件各自的测试集合与全部 158+2 / 44+18+51 / 4 editor / 12 桌面 / 1 Web fixture 迁改测试）；
   - 另按 `.github/workflows/ci.yml:61` 显式单跑 CI 工作流测试 **`node --test scripts/check-ordinary-e2e-workflow.test.mjs`** 并单列为 CI 证据项（另只读核对 `node scripts/sync-version.mjs --check`）。
5. **独立随包技能打包、摘要与隔离库同步验收（解决 R2 RM06）**：
   - 由 Lead 核验真实随包交付链：`apps/cli/scripts/bundle-skills.ts`、`apps/desktop/scripts/{before,after}-pack.cjs`、`apps/server/scripts/package.mjs`（或同 SHA CI 打包制品）、`packages/vault/src/bundled-skills.ts` 索引与 SHA 摘要、隔离测试资料库首次安装与再同步、`huhu-dev` 新正文落地与离线 `huhu-guide` 手册可读；**任何未在本机产出对应打包制品的项如实记为“未运行 / 待 CI 制品”，绝不伪造通过**。
6. **Playwright 双宿主 E2E（`workers: 1`）**：
   - 分别在 Desktop（隔离桌面）与独立 Web（无头）实跑并逐平台列报，覆盖全部已分配 spec（11 模块、系统页、动作级多入口与四维授权、719/720/900/1079/1080/390/320 跨档复用节点、`VaultScope` 跨断线草稿阻断、多阶段离场守卫、分级确认、Safe 秘密零进 Tooltip/portal 残值与 Web 剪贴板比对、Web SSH `fileSessionId` 与桌面独立窗 `TerminalView` 交接、首绘/字体三级回退、6 项并发 CSS 失败重试、标题栏拖动区、`keepalive-lru-settle`、BiDi 与 `F6`/`Esc`/`Mod+K`/`Mod+T`）；
   - **诚实分平台与不虚报通过数**：区分 Windows 合成 IME（`t3-ui-04-shell.spec.ts`）与 Linux `HUHU_UI09_IME` 原生 IME（`ui09-native-ime.spec.ts`）、区分 `pnpm e2e` 与 `pnpm e2e:packaged`；**移交 CI 未在本机运行的项一律单列“未运行 / 移交 CI”，绝不计入本机 AC16 通过数**。
7. **文件级冻结同版采样器双基线视觉对照（绝不改采样逻辑或拿候选刷新基线 · 解决 R3 M4）**：
   - 先核验冻结采样器文件集合（`scripts/visual.mjs`、`tests/visual/{visual,widths,a09-matrix}.spec.ts`、共享采样代码与性能脚本）的 SHA-256 与迁移前冻结点完全一致，确认票 12 仅选择了预登记的 `candidate` 扫描根配置；
   - 运行：`pnpm visual:compare ui-sovereignty-r1 --no-build --themes claude,apple,notion,vercel`（以 `宿主 + 实际容器宽度 + 主题 + 模式 + 密度 + 动效 + 字号 + 场景` 配对，登记构建 SHA 与构建日志为来源字段；核对四主题明暗、三密度、719/720/900/1079/1080/390/320、字号缩放、减少动效、Apple 聚焦/失焦与非 Apple 回退；区分像素对照、计算样式、操作回读与仅候选新增场景，缺基准单列）；
   - 独立 `--a09` 双真实构建 SHA 对比：传入候选 `VISUAL_DESKTOP_APP`、`VISUAL_BUILD_SHA`、`VISUAL_BUILD_LOG` 与迁移前基线真实对比（**若尚无两份不同真实构建 SHA，明确标记 `--a09` 双 SHA 未完成，严禁擅自提交伪造身份**）；建立 `.visual/<name>` ↔ `temp/...` 索引与有意差异说明。
8. **冻结性能基线回归对比**：
   - 在同机、同测试资料库与窗口下重跑登录、首页、普通笔记、首开 Wiki/PDF/任务图与反复切换；分开记录冷启动、后台同步、首次与重复操作，附成功/失败数、JS/CSS/worker 请求与字节、延迟分布、heap/DOM/监听器趋势，确认满足预设判退预算（无对应样本不宣称提速）。
9. **资源回收与终审归档**：
   - 回收全部本任务临时 worker、确认零残留进程、清理本任务可再生临时产物并复核 `git worktree list --porcelain`、`hc ls --all` 与各卷磁盘余量；
   - 写入 `evidences/15-integrated-verification-visual-and-e2e-acceptance.md`（分列成功、失败、跳过、未运行、执行中及平台），全票齐备后汇总根 `evidence.md`。

## 验收

- [ ] AC01–AC18 逐项有真实命令输出、运行证据或诚实移交记录支撑，无空项、无假绿灯、移交项未混入本机通过数。
- [ ] `evidences/15-integrated-verification-visual-and-e2e-acceptance.md` 与根 `evidence.md` 完整可复查，且本任务所有临时 worker 与额外检出均已核验回收。
