# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t243
- task — task07.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/report07.md
- 业务验收报告 — [09-client-journey.md](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/09-client-journey.md) · [10-candidate.md](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/10-candidate.md)
- 执行结果 — done

## 成果与运行指针

- `acb06e3b6082a592c798a3d13bc5af8d9c6c8c60` 修复 #20 09 的分块下载内容校验和 CLI SIGINT 清理。
- `7d1baf0448eaec173c2b9b615d7914bece32e9fd` 修复 #20 10 的并发隧道探针。
- `c2fb7714544b0c04c04859ce71e3aa4b6f814224` 将第三轮审查验证追加至 09 和 10。
- EOF 页独立重读远端文件并返回 `fileSha256`。Web Engine、浏览器和 CLI 分别以完整摘要核对已接收字节。真实 CLI 与获邀 Web 夹具保持长度与秒级修改时间，在两页之间替换内容后均收到摘要冲突。CLI 核对既有目标和暂存清理。真实 MCP SDK 核对正常多页与零字节文件的 EOF 摘要。
- CLI 第二页读取挂起时发送真实 SIGINT。进程中止 HTTP 请求，关闭文件并同步清除暂存目录，退出码 130，原目标字节保留。
- Linux fake 四跳探针向 Engine SOCKS5 发 CONNECT，D 目标收到 32 字节挑战并返回经核对的 43 字节回执。回执到达时终端压力窗口仍在运行。正式采样使用同一 `forwardTarget` 配置。 [原始试跑](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-perf-final.json)
- 与 t244 核对共享路径。HomeCLI 改名位于 `fa029f80`，本票随后提交性能夹具，同时修正新增测试的 ES2023 类型。

### Linux 验证

定向用例共 6 项通过。Node 24.22.1，逐文件和逐包持 `/home/wta/projects/huhu/temp/dev/verify.lock`。

- `pnpm exec vitest run apps/cli/test/ssh-client-files.test.ts`，2 通过。[review03-cli-final.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-cli-final.log)
- `pnpm exec vitest run plugins/ssh/test/web-journey.engine.test.ts`，1 通过。[review03-web-verified.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-web-verified.log)
- `HUHU_SSH_PERF_TEST_LOG=<采样 JSON 路径> pnpm exec vitest run plugins/ssh/test/candidate-perf.engine.test.ts`，1 通过。[review03-perf-final.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-perf-final.log)
- `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'binds byte transfers to owned SFTP sessions'`，2 通过。[review03-owned-downloads.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-owned-downloads.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[review03-ssh-typecheck.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-ssh-typecheck.log)
- `pnpm --filter @huhu/cli run typecheck`，0 错误。[review03-cli-typecheck.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-cli-typecheck.log)

- 修复前的复现原件。[CLI 版本拼接与 SIGINT 残留](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-cli-regression-before.log) · [Web 缺少独立摘要](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-web-red.log) · [性能报告只有监听端口](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-perf-red.log)

### Lead 在同一候选运行的 Playwright

- `tests/e2e/ssh/client-files.spec.ts`
  - D01 D04 D05 Web 从客户端分块上传和下载，保留同名远端原件
- `tests/e2e/ssh/entry-parity.spec.ts`
  - CLI manages SSH authentication, transfers and versioned route edits
  - HTTP MCP manages SSH authentication, transfers and versioned route edits
- `tests/e2e/ssh/owned.spec.ts`
  - CLI isolates SSH terminals, files, imports and forwarded listeners
  - HTTP MCP isolates SSH terminals, files, imports and forwarded listeners

### 未验证

- 同一候选的 Linux Playwright、系统保存选择器及正式性能基线与候选对照，待 Lead 验收。
- 真实 SSH 主机和密钥、真实 OpenSSH 四节点网络、真实远程机器、异机文件系统、Windows/macOS、发布包为未验证（用户自测）。

## 阻碍与接续

无。

## Lead 验收

清单：t243 task07.md → done（派发层面）。Lead 在下一批整合复跑。
