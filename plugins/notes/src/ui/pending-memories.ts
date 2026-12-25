import type { KnowledgeCapabilityOutput } from "@huhu/contracts";
import { useCapability, useEngine } from "@huhu/workbench";
type Result = KnowledgeCapabilityOutput<"knowledge.search">;
export const reviewQuery = { view: "memory", query: "*", reviewOnly: true, limit: 20 } as const;

export function usePendingMemories(enabled: boolean) {
  const engine = useEngine();
  const allowed = enabled && engine.endpoint.host.kind === "desktop";
  const result = useCapability<Result>("knowledge.search", reviewQuery, { enabled: allowed });
  if (!allowed || result.error || !result.data || result.isFetching) return 0;
  const count = result.data.hits.filter(({ trust }) => trust.status === "candidate").length;
  if (result.data.nextCursor || result.data.budget.budgetExceeded) return count ? count + "+" : "未计完";
  return count && result.data.index.partial ? count + "+" : count;
}
