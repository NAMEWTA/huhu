# UI01 执行回执

t2dj 已完成 task01.md 的实施并交 Lead t2dd 验收。工作树为 /home/wta/projects/huhu/.agents/dev/worktree/seven-ui，分支 batch/seven-ui。整合时请带上以下两个顺序提交。

- dbe64314442b7fb5c71e6021079388434ba071a5 提供受限按钮作者接口并登记插件 UI 贡献。
- 7337b45348da2b5932c00c78ef9e3bbc1e4a5f97 校正单测对空闲 aria-busy 的断言，为本票最终 HEAD。

## 交付

- packages/ui/src/controls.ts 公开具名变体、密度、ARIA、表单、ref、状态与事件参数，复用同一 Button 实现。外观设置的恢复按钮采用该入口，真实写入期间呈现忙碌态。UI07 可接手 AppearancePage.tsx。
- 焦点宽度统一读取核心 --focus-width，缺省 2px。沿用已签 P1 和原 AppearanceController。Modern Web Guidance 的表单、焦点和触控指南用于核对原生按钮语义。
- .agents/dev/changes/2026-12-07-core-ui-plugin-contract/reuse.md 的 UI01 段包含十个 UI 插件、kernel 和 mcp 的实际装配根、角色、所有者、辅助窗口、专业适配及承接票。列出三处同角色样本、快录两种动作、完成与色点的名称、可见尺寸、命中要求；UI03/04 接插件调用，UI08 接最终公开导出与门禁。

## 已验证

- 在获准时段用 /tmp/huhu-seven-run 12 pnpm exec vitest run packages/ui/test/control-feedback.test.tsx 串行验证。首轮 7/8，误将省略的空闲 aria-busy 断言为字符串 false。修正该断言后在最终 HEAD 上复跑，8/8 通过，退出码 0，耗时 1.47s。
- git diff --cached --check 通过。工作树代码已全部提交。

## 交给 Lead 的验证

- 运行 tests/e2e/workflows/t3-ui-01-controls.spec.ts 中「UI01 外观重置与邮件工具栏继承核心键盘焦点宽度」，核对键盘重置落地及焦点宽度 2 → 4 → 2px。既有 t3-ui-02-appearance.spec.ts 中「T3 外观三档密度重开、换 Vault 与失败回退」覆盖原保存路径。
- 全仓类型检查将核对 packages/ui/test/author-button.type-tests.tsx 的非法外观反例与单测中的合法网格。此 worker 未执行类型检查、E2E、构建、全仓 lint 或截图；UI09 负责 Tasks、Mail、Settings 三页及双宿主最终实测。

Lead 已核对公开入口、类型反例、外观设置消费、十插件清单及 E2E，接受 7337b453 的开发交接。三页面联动和 UI09 的候选验收仍待完成。
