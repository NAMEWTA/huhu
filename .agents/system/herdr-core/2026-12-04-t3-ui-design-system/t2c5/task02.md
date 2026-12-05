# task02.md 集成修正第二轮：t3/frame 上 01/02/03 与回归 E2E 失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；topic、manifest 同前
- terminal_address — t2c5；Lead 为 `t2br`
- 当前任务 — task02.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task02.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report02.md
- 前序 — task01 / report01（你的 4 个提交 `61c86812`…`a24ba8d4` 已合入，Lead 验收在 report01 末尾）
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings（`t3/frame`，HEAD 已由 Lead 合入票 03 `f70a8db9`）
- 回告 — 回执发布后终端最后输出一行 `DONE t2c5 task02` 并等待

## Lead 复跑结果（新构建，串行）

T3 专属：9 例 5 过 4 败。回归（-g 选取）：10 例 9 过 1 败。原 5 例中「四主题设置组」与「左抽屉」已通过，层序修正有效。

1. t3-ui-01-controls「T3 共享控件容器断点、焦点与粗指针命中」— 前段已过，现在第 110 行：CDP 触摸点击「标签排列」后 `aria-expanded` 仍为 false（粗指针 44px 命中区 / 菜单触发器）。
2. t3-ui-01-controls「T3 标签关闭槽、390px 滚入与取消归焦」— 第 194 行附近：确认关闭后焦点未落到相邻标签「右边」（tab 已 selected，tabindex=-1，未聚焦）。
3. t3-ui-02-appearance「T3 外观三档密度重开、换 Vault 与失败回退」— 第 85 行：ArrowRight 后「触摸」单选未获焦点（注入前的键盘路径）。
4. t3-ui-03-tables「T3 双表 390px 五种状态与固定操作列」— 第 104 行：`automations-module` 内 `.hu-data-table-message` 命中 2 个（计划目录空态「尚无计划 新建计划」与运行记录加载）。
5. 回归 `tests/e2e/knowledge/layout-tab-menu.spec.ts:211`「U01 窄容器数据表保留表头语义和可键盘滚动的命名区域」— 窗口 500px 时找不到「功能图标栏」里的「设置」按钮：04 按 D3 在 <820px 改为左侧抽屉，旧用例的入口需按新导航更新（保留用例意图：设置→快捷键页的窄容器数据表语义与键盘滚动）。

证据：日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-1234-t3.log`、`/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-1234-reg.log`；回放与无障碍快照 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-1234-results/`。

另：`workbench-baseline.spec.ts` 的 UX15/UX17/F22 需要 `HUHU_U0_DESKTOP_APP`（已构建 Linux 桌面目录），本轮跳过，留到打包验收；无需处理。

## 要求、读写范围、提交、验证约束、回执格式

与 task01 相同（判定根因：产品缺陷修产品，测试错误修测试，不放宽断言掩盖缺陷；只改修正所需文件；中文 conventional 提交，末行 `Refs: Issue #22 集成修正`；不跑 E2E/构建；单测加锁逐个；回执先 .tmp 再 ln 发布，身份字段改为 task02/report02）。

注意第 1、2、3 例可能是产品缺陷（触摸命中区挡住菜单触发、关闭后归焦、单选方向键焦点），先对照票 01、02 的验收条件与 spec A05 判断，再决定改哪边。
