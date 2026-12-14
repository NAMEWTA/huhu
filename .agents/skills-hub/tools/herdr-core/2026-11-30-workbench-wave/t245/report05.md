# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report05.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U09-windows-candidate.md
- 执行结果 — done

## 成果与运行指针

在 `wave/ux` 完成第三批 Linux E2E 的 8 组回归修复，覆盖 13 个用例。Lead 的原失败基线为 `main@ae25366e`（Linux、xvfb）。[原日志与 trace](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead)

- U01 · `b582733771758f6887f7ed9505017dd3b788dd07` · fix(ui): correct shared tab accessibility ownership (U01)
- U02 · `3b3dab774b7290e27daed600850c24f4c4c2ddd7` · fix(e2e): select daylight saving overlap by its label (U02)
- U03 · `d798d548f09dd07f49de233f35c2ce085827f152` · fix(vault): report immediate system trash restoration (U03)
- U04 · `94ea0c90a696563093196a10610b1a9e8e026769` · fix(tasks): keep narrow task rows operable (U04)
- U06 · `759503fdd5bec23d3dff891af99eee7660af6426` · fix(mail): keep compose validation and attachments reachable (U06)
- 验收记录 · `df3c1e97f33b1ff4a73622056d74c35a81d8052c` · 补写 U01、U02、U03、U04、U06 和 U09 的实施记录。[U09 验收记录](/home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U09-windows-candidate.md)

### Linux 已运行

使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 与 Node 24.22.1 串行验证。7 个定向文件共 45 项通过，4 个包的类型检查退出 0。

- `volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/watcher.test.ts` · 12 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-vault-watcher.log)
- `volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/system-deletion.test.ts` · 3 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-vault-system-deletion.log)
- `volta run --node 24.22.1 pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` · 3 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-ui-shared-layout.log)
- `volta run --node 24.22.1 pnpm exec vitest run packages/ui/test/date-fields.test.tsx` · 9 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-ui-date-fields.log)
- `volta run --node 24.22.1 pnpm exec vitest run plugins/tasks/test/ui-shared.test.ts` · 9 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-tasks-ui-shared.log)
- `volta run --node 24.22.1 pnpm exec vitest run plugins/mail/test/draft-attachments-engine.test.ts` · 8 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-mail-draft-attachments.log)
- `volta run --node 24.22.1 pnpm exec vitest run plugins/mail/test/web-draft-attachments.engine.test.ts` · 1 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-mail-web-draft-attachments.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/vault run typecheck` · 退出码 0。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-vault.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/ui run typecheck` · 退出码 0。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-ui.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/plugin-tasks run typecheck` · 退出码 0。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-tasks.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/plugin-mail run typecheck` · 退出码 0。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-mail.log)
- `git diff --check` · 通过。

### Lead 复跑的 Playwright 用例

| Lead 批次 | 票据 | 性质 | Playwright spec 与用例 | 处理 |
| --- | --- | --- | --- | --- |
| 3-1 | U02 | 测试操作 | `tests/e2e/workflows/task-journey.spec.ts` · T4.1 与 T5.5 在工作台处理 DST 回拨与缺口、保留启用状态并预览三次新触发 | 按用户操作点击较晚时刻的标签并核对 radio 已选中，继续断言时区、缺口、启用和预览。 |
| 3-2 | U02 | 测试操作 | `tests/e2e/workflows/acceptance.spec.ts` · 任务详情的一次性跟进可辨别时钟回拨、改期和取消 | 按同一路径选择较晚时刻，保留一次性跟进的保存、改期和取消断言。 |
| 3-5 | U03 | 产品缺陷 | `tests/e2e/knowledge/explorer-keyboard.spec.ts` · A07：非 Markdown 副本送入系统回收站，外部还原保留字节 | 系统删除成功后清理写入回执并通知监听器重查该路径，原生监听和轮询均可报告立即还原；原用例仍检查树和字节。 |
| 3-6 | U04 | 测试断言 | `tests/e2e/shell.spec.ts` · 任务界面：分类计数、搜索、新建对话框（截止日 / 项目 / Agent 执行）、列表 / 看板 / 月历、详情面板、编辑与删除 | 断言必填字段可见、校验描述和首个无效字段焦点；不启动 Agent 的行为由 3-7 保存后的任务状态直接核对。 |
| 3-7 | U04 | 测试操作 | `tests/e2e/workflows/tasks-layout.spec.ts` · U04 1280×800 100% 个人待办和 Agent 双栏键盘创建 | 通过键盘打开选择器并提交所选值，保留字段和按钮视口、双栏及焦点断言，检查任务保存后仍未启动。 |
| 3-7 | U04 | 测试操作 | `tests/e2e/workflows/tasks-layout.spec.ts` · U04 1280×800 125% 个人待办和 Agent 双栏键盘创建 | 同一键盘路径覆盖 125% 缩放。 |
| 3-8 | U04 | 产品缺陷 | `tests/e2e/workflows/workbench-pages.spec.ts` · UX05：窄窗口可填写长中文、多个标签与 Agent 日期字段，保存后可重新打开 | 窄列表把元数据换到第二行并为标题保留点击宽度；原用例仍重开表单检查全文、标签和日期。 |
| 3-8 | U06 | 测试定位 | `tests/e2e/workflows/workbench-pages.spec.ts` · UX07：邮件设置按需打开，三栏到窄窗继续阅读、回复草稿与逐收件人结果 | 用投递记录列表范围和完整状态名称选择记录，保留原消息 ID 与逐地址结果。 |
| 3-9 | U01 | 产品缺陷 | `tests/e2e/a11y.spec.ts` · axe：每个模块主页面没有 serious / critical 违规 | 有名称的 tablist 只关联 tab ID，关闭按钮独立暴露，保留完整 axe 扫描。 |
| 3-9 | U01 | 产品缺陷 | `tests/e2e/a11y.spec.ts` · axe：知识库打开两篇笔记后（文档标签条 + 编辑器 + 详情面板） | 模块标签和文档标签沿同一个共享组件修复，保留完整 axe 扫描。 |
| 3-10 | U06 | 键盘处理与测试前提 | `tests/e2e/workflows/mail.spec.ts` · 工作台手动同步触发 Graph 降权后继续读取并停用该邮箱的发信入口 | 夹具明确选择可发信账号；正文发送快捷键在编辑器前进入表单校验，保留无障碍错误、焦点和降权后的读写断言。 |
| 3-10 | U06 | 产品缺陷 | `tests/e2e/workflows/mail.spec.ts` · 桌面邮件用原生选择结果导入受管附件，重开草稿后可移除 | 表单内容独立滚动，移除按钮可以滚至固定底栏上方；原用例继续检查受管文件清理。 |
| 3-10 | U06 | 测试断言 | `tests/e2e/workflows/mail.spec.ts` · 窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消 | 核对自动保存后直接关闭，重开断言主题、附件、长度和 SHA-256，保留取消路径。 |

### 未验证

本轮未运行 Playwright、候选构建、安装包检查或视觉截图。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine 和发布打包未验证（用户自测）。Linux 安装包与生产制品检查由 Lead 负责。

## 阻碍与接续

无。Lead 整合以上提交后统一复跑表中用例，并继续 U09 的候选安装包验收。

## Lead 验收

清单：t245 task05.md → done（派发层面）。Lead 在下一批整合中复跑全部原失败用例。后续：task06.md（第二轮独立审查）。
