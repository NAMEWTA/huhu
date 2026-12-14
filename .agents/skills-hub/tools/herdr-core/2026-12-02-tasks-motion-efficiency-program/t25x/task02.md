# Task 02：mo07 — 邮箱账户三步接入（11）与 StepFlow 分步原语

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25x`（`claude-mo-home`）
- **派发单**：`task02.md`（承接已提交的 `task01.md` / `30fdb57e`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/report02.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion-b`（分支 `feat/wave-motion-b`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/07-mail.md`
- **关联验收报告（只读参考，勿直接编辑）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/07-mail.md`

## 强制前置步骤
1. 执行 `.agents/skills/zh-modern-web-guidance/SKILL.md`：检查多步表单（stepper / multi-step wizard / focus management / live announcements / reduced motion）最佳实践，并在 `report02.md` 末尾写 `### Modern Web Guidance` 章节。
2. 阅读权威规格、原型 v2 与现有邮箱实现：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（重点 11、全工作台适用规则）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/07-mail.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/setup.js`、`views.css`、`index.html`
   - `plugins/mail/src/ui/MailAccountDialog.tsx`、`MailOAuthControls.tsx`、`MailModule.tsx`
   - `plugins/mail/src/engine/account-setup.ts`

## 目标与要求
交付 **mo07（邮箱账户三步接入）** 与供 `mo09`（Ledger 4 步导入向导）和 `mo10`（SSH 主机导入）直接复用的 **`StepFlow` 原语**（编号 11）：

1. **`packages/ui` 独立原语文件（与并行分支 `wave-motion` 零合并冲突）**：
   - **不要修改** `motion.tsx`、`Dialog.tsx`、`tokens.css` 或 `overlays.css`！
   - 新建独立文件 `packages/ui/src/components/StepFlow.tsx` 和 `packages/ui/src/styles/components/step-flow.css`（并在 `packages/ui/src/index.ts` 与 `packages/ui/src/styles/index.css` 末尾追加一行导出/导入）。
   - **`StepFlow` 原语契约**：
     - 通用 N 步流程容器（支持 3 步、4 步或任意步数 `steps: readonly { id: string; label: string }[]` 与当前 `activeStep` 索引）；
     - 顶部渲染清晰的分步指示条（如 `1/3 账户信息`、`2/3 验证连接`、`3/3 选择文件夹`，含 `aria-current="step"` 与已完成/当前/待进行视觉区分，无硬编码颜色字面量，全部使用 Huhu 主题 token）；
     - 前进（左移入）与后退（右移入）横向换页过渡（`--motion-move` 220ms `--ease-out`，仅动画 `transform`/`opacity`），离开步骤立即 `inert` 且 `aria-hidden="true"`；
     - 减少动效（`useMotionPolicy().reduced`）直接切换终态；
     - 切换步骤后自动管理焦点至当前步的首个可聚焦输入/操作（支持 `focusStep` 或内置约定，失败校验时由调用方保留在本步并聚焦错误字段）；
     - 保持弹窗固定头部与固定底部操作区稳定，仅横向切换步骤内容区域。

2. **邮箱账户三步接入（`plugins/mail/src/ui/MailAccountDialog.tsx`、`MailOAuthControls.tsx`、`MailModule.tsx` 及样式）**：
   - 使用 `StepFlow` 重构「添加账户」为清晰三步：
     - **1/3 账户信息**：邮箱地址、提供商/IMAP-SMTP 配置、密码或 OAuth 登录入口；必填/格式校验失败留在本步并聚焦错误字段；
     - **2/3 验证连接**：沿用 `account-setup.ts` 既有 `setupId` 生命周期与取消机制执行测试连接（以及 OAuth 流程）；测试失败留在本步给出可读错误和重试/返回修改入口；返回上一步保留所有非敏感草稿（密码等敏感字段按现有安全约定处理）；
     - **3/3 选择文件夹**：验证通过后选择待同步文件夹并最终保存；保存成功仅新增一个账户并回到账户列表行；
   - **一致性与竞态保护**：
     - 修改连接输入（如更改邮箱/服务器/端口/认证方式）后，之前已通过的验证结果立即失效（无法跳过验证直接保存）；
     - 迟到的旧验证响应（改邮箱或取消后晚到的响应）必须丢弃；
     - 关闭对话框或点击取消立即释放在途验证（调用既有 cancel setup 路径），绝不产生幽灵账户；
     - 忙碌提交期间防重复点击；
     - 保留现有编辑已有账户与修复路径正常工作。

3. **测试与 E2E spec**：
   - 编写并运行 `StepFlow` 与 `MailAccountDialog` 三步接入的定向单测（覆盖必填校验、连接拒绝、返回保留非敏感草稿、改输入使旧测试失效与丢弃晚到响应、取消释放在途验证、重复点击仅保存一次、OAuth 分支与修复路径），每次一个文件用 `flock`；
   - 更新/补充 `tests/e2e/workflows/mail.spec.ts` 中覆盖三步接入的场景（**只写不跑 E2E**）。

## 硬性约束
- 仅修改新建的 `packages/ui` 独立原语文件（及 `index.ts`/`styles/index.css` 追加一行）、`plugins/mail` 和 `tests/e2e/workflows/mail.spec.ts`；不要碰 `motion.tsx`、`Dialog.tsx`、`overlays.css`、`tokens.css`、`packages/workbench/*`、`plugins/tasks/*`、`plugins/inbox/*`；不要修改 `.agents/dev/changes/` 下的业务报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 完成后在 `feat/wave-motion-b` 分支提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/report02.md`，包含：
1. 任务身份核对（共享根、`t25x`、`task02.md`、工作目录、分支与 commit SHA）
2. 执行状态
3. `StepFlow` 的精确 TypeScript 导出签名与样式类名（供 `mo09` Ledger 导入与 `mo10` SSH 主机导入调用）
4. 已运行的定向单测清单与单包 typecheck 结果
5. 未运行的验证项清单（含 E2E spec 与用例名，以及外部真实 provider/OAuth 凭据边界）
6. `### Modern Web Guidance` 章节
