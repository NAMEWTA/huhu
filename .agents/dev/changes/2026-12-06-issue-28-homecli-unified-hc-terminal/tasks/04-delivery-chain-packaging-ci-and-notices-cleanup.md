# 04 交付链清理：桌面与 Server 打包、启动器、CI 与三方许可

规格：[spec.md](../spec.md)（[S01](../spec.md#s01-单一-hc-终端后端与禁止嵌套-ptyd01-d03)、[S08](../spec.md#s08-界面climcp-与产品文档收拢d03-d09-d11)、[S09](../spec.md#s09-完整交付链清理与打包实启d03-d10-d11-d13)；承担 A1/A6 的打包配置、CI、启动器与许可清理部分） · 决策：[D03, D10, D11, D12, D13](../decisions.md)
父项：`【HomeCLI 架构重构】统一由 Herdr Core 托管终端，移除嵌套 PTY 与终端输出遮蔽`（[NAMEWTA/huhu#28](https://github.com/NAMEWTA/huhu/issues/28) · 本地快照 [source/github-com-NAMEWTA-huhu-28.md](../source/github-com-NAMEWTA-huhu-28.md)）
共享上下文：[plan.md](../plan.md) · [design.md §6](../design.md#6-防回归护栏详细规格dev-guardrails) · [research.md §5](../research.md#5-打包启动器ci-与验收脚本影响面)
交付：从桌面打包、Linux 独立 Server 打包、桌面与 Server 启动脚本、`knip.json`、三条 GitHub Actions 工作流、上游台账及 `THIRD_PARTY_NOTICES.md` 中彻底移除 `huhu-agent-pty`、`protected-launch-helper.cjs`、`HUHU_AGENT_PTY_HOST`、`HUHU_PROTECTED_LAUNCH_HELPER` 与 Go 构建链，在 `after-pack.cjs` 增设打包负向门禁，并保留 `codex-dispatch-helper.cjs`、`HUHU_NODE_BIN` 与 `koffi` 等仍在使用的交付物。
直接依赖：
- [01 合约、内核与 HomeCLI 统一 HC 引擎](01-contracts-kernel-and-homecli-unified-hc-engine.md)：必需产物为已删除的 `native/agent-pty/` 与 `plugins/homecli/src/engine/protected-launch-helper.cjs`。
边界：
- **唯一写入责任**：`apps/desktop/{electron-builder.yml, scripts/before-pack.cjs, scripts/after-pack.cjs, src/main/engine-supervisor.ts, resources/bin/huhu, test/engine-supervisor.test.ts}`、`apps/server/{scripts/package.mjs, bin/huhu}`、`knip.json`、`.github/workflows/{ci.yml, release.yml, preview-platforms.yml}`、`docs/upstream/ledger.md`、`THIRD_PARTY_NOTICES.md`。
- **不得修改**：`plugins/**`（归 `01`/`02`/`03`）、`README.md` / `docs/mcp.md` / `skills/**`（归 `05`）、`scripts/check-*.mjs` / `oxlint.json` / 根 `package.json`（归 `06`）、`tests/e2e/**` / `scripts/accept-linux-candidate.sh`（归 `07`）。
- **严禁误删的保留项**：`apps/desktop/electron-builder.yml:6,23-24`（`beforePack` 与 `codex-dispatch-helper.cjs`）、`apps/desktop/scripts/before-pack.cjs` 的 skills 与 `vec0` 步骤、`apps/desktop/src/main/engine-supervisor.ts:197-198`（`HUHU_NODE_BIN` 与 `HUHU_CODEX_DISPATCH_HELPER`）、`apps/desktop/resources/bin/huhu:19`、`apps/server/scripts/package.mjs` 的 `codex-dispatch-helper.cjs`、`apps/server/bin/huhu:9,13`、`koffi` 与 `@pinojs/redact` 许可、`.github/workflows/preview-platforms.yml:135` 的 `[5, 1, 0, 0]` 断言。
当前代码指针（观察于 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`，实施前复核最新代码）：
- `apps/desktop/electron-builder.yml:25-26,46-51,69-74`
- `apps/desktop/scripts/before-pack.cjs:9-16`
- `apps/desktop/scripts/after-pack.cjs:1-15`
- `apps/desktop/src/main/engine-supervisor.ts:182-184,196,199`
- `apps/desktop/resources/bin/huhu:20-21`
- `apps/desktop/test/engine-supervisor.test.ts:95-113`
- `apps/server/scripts/package.mjs:2,27,52-54`
- `apps/server/bin/huhu:10-11`
- `knip.json:10,34`
- `.github/workflows/ci.yml:61-65,67,73,90`
- `.github/workflows/release.yml:35-42,114-117`
- `.github/workflows/preview-platforms.yml:80-87`（保留 L135 `[5, 1, 0, 0]`）
- `docs/upstream/ledger.md:55,183-185` → 执行 `pnpm notices` 更新 `THIRD_PARTY_NOTICES.md:489,617-619`

## 实施要点

1. **桌面启动器与打包门禁**：
   - `engine-supervisor.ts` 彻底移除 `protectedPtyName`/`protectedPty` 及 `HUHU_AGENT_PTY_HOST`/`HUHU_PROTECTED_LAUNCH_HELPER` 注入；同时显式过滤继承自宿主 `process.env` 的这两个历史环境变量，确保即使宿主机残留旧变量也不透传给 Engine；
   - `apps/desktop/scripts/after-pack.cjs` 增加打包后断言：检查 `resources/agent-pty` 与 `resources/protected-launch` 均**不存在**，若存在立即抛出明确错误中断打包。
2. **Linux Server 打包脚本净清理**：
   - `apps/server/scripts/package.mjs` 删除 `build.sh`、`huhu-agent-pty`、许可复制循环与 `protected-launch-helper.cjs`，仅保留 `codex-dispatch-helper.cjs`，并同步删除不再使用的 `readdirSync` 导入（防止后续 `oxlint`/`knip` 报未使用导入）。
3. **CI 与三方许可一致性**：
   - 删除 `ci.yml`、`release.yml`、`preview-platforms.yml` 中全部 `actions/setup-go@v5`、`go mod download`、`native/agent-pty/build.sh` 与 `HUHU_AGENT_PTY_HOST`；
   - 在 `docs/upstream/ledger.md` 移除 `R-86`（或按 L7 `R-09` 先例标明已退役并移除具体文件依赖）及 L183-185（Go 1.26.7 / `golang.org/x/sys` / `creack/pty` / `golang.org/x/term`），随后运行 `node scripts/gen-notices.mjs` 重新生成 `THIRD_PARTY_NOTICES.md`（不手工编辑生成文件）。
4. **测试范围纪律**：
   - 本票实施者仅运行 `apps/desktop/test/engine-supervisor.test.ts` 与 `node scripts/gen-notices.mjs`；真实桌面打包与 Server 打包由 Lead 在 `08` 串行执行。

## 验收

- [ ] `apps/desktop/electron-builder.yml`、`before-pack.cjs`、`engine-supervisor.ts`、`resources/bin/huhu`、`apps/server/scripts/package.mjs`、`apps/server/bin/huhu`、`knip.json` 与 `.github/workflows/{ci,release,preview-platforms}.yml` 均不再出现 `agent-pty`、`protected-launch`、`HUHU_AGENT_PTY_HOST`、`HUHU_PROTECTED_LAUNCH_HELPER` 或 `setup-go`，且均保留 `codex-dispatch-helper.cjs` 与 `HUHU_NODE_BIN` → 精确文本检索与 YAML 语法校验确认。
- [ ] `EngineSupervisor` 在打包与非打包模式下（即使父进程环境预设了 `HUHU_AGENT_PTY_HOST` 与 `HUHU_PROTECTED_LAUNCH_HELPER`）均不向 Engine 传递这两个变量，同时正确传递 `HUHU_CODEX_DISPATCH_HELPER` 与 `HUHU_NODE_BIN` → `apps/desktop/test/engine-supervisor.test.ts` 通过。
- [ ] `apps/desktop/scripts/after-pack.cjs` 包含对 `resources/agent-pty` 与 `resources/protected-launch` 的不存在 fail-fast 检查 → 代码核对（将在 `08` 真实打包中触发验证）。
- [ ] `docs/upstream/ledger.md` 与 `pnpm notices` 重新生成的 `THIRD_PARTY_NOTICES.md` 已移除 Go / `creack/pty` / `x/sys` / `x/term` 及 `R-86` 过期条目，且保留 `koffi`、`ssh2`、`@pinojs/redact` 等现有依赖许可 → `git diff` 与 `pnpm notices` 零二次差异确认。

## 验证入口

运行位置：本票 worktree 仓库根（启动前核对 `MemAvailable ≥ 12 GiB`）：
- `pnpm exec vitest run apps/desktop/test/engine-supervisor.test.ts`
- `node scripts/gen-notices.mjs`（确认 `THIRD_PARTY_NOTICES.md` 幂等生成）
- 真实桌面与 Linux Server 打包、实包启动与 Windows/macOS/Linux CI 制品核对归 `08`。
