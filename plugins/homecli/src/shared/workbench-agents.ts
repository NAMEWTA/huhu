import { z } from "zod";

export const AgentActivity = z.enum(["running", "waiting", "action", "ended", "unknown"]);
export const WorkbenchAgentSchema = z.object({
  id: z.string(),
  sessionId: z.string().nullable(),
  parentId: z.string().nullable(),
  address: z.string().nullable(),
  provider: z.string(),
  title: z.string(),
  activity: AgentActivity,
  pinned: z.boolean(),
  unread: z.boolean(),
  machine: z.string().nullable().optional(),
  machineId: z.string().nullable().optional(),
  spaceId: z.string().nullable().optional(),
  cwd: z.string().optional(),
  createdAt: z.number().optional(),
  observed: z.boolean().optional(),
});
export type WorkbenchAgent = z.infer<typeof WorkbenchAgentSchema>;

const rank: Record<WorkbenchAgent["activity"], number> = { action: 4, running: 3, waiting: 2, unknown: 1, ended: 0 };
export type AgentBranch = { agent: WorkbenchAgent; children: AgentBranch[]; priority: number };

export function agentBranches(agents: WorkbenchAgent[], byPriority: boolean): AgentBranch[] {
  const byParent = new Map<string | null, WorkbenchAgent[]>();
  const ids = new Set(agents.map(({ id }) => id));
  for (const agent of agents) {
    const parent = agent.parentId && ids.has(agent.parentId) ? agent.parentId : null;
    const group = byParent.get(parent) ?? [];
    group.push(agent);
    byParent.set(parent, group);
  }
  function branch(agent: WorkbenchAgent, depth: number): AgentBranch {
    const children = depth < 12 ? (byParent.get(agent.id) ?? []).map((child) => branch(child, depth + 1)) : [];
    return { agent, children, priority: Math.max(rank[agent.activity], ...children.map(({ priority }) => priority)) };
  }
  const roots = (byParent.get(null) ?? []).map((agent) => branch(agent, 0));
  return roots.sort((a, b) => Number(b.agent.pinned) - Number(a.agent.pinned) || (byPriority ? b.priority - a.priority : a.agent.title.localeCompare(b.agent.title)));
}
