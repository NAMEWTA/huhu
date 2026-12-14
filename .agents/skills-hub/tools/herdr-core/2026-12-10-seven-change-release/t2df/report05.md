# Task05 · AW3 并发草稿保存

提交 `7b227b707fa864f7531a361c2cb1d0f9c5e247bb`，分支 `batch/seven-automation-ui`。

79bc4620 的扫描用例使用高级 Cron。test.trace 记录了依次点击「按当前修订继续编辑」和「保存调整」（342、343），之后轮询仍读到另一端的指令与并发上限 2。该 trace 未收录渲染进程的写请求和回执。用相同表单原生点击回归，修复前捕获到零个 update 调用。详情同时渲染了其他触发方式的空必填字段，原生约束校验拦截了提交。

新建和详情共用触发字段选择规则。详情依据草稿和当前策略投影显示适用字段，在提交时也排除当前方式不适用的字段。显式采用当前修订后沿用本地草稿，按同一 planId 和新 revision 仅发送改过的字段。

## 已测

`/tmp/huhu-seven-run 12 pnpm exec vitest run plugins/automations/test/motion-adoption.test.tsx`，最终提交 10/10 通过。新增两例覆盖固定和可编辑触发方式。原生点击捕获单次 update，expectedRevision=r2，补丁仅含本地指令；另一端的并发上限在表单为 2，模拟 completed 回执后重新读取一次。git diff --check 通过。

## 未运行

新提交的桌面 E2E 交 Lead 定向执行 `tests/e2e/workflows/automation-center.spec.ts` 的「AW3：扫描预览无写入，关闭保护和并发冲突保留原输入」，以实际引擎读回本地指令和另一端并发上限 2 为准。Lead 已回告 79bc4620 的 AW2、AW4 来源返回和 AW3 在途退出通过。未运行全量检查。
