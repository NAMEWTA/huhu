# 15 · 经 HomeCLI 把项目工作派到 HC 上的 Pi

让 B 把开发交给项目 D，在真实终端办理后带证据回到原分支。

**直接依赖**　[07](07-collaboration-and-work.md) Task 执行键、授权与回执。

**实现边界**　负责 HomeCLI 的 Pi 受控派遣、工作树范围、受理证明、答复、停止和远端回读。沿用 `DispatchProvider`、`AgentDispatchStore`、Herdr 客户端与执行回执。复核 Tasks 特定 provider 限制。保留 plugin:tasks 独占和现有项目默认值。

[产品规格](../spec.md) P13、P18、P28 · [项目端协议](../dispatch.md) · [工具边界](../tools.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 本机和授权远端从真实 HC 取得完整地址、原生会话、输入受理和范围内 diff。演示 A→B→D 跳转、接手和报告。
- [ ] 写入 Core 后无原生证明、伪造终端输出、同名异机、工作树变动、受理丢失、撤授权和不可达时不重复启动、不改投。
- [ ] 追问、停止和抢占回原目标。拒绝交接恢复原归属。范围外写入失败，保留有未保存改动的工作树。

**验证**　[验收矩阵](../validation.md) T11、T13、T23。拟增定向用例 `plugins/homecli/test/pi-dispatch.test.ts`。Lead 在拟增 `tests/e2e/workflows/bots-hc.spec.ts` 核验「HC 接收证明与 Pi 项目回件分开」。

[返回 #29 实施计划](../plan.md)
