# Task 05 · 固定提交独立审查 nx05（分类轨道与按需关系图）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t261`（`codex-review-p1b`）
- 派发单：`t261/task05.md`
- 回执：`t261/report05.md`（完成后原子写入）

## 审查目标

只读审查 `wave-tasks` 工作区（`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`，分支 `feat/wave-tasks`）的固定提交范围：
`cee8bc12d8c6c66047e38e834cc1d822bcb6cefe..c33f644190aaea38faf884a3c8ed920a708b4238`（含 `e7bd9199` 依赖变更与 `c33f6441` `nx05` 交付）。

## 审查依据

1. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`（S3、S4、S7）
2. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/design.md` 与 `decisions.md`（含 B8 React Flow + ELK 懒加载与 CSP 同源 Worker 要求）
3. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/05-folder-graph.md` 与 `evidences/05-folder-graph.md`
4. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype-review.md` 与已确认原型 v2
5. `AGENTS.md`（无兼容、样式分层、无硬编码颜色、共享原语）

## 审查重点

1. **按需加载与冷启动边界（B8 / 性能契约）**：确认列表视图路径完全不静态导入 `@xyflow/react`、其 CSS 或 `elkjs`；检查动态导入错误边界与重试语义；核对 ELK Worker URL 与 CSP `script-src 'self'` 兼容性及同线程回退/dispose 生命周期（防止切换离开或快速切换文件夹导致 Worker 泄漏或过期布局写回）。
2. **依赖轨道与降级语义**：未完成拓扑排序、传递冗余边约减、就绪/等待圆点区分、超 5 道（窄屏 3 道）或次序冲突时退回普通列表并提示前往关系图、已完成默认折叠。
3. **关系图交互与并发安全**：跨文件夹邻居标注与打开同一右侧详情、显隐已完成、680px 容器宽度自动切换 LR/TB 方向、节点选中与详情联动、连线模式（含 `expectedGraphVersion`、成环/自环可读提示、Esc 捕获不误关详情）、删边居中确认对话框（焦点默认在取消，并确认无并发版本错删）、键盘等价入口 `GraphKeys` 与 `TaskDependencyPanel` 共享写入路径与错误语义。
4. **项目规范与 E2E 脚本质量**：`@layer modules` + `layer(vendor)`、无硬编码颜色、`git diff --check`、新增 `tasks-layout.spec.ts` 用例「分类轨道与关系图共用依赖」的选择器与断言是否存在明显脆弱点。

## 纪律

- 只读审查，不修改任何仓库代码，不运行单测/E2E/构建/lint，不派发子 Agent。
- 按规格轴（P0/P1/P2）与项目规范轴给出具体文件路径和行号，列出待真实浏览器验证项。
- 完成后原子写入 `t261/report05.md`。
