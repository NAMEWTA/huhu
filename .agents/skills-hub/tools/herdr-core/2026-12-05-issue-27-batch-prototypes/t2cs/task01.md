# 24 可交互确认原型

身份为本机 Core `t2cs`、本主题和 task01.md，向同目录 report01.md 交回；Lead 通过共享文件收取结果。模型角色按团队兜底为 Codex Sol xhigh。用户要求本轮实际交付原型待本人确认。

按 #24 spec、design 和 08、program，统一自动化中心、筛选、动态新建、自定义计划与只读字段、内置可调/固定分区、历史、Tasks 与 Mail 双向来源投影、跳转、暂停/恢复、失败/停用/过期版本与只读反馈。#27 Tasks 详情只承载同一提醒来源投影；请提供可追踪到本地原型某状态的入口作为 #27/#24 交接。

业务可写范围为 `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/prototype/`、`.agents/dev/changes/2026-12-05-issue-24-automations-refactor/prototype-review.md` 和本终端报告。入口必须是可直接 file:// 打开的 index.html，全部 CSS/JS/图标在本目录，采用项目 #22/T3 基线（真实组件、密度、样式、<820 抽屉）；安全渲染用户输入、提供复位和错误状态。可做多个页面/脚本。不要更改任何产品代码、其它 Change、生产或 Git 状态。无需另开工作树。查本 Change 原文、实际项目页面及 dev-prototype 与确认方法；先执行 zh-modern-web-guidance 的 search/retrieve（Lead 也已检索，结果文件 /tmp/mwg-guide-2842396-1796466088175.md）。界面用中文。只修改任务归属文件，无子派发，不运行浏览器/服务/构建/单测或其它重负载，Lead 统一在真实 Chromium 用宽窄屏验证与截屏。可检查 JS 语法与静态资源。建议将稳定的浏览器操作步骤或 Playwright 流程脚本交给 Lead（临时脚本只在 temp/dev/issue27-batch-preview 下，按 Issue 单独命名，说明预期及 file 入口），便于覆盖更多状态。

确认记录写清交互和状态、DOM/CSS/JS 位置、模拟边界、资源指纹、待用户确认。Lead 将补入实际浏览器走查与可恢复快照引用。按 Herdr Core 约定在同目录完整写入报告并用不覆盖已有终稿的方式发布。待命，留待 Lead 验收。
