// Pure existing connection projection and intent functions. Loading this owner cannot mount settings UI.
import {
  type AgentId,
  type ApplyIntent,
  agentIdForHandoffTarget,
  agentIdForTerminalCli,
  buildConnectionsView,
  CONNECTION_ROW_AGENT_IDS,
  type ConnectionCell,
  type HostSnapshot,
  type ConnectionRow as RegistryConnectionRow,
  type SatisfierId,
  VISIBLE_HANDOFF_TARGETS,
} from '@inkeep/open-knowledge-core/agent-registry';
import { EDITOR_LABELS } from '@inkeep/open-knowledge-core/constants/editors';
import { TERMINAL_CLI_IDS } from '@inkeep/open-knowledge-core/handoff';
import type { ApplyAgentConnectionsResult } from '@/lib/agent-connections';

export type ConnectionPart = 'projectMcp' | 'projectSkill' | 'globalMcp' | 'discoverySkill';

export interface ConnectionParts {
  projectMcp: boolean;
  projectSkill: boolean;
  globalMcp: boolean;
  discoverySkill: boolean;
}

export const CONNECTION_PARTS: readonly ConnectionPart[] = [
  'projectMcp',
  'projectSkill',
  'globalMcp',
  'discoverySkill',
];

export type VisibleAgentId = (typeof CONNECTION_ROW_AGENT_IDS)[number];

export interface AgentConnection {
  id: VisibleAgentId;
  label: string;
  row: RegistryConnectionRow;
  cells: Partial<Record<ConnectionPart, ConnectionCell>>;
}

export type ApplyConnections = (
  intents: readonly ApplyIntent[],
  options?: { readonly webSignal?: AbortSignal },
) => Promise<ApplyAgentConnectionsResult>;

function partForCell(cell: ConnectionCell): ConnectionPart | null {
  if (cell.scope === 'project' && cell.piece === 'mcp') return 'projectMcp';
  if (cell.scope === 'project' && cell.piece === 'skill') return 'projectSkill';
  if (cell.scope === 'user' && cell.piece === 'mcp') return 'globalMcp';
  if (cell.scope === 'user' && cell.piece === 'skill') return 'discoverySkill';
  return null;
}

function connectionFromRow(row: RegistryConnectionRow): AgentConnection | null {
  if (!CONNECTION_ROW_AGENT_IDS.includes(row.agentId as VisibleAgentId)) return null;
  const id = row.agentId as VisibleAgentId;
  const cells: Partial<Record<ConnectionPart, ConnectionCell>> = {};
  for (const group of row.scopes) {
    for (const cell of group.cells) {
      const part = partForCell(cell);
      if (part !== null) cells[part] = cell;
    }
  }
  return { id, label: connectionLabel(id), row, cells };
}

export function connectionLabel(id: VisibleAgentId): string {
  return EDITOR_LABELS[id];
}

export function connectionsFromSnapshot(
  snapshot: HostSnapshot,
  { forceDetected = [] }: { forceDetected?: readonly AgentId[] } = {},
): AgentConnection[] {
  return buildConnectionsView({
    agentIds: CONNECTION_ROW_AGENT_IDS,
    probes: snapshot.probes,
    detection: {
      ...snapshot.detection,
      detected: [...snapshot.detection.detected, ...forceDetected],
    },
  }).rows.flatMap((row) => {
    const connection = connectionFromRow(row);
    return connection === null ? [] : [connection];
  });
}

export function hasPairedConnectionRows(agentId: AgentId): boolean {
  return (
    TERMINAL_CLI_IDS.some((cli) => agentIdForTerminalCli(cli) === agentId) &&
    VISIBLE_HANDOFF_TARGETS.some((target) => agentIdForHandoffTarget(target.id) === agentId)
  );
}

export function partsForConnection(connection: AgentConnection): ConnectionParts {
  return {
    projectMcp: connection.cells.projectMcp?.checked === true,
    projectSkill: connection.cells.projectSkill?.checked === true,
    globalMcp: connection.cells.globalMcp?.checked === true,
    discoverySkill: connection.cells.discoverySkill?.checked === true,
  };
}

export function intentsForParts(
  connection: AgentConnection,
  parts: ConnectionParts,
  alsoRemove: readonly SatisfierId[] = [],
): ApplyIntent[] {
  const baseline = partsForConnection(connection);
  const peerIntents = alsoRemove.map(
    (id) => ({ satisfierId: id, desired: 'absent' }) satisfies ApplyIntent,
  );
  return [
    ...peerIntents,
    ...CONNECTION_PARTS.flatMap((part) => {
      const cell = connection.cells[part];
      if (cell === undefined || parts[part] === baseline[part]) return [];
      return [
        {
          satisfierId: cell.satisfierId,
          desired: parts[part] ? 'present' : 'absent',
        } satisfies ApplyIntent,
      ];
    }),
  ];
}
