# Task 01 · 三组固定提交独立审查（t268 后端闭环 + mo09 修复闭环 + mo10 全量审查）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26b`（`codex-review-p2`）
- 派发单：`t26b/task01.md`
- 回执：`t26b/report01.md`（完成后原子写入）

## 审查目标（严格使用 `git show` / `git diff` 审查固定提交范围，不读工作区脏改动）

请在同一份报告中按三个分节完成两轴审查（规格轴 + 项目规范轴）：

### 一、复审 Tasks / Automations 后端闭合提交 `2e5576cb..804aa80b`（`main`）
- 对照前置复审 `t261/report04.md` 的全部 5 项发现（原第 3 项分类删除 `resume` 子树范围 P1 + 自身清边版本追踪 P2 + 已有会话预检移出图锁 P2 + Automations 新增原因码中文文案 P2 + `AW6 AU17` 只读断言漂移）。
- 核对每项是否已完整闭环，检查是否引入新的并发竞态、T2/T3 违背或锁安全回归。

### 二、复审 `mo09` 修复提交 `56a8373f..6dabf900`（`feat/wave-motion-adopt`）
- 对照前置审查 `t261/report03.md` 的第 4–10 项（1 P1 + 6 P2）及 `safe.css:35` 清理，以及新抽出的 `CrossfadeSwitch` 活动态传递和 `CollapsibleRow`。
- 重点核对：
  1. Safe 开启「离开页面时锁定」后，在 200ms 离场层是否真的当帧脱敏且快返无法复用未锁会话；
  2. Safe 删除后不回弹与重读失败处理、慢读中止清忙态；
  3. Mail 700px 容器测量与草稿附件 `CollapsibleRow` 直接移除；
  4. Ledger 窄屏筛选草稿（取消/Esc/遮罩零变更）与导入向导保存映射保留核对/返回与取消失败恢复；
  5. `CrossfadeSwitch` / `MasterDetailPane` / `SwipeActionRow` / `CollapsibleRow` 对其他模块是否无破坏性回归。

### 三、全量独立审查 `mo10` 提交 `7d525c2f..825cd5eb`（`feat/wave-motion`）
- 对照 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`、`tasks/10-ssh-homecli-system.md`、`evidences/10-ssh-homecli-system.md` 及 `t264/report01.md`。
- 重点核对：
  1. SSH（01/15 主机目录→概览、03 右侧工具区渐变不碰终端 DOM、05 主机/转发居中弹窗、06 左侧抽屉、07/13 密钥/已知主机/转发/快捷文本/高亮规则确认与收行、09 传输分类、11 导入两步往返、14 五处排序拖动/键盘一致）；
  2. HomeCLI（05 Space/机器/环境弹窗、07 机器/Space/审查意见安全焦点确认、09 历史筛选、13 环境滑动删除、终端标签切换不卸载实例）；
  3. Versioning（03 保留历史/冲突编辑草稿、07 含删除冲突方案与清除认证确认）；
  4. 插件中心、网关、设置、通知（01/15 发现→详情、03/09 分区与筛选、05/07 邀请/筛选应用/撤销/清空确认、06 通知抽屉互斥、设置页切页保留草稿）；
  5. 注意：`AppShell.tsx` 跨模块切换设置保持 SSH/HomeCLI 终端保活 与 `shell.css` 清理 `.shell-notification-popover` 已由 Lead 另派至 `t26c` 处理，只需记录其余任何真实缺陷！

## 纪律

- 只读审查，不修改任何仓库文件，不运行单测/E2E/构建/lint，不派发子 Agent。
- 严格基于固定提交对象（`git show` / `git diff`），给出文件路径与行号证据，按 P0/P1/P2 分类，并单列待真实浏览器验证项。
- 完成后原子写入 `t26b/report01.md`。
