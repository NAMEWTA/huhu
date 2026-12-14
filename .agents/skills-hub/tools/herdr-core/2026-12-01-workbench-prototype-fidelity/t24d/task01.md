# task01.md #19 homecli 全局 HC 互通、herdr-app 原型全面重建、启动菜单修复与 Orca 式 Space 历史（含 pi/codex/claude/agy）

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/manifest.tsv`
- terminal_address — `t24d`
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core` (`bf341a064d4a7cf3ad684180ce76bddb`)、worker 进程中 `$HC_TERMINAL_ID` 应为 `t24d`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24d/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24d/report01.md`
- 业务票据和验收 — `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/tasks/{02,03,04,05,07,08,09,10,11}*.md`（worker 不改 `evidences/`，由 Lead 统一签收）
- Lead 回告方式 — Lead 为外部 Antigravity 主会话（无 `$HC_TERMINAL_ID`）；完成终稿发布后在终端打印回执绝对路径并停止等待即可
- 工作目录 — `/home/wta/projects/huhu/.agents/dev/worktree/wave2-homecli`（分支 `wave2/homecli`）
- 接续依据 — 无（本主题首轮派发）

## 目标与输入

用户在 Windows 实测 `v0.0.4-rc.2` 并逐页截图批注（截图 6、7、8、9、10），Lead 核对确认原型 `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/prototype/`（SHA-256 `4a87fc9c`）与实机截图 `1440-homecli.png`，发现 **5 大严重功能与界面偏差**。请在本 worktree 内彻底修复，并干净提交到分支 `wave2/homecli`：

### 必须彻底修复的 5 大核心需求

1. **【关键功能缺陷 · 用户截图 9】默认连接用户宿主的全局 `herdr-core`（双向可见 `hc` 机器与终端）**
   - 现状根因：`plugins/homecli/src/engine/workspace-package.ts` 的 `agentCoreOptions()` + `packages/herdr-client/src/herdr-core.ts` 强制为每个 Vault 创建私有隔离 socket（`huhu-<vaultId>-<machineId>`）、`HC_SESSION=huhu`、私有 `XDG_STATE_HOME`/`XDG_CONFIG_HOME`，导致用户本机已启动的全局 `hc`（里面有 `ubuntu26` 机器和 `ubuntu26/t23z` 终端）在 Huhu 里完全不可见，且 Huhu 里开的 `pi`（`t3`）在用户自己的 `hc` 里也看不到！
   - 修复方案（对照 `temp/sources/herdr-core/crates/herdr-core/src/paths.rs`、`platform/unix.rs:117-140`、`platform/windows.rs:340-360`）：
     - 在 `packages/herdr-client/src/herdr-core.ts` 中新增/支持**宿主全局默认 Core 模式**（如 `hostGlobal: true` 或默认行为当未传 `isolated: true` / `socketName` / `borrowedEndpoint`）：
       - 默认 endpoint 严格按 `herdr-core` 的规则计算：优先 `process.env.HC_SOCKET`，否则若配置了 `~/.config/herdr-core/config.toml`（或 Windows `%APPDATA%\herdr-core\config.toml`）中的 `socket` 则用它，否则：
         - **Unix**：`session = process.env.HC_SESSION?.trim() || "default"`；`run = process.env.XDG_RUNTIME_DIR || (/run/user/<uid> if dir) || path.join(stateHome, "herdr-core", session)`（从 runtime dir 拼 `herdr-core`）；socket 为 `path.join(run, `${session}.sock`)`。
         - **Windows**：`session = process.env.HC_SESSION?.trim() || "default"`；`user = (process.env.USERNAME ?? "").replace(/[^A-Za-z0-9]/g, "")`；pipe 为 `\\\\.\\pipe\\herdr-core-${user}-${session}.sock`。
       - `commandEnvironment()` 在全局模式下**不覆盖** `XDG_STATE_HOME`、`XDG_CONFIG_HOME`、`HC_SESSION`、`HC_SOCKET`（仅继承用户真实环境，如显式传入 `session` 才传 `HC_SESSION`），这样 `hc server start`、`hc machine add/login/update/rm`、`machine.list`、`terminal.list`、`events.subscribe` 全部直连用户全局 Core！
       - **安全生命周期**：全局 Core 属于用户宿主的共享守护进程！关闭 Huhu、切 Vault、停用 homecli 插件时 `dispose()` 只断开本客户端连接与订阅，**绝不执行 `server stop` 或杀掉用户的全局 `herdr-core` 进程及无关终端**！（只有 `isolated: true` 且由 Huhu 自己拉起的私有测试 Core 才允许在 `stop()` 时停服）。若全局 Core 尚未启动，首次 `ensure()` 时允许调用 `hc server start` 启动默认全局守护进程。
       - **多 Vault 布局文档隔离**：在全局 Core 中读写工作区布局文档（`doc.get` / `doc.set`）时，文档名带上 `vaultId` 命名空间（例如 `huhu.workspace.${vaultId}`，并检查 `workspace-package.ts` 与 `target-workspaces.ts`），避免多个 Vault 共用同一全局 Core 时互相覆盖布局。
       - **自动化测试完全隔离**：当设置环境变量 `HUHU_HOMECLI_ISOLATED_CORE=1` 或构造 `HerdrCore` 显式传入 `isolated: true` / `borrowedEndpoint` / `socketName` 时，继续使用隔离的临时 socket/config/state 目录。同步更新 `tests/e2e/helpers/launch.ts` 的 `testEnv()` 注入 `HUHU_HOMECLI_ISOLATED_CORE=1`，确保所有 Vitest 与 Playwright E2E 绝不污染开发者宿主的实时 `hc`！

2. **【彻底重建界面 · 用户截图 7、8 + `1440-homecli.png` 对照 `#19` 原型 `01-main-1280.png`】按 `herdr-app` 与 `#19` 确认原型全面重构 `HomecliModule.tsx` & `homecli.css`**
   - 必须完整阅读 `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/prototype/{view.js,actions.js,term.js,flows.js,homecli.css}` 和 `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/spec.md` §4！
   - **侧栏彻底对齐 `herdr-app`（删除一切自创旧件）**：
     - 顶部：`homecli` 品牌名 + 搜索按钮（转到 Ctrl+K）+ 收起侧栏按钮（收起后变窄图标栏）。
     - `Spaces` 分区头：标题 `Spaces` 右侧**只有 1 个 `+` 图标按钮**（**彻底删除**底部的 `+ 新建 Space` 边框大按钮！）。
     - **Spaces 按机器分组**（来自全局 `hc` 的 `machine.list`：本机 + 所有已配置远端机器如 `ubuntu26`）：
       - 机器行：图标（本机 Monitor / 远端 Server）+ 机器名 + 状态字（非 connected 时显示「需要登录 / 需要更新 / 离线」+ 展开指引卡片含复制/在终端中登录/更新 hc/立即重试）+ 保活警告图标（如 cannot）+ `+`（在该机器新建 Space）+ 绿/灰状态点 + 折叠箭头。
       - 组内 Space 行：彩色首字母方块头像（`hc-avatar` 6 色）+ Space 名称 + 右侧分支/领先落后标记（`↑n` / `↓n`）+ 需要处理黄点；linked worktree 缩进并带分支图标；空机器组显示轻量 `＋ 在这里新建 Space` 行。
       - **Space 操作菜单必须是浮动 Popover / 右键菜单**（编辑 Space / 新建 Worktree / 隐藏 Space / 关闭 Space），**彻底删除**截图中直接内联展开盖住 Space 名字的三个大按钮！
     - **Agents 分区（彻底修复用户截图 7 & 8 批注 1）**：
       - 标题 `Agents` 右侧**只有 1 个时钟图标按钮**，点击弹出干净的浮动菜单（排序：`按优先级` / `按 Space 分组`；分隔线；`会话历史…`）——**彻底删除**常驻在侧栏里的三个巨大换行按钮（`按优先级`、`按名称`、`会话历史`）！
       - **不显示已结束（exited / finished）的 `hc` 死项**（用户原话：「另外，这里结束了，那不就是 hc 的面板删除了，这里没有必要再显示已结束的吧？都操作不了了。」）！只展示当前仍在运行的实时 Agent（来自全局 `hc` 的 live terminals，包括外部在 `hc` 里启动且正在本机或远端机器运行的 Agent 如 `ubuntu26/t23z`！），按「已钉住 / 需要处理 / 运行中 / 空闲」或按 Space 分组展示，带父子树连线、机器徽标（远端显示 `ubuntu26` 等）、持续时间、状态指示器；点击已有 pane 的跳到该 pane，未入分栏的打开 Peek 浮层（支持 `↗ keep 到分栏` 与 `Esc` 关闭）。
     - **侧栏底部固定两行扁平导航**：`设置` 和 `添加机器`（像 `01-main-1280.png` 一样整洁左对齐，不要堆叠方框按钮和 `HC · 0.1.22` 方块）。
   - **主工作区彻底对齐 `herdr-app`（删除旧 `WorkspaceCanvas` 遗留）**：
     - 统一本地和远端 Space 的画布渲染，**彻底删除所有自创的 `✥ ← → ↑ ↓ 收起到 Agents 中断 变更审查` 按钮栏**和截图 `1440-homecli.png` 里那个丑陋的红框「空分栏 / `+ 在此处新建`」大卡片！
     - 没有打开的 Space 时，主区居中一行简洁提示：`没有打开的 Space。新建一个（Ctrl+Shift+N）。`
     - 顶栏：统一使用 `@huhu/ui` 的 `TabStrip`（§2.6，右键关闭/关闭其他/关闭左侧/关闭右侧/全部关闭 + 单行/多行切换）+ 右侧紧凑工具组（`+` 启动菜单、`Files`、`Changes`、`历史` 切换按钮，确保在 1280px 和 1440px 下全部完整可见、绝不右侧裁切！）。
     - 终端 Pane 标题栏（对齐 `01-main-1280.png`）：Agent 图标 + 标题 + 简短路径与完整终端地址（如 `t3` / `ubuntu26/t3`）+ 状态指示 + 右侧紧凑图标按钮（向右分栏、向下分栏、最大化、`⋯` 更多菜单内含向左/向上分栏、交换、收起到 Agents/park、中断、变更审查、重命名、`×` 关闭）；支持拖动 Pane 标题栏到另一 Pane 四边/中心出现半区高亮落点预览且 `Esc` 取消。
     - 底部状态栏：合并为**清晰单行**（左侧：`本机/机器名 · 分支 · N 个 agent（M 个需要处理）`，右侧：`Ctrl+Shift+P 命令`），**删除**多余重复的 `0 个会话 · 当前 Space` 第二行！

3. **【严重样式损坏 · 用户截图 6】彻底修复 `LaunchMenu.tsx` 模型选择器与搜索/提示词输入**
   - 现象：截图 6 中 Codex 模型列表出现巨型重叠白圆圈、模型名称被挤到右侧窄列折行、搜索放大镜与输入框重叠、附加提示词框内边距丢失。
   - 根因与修复：修正 `LaunchMenu.tsx` 与 `homecli.css` 中 `.homecli-launch-models`、`.homecli-launch-models > label`、`input[type="radio"]`（明确设 `width: 15px; height: 15px; min-height: 0; padding: 0; flex: 0 0 auto; margin: 0;`）、`.homecli-launch-menu-search`（图标与输入干净对齐无重叠、舒适内边距）、`textarea`（舒适内边距与圆角）；同时在启动菜单里确保支持 `pi`、`codex`、`claude`、`agy` 四个 Agent CLI 及更新的 Codex 模型项，视觉美观清晰！

4. **【Orca 式右侧 Space 会话历史栏 + 仅适配 `pi / codex / claude / agy` · 用户截图 8 批注 1 + `#19` 原型 `j4-05-history-box.png`】**
   - 用户原话：「历史的会话应该类似orca那样子，右侧有一个栏，打开不同的space的时候，就是该space下的对应的会话历史，可以点击再次启动『目前只需要适配 pi codex claude agy 即可，其他都不需要』」
   - 实现要求：
     - **新增 `agy`（Antigravity CLI）完整支持**（连同 `claude`、`codex`、`pi`，共且仅此 4 个）：
       - `plugins/homecli/src/shared/catalog.ts`：新增 `agy`（displayName `Antigravity (agy)`，command `agy`，versionArgs `["--version"]`，fullAccessArgs `["--dangerously-skip-permissions"]`，options 支持 `--model` 与 `--effort` (`low|medium|high|xhigh|max`)，interactive resume `{ position: "option", argv: ["--conversation", "{id}"] }`）。
       - `AgentIcon.tsx` / `agent-icons/`：提供简洁清晰的 `agy` 图标。
       - `plugins/homecli/src/engine/history/scanner.ts`、`transcript.ts`、`host-files.ts`：新增 `agy` 原生会话历史扫描与读取！
         - 本地 `agy` 根目录：`process.env["ANTIGRAVITY_CLI_HOME"] || path.join(home, ".gemini", "antigravity-cli")`。
         - 读取来源（只读，绝不写/改 `agy` 自身文件）：优先读 `conversation_summaries.db`（使用 Node 内置 `node:sqlite` 的 `DatabaseSync(dbPath, { readOnly: true })` 查询 `conversation_summaries` 表的 `conversation_id, title, preview, last_modified_time, last_user_input_time, workspace_uris`，把 `file://...` URI 解码成真实路径匹配 cwd）并补充扫描 `history.jsonl` 与 `brain/<conversationId>/.system_generated/logs/transcript.jsonl`（JSONL 行含 `type: "USER_INPUT" | "PLANNER_RESPONSE"`, `created_at`, `content`, `model`）用于标题、预览与内容窗口读取！若 `conversation_summaries.db` 不存在或打开失败，优雅降级扫描 `history.jsonl` + `brain/*/transcript.jsonl` 不崩溃。
         - 同步在 `tests/e2e/helpers/launch.ts` 的 `isolatedHistory()` 中添加 `ANTIGRAVITY_CLI_HOME: dir("agy")` 避免 E2E 扫宿主的真实 agy 历史。
         - 同时检查 `plugins/homecli/src/engine/index.ts` 的 `resolve` / `sessions.ts` 让 `agy` 支持直接启动与 `--conversation <id>` 历史恢复！
     - **右侧「会话历史」辅助栏**（对照 `j4-05-history-box.png` 和 Orca 体验）：
       - 与 `Files` / `Changes` 共用右侧辅助栏（顶栏增加清晰的 `历史` 切换按钮，也可从 Agents 时钟菜单「会话历史…」打开；宽屏并排展示，窄窗自动变为覆盖抽屉）。
       - **按当前打开的 Space 自动联动**：切换不同 Space 时，右侧历史栏自动按该 Space 的 `machine` 与 `cwd`（含 worktree 路径归属）过滤并展示该 Space 下的历史会话列表！
       - Provider 筛选胶囊**只显示 `全部`、`Claude Code`、`Codex`、`Pi`、`Antigravity (agy)`**（无需其他 provider）。
       - 每条历史显示 provider 图标、标题/首句摘要、机器与时间、完整/部分状态；点击条目展开尾部预览，提供一键「继续会话 / 在原目录恢复」（以及支持的 provider 提供「分支为新会话」），点击即可在该 Space 对应的机器与目录里拉起对应 CLI 恢复会话！

5. **【设置页完善 · 用户截图 10 对照 `#19` 原型设置页】**
   - 完善 `plugins/homecli/src/ui/HomecliSettingsPage.tsx`（与 `homecli.css`）：
     - 全宽干净排版（配合 `wave2-ux` 的设置页容器修复，确保自身没有任何窄限宽或多余嵌套滚动条）。
     - 除「已安装智能体（含 Claude Code / Codex / Pi / Antigravity agy）」「终端显示」「启动环境」外，按 `#19` 原型整合「机器」管理表（名称、状态、系统、hc 版本、保活状态、登录/更新/重试/移除、添加机器）和「运行时 Herdr Core」详情卡片（可执行路径、二进制版本与服务版本分列、协议代次、安装来源、重启/更新检测）。

## 读写范围与产物

- 可读范围 — 全仓（重点读取 `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/{spec.md,decisions.md,prototype-review.md,prototype/**}`、`temp/sources/herdr-core/crates/herdr-core/src/{paths.rs,platform/unix.rs,platform/windows.rs}`、`temp/sources/herdr-app/defaults/mods/`、`AGENTS.md`）
- 可写业务范围 —
  - `packages/herdr-client/`
  - `plugins/homecli/`
  - `tests/e2e/agents/`
  - `tests/e2e/helpers/launch.ts`（仅添加 `HUHU_HOMECLI_ISOLATED_CORE=1` 与 `ANTIGRAVITY_CLI_HOME` 到 `isolatedHistory` / `testEnv`）
- 禁止改动 —
  - 严禁修改 `packages/ui/`、`packages/workbench/`、`packages/contracts/`、`plugins/ssh/`、`plugins/notes/`、`plugins/{inbox,ledger,tasks,automations,mail}/`
  - 不修改 `.agents/dev/changes/` 下的规格、原型或 `evidences/` 文件
  - 严格遵守 `AGENTS.md`：未发布阶段不做兼容，直接替换删除旧 `WorkspaceCanvas` 遗留箭头栏与无用代码；遵守 CSS `@layer` 与 `homecli-` 前缀规范（stylelint 不报错）
- 预期产物 — 全部 5 项修改干净提交到分支 `wave2/homecli`，更新对应单测（覆盖全局 Core endpoint 计算与安全 dispose、隔离模式、`agy` catalog/launch/history 扫描、live-only Agents 与 Space 联动历史），更新/补齐 `tests/e2e/agents/` 用例（只写不跑）。

## 验收与验证

- 实施者**只运行受影响的单个定向单测文件**，每次一个文件，通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单测文件>` 执行。
- 严禁在测试中连接或停止开发者宿主正在运行的真实 `hc` 守护进程！单测必须使用隔离临时 socket/目录或 mock！
- **禁止**运行 `pnpm build`、全量 `pnpm test`、全仓 `typecheck`、全仓 `lint`、`pnpm knip`、Playwright E2E 或打包。
- 运行附件 — 无。

## worker 执行约定

1. 读 `topic.md` 和 `manifest.tsv`，核对自身 `HC_TERMINAL_ID` 为 `t24d`，确认 `manifest.tsv` 中 `t24d` 指向 `task01.md` 且为 `active`。
2. 逐文件对照 `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/prototype/{view.js,actions.js,term.js,flows.js,homecli.css}` 落实界面与交互，切忌保留旧工作区拼凑。
3. 所有代码改动提交到当前分支 `wave2/homecli`，确保 `git status` 干净。
4. 按标准回执格式发布终稿至 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24d/report01.md`，列出 commit SHA、改动文件、定向单测命令与结果、建议 Lead 运行的 E2E 用例与视觉验收点、遵循的 `modern-web-guidance` 规则与未运行项。
5. 发布终稿后在终端输出回执绝对路径并停止等待 Lead 验收。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity
- terminal_address — t24d
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24d/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24d/report01.md
- 业务验收报告 — 无（由 Lead 整合验收后统一更新 #19 各票）
- 执行结果 — done

## 成果与运行指针

...

## 阻碍与接续

无

## Lead 验收

```
