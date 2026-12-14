# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t247
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t247/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t247/report01.md
- 业务验收报告 — [10-candidate.md](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/10-candidate.md:276)
- 执行结果 — done

## 成果与运行指针

`wave/remote` 起点与 `main@cc6b4b6f` 一致。提交 `d119476628c74a1e10a4a553849cee703be3ce4e` 更新四个 SSH 用例，`194fbdb72119d68501b9f270d4beb8004a36f771` 补充候选实施记录及 Exec 断言格式。逐例核对原候选日志、error-context、Playwright 动作轨迹和现行规格。工作区共享文件按 hunks 与 t244 分开提交。

| Lead 复跑路径及用例 | 判定与处理 |
| --- | --- |
| `tests/e2e/shell.spec.ts` · 远程连接：使用模块密码完成指纹确认、Exec、交互终端和 SFTP | **Spec 过期。** 远端输出已到达。按 §2 把退出码断言移到独立状态区并核对 0。保留指纹落盘、终端回显、预览和 SFTP 上传字节检查。[原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-root-1.log) |
| `tests/e2e/ssh/import.spec.ts` · SSH Web 入口可查看已保存主机和分组，导入入口仅出现在桌面 | **Spec 过期。** 原轨迹中 Web 已显示导入的主机与分组，导入入口也已验证缺席。按 §5 在获邀 Web 确认新增与编辑可见，继续检查导入、复制和删除入口缺席。[原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-ssh-1.log) |
| `tests/e2e/workflows/acceptance.spec.ts` · ACC-SH-04 远程连接：编辑主机、从已有主机里按顺序选跳板；跳板链不能形成循环 | **Spec 过期。** 首次编辑保存成功，反向引用触发环路校验。按 §1 核对即时错误、保存与保存并连接禁用，以及原主机的直接跳板未写入。[原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-workflows-1.log) |
| `tests/e2e/workflows/acceptance.spec.ts` · 远程连接：认证方式可选 密码 / SSH 私钥 / 系统 ssh-agent；选 ssh-agent 不需要保险箱与口令 | **Spec 过期。** 默认密码留空时提示可在连接时输入。空私钥触发原生提交校验，核对焦点及主机列表未写入。在 Safe 未初始化且无口令字段时保存 agent 主机，读回实际认证方式。[原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-workflows-1.log) |

### Linux 验证

以下 Vitest 命令均使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run` 前缀，逐文件执行。

- `plugins/ssh/test/manager.test.ts`，37 通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t247-task01-manager.log)
- `plugins/ssh/test/host-import.test.ts`，11 通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t247-task01-host-import.log)
- `plugins/ssh/test/route-edits.test.ts`，9 通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t247-task01-route-edits.log)
- `plugins/ssh/test/host-auth.engine.test.ts`，11 通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t247-task01-host-auth.engine.log)
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t247-task01-ssh-typecheck.log)
- 三份变更 spec 的 `pnpm exec oxlint -c oxlint.json` 与 `pnpm exec oxfmt --check` 均通过。`git diff --cached --check` 通过。

### 未运行

上表四个 Linux Playwright 用例与最终候选整体验收由 Lead 执行。Windows、macOS、真实 SSH 主机与密钥、真实远程机器及 release 安装包为未验证（用户自测）。本任务的验证进程均已退出。

## 阻碍与接续

无。Lead 合入两笔提交后复跑上表四个用例。

## Lead 验收


## `70102ff1` 复跑跟进（task01）

Lead 复跑的四个 SSH 用例中，Exec/SFTP、Web 导入入口、跳板环路三例通过。认证用例在密码字段已默认为空时，等待「留空可在连接时输入。」可见超时。共享样式 `.hu-field-description { display: none; }` 隐藏了提示。编辑器仍渲染该文本，密码输入框通过 `aria-describedby` 引用它。[原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c3-e2e-rest.log) · [共享样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/packages/ui/src/styles/components/core.css:1636) · [W3C 可访问描述计算规则](https://www.w3.org/TR/accname-1.2/#computation-steps)

提交 `3e6bb8792d365b989d6effaa4cbd26b920f4fa14` 改为核对密码输入框的可访问描述，以及原生 `required` 属性为 false。该断言对应 SSH 规格 §1 的连接时补输规则和确认原型的「暂不设置」选择。空私钥提交拦截、Safe 未初始化及 agent 主机保存读回继续作为验收条件。[实施记录](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/10-candidate.md)

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/ssh/test/host-auth.engine.test.ts -t 'a blank password stays in password mode|system ssh-agent signs'` 对应持锁执行，2 通过、9 项按名称跳过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t247-task01-c3-host-auth.log)
- `pnpm exec oxlint -c oxlint.json tests/e2e/workflows/acceptance.spec.ts`、`pnpm exec oxfmt --check tests/e2e/workflows/acceptance.spec.ts` 和 `git diff --cached --check` 通过。
- Lead 待复跑 `tests/e2e/workflows/acceptance.spec.ts` · 远程连接：认证方式可选 密码 / SSH 私钥 / 系统 ssh-agent；选 ssh-agent 不需要保险箱与口令。
