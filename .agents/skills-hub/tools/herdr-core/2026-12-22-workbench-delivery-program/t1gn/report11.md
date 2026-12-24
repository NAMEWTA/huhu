# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task11.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task11.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report11.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\09-mcp-redacted-stderr-policy-and-reauth.md`（Lead 独占维护）
- 执行结果 — done（待独立复审及 Lead 验收）

## 成果与运行指针

- 在 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1` 的 `feat/a09-mcp-stderr-policy-reauth` 上由 `e14f68ad07223437eb5193d09838806d1084cc1b` 追加 `2ca3e02b45a9b2d5e3434ef624379726a544f8ee`，树 `4a83682b50e8138711ccefc69a54d9ddbd4aef3e`。派发时工作区干净，已核对提交父级、文件清单和提交后状态。
- 对照 `t1gs/report01.md` 的 9 项返修。20 个文件限于 `plugins/mcp/**` 和 `tests/e2e/workflows/mcp-aggregation.spec.ts`。未改工作台接入、contracts、锁文件、公共文档或 Change 验收文件。未推送、合并、改写历史或新建工作树。n1 的旧英文标签由 Lead 在 A24 统一处理。
- 入口涉及来源创建、修改、JSON 导入、存储回读、许可预览与确认、检查与诊断复制、目录发现、调用、重连及 OAuth。来源读取不执行命令。授权仍核对主体、当前配置与修订。实际外部副作用限于获准的本机启动和网络请求，撤权后不重放已发请求。

## 逐项处理与证据

- **B1**　`diagnostics.ts` 按完整选项名分词，识别驼峰、连字符、下划线、内联值及独立参数。直接写入、JSON 导入与存储解析共用判定。覆盖 `--accessToken`、`--clientSecret`、`--apiKey` 等输入，拒绝结果、导入预览、列表、导出、许可预览均不带合成原值。传输回归单独喂入仅回显值的 stderr，检查与详情通过真实子进程回显环境引用值，面板复制断言使用实际脱敏器输出。
- **M1**　`runtime.ts` 在冷发现开始前按请求登记权限复核，撤下开放项、撤销执行许可或委派失效均终止该等待，结束时释放监听与计时器。共用目录发现的另一请求可以继续。真实 stdio 夹具挂起 `tools/list` 或 `tools/call`，经实际策略与 `mcp.executionApproval.revoke` 撤权并恢复。已撤权请求在放行夹具前拒绝，发现期发送 0 次，发送后 1 次且不重放。断言 `not-exposed`、`approval-required`、`permission-denied`、监听数和审计结果。普通会话发送后中止的 `RUN_UNKNOWN` 带来源 ID，关联号与审计 requestId 相同。
- **M2**　`index.ts` 将实时 Engine 入口传给 OAuth 发现、元数据、动态注册、授权、兑换及刷新。`network.ts` 在每跳及解析地址后、发送前复核，拒绝 DNS 返回 IPv4 映射 IPv6。初始目标、回环别名与重定向自连都在请求到达前拒绝，其他端口的合法本机来源仍可访问。
- **M3**　普通 `--sort-key=name`、`--primary-key`、字段名和命令名正常保存回读。`store.ts` 逐条隔离坏来源，直接访问其 ID 返回 `INVALID_INPUT`，列表只附隔离数量。更新正常来源时原盘坏行保留供修正，不发布或执行。凭据清理跳过已隔离的来源，归属无法确定时保留孤立项并继续恢复。
- **M4**　`McpSourcesPanel.tsx` 记录预览期间事件，在查询刷新后核对当前来源、修订、配置指纹、已授权指纹与许可状态，变化时丢弃旧预览。组件测试覆盖在途更新、删除、无事件的修订变化、指纹变化与授权变化，保留已打开确认框收到事件后关闭的覆盖。
- **M5**　按 stderr 是否实际读到 EOF 决定末行处理。异常解析、主动关闭或排空超时时按字节截到最后一个完整换行后脱敏，标记截断。测试同时注入秘密前缀与半个 UTF-8 字符，检查不泄漏残行。
- **m1**　改名不重启在线连接，首个断线重试核对指纹与许可后使用最新来源。真实夹具断线后无需新调用即恢复，检查进程启动次数和最新名称。
- **N1**　仅已解析的批处理脚本使用系统 `cmd.exe`，关闭自动运行和延迟变量展开。按本仓已安装的 [cross-spawn 7.0.6 启动解析](https://github.com/moxystudio/node-cross-spawn/blob/v7.0.6/lib/parse.js) 与 [参数转义](https://github.com/moxystudio/node-cross-spawn/blob/v7.0.6/lib/util/escape.js) 做局部适配，不引入新依赖。普通可执行文件直启，保持 `shell: false`、隐藏窗口、脱敏与存活 PID 的 `taskkill.exe /PID … /T /F`。Windows 实测 `.cmd` 绝对路径、`.bat` 相对工作目录、空格与含 & 的独立参数、退出码 31、脱敏和子进程树退出。未模拟操作系统瞬间复用 PID。
- **N2**　除上述回归，补 GET/HEAD 四跳放行和第五跳拒绝、同域逐跳 DNS 更改、实际拨号地址与原 Host、真实本机私网接口请求、映射地址拒绝，以及固定回调端口重复绑定、跨主体查询/取消/完成拒绝、旧状态失效、粘贴有效及无效回调 URL 均无 HTTP 访问、仅一次兑换。三处工作台流程见下。

## 验证记录

- Windows 11 Pro 10.0.26300，Node v24.21.0，pnpm 12.10.1，Vitest 3.2.7。每项启动前复测并在运行中抽查，可用物理内存约 33 GiB，C 盘空闲 43.0 GiB、使用率 81.9%，D 盘空闲 249.3 GiB、使用率 73.2%。NTFS 无 inode 用量。
- `TEMP`、`TMP` 均为 `D:\Document\code\huhu\temp\win-tmp`，`GIT_CEILING_DIRECTORIES=D:\Document\code\huhu\temp`。`$slot` 为 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program`，`PATH` 前置 `$slot\bin`。以下验证均经 `node "$slot\with-verify-slot.mjs" --` 逐项串行。
- 按最终提交内容执行 `"$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run <单个文件>`。下表逐行各运行一次，重复验证不重复计数。

| 测试文件 | 通过 |
| --- | ---: |
| `plugins/mcp/test/stdio.test.ts` | 11 |
| `plugins/mcp/test/mcp-routing.test.ts` | 18 |
| `plugins/mcp/test/mcp-sources.test.ts` | 39 |
| `plugins/mcp/test/tool-directory.test.ts` | 5 |
| `plugins/mcp/test/network.test.ts` | 6 |
| `plugins/mcp/test/mcp-sources-panel.test.ts` | 12 |
| `packages/workbench-app/test/settings-pages.test.ts` | 9 |
| `packages/workbench-app/test/system-motion.test.tsx` | 22 |
| 合计 | 122 |

- 首次新增回归时 `stdio.test.ts` 7 通过、4 失败，分别是仅回显值泄漏，以及 stdout 非法、排空超时、主动关闭三种残行泄漏。按 B1、M5 修正后 11 项全过。最终 8 文件失败 0、跳过 0、仍在执行 0。验证包装器有 Node DEP0190，Vitest 提示 workspace 弃用，组件测试环境有 `<search>` 与 React act 提示。
- `node node_modules/oxfmt/bin/oxfmt --write <本轮文件>` 与 `node node_modules/oxlint/bin/oxlint -c oxlint.json --format json <本轮文件>` 覆盖 20 个文件，105 条规则、0 诊断。`node scripts/check-css-classes.mjs` 通过，1742 个类、55 个登记例外。`node scripts/check-css-duplicates.mjs` 通过，登记与当前均为 27。`git diff --check`、`git diff --cached --check`、`git diff --check HEAD^ HEAD` 通过，提交后工作区干净。
- 按分工未运行 E2E、全量测试、全仓 lint、类型检查、构建、打包、knip、截图或跨平台验证。前端已检索并读取 Modern Web Guidance。本轮临时指南文件已清理，验证结束后未发现本任务残留的 Vitest 或 stdio 夹具进程。工作树留给 Lead 复审和回收。

## 交 Lead 的 E2E

`tests/e2e/workflows/mcp-aggregation.spec.ts` 本轮补充以下断言，建议在独立桌面或 CI 用 1 个 worker 串行执行。其余原有场景清单见 `report10.md`。

- `UX14 工具授权区分可用操作，撤销后同一 MCP 会话拒绝缓存工具名`　先写入真实 SSH 主机授权并回读，停用模块后从不可用主机行撤销，保存并回读空主机集。
- `P3 正式来源页面添加服务、预览发布并访问真实资源和提示`　真实 stdio 返回 181 项工具，核对逻辑总数、渲染窗口、滚动和 Home/End 跨窗口焦点，继续筛选、发布和调用。
- `A09 三页签键盘导航、脱敏诊断复制与配置变更重授`　修改参数后重新核对指纹、确认、回读新修订与授权指纹，重新检查进程结果与脱敏诊断。

## Lead 验收
