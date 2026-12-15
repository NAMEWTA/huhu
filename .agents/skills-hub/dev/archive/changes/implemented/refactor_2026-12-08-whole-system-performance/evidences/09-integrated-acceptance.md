# 09 · Windows 联合测量

[原票](../tasks/09-integrated-acceptance.md) · [协议](../validation.md) · [校准](01-baseline-and-invariants.md)

## 2026-12-14 校准结论

5b41be61a 的原件在 temp/skills-hub/dev/2026-12-08-whole-system-performance/tasks/01-baseline-and-invariants/win-mixed-calibrate-r3/。按 business/samples.ndjson 的预定发起和结束计算，最大调度迟滞 12.47 ms。6 个搜索耗时 1877–8063 ms，附件 44992 ms，保存 47191 ms，提醒 55310 ms。各自期限为 250、2000、1000、2000 ms。业务结果 9/9 正确，按时 0/9，没有一组可计入按时正确吞吐。单组校准不足以估算持续容量 G、区间或长期稳定性，不能推定容量为零。

resources/samples.ndjson 的第 359 次扫描中，两个桌面子进程各缺 privateBytes 一次，之后均已退出。summary.json 显示 skipped、failures 和 regressions 均为 0，missing 为 2。保留采集器 incomplete，不能用零、工作集或前值代填私有字节，也不作 PSS 比较。此轮提前登记 30 秒，未放宽任何动作期限。第一次通知失败和第二次起点已过均保留。

## 各路径的证据边界

- [02 检索](02-scoped-search.md)与 [03 监听](03-vault-watch-receipts.md)分别核对实际可见集合及写后回执。未用微测替换路径检查，监听的错版负向读数保留。
- [04 任务](04-task-detail-and-lists.md)的千条列表记录只说明交互正确。[05 图](05-task-graph.md)的星形 4000 边中位 4.85 到 0.15 ms 只含图构造，未计布局绘制。
- [06 Web 与触控](06-web-h5-and-event-delivery.md)、[07 审计](07-external-audit.md)及 [08 终端和定时](08-terminal-ssh-and-automation.md)按各自输入报告。禁止将不同入口、构建或不同图形的局部收益相加或相乘。

整合复算及同一候选的公共验收尚未完成。

## 独立复核 · 交回待验

[原票](../tasks/09-integrated-acceptance.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dn/report01.md)

2026-12-14。已核对独立复核范围与原件。只读复算得到相同的 0/9 和缺两次读数，确认星形差值；P03 有效分类区间下界未过噪声，不能签收为收益。已展开引用菜单失效路径待验证。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### 复核跟进

t1dn 的已打开引用菜单建议已由 5d97039e4285784cddc31c0a27a8e4cd112f06f9 落地。菜单跟随候选刷新，拒绝失效选择，保留现有编辑器及草稿，实测指针见[整体第二十六轮](../../process_2026-12-13-program-system-alignment/program.md)及 tasks 的 task-references、editor 的 compact-agent-highlight 与 sp6。对账的 0/1,000/10,000 三档见[04](04-task-detail-and-lists.md)。F11 未开 ASSERT_ACTIVITY，冷读不满足每轮少于 25 次读取，不能归为稳定低成本。
