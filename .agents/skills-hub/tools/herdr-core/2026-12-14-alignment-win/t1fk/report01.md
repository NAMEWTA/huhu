# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1fk
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fk\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fk\report01.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-13-program-system-alignment/evidences/01-knowledge.md 及 2026-12-12-markdown-wiki-memory/evidences/05-governance.md，由 Lead 更新。
- 执行结果 — done（实现及回归用例已提交，运行验收待 Lead）

## 成果与运行指针

Windows 本机默认 Core。HC_TERMINAL_ID 与 hc get 均为 t1fk，已核对 topic.md、manifest.tsv 的 t1fk / task01.md / active。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/e2e-recheck。基准 2a2c62f3e52fe2b79ed6c0a8a159874280c5deda，提交 0366159b6d0deede89ee5a9b2503ffe145e97ec6。按路径提交以下两处，提交后 git -c core.symlinks=false status -sb 未列改动。观察随回执交回，无附件。

对照 ../t1fj/report01.md 高影响项、主树 Wiki S8 C/E 和 05 治理票。源码确认该组合可达。packages/kernel/src/server/web-sessions.ts 用 Web Key ID 作为主体。dispatcher.ts 的 authorize 允许 Web 工作台调用非桌面专属的保存和下载能力。apps/engine/src/boot.ts 的 knowledge.scopes 校验要求范围已在授权中登记，knowledge-access.ts 再逐主体、范围和用途判定。即使两个来源均允许导出，主体也可只获 A 的 export，B 仅获 recall。旧顺序先经 Engine 快照调用 plugins/notes/src/engine/knowledge/package.ts 登记 B 的哈希，再由 Kernel 排除 B，写前核对必然缺项。

- packages/kernel/src/capabilities/package.ts — 外部导出先核对受保护路径及例外、当前主体的 export 权限，再交给快照筛选并登记哈希。保留来源与依赖检查、写前快照序号和哈希核对、当前授权复核、下载领取与分块复核。桌面备份逻辑未改。
- apps/engine/test/knowledge-package.test.ts — 新增真实 boot、临时 Vault、回环 Web 会话和两份已接纳 Markdown 来源。核对保存与下载的 ZIP 正文、标题、清单和回执计数，补齐 B 授权后只新增 B。正常流程直接走 Engine。变化场景仅在真实 ZIP 写入器入口或筛选回调处定点插入撤权、改写正文，再沿原实现执行。断言写前 VERSION_CONFLICT、旧下载返回 403，保存目录无失败包和半成品。

## 阻碍与接续

无实施阻碍。上述为源码结论与测试预期，尚无本提交的运行结果。未改 E2E、业务报告或派遣清单。跨客户端全链路及 Wiki S8 整体验收仍由 Lead 负责。

**未运行项**　依 task01，Lead 独占验证额度。未运行任何单测、E2E、类型检查、lint、构建、打包或其他验证，未安装依赖。未读取真实用户数据或凭据。

**待 Lead 验证**　按主树资源门槛在整合候选上串行执行，使用隔离数据。PowerShell 环境沿用本次派遣。

```powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run apps/engine/test/knowledge-package.test.ts
pnpm exec vitest run packages/kernel/test/knowledge-access.test.ts
pnpm exec vitest run packages/kernel/test/browser-package.test.ts
pnpm exec vitest run packages/kernel/test/knowledge-supplement.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-authorization.engine.test.ts
pnpm e2e tests/e2e/workflows/web-file-transfer.spec.ts -g '无保存器大文件与数据包'
pnpm e2e tests/e2e/knowledge/knowledge-combined.spec.ts -g 'M11 组合 3 系统回收站还原后墓碑继续约束查询、Wiki 与导出'
```

## Lead 验收

Lead 已核实交回范围、提交 0366159b6d0deede89ee5a9b2503ffe145e97ec6 和差异检查。定向验证与集中验收由 Lead 在整合时执行，见整体编排 Windows 第三十九轮起的记录及组合 04。
