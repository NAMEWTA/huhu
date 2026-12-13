# 01 Web 1280

Lead 在固定构建和隔离资料库下执行 `HUHU_UX12_MOTION=1 pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Web 1280' --workers=1`。按原 artifact-commands 补齐环境，分开记录 CPU 压力、虚拟显示和竞争时段。

对照 quiet5、stable5、steady5、normal5 各轮。steady5 期望「UX12 收件 0」却得到「UX12 收件 1」。记录实际 pointerdown/click、记录 ID、重排、选中项与详情，区分产品和夹具。保留键盘、读屏语义和实际命中断言。以 spec 的整组结果为准。
