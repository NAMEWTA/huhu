# t2fy · task01.md 执行回执

实施已提交，待 t2dd 集成验证。分支 `batch/seven-focus-regressions`，提交 `b738089f47d0358817a34b7f4463134a80816618`，提交后工作区干净。

- HomeCLI 的 Dialog 在原生关闭后移除 data-closing，React 随后卸载表单。修正 HomecliModule 对这段时间内焦点的判断，使原入口临时禁用时能够等待恢复，并继续尊重用户主动聚焦其他控件。原有切走／未切走两种实际焦点断言保留。
- SSH 的 ConnectionWorkspace 已用右侧 SlideDrawer，符合 UX11。将窄窗测试的左侧预期改为右侧。保留原生取消关闭、返焦面板入口、文件会话保持挂载和内层 cancel 隔离断言。#21 09 与 program C04 的移动入口和返焦约定保持一致。
- Modern Web Guidance 已执行 search 与 retrieve，核对了原生对话框焦点交还与抽屉交互。

## 验证

只读核对了主检出 temp/dev/2026-12-10-seven-release/repairs-b86358598d6b 下两份原失败日志、真实产品入口和测试断言。按派发单，此提交未运行单测、E2E、类型检查或构建。

Lead 在集成检出逐文件复验：

1. `pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx`，关注「关闭启动表单后等待入口恢复可用，尊重用户的新焦点」两种切走状态。
2. `pnpm exec vitest run plugins/ssh/test/connection-drawer.test.tsx`，关注两条「窄窗抽屉」用例。
3. SSH 真机浏览器路径已有 `tests/e2e/workflows/ops-ux11.spec.ts` 的「UX11 独立手机 Web 从右缘打开 SSH 面板，取消结束保留同一终端」，覆盖 Escape、关闭可见性和入口焦点。
