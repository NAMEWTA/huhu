# 04 从命令行启动后，在正确的位置找到原终端 · 验收报告

**整合验收通过（Linux，自动化部分），实机独立服务器与邀请 Web 部分未验证。** 实现位于 `hc/core`：`0b1ea847`（外部会话发现与归属）、`b7f5d96a`（标签修正）、`533aeeaf`（受控任务标识），视觉对齐在 `cf501e23`、`084c2af2`、`74e142ea`，均已合入最终候选。

## 分支与整合验证（2026-12-04，Linux，Lead）

| 条件 | 结果 |
| --- | --- |
| 归属判定（最深目录、同名前缀、嵌套仓库、另一台同路径） | 「hc04 独立 HC 启动匹配同机检出，单独归入与保存目录均继续原终端」通过：独立 RPC 启动的终端只在同机唯一最深检出命中，其余进入该机「未归类」。 |
| 同目录保存、单项归入、自然退出 | 「P04 同目录派生保存与最后退出」与 hc08「A4 保存远端同目录后重试原回执，自然退出只收起未保存组」通过：重复保存仍为一个 Space，未保存组随最后退出收起，已保存 Space 保留。 |
| 目录外显式归入 | hc08「A3 A6 A9 归入目录外的远端 Shell 后，文件等待明确检出且继续原进程」通过：归入后显示实际路径，文件工具要求选择有效检出，原进程身份不变，无终止入口。 |
| A15 全部会话组合筛选与分组 | 「hc04 A15 A18 全部会话组合筛选、分组计数、原终端定位与离线状态」通过：搜索、待处理与机器取交集；两种分组下 `data-agent-id` 集合一致；点击附着原地址；两种清除动作分别保留搜索与分组；窄窗键盘可完成，期间无 run/kill。 |
| A18 状态标记 | 同一用例核对四组标题与计数、父子行各自状态、断线待核对到重连后的实际状态。强制颜色只核对了环形边框与菱形旋转的 CSS，未做强制颜色截图。 |
| 受控任务来源 | `533aeeaf` 只投影引擎已核实的 `controlled`／`dispatchOwned`；定向单测 `target-workspaces.test.ts` 20 项、`workbench-motion.test.tsx` 通过，homecli-machines 25 项全过。[运行](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-15/summary.txt) |

整合头 `92475f36` 上 homecli 六个 spec 47 项全部通过。[运行](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/int-09/summary.txt)

## 视觉对照

`stage3-sessions`、`stage3-sessions-dark`、`stage3-unclassified` 在第七轮无 P0。剩余 P1：「优先级」选中描边、父会话行末展开箭头、Pi 程序图标与行距。[第七轮评审](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r7/b2.md)

## 未验证

- 独立测试服务器与真实复杂工作树的最深归属；跨 Vault 在邀请 Web 与离线缓存中的不可见性。
- A18 系统强制颜色截图与读屏实测。

[任务与验收条件](../tasks/04-external-sessions.md)
