import { Button } from "@huhu/ui";
import type { ModuleProps } from "@huhu/workbench";
import type { ReactNode, RefObject } from "react";
import type { z } from "zod";
import type { DirectoryView } from "../engine/directory-schema.js";
import type { FileSession } from "../shared/files.js";
import type { ConnectionStatus, HostKeyPrompt } from "../shared/trust.js";
import { Authorizations } from "./Authorizations.js";
import type { DirectoryReturnFocus } from "./HostDirectory.js";
import { renderSshDirectoryDetail } from "./SshDirectoryNavigation.js";
import type { HostAction } from "./HostSidebar.js";
import type { SshAuditEntry } from "./HostOverview.js";
import { SessionsAudit, type Setting } from "./SshWorkbenchChrome.js";
import { KeyLibraryPanel } from "./KeyLibraryPanel.js";
import { KnownHostsPanel } from "./KnownHostsPanel.js";
import { MonitorDashboard } from "./MonitorDashboard.js";
import { RoutePanel } from "./RoutePanel.js";
import { ShortcutPanel } from "./ShortcutPanel.js";
import { SshSettingsPage } from "./SshSettingsPage.js";
import { TerminalRecordingsPanel } from "./TerminalRecordings.js";
import { WorkspaceLibrary } from "./WorkspaceLibrary.js";
import type { Host } from "./host-record.js";

export type Tool = "monitoring" | "workspaces" | "forwarding";

/** Preserve the existing setting content positions, including retained last
 * settings during exit animation. Module selection and actions stay outside. */
export function renderSshSettingsContent({
  settings,
  settingsPage,
  desktop,
  knownReview,
  hosts,
  connections,
  routeTargets,
  refresh,
  audit,
  tool,
  setTool,
  setWorkspaceSeed,
  directory,
  monitorPanelId,
  onNavigate,
  setMonitorPanelId,
  openReview,
  active,
  openFiles,
  workspaceSeed,
  tunnels,
  byHost,
  directoryHost,
  directoryRef,
  directoryReturnFocus,
  setDirectoryHost,
  connect,
  openHostFiles,
  openSetting,
  setRouteTargets,
  setHostAction,
  hostOverview,
}: {
  settings: Setting | undefined;
  settingsPage: Setting | undefined;
  desktop: boolean;
  knownReview: HostKeyPrompt | null;
  hosts: Host[];
  connections: { readonly data?: ConnectionStatus[] | undefined };
  routeTargets: string[] | undefined;
  refresh(): Promise<void>;
  audit: { readonly data?: SshAuditEntry[] | undefined };
  tool: Tool | undefined;
  setTool(value: Tool | undefined): void;
  setWorkspaceSeed(value: { ids: string[]; temporary: boolean } | undefined): void;
  directory: { readonly data?: z.output<typeof DirectoryView> | undefined };
  monitorPanelId: string | undefined;
  onNavigate: ModuleProps["onNavigate"];
  setMonitorPanelId(value: string | undefined): void;
  openReview(prompt: HostKeyPrompt): void;
  active: boolean;
  openFiles(session: FileSession, inTab?: boolean): Promise<void>;
  workspaceSeed: { ids: string[]; temporary: boolean } | undefined;
  tunnels(hostId?: string, shown?: boolean): ReactNode;
  byHost: ReadonlyMap<string, ConnectionStatus>;
  directoryHost: string | undefined;
  directoryRef: RefObject<HTMLElement | null>;
  directoryReturnFocus: RefObject<DirectoryReturnFocus | null>;
  setDirectoryHost(value: string | undefined): void;
  connect(host: Pick<Host, "id">): Promise<void>;
  openHostFiles(host: Host): Promise<void>;
  openSetting(page: Setting): void;
  setRouteTargets(value: string[] | undefined): void;
  setHostAction(action: HostAction | null): void;
  hostOverview(host: Host | null): ReactNode;
}): ReactNode {
  let settingsContent: ReactNode;
  if (settingsPage === "known") settingsContent = <KnownHostsPanel desktop={desktop} review={knownReview} />;
  if (settingsPage === "routes")
    settingsContent = (
      <RoutePanel
        hosts={hosts}
        connections={connections.data ?? []}
        defaultTargets={routeTargets}
        onChanged={refresh}
      />
    );
  if (settingsPage === "keys") settingsContent = <KeyLibraryPanel />;
  if (settings === "logs")
    settingsContent = (
      <>
        <SessionsAudit entries={audit.data ?? []} hosts={hosts} />
        {desktop && <TerminalRecordingsPanel />}
      </>
    );
  if (settingsPage === "shortcuts") settingsContent = <ShortcutPanel />;
  if (settingsPage === "grants") settingsContent = <Authorizations hosts={hosts} />;
  if (settingsPage === "device") settingsContent = <SshSettingsPage />;
  if (settingsPage === "tools")
    settingsContent = (
      <>
        <nav className="ssh-workspace-controls" aria-label="监控与工作区模板">
          <Button aria-pressed={tool === "monitoring"} onClick={() => setTool("monitoring")}>
            监控
          </Button>
          <Button
            aria-pressed={tool === "workspaces"}
            onClick={() => {
              setWorkspaceSeed(undefined);
              setTool("workspaces");
            }}
          >
            工作区模板
          </Button>
          <Button aria-pressed={tool === "forwarding"} onClick={() => setTool("forwarding")}>
            隧道恢复
          </Button>
        </nav>
        {tool === "monitoring" && (
          <MonitorDashboard
            directory={directory.data}
            initialPanelId={monitorPanelId}
            onNavigate={onNavigate}
            onBack={() => {
              setTool(undefined);
              setMonitorPanelId(undefined);
            }}
            onReview={openReview}
          />
        )}
        {tool === "workspaces" && (
          <WorkspaceLibrary
            shown={active && settings === "tools"}
            connections={connections.data ?? []}
            onHosts={() => setTool(undefined)}
            onFiles={openFiles}
            seed={workspaceSeed}
          />
        )}
        {tool === "forwarding" && tunnels(undefined, active && settings === "tools")}
      </>
    );
  if (settingsPage === "directory")
    settingsContent = renderSshDirectoryDetail({
      directory,
      hosts,
      statuses: byHost,
      directoryHost,
      directoryRef,
      directoryReturnFocus,
      onSelectHost: setDirectoryHost,
      actions: {
        onConnect: (host) => void connect(host),
        onFiles: (host) => void openHostFiles(host),
        onWorkspace: (ids, temporary) => {
          openSetting("tools");
          setWorkspaceSeed({ ids, temporary });
          setTool("workspaces");
        },
        onRoute: desktop
          ? (ids) => {
              openSetting("routes");
              setRouteTargets(ids);
            }
          : undefined,
        onHostAction: (kind, host) => setHostAction({ kind, host }),
        onChanged: refresh,
      },
      renderDetail: () => hostOverview(hosts.find(({ id }) => id === directoryHost) ?? null),
    });
  return settingsContent;
}
