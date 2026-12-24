# 独立差异复审任务（A09 第 2 轮）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gs`（`codex-review-2`，只读审查角色）
- task — `task02.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report02.md`
- 被审工树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（分支 `feat/a09-mcp-stderr-policy-reauth`）
- 重点复审增量 — `e14f68ad07223437eb5193d09838806d1084cc1b..2ca3e02b45a9b2d5e3434ef624379726a544f8ee`（并核对全量 `045345f799c83da3c02671b7eaccbef58eac4e27..2ca3e02b45a9b2d5e3434ef624379726a544f8ee` 零回退）
- 前轮审查报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report01.md`
- 返修回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report11.md`

## 严格只读约束

- 严禁修改任何源码、测试或文档，严禁提交、合并或派发子 Agent。

## 复核清单（逐项查实 B1、M1–M5、m1、N1、N2 已彻底关闭且无新缺陷）

1. **B1 + M3**：核实 `diagnostics.ts` 完整选项名分词与秘密收集，确认 `--accessToken=…`、`--clientSecret=…`、`--apiKey=…` 等在创建/修改/导入/存储回读被拒绝且单独回显值被脱敏；同时确认 `--sort-key=name`、`--primary-key` 等合法选项不再误杀；确认 `store.ts` 逐条隔离坏来源（不连带破坏无关来源，写正常来源时保留坏行供修复，凭据清理不误删隔离来源或孤立项）。
2. **M1**：核实 `runtime.ts` / `routing.ts` 在冷发现（`ensureCatalogs`）等待前即登记单请求撤权/委派中断取消；撤下开放项/撤销执行许可后（含恢复开放）原请求立即拒绝、发送 0 次、共用发现的其他请求不受影响、监听和计时器释放；普通会话发送后中止关联号与审计一致。
3. **M2**：核实 `index.ts` → `oauth.ts` / `oauth-network.ts` / `credentials.ts` / `network.ts` 全链贯穿实时 Engine MCP 入口检查，拦截初始目标、回环别名和重定向自连，拦截 DNS 返回 IPv4 映射 IPv6，保留其他端口合法本机来源。
4. **M4**：核实 `McpSourcesPanel.tsx` 预览在途收到变更/删除事件或刷新后修订/指纹/已授权指纹/许可状态变化时直接丢弃过期预览，不弹旧确认框。
5. **M5**：核实 `stdio.ts` + `diagnostics.ts` 区分正常 EOF 与异常/关闭/排空超时提前结束，非 EOF 时仅发布完整换行并标记截断，不泄秘密前缀或半个 UTF-8 字符。
6. **m1**：核实在线改名后首个自动重连在指纹与许可校验通过后使用最新来源对象（新修订）重建连接。
7. **N1**：核实 `windows-command.ts` + `stdio.ts` 仅对解析出的批处理脚本使用系统 `cmd.exe`（关闭 AutoRun 与延迟变量展开，参数安全转义防命令注入），普通可执行文件直启 `shell: false`，保留隐藏窗口与 `taskkill.exe /PID … /T /F` 回收，注意核查相对 `cwd` 与特殊字符（如 `&`、空格、引号、`%`、`^`）是否存在注入或路径拼接错误。
8. **N2**：核实新增单测与 `mcp-aggregation.spec.ts` 增量断言质量，确认关键失败路径全部真实覆盖。
9. **范围与零回退**：确认仅 20 个文件在 `plugins/mcp/**` 与 `tests/e2e/workflows/mcp-aggregation.spec.ts` 变更，前轮已通过的 A22 可移植导出、`workbench.tsx` 扩展点与默认权限红线均无回退。

## 输出要求

- 原子写入审查报告至 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report02.md`，顶部明确 `APPROVE` 或 `REQUEST_CHANGES`，末尾保留空的 `## Lead 验收`。
