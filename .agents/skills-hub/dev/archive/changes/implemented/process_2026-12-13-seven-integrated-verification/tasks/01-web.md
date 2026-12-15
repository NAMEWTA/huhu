# 01 Web 1280 动效与收件箱选择

**[已保全原件，复测中](../evidences/01-web.md)，无前置票。** Lead 先在改变交互前保全[失败基线](../spec.md)，记录 `6b67391ec` 与含修复代码的差异。由[原旅程](../../../../../../../../tests/e2e/workflows/ux-motion-budget.spec.ts)定位任务、账本与收件箱。运行需匹配桌面和 Web 构建、独立资料库、私有会话及可辨的前台显示节拍。依据历史命令重建环境，不依赖旧机器的临时脚本。

在仓库根运行。每轮换新目录，保存控制台输出和资源采样。完整 UX12 另见[联合安排](../../process_2026-12-13-program-system-alignment/validation.md)。

```bash
root="$PWD/temp/skills-hub/dev/2026-12-13-seven-integrated-verification/tasks/01-web"
mkdir -p "$root"
run=$(mktemp -d "$root/web.XXXXXXXX")
HUHU_UX12_MOTION=1 HUHU_UX12_OUTPUT="$run/metrics" pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Web 1280' --workers=1 --retries=0 --output="$run/results"
```

- [ ] 原 60 Hz 11 组中 10 组通过。Web 暗色 `task-detail-close-2` 慢帧占 30%，非 GC 长任务还涉及打开详情与收件。按动作、主题和窗口回查首轮与 quiet5、stable5、steady5、normal5。分别记录输入前跨界帧、布局对象、退场、负载和最终可编辑状态。
- [ ] 按[宽度打断](../../../../../../../../tests/e2e/helpers/ux-motion-journeys.ts)先在分栏点击 `cap-uxmotion0`，应见“UX12 收件 0”。steady5 此处出现“UX12 收件 1”。随后才点 `cap-uxmotion1`，约 100 ms 后切到 390 × 844，栈式详情应见“UX12 收件 1”。保留两次断言和返回宽屏操作。
- [ ] 对照 pointerdown、click、实际命中、行重排、焦点、可访问名称、选中 ID、可见层与读回内容。分清驱动、数据和产品原因。需要诊断埋点时另跑。保持原命中条件，完整复验[逐项门槛](../spec.md)，把原件交 02。失败和未复现均保留，不能仅重跑最慢的动作替代整组。
