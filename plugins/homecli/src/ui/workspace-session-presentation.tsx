import type { StripTab } from "@huhu/ui";
import { leaves, type PaneLeaf, type SpaceLayout } from "../shared/workspace-layout.js";
import { activityLabels, agentActivity, type WorkbenchAgent } from "../shared/workbench-agents.js";
import type { Space } from "../shared/space.js";
import type { WorkspaceSession as Session } from "./WorkspaceCanvas.js";
import { AgentIcon } from "./AgentIcon.js";
import { SessionMarker } from "./SessionMarker.js";
import { workspaceTabLabel } from "./pane-tools.js";
import { t } from "./i18n.js";

/** A task directory is only a location for a real controlled session, never a new launch target. */
export function temporaryTaskSpaces(
  desktop: boolean,
  sessions: readonly Session[] | undefined,
  spaces: readonly Space[] | undefined,
) {
  const result = new Map<string, Space>();
  if (desktop)
    for (const session of sessions ?? []) {
      if (
        !/^space-task[a-f0-9]{32}$/.test(session.spaceId) ||
        !session.controlled ||
        !session.cwd ||
        !session.generation ||
        !session.terminalId ||
        result.has(session.spaceId)
      )
        continue;
      result.set(session.spaceId, {
        id: session.spaceId,
        name: session.cwd.split(/[\\/]/).filter(Boolean).at(-1) ?? session.cwd,
        root: session.cwd,
        machineId: spaces?.[0]?.machineId ?? "",
        createdAt: session.createdAt ?? "",
        hidden: false,
        revision: 1,
        colorSlot: 0,
        binding: { status: "bound" },
      });
    }
  return result;
}

/** Preserve the actual session order for the currently selected Space. */
export function sessionsInSpace(allSessions: readonly Session[], space: Space | null | undefined): Session[] {
  const sessionsBySpace = new Map<string, Session[]>();
  for (const session of allSessions) {
    const group = sessionsBySpace.get(session.spaceId);
    if (group) group.push(session);
    else sessionsBySpace.set(session.spaceId, [session]);
  }
  return space ? (sessionsBySpace.get(space.id) ?? []) : [];
}

export function sessionStatus(s: Session, agentRows: readonly WorkbenchAgent[]) {
  const agent = agentRows.find(({ sessionId }) => sessionId === s.id);
  const activity =
    s.state === "exited" || s.state === "failed"
      ? "ended"
      : agent
        ? agentActivity(agent)
        : s.waiting?.active
          ? "action"
          : s.state === "running"
            ? "running"
            : "unknown";
  return { activity, label: s.state === "failed" ? t.failed : activityLabels[activity] };
}

export function workspaceTabDisplay({
  entry,
  activeTabId,
  currentLeaf,
  sessions,
  agents,
  focusFor,
  nameFor,
}: {
  entry: SpaceLayout["tabs"][number];
  activeTabId: string | undefined;
  currentLeaf: PaneLeaf | undefined;
  sessions: readonly Session[];
  agents: readonly WorkbenchAgent[];
  focusFor(id: string): { leaf: string } | undefined;
  nameFor(id: string): string | undefined;
}): StripTab {
  const leavesInTab = leaves(entry.pane);
  const first = leavesInTab.find(({ sessionId }) => sessionId);
  const selected =
    entry.id === activeTabId ? currentLeaf : (leavesInTab.find(({ id }) => id === focusFor(entry.id)?.leaf) ?? first);
  const session = sessions.find(({ id }) => id === selected?.sessionId);
  const status = session && sessionStatus(session, agents);
  const waiting = session?.state === "running" && session.waiting?.active;
  const label =
    nameFor(entry.id) ??
    workspaceTabLabel(
      entry.pane,
      (id) => sessions.find((item) => item.id === id)?.name ?? "原会话",
      selected?.sessionId,
    );
  return {
    id: entry.id,
    label,
    icon: session && <AgentIcon id={session.provider} size={14} name={session.name} />,
    status: status && <SessionMarker {...status} testId={waiting ? "session-waiting" : undefined} />,
    ...(session &&
      status && {
        title: [
          label,
          nameFor(entry.id) ? session.name : null,
          session.terminalId ?? "待核对",
          waiting ? t.needsYou : status.label,
        ]
          .filter(Boolean)
          .join(" · "),
      }),
  };
}
