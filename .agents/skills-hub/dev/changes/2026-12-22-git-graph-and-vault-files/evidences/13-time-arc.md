# B13 · B13 一次拖动覆盖全天 · 验证进展（未签收）

原票：[同名任务](../tasks/13-time-arc.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：official partial red（非当前已通过）。原要求：B2时弧四状态、旋转/吸附、数字时间/手势、原生DST、6图。
- 当前具体收口：旧#473时间字段和TimeArc单测通过，真实Web手势与桌面DST旅程不完整。新全天弧候选不在旧f542；5ebc实际祖先见下；本轮联合没有本票专有真实运行，不能由旧截图签整票。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b13-all-day-time-arc-20261225 → [e1276a9960c55cb0a2b052ca0ff77fcefbaa6484](https://github.com/NAMEWTA/huhu/commit/e1276a9960c55cb0a2b052ca0ff77fcefbaa6484)；tree 846d216cf3303f451a1bad1409ffdf2d0a15037a；Git原始父链顺序 029940048cdac01cc6481e63e2a9ef9da978e7d0；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [e1276a9960c5](https://github.com/NAMEWTA/huhu/commit/e1276a9960c55cb0a2b052ca0ff77fcefbaa6484) 的普通测试登记：tests/e2e/workflows/tasks-motion-combo.spec.ts；登记不代表执行。
  - 叶/直接前置提交 [029940048cda](https://github.com/NAMEWTA/huhu/commit/029940048cdac01cc6481e63e2a9ef9da978e7d0) 的普通测试登记：tests/e2e/workflows/tasks-motion-combo.spec.ts；登记不代表执行。

## 已执行与未执行的真实入口
- #483 无本票独立真实阶段；其它票 scoped pass 不能补齐本票。

## 历史独立回执（用途受限，不替代当前）
[历史 Linux #473](https://github.com/NAMEWTA/huhu/actions/runs/51713427666)，源 fbb9e8e2c6f2cb20a6793ff31a13a98f1038eeee，总结 incomplete；[历史原件](https://github.com/NAMEWTA/huhu/blob/f542d45abaeb841534f616477c29c57863d7afee/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-471-475/473.zip) SHA256 65b290ff78c73012b45115807d2e7a075719e052d6a21ad5b57a5373f94b55be。实际 date-fields 24/24、time-arc 4/4、0 skip；原 Web clock 与 native DST 两真实入口均 incomplete，不签票。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：packages/ui/test/date-fields.test.tsx 与原tasks-motion-combo 真实驱动，已有专门QA。
- 原后续缺口（历史记录，不替代已知新事实）：由现专门 agent推进真实输入和DST、原型；不启动重复旧证据。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。
