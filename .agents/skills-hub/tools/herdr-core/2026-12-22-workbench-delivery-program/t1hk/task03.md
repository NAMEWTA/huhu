# t1hk · W1 共享控件实跑失败核对

Windows GPT gpt-6.3-astra Standard xhigh。先 git status --short --branch、身份、topic/manifest、根 AGENTS、dev-build、dev-debug、dev-tdd 和 zh-modern-web-guidance search/retrieve。整合线 D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration 产品基准 3c2a178c8ac55a0e7ced74eb0b75f715f180ec4d，允许后续仅 .agents 资料提交。在任务派发后独占该树暂存区，仅可编辑 tests/e2e/agents/{hc10-change-graph,u01-commit-graph}.spec.ts 及 tests/e2e/workflows/automation-forms.spec.ts。其余文件只读。不要执行任何验证、E2E、构建、截图、服务、浏览器、派发、切分支、合并或推送。只做调用方和断言的必要修复，先核实是否确实是测试与当前行为不符。若是产品缺陷则不要改预期迁就，写出证据交 Lead。

按 A03/07 与现有行为检查主检出 temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/w1-shared-graph-forms 的 out.log、artifacts 下失败的 error-context.md。主机隔离桌面，窗口图谱初始宽 310 而非 324，历史 0ab3f4b05 修改了默认值和最大值，查实际控件、源码与相邻 u01，验证键盘步长、手动放宽、选中和返回保持、窄屏及 Git 字节断言。自动化 U07 在摘要、一次性提醒聚焦失败。保留时区、日程、预览、全部操作、读回与布局断言。核查设置、真实表单和日期输入现状。保留仍有效的用户契约，不能删除功能断言、放宽超时、跳过测试、mock 或用手工设置绕开控件。不提前实施 B 或 A19。

若需要修正上述三份测试，按变更族分别核对暂存与 git diff --check 后提交，未触及文件不入提交。历史与本次首败作为依据，实跑均由 Lead 接手。唯一回执 D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1hk/report03.md，写明原因、提交、核对依据、待复验场景及风险，回告绝对路径后停。