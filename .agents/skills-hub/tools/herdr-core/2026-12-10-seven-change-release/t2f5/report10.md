# Task10 公共对话框条件卸载

分支 `batch/seven-dialog-exits`，基线 `e00c92e34`，交付头 `2e50f8236de9f5a41d5c39575624f042e7a15b54`。已分域提交，工作树干净，运行验收待 Lead 串行执行。

## 修改与边界

| 范围 | 本次处理 |
| --- | --- |
| 公共 UI、工作台 | 新增 DialogPresence，调用方撤销打开请求时向上一次已提交的内容传入 open=false，由公共 Dialog 的 onClosed 释放内容。重新打开由同一个 Dialog 处理反向动画。工作台来源计划确认及移动终端控制使用此流程。 |
| Ledger | Records 的附件、关联流水、对账、备注、导入与批量操作，以及账户、账本、预算、固定收支、贷款、备份、报表。RecordEditor.tsx 中改的是附件组件，已有独立退场的记账主表单沿用原流程。不同流水的附件、备注、关联记录与不同对账目标有独立标识。 |
| HomeCLI、Tasks | 覆盖工作区关闭、分配会话、启动菜单、改动确认、工作树、历史及环境设置，以及任务轮次、跟进、派发、MCP 授权和编辑器中的选择器。已有 Tasks 编辑主窗、组织和过滤弹窗的 onClosed 清理继续生效。 |
| Mail | 处理账号添加、修复、更名、删除、投递及写信相关弹窗。原地回复走内嵌布局。账号操作和独立写信在原生关闭后归还焦点。 |
| Notes | 处理知识助手、任务、生命周期、记忆、搜索、技能、来源、资料库用途和 Wiki 内的操作确认。已有档案类型编辑器等自行持有退场状态的路径沿用原流程。 |
| SSH | 覆盖主机、密钥、代理、工作区、文件、传输、监控及连接弹窗。应用内撤回核对可退场；服务端撤销或替换挑战时按 promptId 释放，文件操作的就绪条件及会话标识约束关闭范围。 |
| Safe | 编辑、标签及删除确认接入公共生命周期。保存或删除账号后的选区焦点等待原生关闭。目录清空或会话更换会拆除弹窗子树，释放其中的明文和回调。 |

审计沿 JSX 的公共 Dialog/FormDialog、业务包装组件和父级渲染条件核对。已自行保留退出值的 Tasks、Inbox、档案及工作台调用点不需要再包一层。React Aria 日期浮层属于另一控件；独立 TaskReminderEditor 未找到生产调用。跨窗格失活、撤销认证和锁库属于上下文结束。未编辑公共 Dialog.tsx、motion-perf、ux-motion-journeys、Tasks 长列表或 Inbox 行布局。

## 提交顺序

- `7015780d64fc928f152794b69951815f523ad342` 让账本对话框保留业务内容直到原生退场完成
- `f1325c1239c6a7c7c23f1cbd10f613d1afb19224` 保留来源计划操作确认直到退场完成
- `22052e9842cfb8bb5963d4573c5761633f199adf` 公共终端面板接入退场，并覆盖关闭回调与反向重入
- `20d1f8daef7e831cfb24389e323e7d92299bed73` 按流水标识隔离表单并覆盖正常与减动的中途取消
- `c1e6af399dbd733906453b4920d60991549aecce` 整理来源计划确认弹窗的回调布局
- `a94a9a9d58f52c4a58d12883142fb8a122a533c5` 邮件弹窗在原生关闭后还焦并保留内嵌回复流程
- `ab292ef510fd8639344517ffbc02b4f2134ee702` 让终端工作台操作对话框完成退场
- `4e3e59162de0e0f167224b1fe401fa2cb585172a` 保留知识库各操作弹窗的离场内容
- `e7f05b75c5a73a1d534760b6360c98ea4ad06a00` 让任务轮次、派发与授权弹窗完成退场
- `e6f5a5863b82800da1c70bb24551c38bc2ea42c5` 保险箱在弹窗退场后定位条目并在锁库时释放内容
- `2e50f8236de9f5a41d5c39575624f042e7a15b54` SSH 操作弹窗保留退场并随认证或文件会话释放

## 检查与待验收

已检查基线至交付头的 Git 差异空白，读取修改文件的 TypeScript/TSX 语法树并核对公共组件入口。这些检查不验证类型或运行行为。

本票未获定向单测时段，未运行 Vitest、类型检查、E2E、构建或打包。新增用例与建议的串行入口如下。

- `packages/ui/test/dialog-motion.test.tsx` 新增正常与减动参数化用例，检查忙态 Escape、撤销关闭后的同一输入、最终只回调一次以及下一次打开。
- `tests/e2e/workflows/ledger.spec.ts` 新增「UX10 新建账本在正常及减动模式从入场中反向取消，退出后还焦」。串行运行 `pnpm e2e tests/e2e/workflows/ledger.spec.ts -g 'UX10 新建账本'`。用例控制真实入场动画播放进度，通过 Escape 反向，读取退场首帧透明度、140/80 ms 时长、是否缩放、inert 和输入值，并检查最终还焦。该用例不测端到端性能。
- 每次以 `pnpm exec vitest run <文件>` 运行一个文件。已有相关回归入口为 `plugins/ledger/test/motion-adoption.test.tsx`、`plugins/homecli/test/workbench-motion.test.tsx`、`plugins/mail/test/account-dialog.test.tsx`、`plugins/mail/test/motion-adoption.test.tsx`、`plugins/ssh/test/workbench-motion.test.tsx`、`plugins/tasks/test/tasks-module.test.tsx`、`plugins/notes/test/knowledge-detail-pane.test.tsx` 与 `plugins/safe/test/personal-workspace.test.tsx`。各域操作尚未逐项获得运行证据，尤其需核对保存成功回执、出错后的输入、保险箱锁库、SSH 挑战撤销与真实焦点。
