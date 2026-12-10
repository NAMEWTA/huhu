# task08 · UX10 账本行菜单与 UI04 作者契约

分支 `batch/seven-ux10-ledger-author`，基线 `760caa608f9e458f11b4f24f2acb086d5eee5cf8`。提交均限于 Ledger 和对应测试。

## UX10 流水菜单

- 修复 `a06bb968e609854f0a2db12423dd28028517a709`。失败轨迹中，搜索输入后约 14 ms 按 Enter，约 32 ms 开始定位「复制」。菜单可见但等待指针命中时脱离 DOM。220 ms 搜索防抖提交新查询键，未返回数据期间 DataTable 进入 loading 并卸载旧行及菜单锚点。查询完成后同一流水重新出现。定向回归控制这段时间窗，在旧实现上复现了按钮被卸载。 [原日志](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ux10-mail-ledger.log)
- 在同一 Vault、账本、页和其他筛选条件下切换文本搜索时保留上一份已确认行，显示正在更新。新结果仍按真实 `record.id` 对账，保留仍匹配行的菜单锚点。复制请求按当前流水及修订提交。原端到端旅程的 Enter、真实指针、撤销与存储断言保持原样。
- Lead 在整合制品 `3fdac771` 实测从原行完成复制、两次撤销及最终删除，桌面段通过。公开端随后在 `host.configure` 返回缺能力，报表下钻尚未验收。

## UI04 账本作者面

- 迁移 `79de854b6a16aeeb0d256276c67f69014a4c1563`。文件选择采用共享 Button 打开真正的文件选择器，保留文件拖入、来源识别及步骤返回焦点。类型与账户多选采用共享 AnchoredPopover 和清除、完成操作，收起后焦点回到发起按钮。行尾、筛选标签和日历按钮使用公共尺寸，记账表单用共享紧凑布局，清理 Ledger 自定义控件覆盖及单独的淡入规则。原审计的 15 个触发点均已处理，最终生产审计待 Lead 运行。 [原审计](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ui08-production-audit.log)
- 测试提交 `335b4171d6146f463c32e6bde56130c720e12ea0` 在实际预览、取消旧预览调用后断言换源。L3 独立 Web 旅程以键盘打开真实文件选择器，继续验证四类账单、重复项、导出和步骤焦点。

## 验证

- 持共享锁运行 `pnpm exec vitest run plugins/ledger/test/motion-adoption.test.tsx`。菜单回归先红后绿，最终头 15/15 通过。`git diff --check 760caa60..335b4171` 通过，指定检出干净。最终单测有 DataTable 异步更新的 `act` 提示。
- Lead 待验 `tests/e2e/workflows/ledger-ux10.spec.ts` 的公开端，`tests/e2e/workflows/ledger.spec.ts` 的 L3、L5 和 U05 多选筛选，以及最终 Ledger 作者审计、定向类型和样式检查。实施者未运行这些验证。

## UX12 交接

- 图片头图原制品 `6658fd8d` 有明暗各 40 个完整滚轮窗口。四组业务反馈 P95 33.5–33.8 ms，慢帧和非 GC 长任务均为 0，按滚轮单独的 rAF 口径采集。 [重试日志](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ux12-image-retry.log)
- Lead 两轮分组验证各 240/240 匹配呈现。打开 P95 74.525–81.145 ms、75.246–80.760 ms，关闭 P95 48.216–54.640 ms、50.608–55.315 ms。两轮打开各 120 个非 GC 长任务，关闭各 0。Lead 决定保留分组，打开性能预算继续处理。 [第一轮](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/grouped-rows.log) · [第二轮](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/grouped-repeat.log)
