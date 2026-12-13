# 开发交付与归档

插件启停按清单与资料库偏好决定，覆盖冷启动、依赖确认、外部插件信任和撤权。默认启用笔记、任务和自动化。

- [复核前候选 6b67391ec](https://github.com/NAMEWTA/huhu/commit/6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d)。目标分支 `batch/seven-validated-patch`。2026-12-13 用户明确由本人后续决定合入 main 与正式发布。本轮按开发范围归档，版本文件中的 0.0.4 为候选号。
- [开发认证与六项修复](../process_2026-12-05-program-issues-21-24-25/review-closure.md)。
- [独立 GPT 6.3 Astra xhigh 开发复核](../../../../../system/herdr-core/2026-12-12-seven-independent-review/t2rj/report01.md)。分票记录保留当时的过程状态，复核发现及后续结论以本页和批次结果为准。
- [复杂验证](../../../../changes/2026-12-13-seven-integrated-verification/plan.md)独立安排。Web 1280 动效预算未通过。未做人工手操。A01 第二台实体电脑与 G05 Android Chrome、iPhone Safari 真机证据当版豁免，同机独立网络与 Chromium 仿真均单列。
- 归档到 `feature_2026-12-05-issue-25-plugin-default-enabled`。

[批次实测、失败、复验与未运行项](../process_2026-12-05-program-issues-21-24-25/evidence.md)。

## 分票记录

| 验收票 | 开发记录 |
| --- | --- |
| [01 插件作者声明默认启停](tasks/01-manifest-default-contract.md) | [实施证据](evidences/01-manifest-default-contract.md) |
| [02 按 Vault 读取选择并协调启动](tasks/02-preferences-and-startup-reconcile.md) | [实施证据](evidences/02-preferences-and-startup-reconcile.md) |
| [03 管理意图、依赖确认与业务调用准入](tasks/03-management-projection-and-dependencies.md) | [实施证据](evidences/03-management-projection-and-dependencies.md) |
| [04 安装外部扩展并独立核准运行](tasks/04-external-install-and-trust.md) | [实施证据](evidences/04-external-install-and-trust.md) |
| [05 确认插件中心交互原型](tasks/05-plugin-center-prototype.md) | [实施证据](evidences/05-plugin-center-prototype.md) |
| [06 在桌面与 Web 显示插件意图和运行结果](tasks/06-plugin-center-ui.md) | [实施证据](evidences/06-plugin-center-ui.md) |
| [07 在真实工作台、外部工具和定时回调中验证启停](tasks/07-fixtures-and-e2e-regression.md) | [实施证据](evidences/07-fixtures-and-e2e-regression.md) |
