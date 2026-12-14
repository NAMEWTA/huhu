# Task 01：独立只读 Diff 审查 — feat/wave-motion-b（mo05 + mo07 + mo04）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25y`（`codex-review-p1a`，独立只读审查者）
- **派发单**：`task01.md`
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report01.md`
- **审查对象**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion-b`，提交范围 `af60d6a8..323f7cb0`（`30fdb57e` mo05、`9f6eb650` mo07、`323f7cb0` mo04）

## 审查方法（只读，禁止修改任何代码或文件）
按 `.agents/skills/dev-review/SKILL.md` 执行**规格符合性**与**项目规范**两轴审查，对照以下权威文档核查真实 diff 与调用方：
1. 规格与任务票：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（重点 02、11、12、14、16 及一致性与验收）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/05-home.md`、`07-mail.md`、`04-photo.md`
2. 项目规范：`AGENTS.md`（不做兼容、Electron/Web 宿主分离、CSS 规范与主题 token）、`.agents/dev/notes/context/design-system.md`。
3. 重点排查：
   - **mo05（12/14）**：`SortableList`/`useSortable` 的 280ms 长按、提前滑动取消、Esc/`pointercancel`/`lostpointercapture`、多指保护、FLIP/reduced-motion、Dashboard 宽窄单列衔接与草稿取消/重试；翻卡正反面焦点/inert/读屏与插件不可用兜底；
   - **mo07（11）**：`StepFlow` 换步 `inert` 与焦点、`MailAccountDialog` 改输入使旧测试失效/晚到响应丢弃/取消释放 `setupId`/防重复保存/OAuth 2 步分支与修复路径；
   - **mo04（02/16）**：`CollapsibleHeader` 原生滚动驱动 `@supports` + rAF 回退/reduced-motion、`shared-element.ts` 唯一 `view-transition-name` 清理与 `skipTransition`、`ImageView`/`ImageCatalog` 防串图/切库丢弃/10 MiB 大小限制/超限与错误终态。
4. 区分：**阻塞级真实缺陷**（必须修）、**规则违反**、**非阻塞优化建议**、**待真实浏览器/E2E 验证风险**。每条发现须带确切 `file:line` 与复现机理；无缺陷则明确写 `LGTM` 并列出核心核查证据。

## 硬性约束
- **完全只读**：不修改任何仓库文件，不运行构建或修改工作树；不派发子 Agent。
- 完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report01.md`。
