# HUHU 全面完美化重构实施计划（Plan）

面向 HUHU 桌面端（Electron `44.9.1` / Chromium `152`）与独立 Web 端，在 **100% 保留现有能力、零兼容直接替换内部实现、绝不损用户文件、不静默扩大外发授权** 的工程宪法下，按 6 个交付波次（Wave 0 → Wave 5）共 **24 张垂直切片票据**（[tasks/01](tasks/01-perf-baselines-e1-e3.md)–[tasks/24](tasks/24-docs-skills-sync-and-final-acceptance.md)）系统完成审美、交互、极限性能、稳定性与全仓架构边界升级。

> **已放行**　用户已确认 A 的固定原型 `32a9bf4d`、本计划与 24 票。按[总编排](../2026-12-22-workbench-delivery-program/program.md)推进 A01–22、B01–15、A23–24。

- **共享上下文**：
  - 行为契约与 SLO：[spec.md](./spec.md) · [decisions.md](./decisions.md) · [roadmap-and-prototype-plan.md](./roadmap-and-prototype-plan.md)
  - 体验、视觉与动效真源：[design-system-v2.md](./design-system-v2.md) · [motion-and-microinteractions.md](./motion-and-microinteractions.md) · [plugin-experience-blueprint.md](./plugin-experience-blueprint.md) · [ui-audit.md](./ui-audit.md)
  - 性能、存储与架构真源：[breakthrough.md](./breakthrough.md) · [performance-engineering.md](./performance-engineering.md) · [architecture-and-code-audit.md](./architecture-and-code-audit.md)
  - 对抗性审查证据链：[R1](./adversarial-review-codex.md) → [R2](./adversarial-review-codex-r2.md) → [R3](./adversarial-review-codex-r3.md) → [R4 (GO)](./adversarial-review-codex-r4.md)
  - 固定交互原型与走查记录：[prototype/index.html](./prototype/index.html)（SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`）与 [prototype-review.md](./prototype-review.md)
  - 宿主硬资源限制与复测规程：[AGENTS.md](../../../../../AGENTS.md) 与 [environment.md](../../context/environment.md)（最多 4 worktree / 7 存活会话 / 1 项验证或重负载并发；轻载 RAM ≥ 12 GiB、重载 ≥ 20 GiB、各相关卷 ≥ 40 GiB 且磁盘 ≤ 85%；实施者每次仅跑单文件定向单测，Lead 串行执行构建、E2E 与全量验收）
- **接续点（2026-12-30 01:40 顾问对齐，已放行并进入终验前收口）**：
  - 整合分支 `integrate/workbench-completion-20261226`（`178e2d92a`）已完成全部 24 张票据的核心实现，当前原票勾选 **73/81**（19 张票据已全勾待同版复验，剩余 5 张票据有未勾项：`14` 2/4、`18` 2/3、`19` 2/3、`23` 2/3、`24` 1/4）。全仓 28 个 >950 LF 超大文件均已拆解至 ≤ 947 LF；内置插件经 `43da770f5` 新增独立的 `tools` 插件后由原 10 个演进为 **11 个（688 能力）**。
  - 当前在途收口与卡点解法见 [总编排交接](../2026-12-22-workbench-delivery-program/handoff.md) 与 [独立审查](../2026-12-22-workbench-delivery-program/review.md)：① `19` 剩 `q815a-notes` 3 项 D 盘机械盘持久化等待超时（自动化 220/220、任务 704/704、Wiki 15/15 已绿）；② `14` 4/5 入口包体已达标，在途 `perf/editor-atomic-views-20261229` 收口媒体视图，`direct-notes` 物理底板与冷启动优化路线待按 [decisions.md](./decisions.md) D-06 对齐；③ `12` L3 受限检索与 2,000 外改阻塞待按两步方案降耗时；④ `18` 需压降 `open-editor` INP 并补 Linux 实机并排截图；⑤ `23`/`24` 待在唯一验收树完成全量串行终验与跨平台核验。
  - 实施期间唯一权威进度记录：各票据勾选状态、同名证据报告与 [总编排交接](../2026-12-22-workbench-delivery-program/handoff.md)。
- **交付点**：按 [总编排 program.md](../2026-12-22-workbench-delivery-program/program.md) 第 1–7 步在整合分支完成全部验收、逐级双亲合回 `main`、两次主线推送、补丁正式发行（+0.0.1）、复盘知识沉淀与三份 Change 统一归档。

---

## 一、24 张垂直切片票据 DAG 总表

全图经拓扑核验确认 **0 断链、0 自依赖、0 环路**，严格按真实产物依赖接线（资源排队由 Lead 在派发前按 [environment.md](../../context/environment.md) 现场核对，不混入任务依赖边）：

| 票据 | 波次 | 交付摘要 | 直接依赖与必需产物 | 唯一写入边界（防并行冲突） |
| --- | --- | --- | --- | --- |
| [01 性能基线采集 E1–E3](tasks/01-perf-baselines-e1-e3.md) | W0 | L1/L2/L3 冷启、L3 五档受限检索/大包导入、INP 与 6 态空闲可复查基线 | 无 | 只读采样，仅写 `temp/` 基线文件 |
| [02 桌面压缩与 Babel 过滤](tasks/02-desktop-minify-and-babel-scope.md) | W1 | Desktop renderer `minify: true`、Babel `include` 过滤、`shadcn`/`lucide-react` 清理 | 无 | `apps/desktop/electron.vite.config.ts`、`scripts/workbench-vite-options.ts`、`packages/editor/package.json` |
| [03 共享 UI 原语与 CSS 基线](tasks/03-shared-ui-primitives-and-css-baseline.md) | W1 | 5 个共享原语、迁出 `@huhu/ui/git-history`、清 61 条过时 CSS 基线、`oxlint` 门禁 | 无 | `packages/ui/**`、`scripts/check-css-classes.mjs`、`css-duplicates-baseline.json`、`plugins/versioning` 导入切换 |
| [04 邮件双轨发信与 K06 回查](tasks/04-mail-richtext-oversized-and-outbox-recovery.md) | W1 | B1 富文本双轨、B2 大信按需下载与自发自收、K06 未知发信 outbox 回查、6 游离文件归位 | 无 | `plugins/mail/**` |
| [05 保险箱改密、删旧环与安全 GC](tasks/05-safe-master-pw-gc-and-legacy-removal.md) | W1 | B3 双框改密/密码辅助、B4 撤 `legacyRing` 与安全 GC（严保 `index.ts:138-151`）、`summaryList`、`safe.lock` | [03](tasks/03-shared-ui-primitives-and-css-baseline.md) 的 `<PasswordInput>`/`<ConfirmDialog>` | `plugins/safe/**` |
| [06 知识库内联查找与编辑器修复](tasks/06-notes-inline-find-plaintext-and-editor-fixes.md) | W1 | B6 三视图统一内联查找、B7 纯文本编码/混合换行分列与 `canCreate`、编辑器单例与事务修复 | 无 | `packages/editor/src/**`、`plugins/notes/src/ui/{NoteDocument,TextFileView,HtmlPreview,EncodingConversion,NoteExplorer,WikiArticle}.tsx`、`DocumentSession.ts` |
| [07 待办可视化冲突与宿主草稿](tasks/07-tasks-visual-conflict-and-host-drafts.md) | W1 | B8 字段级冲突对比、新建手动提交 vs 已有任务失焦保存与撤权拒写、桌面/Web 身份隔离草稿与 `intentKey` 回查 | [03](tasks/03-shared-ui-primitives-and-css-baseline.md) 的 `<ConflictResolver>`/`<KeyValueGrid>` | `plugins/tasks/src/ui/{TaskEditor,TaskDispatchPanel,TaskGraphView}.tsx`、任务本地草稿暂存 |
| [08 账本跨页撤销与 Q8-A 索引](tasks/08-ledger-cross-page-undo-and-q8a-derived-index.md) | W1 | B9 跨页 5 秒单删撤销持有者、Q8-A 保留 `state.json` 真源 + 可删派生索引、2 游离文件归位 | 无 | `plugins/ledger/**`、跨页待删持有者模块 |
| [09 MCP 脱敏 stderr 与指纹重授](tasks/09-mcp-redacted-stderr-policy-and-reauth.md) | W1 | B10 脱敏 stderr、按源网络/重定向校验、指纹绑定许可重授、OAuth 恢复、3 页签与可移植导出接口 | [03](tasks/03-shared-ui-primitives-and-css-baseline.md) 的 `<KeyValueGrid>`/`<ConfirmDialog>` | `plugins/mcp/**`、授权面板扩展点 |
| [10 内核/Vault/传输底座加固](tasks/10-engine-vault-and-transport-hardening.md) | W1 | `boot.ts` 回滚、K09 持锁删 PID 与先订阅后枚举、HTTP 信封/限流、WS O(1) 队列、流式导入、SSH 偏移续传 | 无 | `apps/engine/src/boot.ts`、`packages/vault/src/{watch,package,lock,index}/**`、`packages/kernel/src/server/**`、`engine-client/**`、`packages/cli/**` |
| [11 内置插件契约与 120 列基线](tasks/11-builtin-plugin-registry-and-format-baseline.md) | W2 | 分层内置插件登记表（单插件闭环先验）、`check-plugin-manifests.mjs`、`boot.ts` 拆解、全仓 120 列纯格式提交与新 LF 基线 | [04](tasks/04-mail-richtext-oversized-and-outbox-recovery.md)、[05](tasks/05-safe-master-pw-gc-and-legacy-removal.md)、[08](tasks/08-ledger-cross-page-undo-and-q8a-derived-index.md)、[10](tasks/10-engine-vault-and-transport-hardening.md)（全仓 120 列提交待 W1 合入后串行） | `packages/contracts/src/builtin-plugin-meta.ts`、`apps/engine/src/builtin-engine-registry.ts`、`packages/workbench-app/src/builtin-ui-registry.ts`、`.oxfmtrc.json` |
| [12 受限检索 BM25 与读模型](tasks/12-restricted-search-bm25-and-read-models.md) | W2 | K01 可见语料等价 BM25 分区索引、`SemanticRepository` 读模型、K10 `PlanDatabase` 语句复用、K12 展示轻缓存与 5×7 存储矩阵 | [01](tasks/01-perf-baselines-e1-e3.md) 的 E2 基线；[10](tasks/10-engine-vault-and-transport-hardening.md) 的先订阅 watcher | `packages/vault/src/{index,semantic,plan}/**`、`packages/kernel/src/{dispatcher,knowledge-access,settings,plugins/preferences}.ts` |
| [13 WS 订阅先行去重与安全保活](tasks/13-ws-subscribe-first-and-safe-keepalive.md) | W2 | K05 `epoch+seq` 首连去重、`AppShell` 细粒度订阅、4 槽非终端保活 LRU（含第 5 页受保护结算与撤权清敏） | [11](tasks/11-builtin-plugin-registry-and-format-baseline.md) 的 `keepAlive` 策略元数据 | `packages/workbench/src/engine-client/**`、`AppShell.tsx` 订阅/保活逻辑 |
| [14 单构建图双薄入口与按需分包](tasks/14-single-graph-dual-entry-and-lazy-chunks.md) | W2 | K11 独立 `desktop.html`/`web.html` 与独立 CSP/资产清单、10 插件懒分包、`check-asar-contents.mjs` 与 E1 复测 | [02](tasks/02-desktop-minify-and-babel-scope.md) 的压缩配置；[11](tasks/11-builtin-plugin-registry-and-format-baseline.md) 的字面量 `import()` 清单 | 构建配置、`apps/desktop/src/main/index.ts:177,345`、`web-assets.ts`、`electron-builder.yml`、`scripts/check-asar-contents.mjs` |
| [15 Design System v2 与四主题](tasks/15-design-system-v2-themes-and-typography.md) | W3 | 7 UI 字阶、Q3-A 8 态独立色温/材质与回退、Q3-Mono-A 等宽懒加载、0 死变量与增强版 `theme.test.ts` | [03](tasks/03-shared-ui-primitives-and-css-baseline.md) 的 UI 底座 + 原型终审放行 | `packages/ui/src/themes/**`、`packages/ui/scripts/gen-themes.ts`、`theme.test.ts`、`shell.css` 71 字号替换 |
| [16 CSS 零债务拆解与外缘滚动](tasks/16-css-architecture-cleanup-and-outer-scroll.md) | W3 | 拆解 `shell.css`(2,785 LF) 与 7 个 `*-etc.css`、AST+渲染核实收敛 27 活重复/死类、1920px 外缘滚动修复 | [11](tasks/11-builtin-plugin-registry-and-format-baseline.md) 的 120 列基线；[15](tasks/15-design-system-v2-themes-and-typography.md) 的 DS v2 token | `packages/workbench/src/shell/*.css`、7 个 `*-etc.css`、`css-duplicates-baseline.json`、设置外缘滚动样式 |
| [17 壳层 Q1/Q4/Q5/Q6/Q7 与恢复页](tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) | W3 | Q1-A/Q5-A/Q6-A/Q7-A 壳层、启动页 Q4-A 受管示例、Web 独立登录与 4 选项退出、K08 桌面无桥接恢复页、首页工作室 | [13](tasks/13-ws-subscribe-first-and-safe-keepalive.md)、[15](tasks/15-design-system-v2-themes-and-typography.md)、[16](tasks/16-css-architecture-cleanup-and-outer-scroll.md) | `packages/workbench/src/{shell,launch,home}/**`、`apps/desktop/src/main/{window-error-page,startup-vault,index}.ts`、`apps/web/src/main.tsx` |
| [18 命令面板 Q2-A、灵动岛与微动效](tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | W3 | Q2-A 640px 模态命令面板、仅把手垂直上滑灵动岛、`ActionMenu` 0ms 派发、12 类裁剪微动效、E3 复测与 W3 Linux 实机截图 | [15](tasks/15-design-system-v2-themes-and-typography.md)、[17](tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) | `command-palette/**`、`packages/ui/src/{overlays,motion}/**`、通知抽屉 |
| [19 Notes/Tasks/Auto 精修与拆解](tasks/19-flagship-notes-tasks-automations-polish-and-split.md) | W4 | 三核心插件事件化/虚拟化精修、Automations 终端审批拒权与来源回读、11 个 >950 LF 文件拆解 | [06](tasks/06-notes-inline-find-plaintext-and-editor-fixes.md)、[07](tasks/07-tasks-visual-conflict-and-host-drafts.md)、[11](tasks/11-builtin-plugin-registry-and-format-baseline.md)、[12](tasks/12-restricted-search-bm25-and-read-models.md)、[15](tasks/15-design-system-v2-themes-and-typography.md) | `plugins/{notes,tasks,automations}/**` |
| [20 HomeCLI & SSH 虚拟化与拆解](tasks/20-terminals-homecli-and-ssh-virtual-sftp-split.md) | W4 | HomeCLI 与 SSH 严格隔离精修、5k 虚拟 SFTP、每主机本地书签、`dot-progress` 续传、10 个 >950 LF 文件拆解 | [10](tasks/10-engine-vault-and-transport-hardening.md)、[11](tasks/11-builtin-plugin-registry-and-format-baseline.md)、[15](tasks/15-design-system-v2-themes-and-typography.md)、[18](tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | `plugins/{homecli,ssh}/**`、`TerminalView` |
| [21 日常四模块精修与 K06 收口](tasks/21-daily-plugins-mail-ledger-safe-plugins-center.md) | W4 | PluginCenter K06 开关四态收口、Mail 去 1.5s 轮询、Ledger/Safe 精修与 4 个 >950 LF 文件拆解 | [04](tasks/04-mail-richtext-oversized-and-outbox-recovery.md)、[05](tasks/05-safe-master-pw-gc-and-legacy-removal.md)、[08](tasks/08-ledger-cross-page-undo-and-q8a-derived-index.md)、[11](tasks/11-builtin-plugin-registry-and-format-baseline.md)、[15](tasks/15-design-system-v2-themes-and-typography.md)、[18](tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | `PluginCenterModule.tsx`、`plugins/{mail,ledger,safe}/**` |
| [22 版本 K02 显式 Git 预览与拆解](tasks/22-versioning-explicit-git-sync-and-backup-polish.md) | W4 | K02 默认不扩权 + 显式预览勾选（账本正文/附件与 MCP 脱敏字段）、墓碑拦截还原、`sync.ts`(1,025) 拆解 | [03](tasks/03-shared-ui-primitives-and-css-baseline.md)、[09](tasks/09-mcp-redacted-stderr-policy-and-reauth.md)、[10](tasks/10-engine-vault-and-transport-hardening.md)、[11](tasks/11-builtin-plugin-registry-and-format-baseline.md)、[15](tasks/15-design-system-v2-themes-and-typography.md)、[18](tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | `plugins/versioning/**`、统一 Myers diff 核心 |
| [23 全仓门禁收口与 CI 4 分片](tasks/23-repo-gates-ts-coverage-and-ci-sharding.md) | W5 | 全仓 TS 覆盖补齐、120 列行数 ratchet、合并校验脚本+负向夹具、ASAR 入发版、CI `macos-26` + E2E 4 分片 | [11](tasks/11-builtin-plugin-registry-and-format-baseline.md)、[14](tasks/14-single-graph-dual-entry-and-lazy-chunks.md)、[16](tasks/16-css-architecture-cleanup-and-outer-scroll.md)、[19](tasks/19-flagship-notes-tasks-automations-polish-and-split.md)–[22](tasks/22-versioning-explicit-git-sync-and-backup-polish.md) | `tsconfig*.json`、`scripts/check-*.mjs`、`.github/workflows/{ci,release}.yml` |
| [24 文档/技能同步与全量三平台终验](tasks/24-docs-skills-sync-and-final-acceptance.md) | W5 | 同步 `README`/`docs/workbench.md`/截图/`skills/`，回收全部临时 worker 后单一验收工作树串行全量套件、E1–E3 终评、三平台核验与根 `evidence.md` | [01](tasks/01-perf-baselines-e1-e3.md)、[14](tasks/14-single-graph-dual-entry-and-lazy-chunks.md)、[17](tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md)–[23](tasks/23-repo-gates-ts-coverage-and-ci-sharding.md) | Lead 独占串行：`README.md`、`docs/**`、`skills/**`、Change 根 `evidence.md` |

---

## 二、规格反查覆盖表（100% 承接无漏项）

| 规格要求 / 明确数量 / 安全红线 | 实现归属票据 | 验证归属与入口 |
| --- | --- | --- |
| **8+1 项用户选定推荐方向**（Q1-A / Q2-A / Q3-A / Q3-Mono-A / Q4-A / Q5-A / Q6-A / Q7-A / Q8-A） | `08`(Q8-A)、`15`(Q3-A/Mono-A)、`17`(Q1-A/Q4-A/Q5-A/Q6-A/Q7-A)、`18`(Q2-A) | 各票定向单测 + E2E；`18` W3 Linux 实机截图与 `24` 终版对照固定原型 `32a9bf4d` |
| **B1–B10 已证高危缺陷清零**（10 / 10） | `04`(B1/B2)、`05`(B3/B4)、`06`(B6/B7)、`07`(B8)、`08`(B9)、`09`(B10)、`22`(B5) | 每票独立 TDD 失败→通过回归单测 + Lead 串行 E2E |
| **K01–K12 对抗审查硬安全与架构不变量**（12 / 12） | `12`(K01/K10/K12)、`22`(K02)、`05`(K03)、`08`(K04)、`13`(K05)、`04`+`21`(K06)、`17`(K07/K08)、`10`+`12`(K09)、`14`(K11)、`11`+`12`(K12) | 各票安全/故障单测 + `12` 5×7 存储矩阵 + `24` 全量回归 |
| **全仓口径 S 28 个 > 950 LF 文件按所有权拆解**（28 / 28） | `11`(`boot.ts` 1 个)、`16`(`shell.css` 1 个)、`19`(Notes/Tasks/Auto 11 个)、`20`(HomeCLI/SSH 10 个)、`21`(Mail/Safe 4 个)、`22`(`sync.ts` 1 个) | `11` 建立 120 列新基线 → `23` 行数 ratchet 门禁全绿校验 |
| **61 条过时 CSS 基线 + 27 条活重复 + 7 个 `*-etc.css` + 8 游离文件** | `03`(61 过时基线 + `git-history`)、`04`(6 Mail 游离)、`08`(2 Ledger 游离)、`16`(27 活重复 + 7 `*-etc.css`) | `check-css-classes.mjs`、`pnpm check:ok-css`、`oxlint` 负向夹具（`03`/`16`/`23`） |
| **M1/M2/M3/M4 量化性能 SLO（E1–E3）与 RSS ≤ 600 MiB** | `01`(基线)、`02`+`14`(M1 包体/冷启)、`12`+`19`+`20`(M2 热读/5k SFTP)、`13`+`18`+`21`(M3 INP/空闲)、`23`(M4 门禁/CI 4 分片) | 双侧基线对照：`12`(E2)、`14`(E1)、`18`(E3)、`24`(E1–E3 全量终评) |
| **双宿主独立信任边界（Desktop + Web）与三平台发版** | `14`(双 HTML/CSP/ASAR/Linux server)、`17`(Desktop 启动/无桥接恢复 + Web 独立登录退出)、`23`(CI 4 分片与发版校验)、`24`(三平台与文档/技能同步) | `14` `check-asar-contents.mjs` + `24` Linux 实机截图、Windows 隔离桌面/CI、Web 真实浏览器、CI 三平台安装包 |

---

## 三、分波次交付编排、并行边界与组级验收门禁

严格遵循 `AGENTS.md` 职责边界：**实施者仅编写业务代码、单测和 Playwright spec 并逐文件运行定向单测；Lead 独占所有构建（`pnpm build`）、全仓检查（`pnpm typecheck`/`lint`/`knip`）、Playwright E2E、性能采样与资源回收。**

### 启动检查清单（放行实施前执行一次）
- [ ] 获得用户对整套 Change 文档、固定原型（`32a9bf4d`）与本计划/24 张票据的明确放行指令。
- [ ] Lead 按 [environment.md](../../context/environment.md) 现场核验可用物理内存（轻载 ≥ 12 GiB / 重载 ≥ 20 GiB）、各卷余量（≥ 40 GiB、使用率 ≤ 85%）、`git worktree list --porcelain`（≤ 4）与 `hc ls --all`（≤ 7）。
- [ ] 建立本 Change 整合分支，严格按每波文件写入边界派发独立切片；绝不让两个 worker 同时写入同一共享文件或同一整合分支。

### Wave 0 · 只读性能基线采集（票据：`01`）
- **交付与并行**：Lead 独占 1 个重负载名额串行完成 [01](tasks/01-perf-baselines-e1-e3.md)，产出 `baselines/e1-cold-start.json`、`e2-hot-ops.json`、`e3-interaction-idle.json`。
- **组级门禁**：`git status` 零产品改动；三套基线均附精确提交 SHA、平台、样本规模、成功/失败数与分位算法。

### Wave 1 · 共享原语、桌面压缩、高危缺陷清零与底座加固（票据：`02`–`10`）
- **并行排布**：
  - 第一批可安全并行（零目录交集，按主机内存逐个放行）：`02`、`03`、`04`、`06`、`08`、`10`；
  - `03` 合并落盘后，立即并行放行：`05`、`07`、`09`。
- **组级集成验证（Lead 串行）**：全部 9 票合入整合分支后，串行运行 `pnpm build`、`pnpm check:ok-css`、`node scripts/check-css-classes.mjs`、`pnpm typecheck` 与本波新增/受影响 Playwright E2E spec（含 `alignment-workbench.spec.ts`、Mail outbox 未知回查、Safe 改密/GC、Ledger 跨页 5 秒撤销、Notes 三视图查找）。

### Wave 2 · 内置插件登记契约、受限检索等价重构与单构建图双入口（票据：`11`–`14`）
- **关键顺序（防大面积格式合并冲突）**：
  - 先由 Lead 串行整合 [11](tasks/11-builtin-plugin-registry-and-format-baseline.md)（完成内置插件契约、单插件闭环、`boot.ts` 拆解与独立纯格式 120 列提交并重算精确 LF 基线）；
  - `11` 落盘后，安全并行推进 `12`（受限检索/读模型）、`13`（WS 去重与安全保活）、`14`（单构建图双入口与按需分包）。
- **组级集成与性能验证（Lead 串行）**：全绿通过 `search-restricted.test.ts` 五档等价测试、5×7 存储故障矩阵、`check-plugin-manifests.mjs`、`check-asar-contents.mjs`、`pnpm build`、`pnpm check:ok-css`；重跑 E1+E2 双侧对比基线，核验入口 JS ≤ 600 KB gzip / CSS ≤ 120 KB 与 L3 门控搜索延迟。

### Wave 3 · Design System v2、已确认壳层体验与裁剪微动效（票据：`15`–`18`）
- **顺序链**：`15`（DS v2 token 与 8 态主题）→ `16`（CSS 拆解与外缘滚动）→ `17`（Q1-A/Q4-A/Q5-A/Q6-A/Q7-A 壳层、Web 登录、无桥接恢复页、首页工作室）→ `18`（Q2-A 命令面板、仅把手灵动岛、0ms `ActionMenu` 与 12 类裁剪微动效）。
- **组级视觉与性能审查门禁（Lead 串行）**：
  - 实跑 `theme.test.ts`、`window-chrome.spec.ts`（含桌面无桥接恢复页与 Windows 隔离桌面/CI 原生命中）；
  - 重跑 E3 对比基线（单次首次反馈 ≤ 16ms、INP p95 ≤ 35ms、6 态空闲轮询采样）；
  - 在 **Linux 真实桌面应用** 对 P1–P5 全部页面执行截图并与固定原型 `32a9bf4d` 逐页并排审查（截图保存至 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/wave3-linux/`，不入 Git）。

### Wave 4 · 十大插件体验精修、K02 显式 Git 预览与剩余超大文件拆解（票据：`19`–`22`）
- **并行排布**：`19`（Notes/Tasks/Auto）、`20`（HomeCLI/SSH）、`21`（Mail/Ledger/Safe/PluginsCenter）、`22`（Versioning/Backup）四票写入路径完全隔离，可按主机资源上限分批并行实施。
- **组级集成验证（Lead 串行）**：逐项复跑新增插件 E2E（含 5,000 行 SFTP 虚拟化、K06 插件开关四态、K02 Git 默认未勾选与显式预览、墓碑拦截）；核对口径 S 下全部 28 个 >950 LF 文件均已拆解完成；完成新增可见变更页面的 Linux 实机截图终审。

### Wave 5 · 全仓门禁收口、CI 提速与单一验收工作树全量终验（票据：`23`–`24`）
- **顺序**：先落地 [23](tasks/23-repo-gates-ts-coverage-and-ci-sharding.md) 收口全仓 TS 覆盖、行数 ratchet、负向夹具校验与 CI 4 分片；再回收全部临时 worker 与多余 worktree，由 Lead 在单一验收 worktree 串行完成 [24](tasks/24-docs-skills-sync-and-final-acceptance.md) 全部文档/技能同步、全量套件、E1–E3 终版对照、多平台与 CI 三平台安装包核验，最后交付 Change 根 `evidence.md`。

---

## 附录 A：原型证据与确认范围

- **固定版本入口**：[prototype/index.html](./prototype/index.html)（8 个纯离线文件，零外链 CDN，可确定性重置）
- **固定 SHA-256 指纹**：`32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`（已通过 `fingerprint.mjs --expect` 校验一致）
- **走查与用户反馈记录**：[prototype-review.md](./prototype-review.md)
  - 真实浏览器走查：本机无头 Chromium `151.0.7922.34` 执行 50/50 项断言全通过、0 控制台/页面错误，10 组截图逐张目视审查并修正 5 项视觉细节复验通过。
  - 用户确认现状：2026-12-22 16:48 UTC+8 已明确选定 8+1 项推荐方向（**Q1-A、Q2-A、Q3-A、Q3-Mono-A、Q4-A、Q5-A、Q6-A、Q7-A、Q8-A**），随后已正式放行全部 24 张票据并与 Change B 按 [总编排](../2026-12-22-workbench-delivery-program/program.md) 推进至终验前收口（2026-12-30 核验原型 SHA-256 仍与 `32a9bf4d...` 完全一致）。

## 附录 B：拒绝的替代方案

- **Q1-B / Q2-B / Q3-B / Q3-Mono-B / Q4-B / Q5-B / Q6-B / Q7-B / Q8-B / Q8-C**：用户于 2026-12-22 16:48 明确选择全套推荐分支（A 方案），尤其 Q8-B/C 会导致旧 `state.json` 无法直读并伴随 CSV 丢失附件/预算/贷款/关系/回执的风险，采用 Q8-A 兼顾零数据破坏与高性能聚合查询。
- **全局 FTS5 查 Top-K 后过滤（K01 淘汰）**：违反 `search-restricted.test.ts` 隐藏文档不得影响可见文档 BM25 词频与排序分数的硬不变量。
- **把 `.huhu/ledger/` 与 `.huhu/mcp/` 默认加入 Git 同步（K02 淘汰）**：会导致已配置远端的老用户升级后未经同意自动外发财务与本机服务配置，改用显式预览勾选与可移植字段脱敏。
- **Ledger 切页立即 flush 待删记录（K04 淘汰）**：违背 5 秒撤销承诺，改为跨页待删持有者。
- **`PlanDatabase` 直接切 WAL 或纳入数据包（K10 淘汰）**：与现行排除规则及 sidecar 拒绝 WAL 契约冲突，保留现行模式并仅做零风险语句复用。
- **合并外部插件进共享进程 / 放宽权限表 / `mksnapshot`（K12 & Breakthrough 淘汰）**：牺牲隔离安全或三平台维护极度脆弱且当前瓶颈不在 V8 堆初始化。

## 附录 C：核心高风险与安全顺序清单

| 风险域 | 落点票据 | 关键安全顺序 / 停止与恢复条件 |
| --- | --- | --- |
| **受限搜索信息泄漏（K01）** | `12`、`18` | 必须以可见语料等价分区建索引，撤权立刻清缓存与清屏；任一可见度（0/1/10/50/100%）BM25 偏差即阻断合并 |
| **默认外发隐私/密钥（K02/M03）** | `09`、`22` | Git 同步默认不含账本/MCP；MCP 导出与 stderr 强制脱敏剔除 `cwd`/路径/密钥；配置指纹变化旧授权即失效 |
| **不可找回密文与锁安全（K03/K09）** | `05`、`10`、`12` | Safe 绝不删 `index.ts:138-151` 复核、损坏拒开不初始化、先清敏再扣锁；`Vault.close()` 持锁删 `writer.pid` 再释放锁；`VaultWatcher` 先订阅缓冲再枚举 |
| **写入未知态盲目重发（K06）** | `04`、`07`、`21` | 邮件按 `draftId+revision` 查 outbox 找回 `operationId`（不传 `intentKey`）；持久意图查 `/api/v1/operations`；插件开关仅保存失败回退、启动失败保持打开+重试 |
| **120 列全仓格式化合并冲突（M14）** | `11`、`16`、`19`–`23` | `11` 的 120 列纯格式提交须在 Wave 1 全量合入后独立串行落盘，Wave 2–4 全部基于其后提交开工 |
| **宿主 OOM / 磁盘越线（AGENTS.md）** | 全波次（Lead 管控） | 派发前现场核对内存 ≥ 12/20 GiB、磁盘 ≥ 40 GiB；重负载期间内存 < 6 GiB 或磁盘越线立即暂停并保留现场，绝不终止他人进程 |

## 附录 D：接手阅读清单

1. 项目宪法与宿主约束：[AGENTS.md](../../../../../AGENTS.md) · [environment.md](../../context/environment.md)
2. 行为规格与已锁定决定：[spec.md](./spec.md) · [decisions.md](./decisions.md)
3. 体验、动效与固定原型：[design-system-v2.md](./design-system-v2.md) · [motion-and-microinteractions.md](./motion-and-microinteractions.md) · [prototype/index.html](./prototype/index.html)（`32a9bf4d`） · [prototype-review.md](./prototype-review.md)
4. 插件与性能架构细则：[plugin-experience-blueprint.md](./plugin-experience-blueprint.md) · [performance-engineering.md](./performance-engineering.md) · [architecture-and-code-audit.md](./architecture-and-code-audit.md) · [breakthrough.md](./breakthrough.md)
5. Codex 四轮对抗审查红线参考：[R4 (GO)](./adversarial-review-codex-r4.md)
