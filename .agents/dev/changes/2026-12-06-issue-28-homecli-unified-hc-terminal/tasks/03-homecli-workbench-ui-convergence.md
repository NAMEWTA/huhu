# 03 HomeCLI 工作台 UI 收拢（去保护启动弹窗、复用启动选项）

规格：[spec.md](../spec.md)（[S02](../spec.md#s02-普通交互与带启动环境的统一启动d01-d02-d04-d09)、[S08](../spec.md#s08-界面climcp-与产品文档收拢d03-d09-d11)；承担 A2/A3 的工作台启动入口与设置文案收拢） · 决策：[D03, D04, D09, D10](../decisions.md)
父项：`【HomeCLI 架构重构】统一由 Herdr Core 托管终端，移除嵌套 PTY 与终端输出遮蔽`（[NAMEWTA/huhu#28](https://github.com/NAMEWTA/huhu/issues/28) · 本地快照 [source/github-com-NAMEWTA-huhu-28.md](../source/github-com-NAMEWTA-huhu-28.md)）
共享上下文：[plan.md](../plan.md) · [design.md §2 调用者 A](../design.md#2-用法调用者视角) · [research.md §4.1](../research.md#41-homecli-ui零新布局)
交付：删除 `ProtectedLaunchDialog.tsx` 与 `"使用启动环境…"` 独立弹窗入口，在 `LaunchMenu.tsx` 既有「启动选项」内沿用当前字段排列并用 `@huhu/ui` 的 `Select`直接选配启动环境并走统一 `homecli.sessions.launchInWorkspace`，同时澄清 `AgentEnvironmentSettings.tsx` 与 `HomecliSettingsPage.tsx` 说明文案，零新增页面、抽屉或自定义 CSS。
直接依赖：
- [01 合约、内核与 HomeCLI 统一 HC 引擎](01-contracts-kernel-and-homecli-unified-hc-engine.md)：必需产物为移除 `nativeAvailable` 后的 `homecli.sessions.environments.list` 输出契约，以及支持可选 `environment: { id, revision }` 的 `homecli.sessions.launchInWorkspace` 能力契约。
边界：
- **唯一写入责任**：`plugins/homecli/src/ui/{ProtectedLaunchDialog.tsx, LaunchMenu.tsx, HomecliModule.tsx, AgentEnvironmentSettings.tsx, HomecliSettingsPage.tsx}`、`plugins/homecli/test/workbench-motion.test.tsx`。
- **不得修改**：`plugins/homecli/src/ui/WorkspaceCloseDialog.tsx` 与 `TargetWorkspaceCanvas.tsx` 中的任务/子终端关闭保护逻辑及文案（非嵌套 PTY，D10）；`plugins/homecli/src/engine/**`（归 `01`）；`plugins/automations/**`（归 `02`）；`tests/e2e/**`（归 `07`）。
- **前端规范约束**：触及 TSX 组件修改前按 [AGENTS.md](../../../../../AGENTS.md) 执行 `zh-modern-web-guidance` 检索并为核心 Select 提供关联标签、键盘可达与窄视口无溢出的验证。
当前代码指针（观察于 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`，实施前复核最新代码）：
- **整文件删除**：
  - `plugins/homecli/src/ui/ProtectedLaunchDialog.tsx`（L1-141，原生宿主预检与两步预览审批窗）
- **修改文件**：
  - `plugins/homecli/src/ui/LaunchMenu.tsx`（L8, L20, L53, L71, L124-136, L237-280）
  - `plugins/homecli/src/ui/HomecliModule.tsx`（L26, L119, L564, L2614-2642）
  - `plugins/homecli/src/ui/AgentEnvironmentSettings.tsx`（L1-291，补充变量直传 HC 与原生终端回显语义的简短 `.hu-hint-text`）
  - `plugins/homecli/src/ui/HomecliSettingsPage.tsx`（L321 修正“密钥请放在保险箱”提示，引导至下方“启动环境”或交互输入）
  - `plugins/homecli/test/workbench-motion.test.tsx`（L1373-1402）

## 实施要点

1. **严格复用 `LaunchMenu.tsx` 既有表单结构**：
   - 在 `<details className="hu-form-advanced">`（“启动选项”）中，当 `!remoteScope && Boolean(host()) && provider !== "template"` 时，查询 `homecli.sessions.environments.list`；
   - 沿用“目标工作树”“打开位置”的排列，用核心 `Select name="environment"` 和关联标签「启动环境」，首项为 `不使用（默认）`。业务传入选项、选中值与可用状态，保留既有测试定位；
   - 仅列出与当前 `provider` 匹配的启动环境（切 `provider` 时重置为默认，避免跨 provider 错配）；对包含未配置/损坏本机变量的配置项设为 `disabled` 并标注 `· 需在智能体设置中配置本机变量`；
   - `readSelection()` 在用户选中有效配置时直接带上 `environment: { id, revision }`，提交仍复用 `LaunchMenu` 主确认按钮与既有 `HomecliModule` 启动流；
   - 保留 `智能体设置…` 按钮（`data-testid="launch-open-settings"`）。
2. **清理 `HomecliModule.tsx`**：
   - 删除 `ProtectedLaunchDialog` 导入、JSX、`environmentIntent` state、`onOpenEnvironment` prop 以及 L564 的 `settings.environment ? "homecli.sessions.launchProtected" : ...` 分支，使带/不带启动环境均统一调用 `homecli.sessions.launchInWorkspace`。
3. **保留既有 `AgentEnvironmentSettings.tsx` 入口**：
   - 保持 `homecli.sessions.environments.{list,save,remove}` 与 `localAvailable` 检查不变，新增一行简明 `.hu-hint-text` 说明：已配置的变量会在启动时作为目标进程环境变量直接传给 Herdr Core，终端回显与历史沿用程序原生行为。

## 验收

- [ ] `plugins/homecli/src/ui/ProtectedLaunchDialog.tsx` 已删除，工作台 `LaunchMenu` 与 `HomecliModule` 不再出现 `"使用启动环境…"`、`homecli-protected-launch`、`homecli.sessions.environments.preview`、`homecli.sessions.launchProtected` 或 `nativeAvailable` → 源码核对与单测确认。
- [ ] 在本地 `LaunchMenu` 展开「启动选项」时可见「启动环境」核心选择控件，切换 `provider` 自动筛选并重置，未配齐本机变量项禁用并给出提示，选中有效配置后提交直接调用 `homecli.sessions.launchInWorkspace` 并携带 `{ environment: { id, revision } }` → `plugins/homecli/test/workbench-motion.test.tsx` 新增/更新组件单测通过。
- [ ] `AgentEnvironmentSettings` 仍可正常创建/编辑/清除启动环境（仅保留普通值与受保护变量名并在提交后清空输入），且展示清晰的直传 HC 语义提示 → `plugins/homecli/test/workbench-motion.test.tsx` 通过。
- [ ] `WorkspaceCloseDialog.tsx` 的任务/子终端关闭保护未受任何误改 → `git diff` 核对确认。

03 完成后由 #21 09 接 H5，再由 UX11/UI06 复核共享终端与外围控件。[七项批次](../../2026-12-05-program-issues-21-24-25/program.md) · [UI06](../../2026-12-07-core-ui-plugin-contract/tasks/06-homecli-ssh-and-safe.md)

## 验证入口

运行位置：本票 worktree 仓库根（启动前核对 `MemAvailable ≥ 12 GiB`）：
- `pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx`
- 真实桌面端与窄视口交互验收交由 `07` 改写 E2E 并在 `08` 由 Lead 串行执行。
