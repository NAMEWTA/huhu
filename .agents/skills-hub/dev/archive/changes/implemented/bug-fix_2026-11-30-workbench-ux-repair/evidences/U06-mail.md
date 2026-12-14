# U06 邮件界面按 one-mail 迁移验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U06-mail.md)

## 实施记录

**实施完成，待 Lead 验收。** 产品与测试提交 `b6ec95fbe84ccc20191565b69779516e34d89734`，来源台账提交 `4a4f3878be3d8d211b6f36c579f9a2d6e0b12b72`。

- 邮件主页由页签切换改为账号／会话／阅读三栏。账号栏按提供商分组，实际显示未读、同步及配置过的文件夹。中栏提供搜索、写信和时间筛选。窄窗从“切换邮箱”打开账号栏，更窄时在会话列表和阅读之间切换，返回将焦点交给原控件。无账号时，中栏提供“添加第一个邮箱”，宽窗保留三栏。
- 阅读区按主题分隔往来，显示收发气泡。打开邮件后可读取正文、复制、查看原文或开始回复。回复可在底部编辑并用 Ctrl／⌘+Enter 提交。写信、全局搜索、草稿、发件箱走工作台对话框。认证和收件人错误贴字段显示，稿件关闭支持继续编辑、保存或丢弃。
- 从固定 one-mail 源码移植工作区、账号列表、会话列表和阅读区布局，并以共享 `PageLayout`、`Dialog`、`Field`、`EmptyState` 接入 Huhu 的同步、缓存、草稿、投递和 AI 入口。[七个固定源文件和落点](../../../../../../../../docs/upstream/ledger.md#工作台第二波待移植来源)
- 与上游对照时需关注三个已知差别。无账号使用已确认原型的三栏空态，上游使用单独的开户流程。会话列表以公开参与者、主题、时间、未读和邮件数／文件夹作摘要，当前列表能力只返回元数据。展开具体气泡后才加载该封正文并触发现有的可见性与已读规则。[已确认原型 M1](../prototype-review.md#需求与场景覆盖) · [上游工作区](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/features/mailbox/mailbox-workspace/mailbox-workspace-view.tsx)

### Linux 已运行

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/mail/test/pane-save.test.tsx`。同一文件 5 项通过，覆盖无邮箱三栏和分栏宽度的保存、重试及离开保护。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-mail run typecheck`。退出码 0。
- 原始日志位于 `/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U06-mail/`，最终单测为 `pane-save-final.log`，类型检查为 `typecheck.log`。

### 待 Lead 验收

- `tests/e2e/workflows/mail.spec.ts` 的“邮件空态保留三栏，认证失败保留输入，首个 IMAP 邮箱可同步并从搜索定位原件”、“邮箱账号行独立刷新与管理两个账号，分栏可拖动且窄屏返回保留焦点”、“工作台手动同步触发 Graph 降权后继续读取并停用该邮箱的发信入口”。它们覆盖 0／1／2 个账号、窄屏、认证、写信校验和焦点。
- `tests/e2e/workflows/workbench-pages.spec.ts` 的“UX07：邮件设置按需打开，三栏到窄窗继续阅读、回复草稿与逐收件人结果”。它对同一封邮件走读取、回复、保存、重开和焦点返回，并读取夹具投递结果。
- 附件和草稿关闭的补充回归用例位于 `tests/e2e/workflows/mail.spec.ts`，包括“邮件草稿保存失败时保留工作区，重试后可切换并继续编辑原草稿”和“窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消”。
- 无邮箱、一个 IMAP 邮箱、两个邮箱的上游与 Huhu 同状态、主题及视口截图对照仍待 Linux 验收。Windows/macOS、真实邮箱为未验证（用户自测）。发布打包未验证，依批次约定免测。

### 第三批 Linux E2E 回归修复

- 状态 — 实施完成，待 Lead 验收。
- 提交 — `759503fdd5bec23d3dff891af99eee7660af6426`（`fix(mail): keep compose validation and attachments reachable (U06)`）。
- 沿用现有写信表单和草稿存储。正文的 Ctrl/Meta+Enter 在编辑器处理之前进入表单校验，桌面弹窗的正文和附件区可独立滚动，操作栏保留自己的空间。测试分别固定 Graph 发件人、投递记录的定位范围，以及附件自动保存后直接关闭的交互。重开草稿后继续核对主题、附件长度、哈希及取消。
- Lead 基线为 `main@ae25366e`（Linux、xvfb）。[原始日志与 trace](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead)

以下命令在同一个共享锁的保护下串行执行，每次只运行一个测试文件或一个包的类型检查。

- `volta run --node 24.22.1 pnpm exec vitest run plugins/mail/test/draft-attachments-engine.test.ts` · 8 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-mail-draft-attachments.log)
- `volta run --node 24.22.1 pnpm exec vitest run plugins/mail/test/web-draft-attachments.engine.test.ts` · 1 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-mail-web-draft-attachments.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/plugin-mail run typecheck` · 退出码 0。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-mail.log)

Lead 复跑以下用例。

- `tests/e2e/workflows/workbench-pages.spec.ts` · UX07：邮件设置按需打开，三栏到窄窗继续阅读、回复草稿与逐收件人结果。
- `tests/e2e/workflows/mail.spec.ts` · 工作台手动同步触发 Graph 降权后继续读取并停用该邮箱的发信入口。
- `tests/e2e/workflows/mail.spec.ts` · 桌面邮件用原生选择结果导入受管附件，重开草稿后可移除。
- `tests/e2e/workflows/mail.spec.ts` · 窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消。

Windows/macOS 和发布包未验证（用户自测）。

## Lead 验收

**通过（Linux 整合候选）；one-mail 实机同态并排截图留作未验证**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`plugins/mail/test/` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/workflows/mail.spec.ts`（`c3-e2e-ux.log`）、`tests/e2e/workflows/workbench-pages.spec.ts`（`c2-e2e-workflows-2.log`）与 `u09c-4.log`（18/18）全通过。one-mail 实机截图并排、真实邮箱服务与 Windows/macOS 为未验证（用户自测）。
