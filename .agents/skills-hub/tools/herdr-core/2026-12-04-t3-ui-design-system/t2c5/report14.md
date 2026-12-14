# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task14.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task14.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report14.md
- 执行结果 — done，四项均已处理，单测和真实应用复验待验证锁释放

## 成果与运行指针

`t3/frame` 提交 `74beeb89`、`e2c5099b`、`6195ace6`。上轮全量日志中 #333 通过，#300、#359、#364 均标记为跳过。本轮的 `HUHU_HOMECLI_HC_BIN` 启用了后三例。 [上轮全量日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log) · [本轮全量日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final2/e2e.log)

| 编号及用例 | 根因、证据及处理 | 提交 |
| --- | --- | --- |
| #333 · `shell.spec.ts` · 保险箱：窄窗创建三账号，保存回执丢失与编辑冲突 | trace 已通过三账号、冲突回执、详情焦点和单栏惰性检查。在打开条目后约 55ms 即按下「返回条目」，随后原条目行未聚焦。该 trace 未捕获按键后的活动元素，故实际抢焦链路待复验。基线已有 `MasterDetailPane` 在动画 `ready` 后强行聚焦详情标题的路径，可覆盖已到返回按钮的焦点。`4eefe740` 只修改了颜色，Core 环境变量也未进入该焦点路径。按 Lead 确认，延迟回调现在保留已在详情中的焦点和已经移动到其他控件的焦点，补一条首帧前聚焦返回键的回归。E2E 增加「详情已关闭」断言，保留原条目归焦要求。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/shell-保险箱：窄窗创建三账号，保存回执丢失与编辑冲突/trace.zip) | `74beeb89`、`6195ace6` |
| #359 · `shell.spec.ts` · homecli 递归分栏在两个 Space 隔离，终端身份、比例和收起的会话在重开后保留 | 六个分栏及回显已通过，首个失败发生在新建 Space 表单。票 05 增加了「当前工作目录」和「复制工作目录」，导致页面级部分匹配同时命中三元素。新建表单的字段定位已限定在「新建 Space」对话框并精确匹配。该入口直接走 `openNewSpace`，`93baefc4` 改动的 Space 操作菜单归焦未参与。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/shell-homecli-递归分栏在两个-Space-隔离，终端身份、比例和收起的会话在重开后保留/trace.zip) | `6195ace6` |
| #364 · `shell.spec.ts` · homecli 变更审查（ACC-AG-10） | Core 已连接，已选中「审查.md」，快照有差异标题与三行数据，浏览器报告标题隐藏。票 05 将审查从工作区正文移入 16–22rem 的辅助栏，原 18rem 文件列加固定行高的横排可将差异列挤到零宽。`93baefc4` 的菜单归焦路径未参与。按原型右侧工作区工具的单列结构，复用 `hu-stack` 纵向呈现文件列表与差异，两部分使用可用全宽，保留原 E2E 的显示、加意见和终端发送校核。 [失败快照](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/shell-homecli-变更审查（ACC-AG--68868-会话终端收到文本并标记已发送；非-Git-目录给出说明/error-context.md) · [票 05](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/05-homecli-ssh-workspaces.md) · [原型右侧工作区工具](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype/views.js#L88) | `e2c5099b` |
| #300 · `perf.spec.ts` · 终端吞吐：10 MiB 输出期间界面输入响应 p95 ≤ 100 ms | 基线已有夹具前置问题。夹具换成私有 `XDG_RUNTIME_DIR` 后仍继承宿主 Wayland 环境，Electron 报 `Failed to connect to Wayland display: No such file or directory` 并退出。清理附件记 `coreStarted=false`，未建立终端或采样。复用 `isolatedRuntimeDisplayArgs`，配合本机已有 `DISPLAY=:0` 走 X11，保留私有 runtime、原测量和 p95 预算。 [失败 trace 与清理附件](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/perf-终端吞吐：10-MiB-输出期间界面输入响应-p95-≤-100-ms/trace.zip) | `6195ace6` |

## 已运行的验证

- 核对四份 trace、对应失败快照、两轮日志、基线源码与相关提交。检查了全量 runner 的显示环境和 #300 的清理附件。
- 五个改动文件的 oxfmt、`oxlint -c oxlint.json` 和 `git diff --check` 均通过。

## 未运行的验证

全量 E2E 持有验证锁。定向单测待按文件加锁运行 `packages/ui/test/master-detail-pane.test.tsx`、`plugins/safe/test/personal-workspace.test.tsx`、`plugins/homecli/test/workbench-motion.test.tsx`。新增首帧归焦用例尚未运行。此次未运行 E2E、构建、打包和全仓检查。

## 阻碍与接续

Lead 在包含两个产品修正的新构建上复跑上表四例，沿用本轮 Core 配置。#333 同时核对单栏详情确实关闭和原行归焦。#364 核对审查列宽、三行差异和终端发送。#300 先核对 Electron 能启动并完成真实终端测量，再按原预算判断 p95。

## Lead 验收

- 2026-12-05 Lead 收到 `74beeb89`、`e2c5099b`、`6195ace6`。在 `55d4e8b6` 重建后定向复跑 #300、#333、#359、#364 全部通过（`temp/dev/2026-12-04-t3-ui-design-system/final3/rerun.log`），最终候选全量 E2E 同样通过。manifest 记 `done`。
