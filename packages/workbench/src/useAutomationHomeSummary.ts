import type { PlanListPageSchema } from "@huhu/contracts";
import { useQuery } from "@tanstack/react-query";
import type { z } from "zod";
import { useEngine } from "./engine-client/react.js";

type Page = z.infer<typeof PlanListPageSchema>;

export function useAutomationHomeSummary() {
  const engine = useEngine();
  return useQuery({
    queryKey: [engine.vaultId, "automations.plans.list", "home-widget"],
    queryFn: async ({ signal }) => {
      let enabled = 0;
      let blocked = 0;
      let next: Page["plans"][number] | null = null;
      let cursor: string | null = null;
      do {
        const page: Page = await engine.call("automations.plans.list", { limit: 100, ...(cursor && { cursor }) }, { signal });
        for (const plan of page.plans) {
          if (plan.state === "retired") continue;
          if (plan.intent === "enabled") enabled++;
          if (plan.state === "blocked") blocked++;
          if (plan.state === "scheduled" && plan.nextAt && (!next?.nextAt || plan.nextAt < next.nextAt)) next = plan;
        }
        cursor = page.nextCursor;
      } while (cursor);
      return { enabled, blocked, next };
    },
  });
}
