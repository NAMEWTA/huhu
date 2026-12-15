# 02 从收件转任务到跨端保存和返回

[Windows 联验结果](../evidences/02-workbench.md)。[共同规格第 3 节](../spec.md) · [工作台动效](../../feature_2026-12-12-workbench-ui-ux/motion.md) · [七项 Web 原失败](../../process_2026-12-13-seven-integrated-verification/tasks/01-web.md)

**前置。** 本批无其他组合票前置。先保留七项 01 的原触发条件。真实联验需工作台 02、03、04、05、06、07、12、16 的相关界面和授权状态。性能 04–06 有采纳项时换到相同交互版本复核。此票不要求先完成性能总评。

**执行。** 收件和任务负责人共用记录 ID 与转换意图，Lead 驱动桌面、独立 Web 及触摸端。[收件操作](../../../../../../../../tests/e2e/knowledge/compact-inbox.spec.ts) · [任务旅程](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts) · [网页宿主](../../../../../../../../tests/e2e/workflows/web-host.spec.ts) · [壳层](../../../../../../../../tests/e2e/workflows/ux-shell-workbench.spec.ts)。缺少的跨端步骤补到现有工作流，拟用例“收件转换重试后在窄屏返回原任务”。

- [ ] 另取一条收件，按 [U06](../../feature_2026-12-12-workbench-ui-ux/tasks/06-inbox.md) 转入自定义档案类型。经 [U04](../../feature_2026-12-12-workbench-ui-ux/tasks/04-notes.md) 编辑字段和正文，子目录新建笔记、普通文件并添加附件。对照文件树、跨端读回、返回和重名失败。核实档案目录、来源链接与附件权限，不能重复建档或误归档。
- [ ] 默认、显式启用和重新停用插件，检查桌面及[手机加号](../../feature_2026-12-12-workbench-ui-ux/prototype/index.html#phone-quick)的可达操作。启用 Inbox 后快速捕获，模拟转换回执丢失再重试。只存在一条对应任务，收件状态、卡片和计数同步。
- [ ] 由授权 Web 打开该任务，前插新行、切父分类、展开依赖图再返回。跨 819、820、821 及 390px，检查选择、焦点、中文合成、草稿、九点命中与返回。保存后另一端按 ID 读回。断线恢复回放不重复，撤权后无旧事件或离线写入越权。
- [ ] 正常、逆向打断和减少动效按[确认范围](../../feature_2026-12-12-workbench-ui-ux/prototype-review.md)逐帧复核。另用未改语义的 UX12 千条夹具核对任务、账本、收件箱整组，不能用此组合流程代替性能样本。保留输入时刻、选中 ID、反馈帧、可编辑和读回证据。
