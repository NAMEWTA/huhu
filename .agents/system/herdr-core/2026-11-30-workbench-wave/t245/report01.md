# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U06-mail.md
- 执行结果 — done

## 成果与运行指针

- `b6ec95fbe84ccc20191565b69779516e34d89734` 实施 one-mail 三栏工作区、账号表单、会话气泡、写信、草稿和发件箱，并更新邮件单测与 Playwright 用例。
- `4a4f3878be3d8d211b6f36c579f9a2d6e0b12b72` 在复用台账登记 one-mail `d1be24d5bb83c2da7123b167f119d5abd169b0af` 的七个来源文件。
- `7cfd76b8fe563ebab427aaa105e27d9a4e725203` 和 `ac39eb4b06918bfdbe4a78f40b0e3f4f26726fda` 记录实施、Linux 检查与验收入口。
- 改动在 `plugins/mail/src/ui/`、邮件单测、两份对应 Playwright spec 和 U06 文档。使用 U01 的共享 `PageLayout`、`Dialog`、`Field` 与 `EmptyState`。阅读、同步、发送及鉴权调用沿用邮件能力；草稿和发件箱由工作区打开对话框。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/mail/test/pane-save.test.tsx`。在提交后的代码上复跑，1 文件 5 项通过。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-mail run typecheck`。退出码 0。
- 测试日志 — `/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U06-mail/pane-save-final.log` 和同目录的 `typecheck.log`。

### Lead 运行的 Playwright 用例

- `tests/e2e/workflows/mail.spec.ts` — 邮件空态保留三栏，认证失败保留输入，首个 IMAP 邮箱可同步并从搜索定位原件。
- 同一 spec — 邮箱账号行独立刷新与管理两个账号，分栏可拖动且窄屏返回保留焦点。
- 同一 spec — 工作台手动同步触发 Graph 降权后继续读取并停用该邮箱的发信入口。此用例也覆盖写信时 Ctrl／⌘+Enter 定位空收件人，以及取消丢弃后保留编辑。
- 同一 spec — 邮件草稿保存失败时保留工作区，重试后可切换并继续编辑原草稿。
- 同一 spec — 窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消。
- `tests/e2e/workflows/workbench-pages.spec.ts` — UX07：邮件设置按需打开，三栏到窄窗继续阅读、回复草稿与逐收件人结果。

### 未验证

- Playwright、Linux 实机布局及无邮箱／一个 IMAP 邮箱／两个邮箱的上游截图逐区对照，待 Lead 验收。
- Windows/macOS 和真实邮箱账号为未验证（用户自测）。发布包依批次约定免测。
- 对照差异记录在业务验收报告中。Huhu 按确认原型在无邮箱时保留三栏。列表摘要采用现有能力返回的公开参与者、邮件数与文件夹。正文在用户打开邮件后加载，沿用按可见性记录已读的行为。

### Modern Web Guidance

- `css-layout` 和 `size-aware-styling` — 用工作区自身宽度切换三栏、两栏与单栏。侧栏、列表和往来区各自滚动（“Establish a containment context with `container-type: inline-size`”）。
- `forms` — 认证和收件人错误关联对应字段并交回焦点（“move focus to the first invalid field”）。
- `accessibility` — 写信、草稿、发件箱沿用共享原生对话框，由浏览器提供模态行为（“Use the native `<dialog>` element”）。

## 阻碍与接续

无实施阻碍。Lead 从上述用例和三种邮箱状态的画面对照接续。

## Lead 验收

清单：t245 task01.md → done（派发层面）。mail.spec.ts 与 UX07 由 Lead 在整合后运行。后续：task02.md（U08）。
