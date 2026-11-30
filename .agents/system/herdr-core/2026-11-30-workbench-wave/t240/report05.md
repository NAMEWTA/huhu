# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t240
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t240/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t240/report05.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M05-evidence-ingestion.md
- 执行结果 — done

## 成果与运行指针

- `67626a1ff4d3f5461de375297ad0de05a61a6def` 在 `wave/knowledge` 实现 M5 来源登记、用途授权、摄入、历史查询、断点与审核准入。两份原生合同源码及包入口的导出逐字复用 `7c549d92`，已核对 blob。Task 回执携带真实 dispatch 与冻结输入修订。Vault 文件重新授权时校验当前内容。M9a 已收到共享入口交接。
- `39084ad759aeb69086546c29c328a90c25b0dc64` 记录验收映射、预算与验证范围。MD/TXT 按单片摄入，超过 32 KB 报覆盖缺口。未配置解析器的二进制附件提供稳定身份与原件覆盖状态。
- 持 `/home/wta/projects/huhu/temp/dev/verify.lock` 逐文件运行 `volta run --node 24.22.1 pnpm exec vitest run <文件>`。M5 的 `plugins/notes/test/knowledge-ingestion.test.ts` 8 项通过，含同 session ID 双机、三种超限合成历史、重启与轮转、原句脱敏、根去重、真实 Engine 中的候选审核及在途撤权。另有授权回归 2 项、知识作业回归 2 项、M4 原有统一读取及 MCP 预算 2 项通过。共享检出后来新增的 Markdown 区段预算用例曾失败，已交 t242 调整夹具并安排复跑。原始日志在 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M05-evidence-ingestion/`。
- 持同一验证锁运行 `volta run --node 24.22.1 pnpm --filter <包名> run typecheck`，`@huhu/contracts`、`@huhu/kernel`、`@huhu/plugin-notes`、`@huhu/plugin-tasks` 均为 0 错误。
- Lead 的 Linux E2E — `tests/e2e/knowledge/evidence-ingestion.spec.ts`「M05 桌面按原句读取已脱敏证据并在撤回用途后拒绝旧引用」。
- Windows/macOS、真实 SSH 主机和密钥、真实远程 HC machine、release 打包未验证（用户自测）。两台真实 HC machine 的原生供方联调及 `homecli` 切换分别在 #19 05、#19 10 整合后核对。完整 Wiki 回流在 M9 整合时验证，跨入口验收归 M11。

## 阻碍与接续

无。

## Lead 验收

清单：t240 task05.md → done（派发层面）。E2E 由 Lead 运行。后续：task06.md（M7b）。
