# 08 自动化整理

Windows，2026-12-14。0dbb5fae0 用调度器发生的手动标志区分立即执行和计划时槽，空整理不再转到提取，按完整范围判断时间和去重会话数。沿用一条初始暂停的内置计划、3600 秒和 60 分钟宽限。资料库与自动化中心联调对应 [U11](../../feature_2026-12-12-workbench-ui-ux/evidences/11-automations.md)。

定向原件见同一批次 [W07](07-consolidation.md) 的 win-jobs，3/3。覆盖空整理不调用模型、同一手动发生幂等、暂停与撤销在途任务、重开、索引唤醒和超预算。原测试中依赖整理落入提取的模型在途操作已改为显式提取。win-delay 是由受控时间驱动的真实资料库测试，尚不能代替完整调度与双入口联验。后续子批版本、过期租约和调度时间线仍待复验。未签收。

2026-12-14。f7aa7883b 的 [独立复核](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d9/report01.md) 提出回执失联与自建计划归属的静态缺口，待用例核实及修复。

## W08 测试第二批 · 交回待验

[原票](../tasks/08-automation.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report10.md)

2026-12-14。已核对派遣、提交范围和 git show --check。071ea6438 新增 6 个调度场景、3 个真实入口场景。晚到输入、回执恢复和展示需复验。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## W08 引擎与契约 · 交回待验

[原票](../tasks/08-automation.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report11.md)

2026-12-14。已核对派遣、提交范围和 git show --check。d56aab4c4 按发生核实发布凭据，计划与上次完整归档时间接入契约，UI 待主线处理。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

2026-12-14。原件 tasks/08-automation/。win-clock 首轮 1/10。空提取通过，其他九项遇到提取死信。1200 字节输出上限下，按原夹具完整字段、哈希长度和英文标签估算，5 条候选约 2284 字节，2 条约 934 字节。win-clock-r1 将返回候选的提取拆为两条一批，保留原业务限制，暂停双入口和晚到第八条两项通过，另八项按名称过滤。096baa086 另将同批编号和实际完成时刻随发生写入，移除事后查代次的实现，需复测。

## 第二次整合 · Windows

主线 d4f07317f1e868389a3da79e78b957e9f0fb00a8。原件 temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/merge-wiki2/，argv、head、tree、run.log 和 exit 按子项存放。初始树 830c98a29604373572d54e57fde35ed33f3c9a20 中 detail 17/17、automotion 17/17、contract 16/16 通过，automations 类型通过，notes 类型发现整理记录仍读已移除字段。改为按受阻原因给出操作提示，补测凭据缺失时禁止运行及查看记录。提交树 cf1facfb29f2e693b74ad9082988571146adec08 的 detail2 18/18 和 notes2 类型通过，后一处修正没改自动化和契约。引擎复验和产品入口另记。

### Windows 完整时间线复验

43220654da9ba424a61c8a00a30487777772c2cd 下 win-clock-r2，pnpm exec vitest run plugins/notes/test/knowledge-archive-schedule.engine.test.ts --reporter=verbose，10/10，515.64 秒。W08 的 48 小时暂停与双手动入口，23:59 和 24:00 边界，跨作用域去重与时钟回拨，空提取，第六个耗尽预算和次日续跑，含晚到新提取，都已实测。已提交、无变化、停止重试三类丢回执重启后核对同一发生；仅受理但未发布不借用旧成功；部分来源不推进全计划成功时间。原件在本成员临时任务目录 08-automation/win-clock-r2/。端到端展示与联合验收另计。

### Windows 整合回查 · 2026-12-15

knowledge-archive-schedule.engine 10/10。定时器委托真实引擎，A5 逐项控制时钟，详见本票 win-clock-r2。knowledge-plans、memory-maintenance 与两个中心相同发生的回查均通过。未把时钟推进视作多日自然驻留。

按[联合异常账](../../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)追到 integration/windows-1214/freeze-92ea5b2a9/08-audit/results.json 的文件和 refs，以及 mapping/rows.json 的完整标题、首次结果与复测。跨构建只沿用未受后续改动影响的断言。
