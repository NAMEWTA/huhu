import { z } from "zod";

export const DerivedSpaceSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  root: z.string().nullable(),
  machineId: z.string().nullable(),
});
export type DerivedSpace = z.infer<typeof DerivedSpaceSchema>;

export const AgentActivity = z.enum(["running", "waiting", "action", "done", "idle", "ended", "unknown"]);
export const WorkbenchAgentSchema = z.object({
  id: z.string(),
  sessionId: z.string().nullable(),
  parentId: z.string().nullable(),
  address: z.string().nullable(),
  provider: z.string(),
  title: z.string(),
  activity: AgentActivity,
  completedAt: z.number().optional(),
  machine: z.string().nullable().optional(),
  machineId: z.string().nullable().optional(),
  spaceId: z.string().nullable().optional(),
  cwd: z.string().optional(),
  offline: z.boolean().optional(),
  currentCwd: z.string().optional(),
  checkoutRoot: z.string().optional(),
  branch: z.string().optional(),
  external: z.boolean().optional(),
  controlled: z.literal(true).optional(),
});
export type WorkbenchAgent = z.infer<typeof WorkbenchAgentSchema>;

export const LiveTerminalsSchema = z.strictObject({
  coreId: z.string().nullable(),
  spaces: z.array(DerivedSpaceSchema),
  agents: z.array(WorkbenchAgentSchema),
  retired: z.record(z.string(), z.enum(["ended", "invalid"])).optional(),
});
export type LiveTerminals = z.infer<typeof LiveTerminalsSchema>;

export type Activity = WorkbenchAgent["activity"];
export const activityLabels: Record<Activity, string> = {
  action: "等待输入",
  done: "未读完成",
  idle: "空闲",
  running: "运行中",
  waiting: "待命",
  unknown: "待核对",
  ended: "已结束",
};
export function agentActivity(agent: Pick<WorkbenchAgent, "activity" | "offline">): Activity {
  return agent.offline && agent.activity !== "ended" ? "unknown" : agent.activity;
}

export function needsAction(agent: WorkbenchAgent) {
  const activity = agentActivity(agent);
  return activity === "action" || activity === "done";
}

export function displayAgent(agent: WorkbenchAgent, seen: ReadonlyMap<string, number>): WorkbenchAgent {
  return agent.activity === "done" && agent.completedAt !== undefined && seen.get(agent.id) === agent.completedAt
    ? { ...agent, activity: "idle" }
    : agent;
}

const rank: Record<Activity, number> = { action: 5, done: 5, running: 4, waiting: 3, idle: 2, unknown: 1, ended: 0 };
const levels = ["ended", "unknown", "idle", "waiting", "running", "action"] as const;
export type AgentBranch = { agent: WorkbenchAgent; children: AgentBranch[]; priority: number; count: number };

export function agentBranches(agents: WorkbenchAgent[], byPriority: boolean): AgentBranch[] {
  const unique = new Map(agents.map((agent) => [agent.id, agent]));
  const byParent = new Map<string | null, WorkbenchAgent[]>();
  for (const agent of unique.values()) {
    const parent =
      agent.parentId && unique.has(agent.parentId) && unique.get(agent.parentId)?.machineId === agent.machineId
        ? agent.parentId
        : null;
    const group = byParent.get(parent) ?? [];
    group.push(agent);
    byParent.set(parent, group);
  }
  const seen = new Set<string>();
  function branch(agent: WorkbenchAgent, depth: number): AgentBranch {
    seen.add(agent.id);
    const children: AgentBranch[] = [];
    if (depth < 12)
      for (const child of byParent.get(agent.id) ?? [])
        if (!seen.has(child.id)) children.push(branch(child, depth + 1));
    return {
      agent,
      children,
      priority: Math.max(rank[agentActivity(agent)], ...children.map(({ priority }) => priority)),
      count: 1 + children.reduce((count, child) => count + child.count, 0),
    };
  }
  const roots = (byParent.get(null) ?? []).map((agent) => branch(agent, 0));
  for (const agent of unique.values()) if (!seen.has(agent.id)) roots.push(branch(agent, 0));
  return roots.sort((a, b) => (byPriority ? b.priority - a.priority : a.agent.title.localeCompare(b.agent.title)));
}

export function sessionGroups(
  agents: WorkbenchAgent[],
  spaceNames: ReadonlyMap<string, string>,
  filters: { query: string; machine: string; attention: boolean; grouping: "priority" | "space" },
  providerName: (provider: string) => string = (provider) => provider,
) {
  const query = filters.query.trim().toLocaleLowerCase();
  const selected = [...new Map(agents.map((agent) => [agent.id, agent])).values()].filter((agent) => {
    if (agent.activity === "ended" || !agent.address) return false;
    if (filters.machine && (agent.machineId ?? "local") !== filters.machine) return false;
    if (filters.attention && !needsAction(agent)) return false;
    const space = (agent.spaceId && spaceNames.get(agent.spaceId)) || "未归类";
    return (
      !query ||
      [
        agent.title,
        providerName(agent.provider),
        agent.address,
        agent.machine ?? "本机",
        space,
        agent.cwd,
        agent.currentCwd,
        agent.checkoutRoot,
        agent.branch,
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(query)
    );
  });
  type Group = { key: string; title: string; activity?: Activity; branches: AgentBranch[]; count: number };
  const groups = new Map<string, Group>();
  if (filters.grouping === "priority") {
    for (const branch of agentBranches(selected, true)) {
      const activity = levels[branch.priority]!;
      const group = groups.get(activity) ?? {
        key: activity,
        title: activity === "action" ? "需要处理" : activityLabels[activity],
        activity,
        branches: [],
        count: 0,
      };
      group.branches.push(branch);
      group.count += branch.count;
      groups.set(activity, group);
    }
  } else {
    const members = new Map<string, WorkbenchAgent[]>();
    for (const agent of selected) {
      const space = agent.spaceId && spaceNames.has(agent.spaceId) ? agent.spaceId : null;
      const key = JSON.stringify([agent.machineId ?? null, space]);
      const rows = members.get(key) ?? [];
      rows.push(agent);
      members.set(key, rows);
    }
    for (const [key, rows] of members) {
      const first = rows[0]!;
      const branches = agentBranches(rows, false);
      const title = `${first.machine ?? "本机"} / ${(first.spaceId && spaceNames.get(first.spaceId)) || "未归类"}`;
      groups.set(key, { key, title, branches, count: branches.reduce((count, branch) => count + branch.count, 0) });
    }
  }
  return [...groups.values()];
}
