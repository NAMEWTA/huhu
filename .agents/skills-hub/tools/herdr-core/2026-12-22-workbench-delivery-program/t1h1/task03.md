# t1h1 · Wave 1 跨票整合修复 F1–F3

上单脚本已交回，Lead 实跑，切勿再动。现复用 Windows Codex gpt-6.3-astra Standard xhigh 为整合修复者。核对自身、../topic.md、../manifest.tsv、Git 状态与指令。**只在 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration` 的 `feat/workbench-delivery-integration` 从 `cfcd785d1ff0cc11de43303d10cbc048cdc21822` 工作**。不用主检出产品，不新开或切分支，不 merge。该树中现有未提交 .agents 文档归 Lead，全程不碰，Lead 保证你交回前不改动此树 HEAD 或暂存区。不派发。先读 `../t1gy/report03.md` 的三个反例和证据、Change A 05/09/06 票与实现；按根 AGENTS、dev-build、dev-debug 和 dev-tdd，涉及前端先按 zh-modern-web-guidance 做 search 和 retrieve。

目标：只修复 93f1da5fa..6bbeae09f 的三项可达回归。三项均为审查新发现、首次修复，先用定向单测证明再改、逐项提交小 diff。保留原能力与所有反例，拒绝兼容和扩权。

1. F1 保险箱同实例已锁再锁仍残留输入。只写 `plugins/safe/src/ui/{SafeModule.tsx,useSafeStatus.ts}`、`plugins/safe/test/personal-workspace.test.tsx`、`tests/e2e/workflows/safe-tags.spec.ts`。首次锁定、同次回补、再次锁定、重复/旧事件、认证失败、实例更换均核对；新锁清敏不影响同次后新输入，真实全局命令覆盖。
2. F2 停用 stdio 来源落盘即失效和在途撤销，不等许可推进，启用则先核许可，不弱化变更重授。只写 `plugins/mcp/src/engine/index.ts`、`plugins/mcp/test/mcp-sources.test.ts`，必要时 `tests/e2e/workflows/mcp-aggregation.spec.ts`。用确定性停点覆盖待写/失败、重启用、新旧调用，不能重发结果未知的写入。
3. F3 档案例外只含记录与附件，不能引用类型模板。只写 `packages/workbench/src/resources/candidates.ts`、`packages/workbench/test/resources.test.ts`、`tests/e2e/workflows/archives-tabs.spec.ts`。验证模板、同名普通目录、记录目录和正文、嵌套附件及内部文件，真实 E05 选择与保存重读。写入范围不足时交回说明，不自行扩展。

全机现 4 检出、7 会话、约 33 GiB 可用内存、C/D 42/247 GiB，Lead 和 A12/A13 共用一个验证名额。每次运行前按根指令检查。只许逐个单文件 `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run <单文件>`（路径与环境按 topic，保留首个红灯）。不要取消其他进程、不要自己删锁，勿绕开，等待时可做其他静态工作。同一问题两次修复无效暂停交回。禁止实跑 E2E、截图、全仓验证、构建、依赖安装、推送。只暂存和提交本人范围内文件。每份提交前核暂存列表，保留其他人的未跟踪与差异。结束后原子写 `D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1h1/report03.md`，逐项列 SHA、反例、红绿与失败/跳过、交 Lead 的 spec 路径和用例名、未验、遗留与工作区状态。终端回告绝对路径。