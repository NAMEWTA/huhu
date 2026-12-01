# 工作台第二波批次验收汇总

> 2026-12-02 归档：本批次统筹的四项 Change 及后续 `bug-fix_2026-12-01-v001-ux-repair` 均已完成 Linux 整合候选交付并随 `0.0.2`（`main@ff0d8ec3`）合入推送。原路径 `.agents/dev/changes/2026-11-30-program-workbench-wave`；归档路径 `.agents/dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave`；主类型 feature。提炼到长期知识：[知识索引](../../../../notes/index.md)。

- **最终冻结候选**：`main@544b6629`（2026-12-01，Linux x64 `wta-ubuntu`，Node 24.22.1，Electron 44.9.1 / Chromium 152.0.7977.167，宿主官方 `hc 0.1.22`）；后续 v0.0.1 收口整合候选 `main@10e28897`（`0.0.2`：`ff0d8ec3`）
- **调度入口**：[program.md](program.md) · [协作记录](../../../../../system/herdr-core/2026-11-30-workbench-wave/topic.md) · [派发清单](../../../../../system/herdr-core/2026-11-30-workbench-wave/manifest.tsv)
- **分支与资源回收**：`wave/knowledge`、`wave/remote`、`wave/ux` 全部以双亲合并提交整合回 `main`；临时 worker（`t240`–`t247`）及三个额外 worktree（`wave-knowledge`、`wave-remote`、`wave-ux`）与对应分支已全部回收，仓库仅保留主检出 `main`。

## 成员验收汇总

| 成员 | 汇总报告 | Linux 整合候选结论 | 用户自测保留项 |
| --- | --- | --- | --- |
| #18 知识库 | [evidence.md](../feature_2026-11-29-issue-18-knowledge-memory/evidence.md) | 全部实施票（M0–M11）Linux 验证通过，含 F10 200 轮与组合 2/3 | 三平台安装包、真实模型 raw/Wiki/auto 对照、真实远程 HC |
| #19 homecli | [evidence.md](../feature_2026-11-30-issue-19-homecli/evidence.md) | 全部实施票（01–11）Linux 验证通过，随包 HC 已切除，10 MiB 吞吐与停机回收通过 | 三平台安装包、真实远程 HC/SSH/密钥、正式 1/4/8 pane 性能基线对比 |
| #20 SSH 工作台 | [evidence.md](../feature_2026-11-30-issue-20-ssh-workbench/evidence.md) | 全部实施票（01–10）Linux 验证通过，无 HC 独立运行、四跳与四入口通过 | 三平台安装包、真实 SSH/密钥/OpenSSH 四节点与正式性能对照 |
| 工作台界面修复 | [evidence.md](../bug-fix_2026-11-30-workbench-ux-repair/evidence.md) | U01–U09 Linux 144/144 矩阵与静态防回退门禁全部通过 | Windows/macOS 原生缩放、三平台安装包与上游实机截图对照 |

## 同一候选全局套件（`main@544b6629`）

| 套件 | 结果 | 原始日志 |
| --- | --- | --- |
| 静态门禁（lint / knip / format / devevidence / ok-patches --replay / sync-version / notices-clean） | 全 0 错误 | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-static.log` |
| 逐包串行 `pnpm typecheck`（25 个 workspace 项目） | 0 错误 | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-typecheck.log` |
| 全仓 `pnpm build` + `check:ok-css` | 0 错误 | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-build.log` |
| 全量 `pnpm test`（Vitest `maxWorkers=3` + `safe.engine.test.ts` 修复后复跑） | 270 文件 / 2783 通过，43 跳过，0 失败 | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-vitest.log` |
| `pnpm test:vendor`（Open Knowledge 闭包） | 526 文件 / 9148 通过，4 跳过，0 失败 | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-testvendor.log` |

## 组合验收场景核对（program.md §组合验收）

| 场景 | 覆盖与结果 | 证据日志 |
| --- | --- | --- |
| 1. 互停独立运行 | 停用 SSH 后用 homecli 双隔离 HC 启动 Agent、断流重挂与同名历史通过；停用 homecli 且缺 HC 时 SSH 独立运行有界 Exec、四跳、文件与四类转发通过 | `c12-e2e-combined.log`、`c2-e2e-ssh-{1,2}.log` |
| 2. 双机同名历史与撤权 | 同名双机历史撤权后，MCP SDK 与普通 CLI 按同一准确版本读取 Wiki 并复核撤权 | `c12-e2e-combined.log`（组合 2） |
| 3. 遗忘与系统回收站还原 | 受管记忆遗忘后从 XDG Trash 还原文件，墓碑继续拦截检索、Wiki 与导出，受管属性只读、仅 YAML `tags` 生效 | `c12-e2e-combined.log`（组合 3） |
| 4. 网关策略跨模块并发保存 | 知识授权、SSH 到期管理权、扩展网关目录并发保存与过期草稿拒绝、撤销恢复通过 | `c12-e2e-grants.log`、`c2-e2e-workflows-1.log` |
| 5. 共享原语与界面矩阵 | 8 模块 × 18 格共 144 格 Linux Electron 矩阵全通过（含 800×600、200% 字号、明暗主题、DPR 1/1.25/1.5、键盘焦点） | `c12-e2e-u09-1.log`、`u09b-6.log`、`u09c-{2,4,5,7,8}.log`、`u09d-3.log` |
| 6. 三平台安装包与原生缩放 | **未验证（用户自测）** — 按用户 2026-11-30 授权仅运行 Linux 开发构建验证，不跑 Windows/macOS E2E 与 release 打包测试；交付范围不变 | 留待用户自测后补齐并归档 |
