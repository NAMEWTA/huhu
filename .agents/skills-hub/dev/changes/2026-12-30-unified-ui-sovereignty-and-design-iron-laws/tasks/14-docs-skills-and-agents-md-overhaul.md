# 14 Theo 分层文档、仓库/随包 SKILL 重构、可执行样例与在途交接

- **规格**：[spec.md](../spec.md) S7、S10（AC10、AC15 [终态文档样例扩充]、AC18）；[decisions.md](../decisions.md) D15；[lint-and-governance-blueprint.md](../lint-and-governance-blueprint.md) 第三部分；[brief.md](../brief.md) §4
- **交付**：在票 13 终态 `oxlint.config.ts`、`check-surface-parity.mjs` 与 14 项显式根 `test` 清单均已原子落定后，完成根 `AGENTS.md`、新建仓库开发技能 `.agents/skills/huhu-frontend-iron-laws/`、存量仓库技能、随包技能 `skills/{README.md,huhu-dev/**}`、以终态文档与随包参考扩充复核 `scripts/doc-examples.test.mjs`、PR 模板正反校验、10 `context` + 2 `errors` 知识库、公开文档与 C0–C5 / 代理记账活动路径交接清册。
- **直接依赖**：
  - [13](13-multi-surface-parity-and-effect-audit-zero-debt.md)：终态 `oxlint.config.ts`、`check-import-graph.mjs`、`check-css-governance.mjs`、`check-surface-parity.mjs` 与最小可运行 `scripts/doc-examples.test.mjs` 及 14 项根 `test` 清单均已就绪（解决 R3 M2）。
- **边界**：
  - 唯一写入范围：`AGENTS.md`、`.agents/skills/huhu-frontend-iron-laws/**`、`.agents/skills/dev-huhu-mode/SKILL.md`、`.agents/skills/dev-ui-design/SKILL.md`、`skills/{README.md,huhu-dev/**}`（明确：`skills/huhu-guide/` 默认只做离线可读性核对，**仅当核查出引用已退役前端路径时才纳入本票最小更正**）、`scripts/doc-examples.test.mjs`（基于票 13 已接入根 `test` 清单的测试，按终态文档与 `skills/huhu-dev/references/builtin-plugins.md` 扩充全量正反例；旧 3 份测试及根 `package.json` `test` 已在票 13 原子切换，本票不动 `package.json`）、`.agents/skills-hub/dev/notes/{context,errors}/**`、`README.md`、`docs/{workbench,mcp,upstream/ledger}.md`、`.github/pull_request_template.md`、本 Change 在途交接映射节。
  - **绝对禁区**：不修改 `.agents/skills-hub/dev/archive/` 历史归档与在途原型快照，不修改用户真实资料库安装副本；不越权执行完整桌面/服务端打包（打包证据由票 15 Lead 独占运行）。

## 实施要点

1. **精简重写根 `AGENTS.md`（全局环境变量 · 零多版本漂移）**：
   - 保留既有「直接替换旧实现」「本机资源硬限制」「测试范围与职责」「获取项目 Issue」「强制执行复用优先原则」「`zh-modern-web-guidance` 检索流程」与授权规则；
   - 重构前端与行为验收两节为 4 条精炼红线（增幅 ≤ 25 行），与 [architecture.md](../architecture.md) 13 目录矩阵无冲突、不复制规则表，直指 `.agents/skills/huhu-frontend-iron-laws/SKILL.md` 与 `.agents/skills-hub/dev/notes/context/design-system.md`。
2. **新建仓库开发技能 `.agents/skills/huhu-frontend-iron-laws/`（不随用户库发布）**：
   - `SKILL.md`（`<= 120` 行）+ `references/` 6 册（`primitives-and-slots.md`、`layered-layout-and-windows.md`、`styles-bidi-and-motion.md`、`product-design-iron-laws.md`、`multi-surface-parity.md`、`lint-remediation.md`），23 条 `huhu/*` ID 与图/CSS 门禁全部严格对应唯一登记表；同步更新 `dev-huhu-mode/SKILL.md` 与 `dev-ui-design/SKILL.md` 链接入口。
3. **重构随包技能 `skills/` 并用终态文档扩充复核 `doc-examples.test.mjs`（解决 R3 M2）**：
   - 重写 `skills/huhu-dev/SKILL.md`、`skills/huhu-dev/references/builtin-plugins.md`（后端 `plugins/<id>/src/{engine,shared}`、纯逻辑 `packages/client-runtime/src/domains/<id>`、界面 `packages/ui/src/features/<id>`，保留外部命令插件示例）与 `skills/README.md:34–41`；核对 `skills/huhu-guide/` 无退役前端路径引用；
   - 按票 02 格式扩充并复核 `scripts/doc-examples.test.mjs`，调用票 13 的终态 `oxlint.config.ts` 与 `tsc` 验证重写后的全部文档与随包参考内正例可解析/类型通过/零违规、反例必被拦截（验证其仍在根 `package.json` 的 14 项显式 Node `test` 清单中执行）。
4. **同步知识库、公开文档、PR 模板与 C0–C5 交接**：
   - 升级 `notes/context/design-system.md` 为现行规范正文，更新全部 10 份 `context`（校准 11 个内置插件）与 2 份 `errors`（保留历史失败证据）；更新 `README.md`、`docs/{workbench,mcp,upstream/ledger}.md`；
   - 写入 `.github/pull_request_template.md` 并以票 13 的 `node scripts/check-surface-parity.mjs --pr-body` 实测负例（原始未填模板必失败）与正例（完整填写样本必通过）；
   - 向 C0–C5 与 `2026-12-28-accounting-firm-books` 成员 Lead 输出清晰的活动路径映射与重定基验收清册。

## 验收

- [ ] 全仓现行文档与技能（排除 `.agents/skills-hub/dev/archive/` 与 `.agents/skills-hub/dev/changes/`）检索 `plugins/*/src/ui`、`@huhu/workbench`、`feature-skin`、`style-parts`、`css-duplicates-baseline`、`css-ownership-exceptions`、`huhu-ui/`、`oxlint.json` 命中数为 **0**。
- [ ] 全仓新建与修订文档相对 Markdown 链接 100% 有效、零断链，所有路径/脚本名/23 条 `huhu/*` ID 真实存在。
- [ ] `node --test scripts/doc-examples.test.mjs` 与 `node scripts/check-surface-parity.mjs --pr-body`（原始模板必败 + 完整样例必过）全部通过；确认根 `package.json` 14 项显式 Node `test` 清单全部有效且全绿。
