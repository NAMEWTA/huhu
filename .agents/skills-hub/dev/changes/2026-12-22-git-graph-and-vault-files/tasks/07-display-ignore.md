# B07 在插件设置维护逐行忽略规则

[规格](../spec.md) S00、S07 · [来源](../source/feedback.md) 文字要求 .notesshowignore · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A11](../../2026-12-22-product-perfection-overhaul/tasks/11-builtin-plugin-registry-and-format-baseline.md)、[A19](../../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) 和[计划中的交接条件](../plan.md)。[B06 在文件树访问根 .agents](06-agents-tree.md)。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

更新 plugins/notes/huhu-plugin.json 的 settingsPages、createNotesContributions、notes.hidden 及共享纯匹配。替换旧存储和接口，覆盖 editor host 路由、计数、移动、工具示例与测试。B06 提供可展示 .agents 的目录模型。

明示旧显示偏好需重新配置。同步 `packages/editor/test/host-files.test.ts`、工具权限测试和 `tests/e2e/knowledge/journey.spec.ts` 旧字段断言。复查 explorer-first-listing 的代码定位。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[workspace.js](../prototype/workspace.js) 的 settingsView、preview，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 按 S07 表逐行保存、重开、预览、撤销和清空。验证隐藏技能目录、暂显、恢复和移动。10k 文件 200 行规则仅编译一次，树与计数一致。
- [ ] 并发冲突保草稿。越界、不支持的外部模式和只读拒绝。确认旧偏好不读、实际文件与搜索、链接、Git 和权限不变。
- [ ] 依[验收矩阵](../verification.md) F、P、U 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

扩充现有文件，实施者逐个文件运行 `pnpm exec vitest run plugins/notes/test/service.test.ts`。在现有 spec 补用例，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/knowledge/journey.spec.ts -g '显示规则反选与移动跟随'`。按最新整合位置调整路径并回填本票。

**进展（未签收）**：原 #483/#484 偏好 3/4 后，[#487 固定回执](https://github.com/NAMEWTA/huhu/blob/6605bea89fe9cb8077099cb308ce518dfd486424/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-487/receipt.json)（5ebc8c5）已实际 matcher 1/1、普通偏好 4/4；[真实 Git matcher 对照](https://github.com/NAMEWTA/huhu/blob/fde954395e8497d3e0afa753792d0270f2fad77c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-480-482/b07-node24-git.json) 与 [10k 纯匹配回执](https://github.com/NAMEWTA/huhu/blob/4359a48f606e8e1516b96536be65ff2f2122904b/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-478-479/b07-node24.json) 另证隔离普通规则和实 Git 匹配一致、1 万路径纯匹配，非实际设置树或 200 行编译预算。尚缺现有 B07 专属设置保存/取消/暂显/清空、并发草稿及移动和真实树计数的同 SHA 用户旅程。 [本票证据](../evidences/07-display-ignore.md)由[计划](../plan.md)回查。
