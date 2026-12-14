# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system`
- terminal_address — `t2c6`，本机默认 Core，Lead 为 `t2br`
- task — `task06.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/task06.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report06.md`
- 执行结果 — done，确认基线原有失败，并提交 B06 测试调整的局部撤回。

## 成果与运行指针

| 用例 | 结论与证据 | 处理 |
| --- | --- | --- |
| `editor-s3-parity.spec.ts` · B06：鼠标拖选（段内与跨段）与上下行光标，不错位、不反向、不原地不动 | **本 Change 前已存在。** 带 `5629c521` 的两轮复跑均失败。第二轮的第五次段内拖选中，浏览器坐标预言机返回非空，实际选区长度仍为 0。Lead 的 0.0.2 基线也是同一断言及结果。基线日志的制品指纹为 `28868215ebbc`，检出基准 `23e6baf1` 与该指纹之间只有 Change 文档和视觉验收入口差异，应用源码和该 E2E 文件相同。11 月 24 日日志还记录过相同断言失败。 [第二轮复跑日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e-rerun2.log#L93) · [第二轮轨迹](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/rerun2-results/knowledge-editor-s3-parity-11d34-（段内与跨段）与上下行光标，不错位、不反向、不原地不动/trace.zip) · [基线日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/baseline-check.log#L15) · [旧全量日志](../../../../../../temp/skills-hub/dev/2026-11-24-issue-inventory/runs/final/e2e.log#L702) | `95f3637f` 将这一条用例恢复到基线内容。清空状态和坐标的试验性改动未修复原次失败，也没有独立验收价值。 |
| `editor-s3-parity.spec.ts` · B07 键盘操作列表、代码块和表格，并原生拖放正文 | 第二轮同一候选上通过。B07 测试内容与撤回前逐字节一致。 [第二轮通过记录](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e-rerun2.log#L14) | 保留 `5629c521` 中独立的 B07 改动。 |
| `hybrid-search.spec.ts` · M06 真实桌面向量召回限定作用域，来源修订变更后立即排除旧命中 | Lead 已在基线验证通过，并确认集成检出缺少忽略的 `vec0.so`。补齐后单例运行通过。 [基线通过记录](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/baseline-check.log#L12) · [集成检出复跑日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/m06.log) | 记录 Lead 的复核结果。 |

## 已运行与未运行的验证

- 更改文件的 `oxfmt --check`、`oxlint -c oxlint.json` 和 `git diff --check 95f3637f^ 95f3637f` 通过。逐字节核对本条 B06 与 `23e6baf1` 相同，同文件其余内容与撤回前相同。
- 本次撤回未运行 E2E、单测、构建、打包或全仓检查。单份 E2E 局部恢复无对应产品单测。B06 按 Lead 补充约定记录基线证据后结束本次追修。

## Lead 验收

- 2026-12-05 Lead 确认：B06 为基线既有缺陷（`final/baseline-check.log`），撤回无效修改 `95f3637f` 合理。t2c6 全部任务验收，manifest 记 `done`，回收。
