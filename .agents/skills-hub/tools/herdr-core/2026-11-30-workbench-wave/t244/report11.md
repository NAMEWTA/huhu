# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task11.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task11.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report11.md
- 业务验收报告 — [11 候选](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/11-candidate.md)
- 执行结果 — done

## 成果与运行指针

`wave/remote` 用 `git merge --no-edit main` 快进到 `cc6b4b6f`。E2E 及测试 helper 提交 `968b976409cd8988e4ceababafb36d4dc4319c03`，验收记录提交 `59f74dc51ff0a408a24ec2885d11476c62bf10c8`。与 t247 先后提交，核对两份共享 spec 各自的 hunks。

在第 2 版候选逐例核对首个失败、现行入口及规格 §2、§4。下表每例的判定均针对现有首错。 [根目录批次日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-root-1.log) · [工作流批次日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-workflows-1.log) · [结果与 trace](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/results/)

| Lead 待复跑的 spec 与用例名 | 判定 | 改动 |
| --- | --- | --- |
| `tests/e2e/perf.spec.ts`「终端吞吐：10 MiB 输出期间界面输入响应 p95 ≤ 100 ms」 | spec 过期 | 用现行 Core 状态能力确认 `connected`，从 Agents 打开历史再使用真实搜索框。10 MiB 负载、窗内按键样本、尾标和 100 ms 阈值保留。 |
| `tests/e2e/shell.spec.ts`「ACC-AG-08：有运行中的会话，退出 HUHU 再打开同一 Vault，会话仍在运行并可重新连接」 | spec 过期 | 改查 Core 状态，退出并重开后用回显核对退出前留下的 shell 变量。 |
| `tests/e2e/shell.spec.ts`「ACC-AG-04 homecli：在 Space 里启动 shell，经 xterm 输入并看到输出；关闭视图后进程仍在，可重新打开」 | spec 过期 | 改查 Core 状态，切回时验证原 shell 的变量与输入回显。 |
| `tests/e2e/shell.spec.ts`「Agent 文件面板按两个 Space 开文件，并从授权仓库建立和打开 worktree」 | spec 过期 | 使用 `Files` 辅助栏，分别核对目录、同名文件和预览内容。保留 Escape 和焦点归还，按真实 worktree 路径定位打开动作。 |
| `tests/e2e/shell.spec.ts`「homecli：shell 里 exit 之后，会话标记为已结束（带退出码），不再提供终端；其他会话不受影响」 | spec 过期 | 改查 Core 状态，核对退出码 7 及退出分栏无可用终端，再打开仍运行的分栏。 |
| `tests/e2e/shell.spec.ts`「homecli 变更审查（ACC-AG-10）：显示工作树差异，在行上加意见，发送后会话终端收到文本并标记已发送；非 Git 目录给出说明」 | spec 过期 | 改查 Core 状态，继续核对非 Git 提示、行差异、发送确认与实际终端回显。 |
| `tests/e2e/workflows/acceptance.spec.ts`「ACC-AG-05 切换 Space：右侧历史只显示当前 Space 目录的会话，搜索框被清空」 | spec 过期 | 从 Agents 打开历史，在同一历史区域核对当前 Space、唯一条目及切换后清空搜索。 |
| `tests/e2e/workflows/acceptance.spec.ts`「homecli 历史固定：固定后置顶、重新进入后仍在；取消固定恢复时间顺序（落盘 homecli/pins.json）」 | spec 过期 | 初次进入和两次重新加载后打开历史，继续核对固定与取消排序、落盘和原句。 |
| `tests/e2e/workflows/acceptance.spec.ts`「homecli：Space 可以编辑（改名）与删除（只删配置，不动目录文件）」 | spec 过期 | 使用目标 Space 的行内操作，只在折叠时展开。删除后核对原文件内容。 |

Linux、Node 24.22.1 使用共享验证锁逐项执行。 [运行附件](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/11-candidate/)

| 命令或检查 | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/homecli/test/workspace-lifecycle.test.ts` | 3 项通过，`11-workspace-lifecycle.log`。 |
| `pnpm exec vitest run plugins/homecli/test/history.test.ts` | 17 项通过，`11-history.log`。 |
| `pnpm exec vitest run plugins/homecli/test/review.test.ts` | 11 项通过，`11-review.log`。 |
| `HUHU_AGENT_LAUNCH_TEST_BIN=/home/wta/.local/bin/hc pnpm exec vitest run apps/engine/test/agent-workspace.test.ts` | 7 项通过，含本机隔离 Core 的三例，`11-engine-workspaces-real.log`。 |
| 三份 spec 及测试 helper 的定向 `pnpm exec oxlint -c oxlint.json --format json`、`pnpm exec oxfmt --check`、TS `transpileModule` 语法检查及 `git diff --check` | 通过，`11-oxlint.log`（0 条诊断）、`11-oxfmt-final.log`、`11-spec-syntax.log`。 |

变更限于 E2E spec 和测试 helper，包级类型检查无受影响的包。Playwright、性能结果、构建、打包和截图取证由 Lead 验收。Windows/macOS、真实远程 HC、真实 SSH 和密钥及发布打包未验证（用户自测）。

## 阻碍与接续

无。九例 E2E 及 10 MiB 性能结果待 Lead 复跑。

## 第三轮复跑补充（main@70102ff1）

`wave/remote` 已快进到 `70102ff1`。三例修复提交 `c3b829d43ecdfce060088a4e1c290408486eed56`，追加验收记录提交 `ad47a64f0e8e7e8df146e656078019e32c7e164f`。SSH worker 的改动先行提交并释放索引，已逐 hunk 核对共享 spec。 [第三轮日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c3-e2e-rest.log) · [trace 与错误上下文](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/results/c3-e2e-rest/)

| Lead 待复跑的 spec 与用例名 | 判定与修复 |
| --- | --- |
| `tests/e2e/perf.spec.ts`「终端吞吐：10 MiB 输出期间界面输入响应 p95 ≤ 100 ms」 | 夹具关停时限短于桌面停机流程。原轮尾标可见，38 个窗内样本 p95 32.8 ms、最大 35.0 ms，测量达标。Electron 的保存回执约 1.7 秒返回，再经过 15 秒 Engine 停机窗口，`app.close()` 共约 16.8 秒。夹具原本在 12 秒报错。现在关闭预算为 24 秒，另核对 Electron 和本轮 Engine 两个 PID 已退出，独立确认 Core 和 holder 退出后才删临时目录。附件记录 Engine 描述符是否正常移除。现有日志尚未定位本轮 Engine 用尽停机窗口的内部步骤。 |
| `tests/e2e/shell.spec.ts`「homecli 历史：Claude 与 Codex 在原目录创建独立分支，恢复原会话并定位分栏」 | 用例竞态。trace 中目标分栏的 `data-active` 提前满足，测试在异步“定位”收起历史前查到面板还可见，导致跳过重新打开。显式等待定位动作收起搜索框，再核对原分栏并打开历史。 |
| `tests/e2e/workflows/acceptance.spec.ts`「ACC-AG-05 切换 Space：右侧历史只显示当前 Space 目录的会话，搜索框被清空」 | 定位器不匹配。快照已有空间乙、其历史目录和搜索框，空间名与路径在同一段。用例改为核对选中 Space 及历史区域中的规范化目录，并继续断言目录隔离和切换后清空搜索。 |

Linux、Node 24.22.1 持共享验证锁逐项执行。 [运行附件](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/11-candidate/)

| 命令或检查 | 结果 |
| --- | --- |
| `pnpm exec vitest run apps/desktop/test/engine-supervisor.test.ts` | 7 项通过，`11-c3-supervisor.log`。 |
| `pnpm exec vitest run plugins/homecli/test/history.test.ts` | 17 项通过，`11-c3-history.log`。 |
| 三份 spec 定向 `oxlint`、`oxfmt --check` 与 `git diff --check` | 通过，`11-c3-oxlint.log`（0 条诊断）和 `11-c3-oxfmt.log`。 |
| Electron 关闭逻辑的合成探针 | 检查观察到的耗时落入预算、两个 PID 均受退出检查、存活的 Engine 会令清理失败、无效描述符仍触发 Electron 关闭。通过，`11-c3-cleanup-probe.log`。 |

本轮为 E2E 用例及夹具改动，无受影响包需要类型检查。三例待 Lead 复跑。Windows/macOS、真实远程 HC、真实 SSH 和密钥及发布打包未验证（用户自测）。

## Lead 验收

done（E2E）。c6-e2e-hc 三例通过（10 MiB 吞吐、homecli 历史、ACC-AG-05），前 6 例在 c3-e2e-rest 通过。遗留：Engine 用尽 15 秒停机窗口的原因未定位，另派 task12。
