# 六变更统一批次接续记录（#21、#24、#25、#27、#28 与全仓 UX/Apple 动效）

2026-12-06 19:40（UTC+08:00）核验记录，Linux 主机 `wta-ubuntu`。本批次已将 **[#28 HomeCLI 统一 HC 终端](../2026-12-06-issue-28-homecli-unified-hc-terminal/plan.md)**（8 票）与 **[全仓 UX 深修与 Apple 级状态变化动效](../2026-12-06-whole-project-ux-and-apple-motion/plan.md)**（12 票）正式并入原四项编排，现共 **6 个 Change、52 张票**。主检出 `HEAD` 与远端 `origin/main` 均为 `b2b1352bc76212720dec2f827bd1ed6a25b6e602`；最新正式版仍为 [v0.0.3](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.3)；五个远端 Issue（`#21、#24、#25、#27、#28`）均为 `OPEN`、评论数为 `0`。总编排与冲突裁决见 [统一批次计划](program.md) · [全 GPT 团队](../../context/team/huhu-development-gpt.md) · [最新 Goal 提示词](../../../../temp/md.md)。

## 当前 52 张票真实进展（`main@b2b1352b` 实证核对）

统计：**14 张已完成并有证据、4 张代码已入 `main` 待补验收/证据、8 张部分完成、26 张未开始**。

| Change | 已完成并有证据 | 代码已入待补证 / 部分完成 | 尚未开工 | 下一接续动作 |
| --- | --- | --- | --- | --- |
| **#25 插件默认启停**（7 票） | `01–05`（`3db84558`、`791d7298`、`a9217546`、`24125ae9`、`99e66069`） | `06`（代码已入 `3cf8a859`，46 项单测过，缺 `evidences/06` 与视觉核对）；`07`（78 份 E2E 夹具与 `shell`/`web-share` P40/`automation-center` P36 已入 `b2b1352b`，`t2d6` 异常中断未写 `report05.md`，P40 等 `boot.ts` 接线） | 无 | Wave 1 补清 `06/07` 交接记录；终验汇入 Wave 7。 |
| **#24 Automations 重构**（9 票） | `01–03`（`8bfa7eef`、`31e56c9b`、`b3e31b15`，外部扩展与心跳闭环于 `3b3ee097`） | `04`（全链已入 `3b3ee097`，`evidences/04` 停在 `95836d9e`，待跑 E2E 与领域形式化核验）；`05`（Mail 引擎与单测已入 `b2b1352b`，缺 `automation-mail-chain.spec.ts` 与 `evidences/05`）；`06`（Versioning/Notes/Ledger/SSH 四组引擎已入 `b2b1352b` 但单测未同步，剩余 `homecli`/`tasks` 观察、`reminder`/`prompt`/`terminal`/`focus` 未迁） | `07`、`08`、`09` | Wave 1 补 `05` 收尾；待 `#28 01` 合入后由 `06` 一次吸收 `#28 02` 后端并接续 `07` 交 `boot.ts` `SHA₂`。 |
| **#21 Web/H5 统一 Host**（10 票） | `01–02`（`82cea674`、`85858721`，含 `packages/workbench-app` 迁移与 AppImage 实测） | `07`（代码与 `http-lan-capabilities.spec.ts` 已入 `b2b1352b`，等 `boot.ts` 跑 E2E）；`03`（缺清理旧 `gateway.tokens.*`/`web.invitations.*`、`ssh/Authorizations.tsx` 及改名 `web-host.spec.ts`）；`04`/`05`/`06`/`08`（核心实现、Server 包、部署配置与 `web-file-transfer.spec.ts` 已入 `b2b1352b`，均缺 `apps/engine/src/boot.ts` 最终接线与对应 E2E 实跑）；`09`（仅纯 URL 解析 `39fb74cb`） | `10`（及 `09` 主体） | Wave 2 清 `03` 旧入口；Wave 3 接 `#24 07` `SHA₂` 完成 `boot.ts` 终接，并在 `#27 05` 后完成 `09` 15 模块深链与 H5。 |
| **#27 任务分类与详情**（6 票） | `01–04`（`d9a01b76`、`f456ee71`、`97b80355`、`0405a3bc`） | 无 | `05`、`06` | Wave 3 接 `#24 08` 交付内联 `TaskDetail` 与草稿离开保护，再交 `#21 09`。 |
| **#28 HomeCLI 统一 HC 终端**（8 票） | 无（文档与 8 票规划已完备） | 无 | `01–08` | **Wave 1 立即开工 `01`**，为 `#24 06` 解除终端迁移耦合；`02` 后端由 `#24 06` 吸收、`TerminalApproval.tsx` 由 `#24 08` 吸收。 |
| **全仓 UX 与 Apple 动效**（12 票） | 无（文档、引导与 26 文件离线原型 `59901219851b` 已完备） | `01`（原型已过 23/23 无头浏览器断言与 4 图复核，仅待 Gemini 顾问评审与用户书面确认 G01–G05） | `02–12` | Wave 0 完成 `01` 确认；Wave 4–5 在功能 UI 合拢后按共享地基 → 全仓模块顺序落位（含补纳入 `packages/workbench-app/**` 与删遗漏 2 处 Toaster）。 |

## 已确认原型与待确认原型清单

统一离线入口见 [原型导航](prototypes.html)。

| 原型 | 目录指纹（SHA-256 前 12 位） | 确认状态 | 入口与走查记录 |
| --- | --- | --- | --- |
| `#21` Web 访问与手机工作台 | `9ea7d6ddbf62` | **已确认（P1/P2 分别登记，2026-12-06）** | [打开](../2026-12-05-issue-21-web-h5-unified-host/prototype/index.html) · [走查](../2026-12-05-issue-21-web-h5-unified-host/prototype-review.md) |
| `#24` 自动化中心 | `2bcb489c7590` | **已确认（2026-12-06）** | [打开](../2026-12-05-issue-24-automations-refactor/prototype/index.html) · [走查](../2026-12-05-issue-24-automations-refactor/prototype-review.md) |
| `#25` 插件中心 | `9f6ebd0ae2d2` | **已确认（2026-12-06）** | [打开](../2026-12-05-issue-25-plugin-default-enabled/prototype/index.html) · [走查](../2026-12-05-issue-25-plugin-default-enabled/prototype-review.md) |
| `#27` 任务分类与详情 | `811a1dc4561e` | **已确认（2026-12-06）** | [打开](../2026-12-05-issue-27-task-tree-and-detail/prototype/index.html) · [走查](../2026-12-05-issue-27-task-tree-and-detail/prototype-review.md) |
| `UX & Apple 动效` 五工作台校准原型 | `59901219851b` | **待 Gemini 顾问评审与用户确认（仅阻断 `UX 02–11`）** | [打开](../2026-12-06-whole-project-ux-and-apple-motion/prototype/index.html) · [走查](../2026-12-06-whole-project-ux-and-apple-motion/prototype-review.md) |

*(注：`#28` 无新增页面或新布局，不设独立 HTML 原型，见 [#28 D09](../2026-12-06-issue-28-homecli-unified-hc-terminal/decisions.md)。)*

## 开工前必须处理的半成品接缝与本机残留资源

1. **未回收的额外 worktree**：`.agents/dev/worktree/four-issue-linux`（detached `40a53f9c`，工作区干净，占 `1.8 GiB`）。开工新波次前须先 `git worktree remove` 回收，以免占用 3 个额外 worktree 配额。
2. **残留 Herdr Core 终端**：`hc ls --all` 当前显示 `t2cw`（idle）及 3 个异常终止的 worker（`t2d4`、`t2d5`、`t2d6`，状态均为 `error`；`manifest.tsv` 中对应 `task05`/`task04`/`task05` 尚未写回执，但大部分代码已合入 `b2b1352b`）。Lead 开工前核实并清理失效 worker 终端，再按 7 会话上限分配名额。
3. **非本批次工作区改动**：主检出存在已修改的 `.agents/skills/dev-session-history/SKILL.md`（与本批次无关），**切勿覆盖、回滚或随本批次提交**。
4. **`main@b2b1352b` 已知未合拢接缝**：
   - `apps/engine/src/boot.ts` 缺少 `BootOptions.moduleCredentialRoot` / `publicHost`、`RunningEngine.publicHost`、`0o700` `runtimeDir` 权限、`startLocalControl` 的 `{ host, keys }` 参数、`McpRegistries`、4 处 `#21 08` 插件回调，仍运行旧 `WebShareService`（按 `program.md` 在 `#24 07` 交出 `SHA₂` 后由 Wave 3 WT-1 一次完成）。
   - `b2b1352b` 半迁的 4 组 `#24 06` 消费者单测（`versioning`/`notes`/`ledger`/`ssh`）待 Wave 2 WT-1 随 `#24 06` 收尾补齐；`plugins/mail/src/ui/MailSyncSettings.tsx:41` 失效的 `mail.sync.setInterval` 调用待 Wave 3 `#24 08` 替换。
5. **最新本机资源采样（2026-12-06 19:35）**：`MemAvailable` **24 GiB**（30 GiB 总量），`/dev/sda2` 可用 **116 GiB**（使用率 59%，inode 16%）。每次启动新 worker、建 worktree 或跑重负载前仍须按 [AGENTS.md](../../../../AGENTS.md) 实时复测。

**接续建议技能**：接续 Lead 读取根 `AGENTS.md`，激活 `dev-huhu-mode`、`dev-program`、`system-herdr-core`；实施与验证按需启用 `dev-build`、`dev-verify`、`dev-benchmark`、`dev-review`、`dev-archive`；所有前端改动先执行 `zh-modern-web-guidance`；发布严格遵循 [发布手册](../../deploy/github/runbook.md)。
