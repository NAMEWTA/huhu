import type { FileSession } from "../shared/files.js";
import type { WorkspaceRun } from "../shared/workspace.js";
import type { ConnectionStatus } from "../shared/trust.js";
import {
  runningConnectionShells,
  sessionLabels,
  type ResumeSession,
  type SessionView,
  type Shell,
} from "./ConnectionWorkspace.js";
import type { QuickSession } from "./QuickConnectionDialog.js";
import { hostEndpoint } from "./HostKeyDialog.js";
import type { SessionLink } from "./HostSidebar.js";
import type { Setting } from "./SshWorkbenchChrome.js";
import type { Host } from "./host-record.js";

export const CONNECTIONS = "ssh.connections.status";
export type WorkspaceTab = {
  id: string;
  hostId: string;
  file?: FileSession;
  quick?: QuickSession;
  position?: ResumeSession & { current: SessionView; views: ReadonlyMap<string, ResumeSession["view"]> };
  resume?: ResumeSession;
};

export type DisconnectScope = { connection: string | null; ids: readonly string[] };

export function lastView(position: WorkspaceTab["position"], shellId: string | undefined, narrow: boolean) {
  return (shellId ? position?.views.get(shellId) : position?.view) ?? (narrow ? "terminal" : "split");
}

export function workspaceShellIds(runs: WorkspaceRun[]) {
  return new Set(runs.flatMap(({ panes }) => panes.flatMap(({ sessionId }) => (sessionId ? [sessionId] : []))));
}

export function ownedStatus(entry: ConnectionStatus) {
  return entry.source !== "external" && !entry.purpose && !("workspace" in entry && entry.workspace);
}

export function connectionTarget(status: ConnectionStatus | undefined, host: Host) {
  return status?.route?.find(
    (hop) => hop.id === host.id && hop.host === host.host && hop.port === host.port && hop.user === host.user,
  );
}
export function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/** Derive the session state without opening, closing or remounting a pane. */
export function connectionState(
  tab: WorkspaceTab,
  {
    hosts,
    byHost,
    pending,
    ready,
  }: {
    hosts: readonly Host[];
    byHost: ReadonlyMap<string, ConnectionStatus>;
    pending: ReadonlySet<string>;
    ready: ReadonlySet<string>;
  },
) {
  const host = hosts.find(({ id }) => id === tab.hostId);
  const status = byHost.get(tab.hostId);
  const busy =
    pending.has(tab.hostId) ||
    status?.state === "connecting" ||
    status?.state === "waiting" ||
    status?.state === "auth-waiting" ||
    Boolean(status?.reconnect);
  const mismatched = host && status?.state === "connected" && !!status.route?.length && !connectionTarget(status, host);
  const isReady =
    status?.state === "connected" ||
    (ready.has(tab.hostId) && !busy && status?.state !== "key-changed" && status?.state !== "failed");
  return { host, status, busy, mismatched, isReady };
}

/** Preserve the existing per-connection terminal and independent file return links. */
export function workspaceSessionLinks({
  hosts,
  byHost,
  tabs,
  workspaceShells,
  shells,
  fileSessions,
  narrow,
  settings,
  activeTab,
  fromDirectory,
  resumeHost,
  openTab,
}: {
  hosts: readonly Host[];
  byHost: ReadonlyMap<string, ConnectionStatus>;
  tabs: readonly WorkspaceTab[];
  workspaceShells: ReadonlySet<string> | undefined;
  shells: readonly (Shell & { hostId: string })[] | undefined;
  fileSessions: readonly FileSession[] | undefined;
  narrow: boolean;
  settings: Setting | undefined;
  activeTab: string | null;
  fromDirectory(action: () => void): void;
  resumeHost(host: Host, shellId?: string): void;
  openTab(tab: WorkspaceTab): void;
}): SessionLink[] {
  const linked: SessionLink[] = [];
  for (const host of hosts) {
    const status = byHost.get(host.id);
    if (status?.state !== "connected" || (status.route?.length && !connectionTarget(status, host))) continue;
    const connection = status.connectionId ?? status.attemptId;
    const position = tabs.find((tab) => tab.id === host.id && tab.position?.connection === connection)?.position;
    const running = workspaceShells
      ? runningConnectionShells(
          (shells ?? []).filter((shell) => shell.hostId === host.id),
          workspaceShells,
        )
      : [];
    for (const shell of running.length ? running : [undefined]) {
      const view = lastView(position, shell?.id, narrow);
      linked.push({
        id: shell?.id ?? connection,
        name: host.name,
        detail: `${shell?.name ?? hostEndpoint(host)} · ${position && position.shellId === shell?.id && position.current !== view ? sessionLabels[position.current] + " · " : ""}返回 ${sessionLabels[view]}`,
        selected: !settings && activeTab === host.id && (!shell || position?.shellId === shell.id),
        activate: () => fromDirectory(() => resumeHost(host, shell?.id)),
      });
    }
  }
  for (const tab of tabs) {
    const file =
      tab.file &&
      fileSessions?.find(
        (item) => item.fileSessionId === tab.id && item.source !== "external" && item.state === "ready",
      );
    if (file)
      linked.push({
        id: tab.id,
        name: file.name,
        detail: "返回独立文件 · SFTP",
        selected: !settings && activeTab === tab.id,
        activate: () => fromDirectory(() => openTab(tab)),
      });
  }
  return linked;
}
