# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t246
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t246/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t246/report01.md
- 业务验收报告 — [10-candidate.md](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/10-candidate.md)
- 执行结果 — done

## 成果与运行指针

`wave/remote` 从 `6c19d729` 快进到 `0babd8fe` 后复现七个失败。本轮提交只包含本任务路径，分支已包含 t244 的 `f4e87e54`、`0a7590e8`、`659c84c8`。

- `92bfc0245eb8ee88c74675711c238b559dc43a6c` 将已校验的 Mail 和 SSH 便携定义路径同时用于包的外部选择与知识库分享筛选，恢复 CLI 和 HTTP MCP 导出与恢复。原夹具核对 ZIP 摘要、设备秘密、未列入的模块文件、Safe 与受管附件。
- `155a81f7c77aaafd89c50b9c68cf57710572b3b8` 逐名核对 SSH 的 128 个可选能力，验证 Web 拒绝 Engine 本机身份文件，更新转发管理授权与夹具清理顺序，并精确断言 Versioning 的四个默认排除目录。
- `537d67d74fa942eb10f17c92a3a6e4ea4f293e1b` 修正补派的五处 SSH 静态问题，包括三处无用导入和两处多余展开。
- `6e2ceb1b5735a0771daa6ede0c74e84a63fa144e` 更新候选票的实施记录及日志指针。

### Linux 单文件复现和复跑

下列路径接在 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run` 后逐次执行。七个原失败均通过。转发夹具清除规则后，定位到创建规则所需的管理授权。 [Lead 全量原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/final-vitest.log) · [清理诊断日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-probe-ssh-resources.log)

| 路径与筛选 | 修复前 | 修复后 |
| --- | --- | --- |
| `plugins/ssh/test/domain-exposure.engine.test.ts` | [2 失败，1 通过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-before-ssh-exposure.log) | [3 通过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-exposure.log) |
| `plugins/ssh/test/host-auth.engine.test.ts` | [1 失败，10 通过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-before-ssh-auth.log) | [11 通过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-auth.log) |
| `plugins/ssh/test/public-resources.engine.test.ts -t 'scopes forwarding reads and dormant configuration edits to current authorized routes'` | [2 失败，63 项按名称跳过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-before-ssh-resources.log) | [2 通过，63 项按名称跳过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-resources.log) |
| `plugins/mail/test/tool-exposure.test.ts` | [2 失败，3 通过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-before-mail.log) | [5 通过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-mail.log) |
| `plugins/versioning/test/remote-auth.engine.test.ts` | [1 失败，5 通过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-before-versioning.log) | [6 通过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-versioning.log) |

- `pnpm exec vitest run plugins/ssh/test/web-journey.engine.test.ts`，[1 通过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-web.log)。
- `pnpm exec vitest run plugins/ssh/test/forwarding.engine.test.ts -t 'Automations manages a tunnel plan and recovers only an interrupted listener'`，[1 通过，7 项按名称跳过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-forwarding.log)。
- `pnpm exec vitest run plugins/ssh/test/terminal-runtime.test.ts`，[5 通过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-terminal.log)。
- `pnpm exec vitest run plugins/notes/test/knowledge-vault-purpose.engine.test.ts`，[2 通过](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-notes-export.log)。
- `pnpm --filter @huhu/engine run typecheck`，[0 错误](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-engine-types.log)。
- `pnpm --filter @huhu/plugin-notes run typecheck`，[0 错误](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-notes-types.log)。
- `pnpm --filter @huhu/plugin-ssh run typecheck`，[0 错误](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-ssh-types.log)。
- `pnpm --filter @huhu/plugin-versioning run typecheck`，[0 错误](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-versioning-types.log)。
- `pnpm exec oxlint -c oxlint.json` 检查本轮 11 个 TypeScript 改动文件，退出码 0。 `git diff --check` 通过。[定向 Oxlint 日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/t246-after-oxlint.log)

定向 Oxlint 的文件参数如下，命令使用同一验证锁和 Node 版本。

```sh
pnpm exec oxlint -c oxlint.json \
  apps/engine/src/boot.ts \
  plugins/notes/src/engine/knowledge/package.ts \
  plugins/ssh/test/domain-exposure.engine.test.ts \
  plugins/ssh/test/host-auth.engine.test.ts \
  plugins/ssh/test/public-resources.engine.test.ts \
  plugins/versioning/test/remote-auth.engine.test.ts \
  plugins/ssh/src/engine/host-configurations.ts \
  plugins/ssh/src/engine/public-jobs.ts \
  plugins/ssh/src/ui/SshSettingsPage.tsx \
  plugins/ssh/test/forwarding.engine.test.ts \
  plugins/ssh/test/terminal-runtime.test.ts
```

### Lead 集成验收

- `tests/e2e/ssh/lifecycle.spec.ts` · H12.1 新格式备份恢复主机和跳板路由，重配设备凭据后可连接
- `tests/e2e/ssh/invited-journey.spec.ts` · B02 F06 F08 获邀 Web 从空配置连接四跳，核对冲突和客户端文件边界

全量 Vitest、全仓 lint（含 Stylelint 和 CSS 检查）、Knip 与 Playwright 由 Lead 在最终候选执行。Windows、macOS、真实 SSH 主机与密钥、真实远程机器、release 打包为未验证（用户自测）。本任务启动的验证进程均已退出。

## 阻碍与接续

无。

## Lead 验收

done。最终候选 main@90936598：全量 Vitest 270 文件/2778 例通过、test:vendor 526 文件/9146 例通过、typecheck 全部通过（/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/final-*.log）。SSH 未定义类引用转 task02。
