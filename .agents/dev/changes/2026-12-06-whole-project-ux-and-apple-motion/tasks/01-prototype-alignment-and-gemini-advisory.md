# 01 原型校准与 Gemini 顾问方案/文案/交互评审

规格：[spec.md](../spec.md)（S01–S10 全仓体验基线前置对齐）、[design.md](../design.md)（物理曲线、文案词典、12 类状态变化）、[decisions.md](../decisions.md)（D03、D07、D10 等标记「原型确认 / 顾问核定」条目）
共享上下文：[brief.md](../brief.md)、[guide.md](../guide.md#二gemini-方案文案交互顾问协作协议)、[reuse.md](../reuse.md)
交付：一份可独立运行的离线交互原型（`prototype/index.html` 及配套样式/脚本），完整演示 Apple 物理弹簧曲线实验室、可打断浮层/抽屉/边滑原语、壳层减噪前后对比与高频业务重构交互；连同 Gemini 顾问的方案/文案/交互评审结论与用户对具体原型版本的书面确认记录（`prototype-review.md`），为 `02`–`11` 锁定全部未定设计参数。
直接依赖：无（本 Change 的唯一前置对齐门禁）。
边界：仅写入 `.agents/dev/changes/2026-12-06-whole-project-ux-and-apple-motion/{prototype/**,prototype-review.md,decisions.md,design.md}`；**严禁修改任何生产代码**。
当前代码指针：复用主题与令牌来源 `packages/ui/src/styles/themes.generated.css`、`packages/ui/src/styles/tokens.css`、`packages/ui/src/components/motion.tsx`（观察于 `main@b2b1352b`）。

## 实施要点
1. **复用 Huhu 真实视觉基线**：按 `dev-prototype` 与 `dev-ui-design` 规范，直接基于 Huhu 四套主题（Claude/Apple/Notion/Vercel）深浅色 token 与字阶构建离线原型，不偏离现有产品视觉体系。
2. **搭建 5 个可交互校准工作台**（详见 [guide.md](../guide.md#三原型对齐指南票-01--dev-prototype)）：
   - **A. 物理曲线实验室**：可切换现行曲线 vs 候选 `linear()` Apple 弹簧曲线（`snappy`/`smooth`/`settle` + `exit`），支持 `1x / 0.25x` 慢放、快速连点打断压测、实时切换 `reduce` 偏好与 4 主题深浅色。
   - **B. 可打断浮层与手势**：`Dialog` 中途反向开关、`AnchoredPopover` 靠边自动翻转与从触发角展开、`SlideDrawer` 触摸拖拽关闭、`MasterDetailPane` 左缘右滑返回、唯一自适应深浅色 Toast + 5 秒撤销倒计时。
   - **C. 壳层减噪与多视口对比**：320px / 390px / 820px / 1280px 切换，对比新旧标题栏、笔记沉浸顶栏、公开 Host 渐进显露、首页减噪与 H5 安全区。
   - **D. 高频状态微动效合集**：Tasks 复选框弹簧勾选 + 离场折叠、Copy↔Check 槽位交替、Switch/Segmented 合成层动效、`tabular-nums` 数值跳动、Safe 错误微颤与 30s 倒计时。
   - **E. 高难业务重构走查**：Mail 域名识别与默认全部、Ledger 文件优先导入与即时筛选、Notes 一键无标题新建与 Wiki/记忆减负、Automations 统一术语与精简栏位。
3. **执行 Gemini 顾问评审**：按 [guide.md](../guide.md#二gemini-方案文案交互顾问协作协议) 让 Gemini 以「方案、文案、交互顾问」角色审查 8 项 UX 原则、核心中文术语（`Vault`/`homecli`/`Space` 最终用户称谓）、信息减法与动效手感；将确认结果回写 `decisions.md`（把 D03/D07/D10 从「原型确认」升级为「已定」）并同步 `design.md`。
4. **取得用户实操确认**：展示原型并记录用户走查反馈、确认版本指纹与覆盖范围到 `prototype-review.md`。

## 验收
- [ ] 在桌面浏览器与 320px/390px 移动仿真打开 `prototype/index.html`，5 个工作台均可独立交互、切换 4 主题 × 深浅色 × `no-preference`/`reduce`，无控制台错误或布局溢出。
- [ ] `decisions.md` 中所有 `[顾问核定]` 与「原型确认」项（物理曲线 `linear()` 精确参数、桌面 `minWidth` 与窄屏抽屉断点对齐、`Vault`/`homecli`/`Space` 用户称谓）均已写明定稿结论与理由。
- [ ] `prototype-review.md` 记录了真实原型版本指纹、Gemini 顾问评审要点、用户确认意见与适用范围，明确解除 `02`–`11` 的体验确认阻塞。

## 验证入口
- 浏览器直接打开 `.agents/dev/changes/2026-12-06-whole-project-ux-and-apple-motion/prototype/index.html`（桌面 1280px、820px 与移动 390px、320px 视口）。
- 人工 + Gemini 顾问走查记录写入 `prototype-review.md` 与 `decisions.md`。
