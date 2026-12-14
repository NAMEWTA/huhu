# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task12.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task12.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report12.md
- 业务验收报告 — [11 候选](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/11-candidate.md)
- 执行结果 — done

## 成果与运行指针

`wave/remote` 用 `git merge --no-edit main` 快进至 `1d35470f`。修复提交 `010d1aaf61b1173f7e753ced601823558182de62`，验收记录提交 `7e7da3c4e0ca394d0966645ccc321dbfe78e5c33`。

- Lead 的 C6 三例复跑通过，10 MiB 吞吐 p95 31.9 ms，共 35 个窗内样本。该轮保存回执后 80 ms 删除端点描述符，139 ms 确认 Engine 已退出。C3 记录到达 15 秒停机上限，保留了端点描述符。 [C3 日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c3-e2e-rest.log) · [C6 日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c6-e2e-hc.log)
- Engine 探针通过私有 HC 0.1.22 和真实 WebSocket 收满 10 MiB 及尾标，同时保留事件连接并发起历史读取。六轮正常关闭用时 13–23 ms，原终端保持运行。加入一条等待请求取消才结束的 HTTP 读取后，homecli 插件仍在 14 ms 内完成停用，随后 `server.close()` 卡在活动的 `POST /api/v1/call`，约 3 秒后由探针断开连接才完成停机。该机制可以耗尽桌面停机窗口，C3 的旧 trace 不含识别具体请求所需的证据。
- Engine 回环 HTTP listener 复用现有 `closeHttp`，在停止收新请求时主动收回未结束的 HTTP 连接。保留 MCP 与工作台流的既有关闭顺序，重复关闭共用结果。Kernel 回归验证真实 HTTP 读取和事件 WebSocket 均释放，且读取收到取消信号。
- 10 MiB E2E 继续使用 24 秒作夹具外层回收预算，另要求 Engine 退出前删除端点描述符。C3 那类进程退出但描述符残留的结果仍会失败。原负载、采样判断和 p95 ≤ 100 ms 均照既有验收。

Linux、Node 24.22.1，在共享验证锁下逐项运行。 [运行附件](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/11-candidate/)

| 命令或检查 | 结果 |
| --- | --- |
| `pnpm exec vitest run packages/kernel/test/server.test.ts -t '关闭 Engine 时回收待完成的 HTTP 读取和工作台事件连接'` | 修复前在等待关闭完成的 1 秒断言失败，`12-http-shutdown-red.log`。 |
| `pnpm exec vitest run packages/kernel/test/server.test.ts` | 修复后 21 项通过，`12-http-shutdown-green-final.log`。 |
| `pnpm exec vitest run apps/engine/test/endpoint-contract.test.ts` | 4 项通过，`12-endpoint-contract.log`。 |
| `pnpm exec vitest run apps/engine/test/terminal-shutdown.probe.test.ts` | 六轮无长读基线、一次持有读取的旧版复现、修复后三轮持有读取的验证。最终三轮 HTTP 关闭约 1 ms，停机至 Vault 清理 13–29 ms，端点描述符均已移除，原终端存活。日志 `12-flood-probe-clean.log`、`12-flood-probe-held-read.log`、`12-flood-probe-fixed-final.log`。临时探针已从检出移出，源码保存在 `12-terminal-shutdown.probe.test.ts`。 |
| `pnpm --filter @huhu/kernel run typecheck` | 补齐测试能力的授权声明后通过，`12-kernel-types-final.log`。 |
| 三个改动文件的定向 oxlint、oxfmt、`git diff --check` | 通过，`12-oxlint-final.log` 为 0 条诊断。 |

Lead 在含修复的候选上复跑 `tests/e2e/perf.spec.ts`「终端吞吐：10 MiB 输出期间界面输入响应 p95 ≤ 100 ms」，同时核对 `terminal-flood-cleanup.json` 的 `engineDescriptorRemoved`、`desktopClosed`、`coreStopped` 和 `directoryRemoved`。实施者未运行 Playwright、构建、打包或截图取证。Windows/macOS、真实远程 HC、真实 SSH 和密钥及发布打包未验证（用户自测）。

## 阻碍与接续

无实施阻碍。修复后的桌面吞吐与停机待 Lead 复跑。

## Lead 验收

done。010d1aaf 合入后 c9-e2e-flood「终端吞吐 10 MiB」通过（/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c9-e2e-flood.log），Kernel 停机回收修复。保留待最终全量。
