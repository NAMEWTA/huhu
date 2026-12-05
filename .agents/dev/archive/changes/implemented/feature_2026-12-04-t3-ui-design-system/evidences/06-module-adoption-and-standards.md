# 06 模块采用与长期规范 — 验收报告

- 票据 — [06-module-adoption-and-standards.md](../tasks/06-module-adoption-and-standards.md)
- 实施 — Codex `gpt-6.2-sol` xhigh（Core `t2c2`），分支 `t3/ui`（01、03 + Lead 合入的 `t3/frame@3f8c29aa`）
- 交回提交 — `4f86b3e2` feat(ui): 支持带文字和局部文案的复制回执；`541d6b8d` feat(workbench): 接入模块控件、状态和设计系统规范
- 执行回执 — [t2c2/report03.md](../../../../../../system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/report03.md)

## 票据阶段结论（2026-12-05，Lead）

通过，进入集成。Tasks、Inbox、Mail、Versioning、Safe、插件中心（来源 Segmented，04→06 交接完成）、账本、网关、健康、首页（静态 BrandMark，D4）接入共享控件、空态与复制回执；`CopyFeedbackButton` 经 Lead 授权向后兼容扩展；长期规范 `.agents/dev/notes/context/design-system.md` 经 Lead 单文件授权更新。

worker 实际运行：control-feedback 4、inbox-navigation 14、mail motion-adoption 5、safe personal-workspace 14、tool-directory 3 项通过；ui、workbench、tasks、inbox、mail、versioning、safe、ledger 单包类型检查通过。

遗留（移交集成修正）：homecli `WorkbenchSpaces` 机器图 15px、登出风险图 13px 与图谱 16/12 不符；SessionBrowser ListFilter、SpaceActionsMenu 文字菜单图标需核对 14px。

## 待集成验收（Lead 运行）

- `tests/e2e/workflows/t3-ui-06-modules.spec.ts` 三例
- 回归：`acceptance.spec.ts`「版本历史：对比基准…」「UX13 能力网关 MCP…」、`safe-tags.spec.ts`「保险箱只复制所选第三个账号…」、`web-share.spec.ts`「Web 分享：两份邀请…」

## 集成验收（Lead，2026-12-05）

通过。上列待集成验收项在整合分支 `t3/frame` 的最终候选 `55d4e8b6` 全量运行中通过，汇总见 [evidence.md](../evidence.md)。
