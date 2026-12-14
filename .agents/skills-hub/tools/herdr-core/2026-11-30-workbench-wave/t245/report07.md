# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task07.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report07.md
- 业务验收报告 — [U07 自动化分钟间隔](/home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U07-automations.md) · [04 SSH 主机目录](/home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/evidences/04-password-route.md) · [05 SSH 工作区标签](/home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/evidences/05-terminal-workspace.md) · [07 SSH 隧道恢复](/home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/evidences/07-tunnel-rules.md)
- 执行结果 — done

## 成果与运行指针

在 `wave/ux` 将 `main@283f71b9` 合入 `wave/ux@4accc82f`，合并提交 `9c6c3e61f3daa44372307aa9e5c1f6f38d846780`。TabStrip 合并保留纵向键盘行为与工作台的标签语义。验收记录提交 `c4e01e636431c40a1861e1f81f9e0c99c4d68495`。

- `48dd9c7b8a1e6182742efd5a3b2fde41a98877bf` · U07 自动化分钟间隔。按确认原型接受 1 至 1440 的整数分钟。90 分钟保存为 `@every 90m`，重开仍显示 90。以 Unix UTC 起点固定间隔边界，Engine 的预览、实时触发和重启补跑共用该边界，跨夏令时保持 90 分钟。可准确用五字段表达的原预设继续使用 Croner，时区仍用于界面展示。
- `ea329dd0ac210887cf5e9a957dc8983c260e9eae` · 04 SSH 主机目录。移除旧 `HostStore`、旧主机 schema、混合目录和修复 UI。现行主机走 `ModuleCredentials`，外部目录仍使用产品自己的授权及脱敏视图。回环 Engine 夹具核对旧 JSON 不进入目录，按旧 ID 连接返回 `NOT_FOUND`，原文件字节保留。
- `ca1f86b61c22dd76a37ccb7c3fbc41c9f915b359` · 05 SSH 工作区标签。SSH 工作区传入全部分栏。折叠分栏继续参与批量关闭和后果确认，导航和标签语义只投影展开的标签及当前活动标签。确认后整组交由原工作区关闭能力处理，取消仍为对话框初始焦点。
- `5f6cac6b67d67bb858b440b36b78f90f28c135cf` · 07 SSH 隧道恢复。自动恢复独立把发生信号接入新实例，覆盖获取 SSH 租约、监听握手和发布前路由校验。取消时回收租约和监听，规则回到可恢复的中断状态。监听启用前解除发生信号与实例生命周期的关联。回归也核对旧请求取消时手动恢复和已交接监听可继续。

### Linux 定向验证

下列命令使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀，每次一个文件或一个包。每项启动前检查内存和磁盘。

| 命令 | 结果与日志 |
| --- | --- |
| `pnpm exec vitest run plugins/automations/test/cron-presets.test.ts` | 13 通过 · [task07-green-schedule.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-schedule.log) |
| `pnpm exec vitest run plugins/automations/test/scheduler.test.ts` | 13 通过 · [task07-green-scheduler.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-scheduler.log) |
| `pnpm exec vitest run plugins/ssh/test/host-auth.engine.test.ts` | 10 通过 · [task07-green-host-auth.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-host-auth.log) |
| `pnpm exec vitest run plugins/ssh/test/route-edits.test.ts` | 9 通过 · [task07-green-routes.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-routes.log) |
| `pnpm exec vitest run plugins/ssh/test/draft-and-keys.test.ts` | 13 通过 · [task07-green-draft.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-draft.log) |
| `pnpm exec vitest run plugins/ssh/test/identity-certificate.test.ts` | 9 通过 · [task07-green-identity.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-identity.log) |
| `pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` | 4 通过 · [task07-green-ui.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-ui.log) |
| `pnpm exec vitest run plugins/ssh/test/forward-runs.test.ts` | 5 通过 · [task07-green-forward.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-forward.log) |
| `pnpm exec vitest run plugins/automations/test/periodic-plans.test.ts` | 1 通过 · [task07-green-periodic.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-periodic.log) |
| `pnpm exec vitest run plugins/ssh/test/forwarding.engine.test.ts -t 'Automations manages a tunnel plan'` | 1 通过 · [task07-green-forward-engine.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-forward-engine.log) |
| `pnpm --filter @huhu/ui run typecheck` | 0 错误 · [task07-type-ui.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-type-ui.log) |
| `pnpm --filter @huhu/plugin-automations run typecheck` | 0 错误 · [task07-type-automations.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-type-automations.log) |
| `pnpm --filter @huhu/plugin-ssh run typecheck` | 0 错误 · [task07-type-ssh.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-type-ssh.log) |

共 78 项定向测试通过。身份文件套件有 2 项因未配置 OpenSSH 夹具（`HUHU_TEST_OPENSSH_SSHD`）跳过。合并基线的预期失败及修复后的测试输出见 [验证目录](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations)。格式检查、两份改动后的 Playwright spec 语法检查以及 `git diff --check` 通过。

### 需 Lead 复跑的 E2E

**U07 自动化分钟间隔**

- `tests/e2e/workflows/automation-forms.spec.ts` · U07 保存 90 分钟间隔，预览与重开规则一致
- `tests/e2e/workflows/automation-forms.spec.ts` · U07 四种规则动作在 1280×800、125% 下可一屏创建，预设摘要与保存计划一致

**04 SSH 主机目录**

- `tests/e2e/ssh/host-records.spec.ts` · A01 SSH 主机目录在桌面和 Web 按账号标签筛选，网格保留选区并移动所选
- `tests/e2e/ssh/host-records.spec.ts` · SSH 保存版本、保持编辑失败草稿、复制与显式修改认证补丁
- `tests/e2e/ssh/trust.spec.ts` · B01 B03 B04 四跳连接分别核对指纹及 C 的两轮回答，断开清理所有跳点

**05 SSH 工作区标签**

- `tests/e2e/ssh/remaining.spec.ts` · H5.2 终端工具栏移动与设备偏好不重连，纵向按同目标分组
- `tests/e2e/workflows/ssh-workspaces.spec.ts` · A06 workspace tab actions rename and close neighboring tabs without replacing retained shells
- `tests/e2e/knowledge/layout-tab-menu.spec.ts` · U01 工作台 12 个标签单行溢出、多行稳定与重开保留
- `tests/e2e/shell.spec.ts` · 文档标签条：打开多篇笔记各有一个标签，点标签切换，关闭标签后切到相邻的一篇
- `tests/e2e/shell.spec.ts` · Agent CLI 跨标签移动分栏与重排标签保留实际终端

**07 SSH 隧道恢复**

- `tests/e2e/ssh/forwarding.spec.ts` · A10 Workbench forwards bytes in all four modes and releases each loopback listener

### 未验证

未运行 Linux Playwright、截图、构建、打包和全量套件。Windows、macOS、真实 SSH 主机和密钥、真实远程 HC machine 及 release 打包未验证（用户自测）。

## 阻碍与接续

无。

## Lead 验收

清单：t245 task07.md → done（派发层面）。E2E 由 Lead 在下一批整合运行。后续：待派。
