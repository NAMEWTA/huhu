# 派发任务（A09 第 1 轮返修）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task11.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report11.md`
- 业务票据 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\09-mcp-redacted-stderr-policy-and-reauth.md`（只读）
- 审查报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report01.md`（请逐条完整阅读）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（分支 `feat/a09-mcp-stderr-policy-reauth`，当前 HEAD `e14f68ad07223437eb5193d09838806d1084cc1b`）

## 目标

逐项修复独立审查报告 `t1gs/report01.md` 中的全部问题：**B1、M1、M2、M3、M4、M5、m1、N1、N2**（n1 文档标签由 Lead 在 A24 统筹，本票不改 `README.md` / `docs/mcp.md`），保持原有全部已通过核对项零回退、写入边界严格不变。

## 逐项修复要求

1. **B1 + M3（明文凭据参数统一解析 + 消除误杀）**：
   - 在 `plugins/mcp/src/engine/diagnostics.ts` 中实现完整选项名解析（拆词处理驼峰如 `--accessToken=…`、`--clientSecret=…`、`--apiKey=…`、连字符、下划线与独立后置参数值），既能准确检出明文凭据参数并将其等号右侧或独立值纳入脱敏秘密集合（防止子进程单独回显参数值时泄漏进诊断/详情/复制），又**不误杀** `--sort-key=name`、`--primary-key` 等普通非凭据选项。
   - 核对直接配置、JSON 导入、存储读取与来源列表回读的容错：单条坏来源或普通合法参数不得误伤无关来源，且合法普通字段与命令名可正常保存与回读；明文凭据在创建、修改、导入与磁盘回读均明确拒绝；若任何路径仅回显参数值，检查、详情与复制均无原值。
2. **M1（目录发现等待期立即响应撤权）**：
   - 在 `plugins/mcp/src/engine/runtime.ts` / `routing.ts`：从冷连接调用进入 `ensureCatalogs` 等待起，就按本次请求登记撤权/任务失效取消跟踪并在结束时注销，不影响共用发现的其他请求；若等待期间被撤权（即使后续又恢复开放），原请求立即拒绝，发送次数为 0；同时核对普通会话发送后中止（`routing.ts:166`）关联号一致性。
3. **M2（OAuth 接入当前 Engine MCP 入口自连保护）**：
   - 将当前 Engine MCP 入口提供函数贯穿到 `plugins/mcp/src/engine/oauth-network.ts`、`oauth.ts`、`credentials.ts`、`index.ts` 与 `network.ts`，确保 OAuth 发现、动态注册、令牌兑换与刷新在初始目标与逐跳重定向前均检查并拦截回连当前 Engine MCP 入口，同时保留其他端口上的本机回环来源。
4. **M4（许可预览竞态防过期弹窗）**：
   - 在 `plugins/mcp/src/ui/McpSourcesPanel.tsx`：记录预览请求期间的任何来源/授权变更事件或最新视图版本；预览返回打开确认框前，比对最新来源存在性、修订、配置指纹与许可状态，若在预览期间发生变更或删除则直接丢弃过期预览、不弹旧框。
5. **M5（stdio 异常/提前收尾防半行或半字符泄漏）**：
   - 在 `plugins/mcp/src/engine/stdio.ts` 与 `diagnostics.ts`：区分 stderr 正常读到 EOF 与因 stdout 解析失败/关闭/排空超时而被迫提前结束；被迫提前结束时仅发布完整且已脱敏的行（丢弃末尾残行，避免跨块前半段秘密或半个 UTF-8 字符输出）并标记 `truncated: true`。
6. **m1（在线改名后自动重连使用最新来源）**：
   - `plugins/mcp/src/engine/runtime.ts`：自动重试回调在核验指纹一致后使用当前最新来源对象（新修订）重建连接，避免因持有改名前的旧修订触发 `approved` 失败。
7. **N1（恢复 Windows `.cmd` / `.bat` 脚本启动器支持）**：
   - 复用仓库已安装的 `cross-spawn` 或等价安全 Windows 启动解析，在 `GroupStdioTransport`（`stdio.ts` / `transport.ts`）内保留 Windows 下 `.cmd`/`.bat` 与含空格路径/独立参数的启动能力，同时**绝不对所有普通可执行文件盲目开启 `shell: true`**，保留隐藏窗口、脱敏 stderr 诊断与整树 `taskkill.exe /PID … /T /F` 回收。
8. **N2（补齐缺失的关键失败路径单测与 E2E 断言）**：
   - `network.test.ts`：补齐第 4/5 跳边界、HEAD 重定向、同域名逐跳改变 DNS 解析、实际拨号地址与已验地址一致、私网实际放行请求、DNS 应答返回 IPv4-mapped IPv6 拒绝，以及 OAuth 目标/跳转指向当前 Engine MCP 入口拒绝。
   - `mcp-routing.test.ts` / `mcp-sources.test.ts`：补齐真实 `runtime` 挂起发现期经真实 `mcp.executionApproval.revoke` 撤权（含恢复开放后原请求仍拒绝且发送 0 次）、精确错误原因与监听释放/审计断言、`--accessToken` / `--clientSecret` 与 `--sort-key` / `--primary-key` 全面正反例、单独回显值脱敏、stdio 分块中途出错/排空超时、在线改名后掉线重连、Windows `.cmd` 脚本（含空格路径与参数）启动+诊断+整树退出、OAuth `callbackPort` / 跨主体拒绝 / 固定端口重复绑定 / 粘贴 URL 零访问测试。
   - `mcp-sources-panel.test.ts`：补齐预览请求在途收到来源变更/删除事件后不弹旧框的回归。
   - `tests/e2e/workflows/mcp-aggregation.spec.ts`：A09 E2E 补完配置变更重授后的重新确认与回读，补 SSH 停用状态下撤销保存回读及真实大目录滚动与键盘跨虚拟窗口断言（E2E 只写不跑）。

## 写入范围与验证要求

- 严格限定在原 A09 写入范围（`plugins/mcp/**`、`tests/e2e/workflows/mcp-aggregation.spec.ts` 等受影响测试文件；本轮不改动 `workbench.tsx` 除非确有必要且须说明）。
- 在互斥锁内（前置 `TEMP`/`TMP=D:\Document\code\huhu\temp\win-tmp`、`GIT_CEILING_DIRECTORIES=D:\Document\code\huhu\temp`、`PATH` 前置 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin`）逐文件串行运行全部受影响单测、定向 `oxfmt --write`、`oxlint -c oxlint.json`、`check-css-classes.mjs`、`check-css-duplicates.mjs`。
- 严禁运行 E2E、全量测试、构建、typecheck、knip。
- 在 `wt-slot-1` 提交新 commit（不 amend/rebase），确保工作区干净、`git diff --check` 通过。
- 原子写入回执到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report11.md`，末尾保留空的 `## Lead 验收`。
