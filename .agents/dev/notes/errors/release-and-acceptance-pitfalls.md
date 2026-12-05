# 候选验收与发布的重复陷阱

核对：2026-11-29，main `b423453d`；2026-12-04 按阶段三最终候选（`d16f1475`，合入 `6178646a`）补充后三行。来源为 issue-inventory 的 11 轮全量候选与 0.0.3-rc.1 发布中实际发生的失败。发布步骤本身见 [GitHub runbook](../../deploy/github/runbook.md)。

| 现象 | 原因 | 做法 |
| --- | --- | --- |
| 打包验收 15 个模式全部 rc=1，产品没变 | `scripts/accept-linux-candidate.sh` 要求 HEAD 等于候选提交且工作区干净；验收期间有人往同一检出提交了文档 | 全量与打包验收放在独立 detached worktree 中跑；运行期间主检出也不要提交或留下未跟踪文件 |
| 内存耗尽，`systemd-oomd` 杀掉整个任务组 | 类型检查、E2E 与打包叠加，峰值约 27 GiB | 一次只跑一项重负载；启动前查 `MemAvailable`（见根 `AGENTS.md`） |
| 全量里 1–2 条单测或 E2E 失败，单独跑通过 | 满载下的超时或采样不足 | 单独复跑最多 3 次并记录为偶发；同一用例反复出现就按真缺陷查（例如历史目录继承、偏好污染，见 [E2E 陷阱](electron-e2e-and-ui-pitfalls.md)） |
| 验收脚本判失败，但用例都通过 | 脚本或工作流写死了用例数量，新增用例后未更新（web 模式 1→2；preview-platforms 包内 `[4,1,0,0]`→`[5,1,0,0]`） | 新增或删除包内、验收用例时，同步更新 `accept-linux-candidate.sh` 与 `.github/workflows/preview-platforms.yml` 的期望数量 |
| macOS 包内用例 `SSH_AUTH_FAILED`，Linux/Windows 通过 | 测试隔离 `HOME`，macOS 按 `HOME` 找默认钥匙串 | 需要凭据的 macOS 用例保留真实 `HOME`；先打出 `details.reason` 和底层错误再判断，不要先猜签名问题（ad-hoc 签名已实测无效） |
| 标签工作流的 macOS/Windows 打包被 lint 或单测挡住，Release 作业跳过 | `release.yml` 要求三平台全部通过，而 macOS lint、Windows 单测在完整 CI 中仍失败 | Linux 用本机验收的制品发 prerelease，Windows/macOS 用 `preview-platforms.yml` 补包；不要削弱 `release.yml` 门禁 |
| 包内测试缺陷修好了，但标签上的测试还是旧的 | 补包工作流从标签构建 | 工作流从标签构建安装包，用自身提交中的 `tests/e2e` 跑包内测试，前提是 `package.json`、`pnpm-lock.yaml` 与包内测试配置和标签一致；不移动标签 |
| 标签工作流的 Linux CLI 冒烟失败 `CAPABILITY_NOT_EXPOSED` | `scripts/smoke-cli.sh` 调用未开放的 `vault.info` | 已在 `scripts/smoke-cli.sh` 中先往临时 Vault 的 `.huhu/gateway/tool-access.json` 开放 `vault.info` 再调用；写新冒烟脚本同样要显式开放所需能力 |
| `gh release create` 上传大文件报 HTTP 408 | 上传连接空闲超时 | 用 API 确认附件是否已存在，再逐个补传；公开前用 Release API 核对每个附件的 `uploaded`、大小和 `digest` |
| Codex worker 无法建 worktree、装依赖或写记录 | 以 `-s workspace-write` 沙箱启动时 `.git` 和 `.agents` 是只读挂载，pnpm 打不开 store 锁 | 按 `system-herdr-core` 默认带 `--no-daemon --dangerously-bypass-approvals-and-sandbox` 启动（用户 2026-11-30 确认）；若受环境限制仍用沙箱，则由 Lead 负责建 worktree、跑候选与写 `.agents` 记录 |
| 打包版 Linux 冒烟「25 秒内 Engine 没有启动」，开发版 E2E 全绿 | Engine 新引用的工作区包（`@huhu/ui/git-history`）在 `electron.vite.config.ts` 中仍被当作外部依赖，安装包里没有它 | Engine 新增对工作区包的引用时，同步把包名加入 `externalizeDeps.exclude`（`6e55a899`）；改了依赖关系的候选，至少跑一次 `smoke-linux` |
| 只改了验收用例，旧安装包上所有打包验收都失败 | 打包版内嵌构建提交，`confirmCandidate` 要求它等于 `HUHU_CANDIDATE_GIT_SHA`，脚本又要求等于 HEAD | 用例修好并提交后重新 build、dist，再跑全部打包验收；完整套件可以保留在产品代码相同的上一个提交上，报告写明差异只在用例 |
| 全量 E2E 通过，但换一台环境首次全量就出现新失败 | Codex 派遣与 homecli 实机用例在缺少 `HUHU_CODEX_DISPATCH_BIN`（固定 Codex 二进制）或 `HUHU_HOMECLI_HC_BIN`（本机 herdr-core）时整体 skip，前一轮的「全绿」并未覆盖它们 | 最终候选全量同时设置这两个变量，并对照上一轮 skip 数；Issue #22 加上后多暴露 4 个失败（`temp/dev/2026-12-04-t3-ui-design-system/final2`） |
| 本机全量单测通过，标签工作流的 Linux `pnpm test` 却报派遣候选为空（`cli-missing`） | 用例经 Engine 真实探测 Agent CLI，开发机装有 codex/claude，CI 运行器没有 | 需要「已安装 CLI」的单测在 PATH 最前放假可执行文件（`apps/engine/test/engine.test.ts` 的 `withFakeCodex`，`01a96b26`）；本机可用 `env -i PATH=<仅 node>:/usr/bin:/bin HOME=<空目录>` 模拟运行器复验 |
| 全量跑完后多出几个 `hc-serve-*`/`hc-hold-*` 单元 | Playwright worker 关闭超时，失败用例的夹具清理没有执行，私有 Core 留了下来 | 全量结束后比对单元数，按环境变量（`HUHU_VAULT` 在 `/tmp/huhu-e2e-*` 或 `/tmp/huhu-auto-*`）确认是本任务留下的，再按单元名和 PID 停止；默认 Core 不动 |
