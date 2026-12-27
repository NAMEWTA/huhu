import { tGateway as g } from "@huhu/workbench";
import type { ToolPlan } from "./tool-directory.js";

export function ToolPolicyImpact({ plans, targets }: { plans: ToolPlan[]; targets: ToolPlan["targets"] }) {
  return (
    <>
      <h3>影响预览</h3>
      <p>
        将开放 {targets.filter(({ before, after }) => !before && after).length} 项 · 将关闭{" "}
        {targets.filter(({ before, after }) => before && !after).length} 项 · 状态不变{" "}
        {targets.filter(({ before, after }) => before === after).length} 项
      </p>
      {plans.map((plan) => (
        <p key={plan.kind}>
          {plan.kind === "builtin"
            ? `网关策略版本 ${plan.input.expectedRevision}`
            : `外部发布策略版本 ${plan.input.expectedPolicyRevision}`}
        </p>
      ))}
      {plans.length > 1 && <p>网关工具授权和外部 MCP 发布分别保存。一个范围已保存后，另一个范围仍可能需要重试。</p>}
      <ul aria-label="明确的工具范围">
        {targets.map((target, index) => (
          <li key={`${index}:${target.name}`}>
            <code>{target.name}</code> · {target.source}
            {target.scope && ` · ${g.scope[target.scope]}`}
            {target.risk === "high" && " · 高风险"} · {target.before ? "开放" : "关闭"} →{" "}
            {target.after ? "开放" : "关闭"}
          </li>
        ))}
      </ul>
    </>
  );
}
