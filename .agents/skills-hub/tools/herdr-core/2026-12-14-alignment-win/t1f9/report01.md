# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1f9（Windows 本机默认 Core，HC_TERMINAL_ID 与 hc get、topic.md、manifest.tsv 一致）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1f9\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1f9\report01.md
- 业务验收报告 — 本单未指定独立业务票，无新增或改写。历史验收由 Lead 对照主树 `.agents/skills-hub/dev/changes/2026-12-13-seven-integrated-verification/evidences/03-acceptance.md` 记录。
- 执行结果 — done（仅交回实施，待 Lead 验收）

## 成果与运行指针

- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-legacy，分支 `alignment/legacy`。
- 基准 — `09b73372d61d17550f7e2d7858d428e861aad9e1`。本地提交 — `de847c2ad90df809974ddda13df82ce99b9b621a`。
- 唯一改动 — `plugins/automations/test/registry-plan-store.test.ts`。提交后工作区干净。仅涉及 Node 引擎测试，无客户端改动、附件、合并或推送。
- 只读追溯 — D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-program-system-alignment\integration\windows-1214\freeze-09b73372d\08-unit\ 下 `progress.json` 1802–1807、3068–3084 与 `continue-disk-04/run.log` 42–53、156–201。基准 11 项中 3 败、0 跳。下列为原始观察和对应修改，未产生新运行结果。

1. 原 scoped ensures 用例耗时 5090 ms，触发 5000 ms 超时。日志没有分段耗时。将并发确保、跨来源拒绝及禁用后的可见性与升级、恢复默认值、历史和退役隔离拆成两例。beforeEach 为每例建立独立的真实 Vault 和计划，升级仍经插件禁用及重启。未改性能阈值、超时或重试。
2. 原第 396 行的状态目录仍是 .huhu。`packages/vault/src/vault.ts` 用 W_OK 决定是否启用临时目录，[Windows libuv 的目录探测](https://github.com/nodejs/node/blob/v24.x/deps/uv/src/win/fs.c#L2364-L2372) 对目录直接放行。复用同批日志第 92 行已有通过记录的 `plugins/automations/test/plan-journal-recovery.test.ts` 做法，只在 Windows 打开只读 Vault 期间对该元数据目录的 W_OK 模拟 EACCES，随后复原。仍用真实只读主库，核对状态目录分离、计划及历史、拒写、无执行、目录项与文件逐字节不变。
3. 原第 433 行子进程 signal 为 null。[Windows libuv 杀进程实现](https://github.com/nodejs/node/blob/v24.x/deps/uv/src/win/process.c#L1212-L1223) 在子进程自杀时以 1 终止进程。保留真实未提交 UPDATE 和 SIGKILL，要求同步输出事务标记且未触发正常 exit 回调，Windows 核对 signal 为 null、status 为 1，POSIX 仍核对 SIGKILL。保留缺库为空且不建库、hot-journal 诊断、主库和 journal 字节及目录不变。可写恢复还核对原 revision、search_text 回滚和 journal 消失。
4. 独立用例覆盖 WAL、损坏和不可读，避免前项失败遮蔽后续诊断。[Node chmod](https://nodejs.org/docs/latest-v24.x/api/fs.html#fschmodpath-mode-callback) 在 Windows 不能撤读。用 [icacls](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/icacls) 只对本例临时库拒绝读取数据 (RD)，finally 撤销。POSIX 仍按原方式 chmod。先确认实际读取被拒，再要求产品返回 unreadable。保留 wal-format、corrupt、目录和内容断言。大文件用 Buffer.equals 做完整字节比较。

## 阻碍与接续

无实施阻碍。Windows 临时卷需支持 ACL 且能运行 icacls.exe，目录 W_OK 的拒绝为局部模拟。原日志仅证明旧版的三处失败，未证实新用例耗时或 ACL、异常退出与恢复结果。

**未运行项** — 按派发单由 Lead 独占验证，未运行任何测试、权限或信号探针、类型检查、lint、E2E、安装、构建或打包。无新增 Playwright 用例。

**待 Lead 验证** — 在含上述提交的候选根目录，满足资源门槛后串行运行整个文件。预计 13 例，无新增跳过。核对两项拆分场景、真实 ACL 拒读与恢复、热日志副作用和只读原库完整性。

```powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run plugins/automations/test/registry-plan-store.test.ts
```

## Lead 验收


Lead 已核实交回范围、提交 de847c2ad90df809974ddda13df82ce99b9b621a 和差异检查。定向验证与集中验收由 Lead 在整合时执行，见整体编排 Windows 第三十二轮起的记录及组合 04。
