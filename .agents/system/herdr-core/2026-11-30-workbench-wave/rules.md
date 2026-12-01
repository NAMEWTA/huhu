# worker 通用约定（所有 task 适用）

1. **身份与回告。** 你是本机默认 Core 上的 worker。用 `echo $HC_TERMINAL_ID` 核对自身地址与 task 一致。完成或受阻时写回执，并执行 `hc send t23z "<回执绝对路径>"` 回告 Lead。不派发其他 agent，不开子代理。
2. **先读再写。** 依次读：项目根 `AGENTS.md`、`.agents/skills/dev-huhu-mode/SKILL.md`、[批次调度 program.md](/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/program.md)、所属 Change 的 `spec.md`、`decisions.md`、`plan.md`、本票 `tasks/*.md`、已确认原型 `prototype/` 与 `prototype-review.md`。复刻来源见 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/sources.md`；上游源码在主检出的 `/home/wta/projects/huhu/temp/sources/`（各 worktree 内没有 temp/，请用这个绝对路径）。
3. **复用优先、直接复刻。** 按 AGENTS.md 的复用顺序，先查 Huhu 现有实现，再查 temp/sources 的冻结版本，可直接复制改写（无许可证限制），落地使用 Huhu 的命名、目录、设计系统、宿主接口与能力描述符，在 `docs/upstream/ledger.md` 记录固定提交 URL。
4. **不做兼容。** 直接替换旧实现，被替换的代码、样式、测试、文档同一提交删除；改名一次切换所有调用方。
5. **前端。** 改 HTML/CSS/客户端 TS 前，先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 对拟改组件执行 `search` 与 `retrieve`。桌面按 Electron 44.9.1 / Chromium 152 核对，Web 按 Baseline Widely available。桌面能力走 `window.huhuHost`。
6. **验证（严格）。** 只在自己的检出里运行：
   - 定向单测，一次一个文件：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <单个测试文件>`。运行前确认 `/proc/meminfo` 的 MemAvailable ≥ 12 GiB。
   - 提交前对改动的每个包持锁做包级类型检查：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter <包名> run typecheck`，须 0 错误。
   - 不运行 E2E、构建、打包、全仓 typecheck、全仓 lint、knip、视觉截图、开发服务器。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
   - 用户授权范围：只做 Linux 验证；真实 SSH 主机、密钥、真实远程 HC machine、Windows/macOS 不测，相关验收写“未验证（用户自测）”，但功能必须完整实现，可用 fake server、夹具与单测覆盖逻辑。
7. **依赖。** 需要新增 npm 依赖时，持锁执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm add --filter <包名> <依赖>@<确切版本>`，前提 MemAvailable ≥ 20 GiB；在回执中说明 lockfile 变化。
8. **Git。** 只在自己的检出和分支上工作。按逻辑提交，消息用约定式英文（如 `feat(ui): add shared tab strip (U01)`）。**检出可能与另一 worker 共用**：只 `git add <你改动的具体路径>`，禁止 `git add -A/.`、`git stash`、`git reset --hard`、`git checkout -- <他人文件>`、`git clean`、rebase、改写历史；不合并 main，不推送。遇到 `.git/index.lock` 稍等重试。共享文件（如包的 index 导出、lint 注册、package.json）里若有他人的未提交改动，只提交自己的部分做不到时，在回执中注明。
9. **票据与报告。** 票据 `tasks/*.md` 的勾选由 Lead 做。你是本票同名 `evidences/*.md` 中“实施记录”的指定写入者：写入状态（实施完成，待 Lead 验收）、提交 SHA、改动摘要、复刻来源、已运行的单测与类型检查命令及结果、需 Lead 运行的 E2E（spec 与用例名）、未验证项及原因。保留报告中已有的其他内容。原始日志与截图放 `/home/wta/projects/huhu/temp/dev/<Change 目录名>/`，不提交。
10. **回执。** 按 task 的报告格式在指定路径写 `reportNN.md`（先写临时稿再改名，不覆盖已有终稿），“Lead 验收”部分留空。上下文过高时可自行 /compact 后继续。一项任务完成后等待 Lead 派发下一项，不自行领票。
