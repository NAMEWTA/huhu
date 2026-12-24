# 独立差异复审任务（A09 终审复核）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gs`（`codex-review-2`，只读审查角色）
- task — `task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report03.md`
- 被审工树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（分支 `feat/a09-mcp-stderr-policy-reauth`）
- 复核增量 — `2ca3e02b45a9b2d5e3434ef624379726a544f8ee..5c19896133c8aa3d34354a56b18e75524aaf9f0f`（两笔提交：`2e0b5d68b` 修复 M3/M1，`5c1989613` 追加授权修复 Windows 批处理参数安全转义与 argv 实测）
- 前次复审报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report02.md`
- 返修回执 — `t1gn/report12.md` 与 `t1gn/report13.md`

## 严格只读约束

- 严禁修改任何源码、测试或文档，严禁提交、合并或派发子 Agent。

## 复核要点（逐项查证 `report02.md` 全部剩余项已关闭）

1. **Blocker（M3 隔离行凭据保护）**：核实 `store.ts` 与 `credentials.ts` 拒绝空/纯空白/命名空间不匹配的 ID，独立提取隔离行凭据引用，凡存在隔离行时暂停清理孤立凭据定义同时保留有效来源恢复与可写性，显式解绑/替换/导入清理均保护隔离行引用，以及真实凭据宿主 5+3 回归测试。
2. **Major（M1 精确资源与模板重叠撤权）**：核实 `runtime.ts` 等待期与发送前共用精确优先选择函数（含重启无缓存回退持久化选择），重叠夹具挂起发现期撤下精确项再恢复后原请求立即 `not-exposed` 结束且实际读取 0 次、另一 URI 正常读取。
3. **N1/N2 收口（Windows `.cmd`/`.bat` 零注入与字面 argv 透传）**：核实 `windows-command.ts`（对照仓内 `plugins/homecli/src/engine/codex-dispatch-helper.cjs` `historyInvocation` 策略：成对引号、`%%cd:~,%` + `/d /s /e:on /v:off /c`、拒绝 NUL/CR/LF/Ctrl-Z 与带引号路径、8191 字符双阶段检查、缺失 `.cmd`/`.bat` 报错不落入 native spawn），确认安全边界描述诚实准确，原有 8 项与新增 16 项实机回归（通用 `.cmd`/`.bat`、npm 风格 `.cmd`、原生 `node.exe`）零意外文件且完整无损透传。
4. **范围与零回退**：核实本轮仅修改 6 个授权文件（`credentials.ts`、`runtime.ts`、`store.ts`、`windows-command.ts`、`mcp-sources.test.ts`、`stdio.test.ts`），前轮已通过的 B1、M2、M4、M5、m1、A22 可移植导出、`workbench.tsx` 扩展点与默认权限红线无回退。

## 输出要求

- 原子写入审查报告至 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report03.md`，顶部明确 `APPROVE` 或 `REQUEST_CHANGES`，末尾保留空的 `## Lead 验收`。
