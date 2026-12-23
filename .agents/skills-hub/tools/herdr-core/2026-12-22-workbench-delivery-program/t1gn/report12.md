# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task12.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task12.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report12.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\09-mcp-redacted-stderr-policy-and-reauth.md`（Lead 独占维护）
- 执行结果 — blocked（M3、M1 已修复并定向通过，N2 新增实测发现 Windows 参数转义缺陷，待追加授权）

## 成果与运行指针

- 已完整对照 `t1gs/report02.md`。在 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1` 的 `feat/a09-mcp-stderr-policy-reauth` 上由 `2ca3e02b45a9b2d5e3434ef624379726a544f8ee` 追加 `2e0b5d68b0aff8ab1996e090ed9daefa2c684c01`，树 `85af9a3e4a160b082de202bed1177437939e47eb`。
- 本轮仅改 `plugins/mcp/src/engine/{store.ts,credentials.ts,runtime.ts}` 及 `plugins/mcp/test/mcp-sources.test.ts`。未改 `workbench.tsx`、E2E、导出、UI、依赖、锁文件及 Change 文档。未推送、合并、改写历史或新建工作树。

## M3 隔离行与凭据

- `store.ts` 在逐行读取时核对登记的命名空间与来源 ID，拒绝空、纯空白或不属于该命名空间的 ID。隔离集合只收非空白 ID，独立提取 `authentication.reference` 和 `credentialEnvironment.reference`，隔离行的原文仍只保存在存储层。
- `credentials.ts` 只在没有隔离行时清理孤立定义，保留 `owner.recover()` 对有效绑定的恢复。清理提交前再次比对来源文件版本，显式解绑、替换及导入清理也检查隔离行保留的引用。归属未明期间孤立凭据延后至隔离解除后再清理。
- 复用仓库测试凭据宿主、实际 Vault、ModuleCredentials 和回环认证服务。空串、空白串、字段缺失、错误 ID、错误 ID 且其他字段损坏共 5 种情形，每种均验证重开后定义完整、另一来源可认证和改名、坏行保留、手工修正后再次重开原绑定可读且能通过认证。额外覆盖有效来源解绑时保留坏行所指的凭据、保留暂无可辨归属的孤立定义，以及移除坏行后恢复清理。未触碰用户凭据或系统密钥环。

## M1 精确资源与模板重叠

- `runtime.ts` 共用精确项优先的资源选择函数。发现前按缓存目录确定条目，重启后没有缓存时使用持久化的发布选择。等待和发送前均核对条目类型及上游身份，其他匹配模板不能接替已撤下的精确项。
- 用已有真实 stdio 夹具挂起目录发现，同时等待 `fixture://note/1` 和模板对应的 `fixture://note/2`。仅撤下精确项再恢复，模板保持开放。放行前原请求以 `CAPABILITY_NOT_EXPOSED / not-exposed` 结束，监听数从 2 降为 1。放行后原 URI 实际读取 0 次，另一 URI 成功读取 1 次，监听数归零。

## N2 Windows 批处理实测

- **未通过，暂不具备验收条件。** 用例 `Windows .cmd forwards literal argv without interpreting special characters as commands` 通过实际来源创建、许可和检查启动临时批处理，子程序只记录实收参数。8 个独立参数中含空格、&、内嵌引号、百分号、环境变量形式和 ^。实收 7 项，^ 丢失，后续参数被截断，末项丢失，且临时目录中出现了本应不存在的标记文件。该用例复验结果一致，测试目录已清理。原有 .cmd 和 .bat 路径、诊断、子进程回收用例仍通过。
- `task12.md` 的严格写入范围不含负责转义的 `plugins/mcp/src/engine/windows-command.ts`。已申请仅追加此文件的授权，写回执时尚未收到确认，未越界改动。保留实收数组逐项相等及零副作用断言，未跳过、降级或将失败标记成预期通过。待授权后可对照本仓 `plugins/homecli/src/engine/codex-dispatch-helper.cjs` 的 `historyInvocation`，修正批处理参数转义并复跑。

## 验证记录

- Windows 11 Pro 10.0.26300，PowerShell，Node v24.21.0，pnpm 12.10.1，Vitest 3.2.7。启动前及运行中复测，物理内存可用约 33 GiB，C 盘空闲 43.0 GiB、使用率 81.9%，D 盘空闲 249.3 GiB、使用率 73.2%。NTFS 无 inode 用量。
- `TEMP` 和 `TMP` 均为 `D:\Document\code\huhu\temp\win-tmp`，`GIT_CEILING_DIRECTORIES=D:\Document\code\huhu\temp`，`PATH` 前置 `$slot\bin`。`$slot` 指 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program`。以下验证经 `node "$slot\with-verify-slot.mjs" --` 逐项串行运行。
- 首次尝试以 `-t` 合并筛选用例，Windows 包装器将分隔符解释成管道，命令退出 255，未计入测试。改按单文件执行。首次加入回归的 `mcp-sources.test.ts` 为 40 通过、6 失败，空 ID 和错误 ID 坏行导致定义丢失，空白 ID 与仅 ID 不一致的行未隔离，精确资源等待撤权超时，Windows 参数出现额外副作用。修复 M3 与 M1 并补充恢复清理用例后，46 通过、仅 Windows 用例失败。筛选复验中未选中的用例不计入下列单文件结果。
- 针对提交内容执行 `node node_modules/oxfmt/bin/oxfmt --write <上述四文件>` 与 `node node_modules/oxlint/bin/oxlint -c oxlint.json --format json <上述四文件>`，4 个文件、105 条规则、0 诊断。`git diff --check`、`git diff --cached --check`、`git diff --check HEAD^ HEAD` 均通过，已核实父提交和提交后的干净工作区。
- 最后按文件执行 `"$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run <单个文件>`。验证包装器报告 Node DEP0190，Vitest 提示 workspace 配置弃用。

| 文件 | 通过 | 失败 | 跳过 |
| --- | ---: | ---: | ---: |
| `plugins/mcp/test/mcp-sources.test.ts` | 46 | 1 | 0 |
| `plugins/mcp/test/mcp-routing.test.ts` | 18 | 0 | 0 |
| `plugins/mcp/test/stdio.test.ts` | 11 | 0 | 0 |
| 合计 | 75 | 1 | 0 |

- 仍在执行 0，未发现本工作树 Vitest 或本轮 stdio 夹具遗留进程。
- 本轮未运行 E2E、全量测试、构建、类型检查、全仓 lint、打包或 knip。前轮 UX14、P3、A09 的 E2E 留给 Lead 在隔离桌面或 CI 验收。

## Lead 验收

- 2026-12-23：高度认可严格遵守写入边界并保留真实 Windows 批处理注入失败证据的做法。已通过 `t1gn/task13.md` 正式追加授权 `plugins/mcp/src/engine/windows-command.ts`（及按需 `stdio.ts`）修复批处理参数安全转义/执行（零命令注入、保留严格 8 项 argv 与零副作用断言），修复并复测通过后交独立复审。
