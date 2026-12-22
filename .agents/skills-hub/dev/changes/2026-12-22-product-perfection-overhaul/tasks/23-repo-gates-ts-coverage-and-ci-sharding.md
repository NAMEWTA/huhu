# 23 全仓 TypeScript 覆盖收口、行数 Ratchet 门禁、合规校验整合与 CI 4 分片提速

规格：[spec.md](../spec.md) 第三节第 4/6 条、[decisions.md](../decisions.md) D-04、[architecture-and-code-audit.md](../architecture-and-code-audit.md) 第四、五节（M13/M14/F54）、[roadmap-and-prototype-plan.md](../roadmap-and-prototype-plan.md) Wave 5。
共享上下文：[plan.md](../plan.md) 共享上下文（严禁为了压缩 CI 时长删减 Windows/macOS/Linux 三平台测试或服务端覆盖；严禁误删仍被文档/基准引用的有效探针脚本）。
影响关系：在全部 28 个 >950 LF 文件完成拆解与单构建图落地后，收紧全仓工程门禁与 CI 并发流水线，确保后续提交无法回退类型覆盖、文件体积、样式/清单漂移或安装包合规。
交付：
1. **TypeScript 全仓覆盖收口**：补齐根 `tsconfig.json` 对 `tests/**`、`apps/desktop/test/**`、`scripts/*.ts`、`apps/server` 及插件 `engine`/`ui` 分离类型检查覆盖，保持 `pnpm typecheck` 两阶段 `--workspace-concurrency=1` 硬资源约束。
2. **行数 Ratchet 门禁与校验脚本整合**：基于 `11` 建立的 120 列新基线落地只降不升的行数 ratchet 检查（验证 28 个 >950 LF 文件已全部拆解达标）；整合 `scripts/check-*.mjs` 并为每项合并后的门禁保留**等价负向违规夹具测试**（绝不削弱 `check:ok-css`、`check-plugin-manifests.mjs`、`check-css-classes.mjs` 与 `check-asar-contents.mjs`）；经全仓引用核查后仅清理确无文档/基准引用的过时脚本（保留所有有效基准与探针）。
3. **CI 与发版流水线升级**：将 `scripts/check-asar-contents.mjs` 与 `extraResources` 校验接入发版工作流；对齐 CI `macos-26` 运行器配置；将 Playwright E2E 拆为 **4 分片并行**，朝探索性工程目标（墙钟 ≤ 45 min）推进且不减少三平台（Windows / macOS / Linux）与独立服务端测试覆盖。
直接依赖：[11](11-builtin-plugin-registry-and-format-baseline.md) 的 120 列基线与清单脚本；[14](14-single-graph-dual-entry-and-lazy-chunks.md) 的单构建图与 `check-asar-contents.mjs`；[16](16-css-architecture-cleanup-and-outer-scroll.md) 的 `shell.css` 拆解；[19](19-flagship-notes-tasks-automations-polish-and-split.md)、[20](20-terminals-homecli-and-ssh-virtual-sftp-split.md)、[21](21-daily-plugins-mail-ledger-safe-plugins-center.md)、[22](22-versioning-explicit-git-sync-and-backup-polish.md) 的全部 28 超大文件拆解。
边界：唯一写入者覆盖根 `tsconfig*.json`、各工作区测试/服务 `tsconfig.json`、`scripts/check-*.mjs`（及负向夹具测试）、`.github/workflows/{ci,release}.yml`、`package.json` 脚本入口；严禁擅自修改 `AGENTS.md` 中的硬资源限制或移除任何平台发行任务。
当前代码指针：`tsconfig.json`、`apps/server/`、`apps/desktop/test/`、`tests/`、`scripts/`、`.github/workflows/ci.yml`、`.github/workflows/release.yml`；拟新增行数 ratchet 检查与违规夹具单测。

## 实施要点
- 先逐条扫描 `README.md`、`docs/`、`.agents/skills-hub/` 与 `.github/workflows/` 对 `scripts/` 的全部引用，确认无引用后才允许移除过时脚本（解决 M14）。
- 每一项校验门禁合并后必须跑正反双态测试（合法仓库通过 + 故意注入违规项立即以非零退出码拦截）。
- 4 分片 E2E 必须保证每个 spec 恰分配至一个分片，无遗漏用例且每个分片内仍固定 `workers: 1`。

## 验收
- [ ] Lead 串行执行 `pnpm typecheck`（覆盖 `tests/**`、`apps/desktop/test/**`、`scripts/*.ts`、`apps/server` 及插件 `engine/ui`）全绿。
- [ ] 行数 ratchet 门禁与全部合并校验脚本（含 `check-plugin-manifests`、`check-css-classes`、`check-asar-contents`、`check:ok-css`）正态全绿、负向违规夹具 100% 拦截；确认口径 S 下原 28 个 >950 LF 文件全部拆解达标。
- [ ] `.github/workflows/ci.yml` 与 `release.yml` 语法及分片配置通过核查（`macos-26` 对齐、E2E 4 分片完整覆盖无漏 spec、`check-asar-contents` 接入发版），保留 Windows/macOS/Linux 三平台安装包与 Linux 服务端全部交付物。

## 验证入口
- 实施者运行新增门禁脚本与负向违规夹具单测。
- Lead 串行执行 `pnpm typecheck`、`pnpm lint`、`pnpm format:check`、`pnpm knip`、`pnpm build`、`pnpm check:ok-css`（RAM ≥ 20 GiB）。
