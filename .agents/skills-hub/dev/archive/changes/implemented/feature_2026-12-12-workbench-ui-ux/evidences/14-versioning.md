# U14 版本与同步

[Windows 联合结论](../evidence.md) · 下文按实施和复验顺序保留各轮结果。

[原票](../tasks/14-versioning.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report02.md)

2026-12-14。已核对派遣、提交范围和 git show --check。9ba8deaa934435fd0d2a2022e75190d693694d5d 共 11 文件，复用 CommitGraph，核对了新组件的选择范围与共享组件匹配。待核实深链、切换选择、关闭归焦、冲突和实际暂存结果。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

在 dec214022 上运行 pnpm exec vitest run plugins/versioning/test/workbench-motion.test.tsx，22/22。原件在 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/14-versioning/u14-win-versioning/。未执行 E2E。

2026-12-14。[复核修复交回](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report12.md)，380e45f84，待定向和真实入口复测。

### Windows 第二次整合

43220654da9ba424a61c8a00a30487777772c2cd。原件 temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/merge-ui2/，各子目录保留 argv、head、tree、run.log、exit。graph 全文件 6/6，验证提交图选中状态。与 HomeCLI、Git 及同步视图的同一对象往返另验。

walk9-graph-iso 在同一产品构建的独立桌面通过 4/4。Win32 下按实际内容框扣除滚动条，详情仍须铺满单列。保存后检查当前选中行和新版本标题，避免在窄屏对已停用列表重复点击。从详情返回可编辑笔记。断言保留 819/820/821、切换时调整尺寸、返回焦点、五次逆向及差异内容。
