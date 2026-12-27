# 04 桌面常驻、配对管理与健康诊断

[行为规格](../spec.md) · [接入与复用](../design.md) · [顺序与测试口径](../plan.md)

范围为 R1/R3，宿主操作。直接依赖为 [C5.03](03-device-authorization-and-remote-ingress.md)。界面按[原型走查记录](../prototype-review.md)中对应场景确认后落地。

## 文件与职责

修改 `apps/desktop/src/main/{index,engine-supervisor}.ts`、既有 preload 和宿主接口。新增 `plugins/remote-access/src/ui/{PairingPage,RouteDiagnostics}.tsx`，接入 `packages/workbench-app/src/builtin-ui-registry.ts`、健康中心、设置及 `docs/workbench.md`。与 C0.02 共用设置导航，保留网页监听卡片。

原型 `hostPanel` 的审批、收回控制权、撤销和常驻开关。退出保留编辑器冲刷与取消语义，托盘不可用不静默驻留。无头服务保留 CLI 入口。诊断显示路径、最近切换、时延和失败原因。

## 验收

- [ ] 关窗再开只有一个 Engine。保存被否决则不关闭，显式退出无残留。停用后隧道释放，网页仍可用。权限变更读回、失效邀请刷新、撤销失败保留行并可重试。
- [ ] 使用本机临时资料库与内存中继，核对授权失败、重启与回读，记录首个失败和修复原因。

拟新增或扩展的定向入口，分别执行。

- `pnpm exec vitest run apps/desktop/test/tray-lifecycle.test.ts`
- `pnpm exec vitest run plugins/remote-access/test/pairing-page.test.tsx`
