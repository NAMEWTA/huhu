# Task 03：mo04 — 知识库图片共享元素展开（02）与折叠头图（16）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25x`（`claude-mo-home`）
- **派发单**：`task03.md`（承接 `task02.md` / `9f6eb650`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/report03.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion-b`（分支 `feat/wave-motion-b`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/04-photo.md`
- **关联验收报告（只读参考，勿直接编辑）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/04-photo.md`

## 强制前置步骤
1. 执行 `.agents/skills/zh-modern-web-guidance/SKILL.md`：检索并获取 SPA View Transitions（共享元素图片展开与回退）、scroll-driven animations / collapsible sticky header（及其在独立 Web Baseline 下的回退策略）指南，并在 `report03.md` 末尾写 `### Modern Web Guidance` 章节。
2. 阅读权威资料、原型 v2 与参考实现：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（重点 02、16、全工作台适用规则）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md`、`reuse.md`、`tasks/04-photo.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/library.js`、`views.css`、`index.html`
   - `/home/wta/projects/huhu/temp/sources/mdn-dom-examples/view-transitions/spa/script.js`
   - `plugins/notes/src/ui/viewers/FileViewer.tsx`、`ImageAndUnknown.tsx`、`dispatch.ts`（以及 Notes 图片缩略图/附件入口）

## 目标与要求
交付 **mo04（知识库图片展开与折叠阅读）**：

1. **`packages/ui` 独立原语文件（与并行分支 `wave-motion` 零合并冲突）**：
   - **不要修改** `motion.tsx`、`Dialog.tsx`、`tokens.css` 或 `overlays.css`！
   - 新建独立文件 `packages/ui/src/components/CollapsibleHeader.tsx` 和 `packages/ui/src/styles/components/collapsible-header.css`（并在 `packages/ui/src/index.ts` 与 `packages/ui/src/styles/index.css` 末尾追加一行导出/导入）：
     - 承载 16 折叠头图：顶部大图封面 + 吸顶紧凑标题栏（含始终可达的返回按钮）+ 独立滚动的正文区域；
     - 上滑正文时头图随滚动进度平滑收起，标题栏吸顶、字号收紧；下拉恢复原图；键盘滚动同样生效；
     - 减少动效（`useMotionPolicy().reduced`）下保留必要的吸顶布局与返回按钮，不做额外缩放/过渡位移；
     - 独立 Web 按 Baseline Widely available 提供稳健回退（如基于容器滚动进度 + `requestAnimationFrame`/CSS 变量驱动，或 `@supports (animation-timeline: scroll())` 增强 + 轻量回退）。
   - 可在同一文件或独立文件 `packages/ui/src/components/shared-element.ts` 导出共享图片过渡助手（如 `runSharedImageTransition`）：
     - 检测 `document.startViewTransition` 可用性、非 `reduced` 动效偏好、且来源图已解码并存在 DOM 中时，仅为选中的那一张图临时赋予唯一 `view-transition-name`，执行 SPA View Transition，完成后清理 `view-transition-name`；
     - 缺少 API、图片未解码、超限、读失败、源图已消失、或减少动效时，立刻直接切换，不阻塞、不报错；
     - 偏好在播放中变为 reduced 时调用 `skipTransition()`。

2. **Notes 图片查看器与缩略图入口接入（`plugins/notes/src/ui/viewers/`、`plugins/notes/src/ui/` 等）**：
   - 在已有可读取图片的缩略图/附件/图片目录入口关联同一文件身份，点击打开图片详情时触发 02 共享图片原地延展至详情头图，点返回时还原回原入口并恢复原缩略图焦点；
   - 详情页使用 `CollapsibleHeader`（16）：上滑头图收起、标题吸顶、返回按钮在窄屏滚到底仍可达；保留「查看原图」/缩放查看完整画幅的能力；
   - **严格保持现有权限、大小上限与异步竞态安全**：
     - 沿用 `chooseViewer` 与 `vault.readBinary` 的既有大小限制与权限检查；
     - 两张图快速轮流打开、切库或关闭标签时，旧异步读图结果必须丢弃，绝不串图、不泄漏旧 object URL；
     - 超限、缺失文件、读失败、无缩略图均呈现稳定终态与可读错误，且仍可返回来源；
     - 不破坏 PDF、未知文件等其他查看器路径。

3. **测试与 E2E spec**：
   - 编写并运行 `CollapsibleHeader`、`shared-element` 助手及 `ImageAndUnknown`/`FileViewer` 的定向单测（覆盖两图轮流打开防串图、切库/关标签旧读图丢弃、缺 API 降级、超限/读失败稳定终态、折叠头图滚动与键盘滚动、返回恢复焦点、reduced-motion），每次一个文件用 `flock`；
   - 更新/补充 `tests/e2e/workflows/viewers.spec.ts` 与 `tests/e2e/knowledge/attachments.spec.ts`（**只写不跑 E2E**）。

## 硬性约束
- 仅修改新建的 `packages/ui` 独立原语文件（及 `index.ts`/`styles/index.css` 追加导出/导入）、`plugins/notes/src/ui/viewers/*`（及直接关联的图片附件缩略图入口）和上述 2 个 E2E spec；不要碰 `motion.tsx`、`Dialog.tsx`、`overlays.css`、`tokens.css`、`packages/workbench/*`、`plugins/inbox/*`、`plugins/tasks/*`；不要修改 `.agents/dev/changes/` 下的业务报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 完成后在 `feat/wave-motion-b` 分支提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/report03.md`，包含：
1. 任务身份核对（共享根、`t25x`、`task03.md`、工作目录、分支与 commit SHA）
2. 执行状态
3. `CollapsibleHeader` 与共享图片过渡助手的精确 TypeScript 签名与 CSS 类名
4. 已运行的定向单测清单与单包 typecheck / 静态检查结果
5. 未运行的验证项清单（含 E2E spec 与用例名）
6. `### Modern Web Guidance` 章节
