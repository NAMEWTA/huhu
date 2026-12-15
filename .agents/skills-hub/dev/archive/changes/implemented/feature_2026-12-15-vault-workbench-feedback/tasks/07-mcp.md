# 07　MCP 管理随库默认启动

[实施记录](../evidences/07-mcp.md) · [S3 规格](../spec.md#s3) · M1、M2。见[原始反馈](../brief.md)、[现状与复用依据](../baseline.md)及[统一约束](../plan.md#rules)。

直接依赖　无。

只切换内置清单默认值及依赖该值的测试、文案与网关说明。沿用插件选择、状态查询和恢复默认入口。保留服务与插件独立开关。

## 计划验收场景

下列为规划时的场景。实际运行范围、观察结果与限制见本票[实施记录](../evidences/07-mcp.md)与[整合报告](../evidence.md)。

- 新库未设置时插件中心显示默认启用，实际管理入口就绪。去掉测试中强制开插件的前置步骤，模拟启动失败得到真实状态。
- 库 A 主动关闭后重启仍关闭，库 B 不受影响。A 恢复默认后重新激活且来源为默认。
- 对比监听、来源批准、工具发布与令牌状态，未新增授权或端口，既有停用撤权仍生效。

## 验证入口

- 现有单测入口为 `packages/workbench/test/plugin-center.test.tsx`。另核对 `packages/kernel/test/mcp-sources.test.ts`。按改动补行为用例。
- 在 `tests/e2e/workflows/plugin-cold-start.spec.ts` 补充或调整“MCP 管理默认启用且不代开服务”，由 Lead 串行执行。以界面操作和实际副作用为准。
