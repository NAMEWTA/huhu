import { Button, stripTabId } from "@huhu/ui";
import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import type { useEngine } from "@huhu/workbench";
import type { FileSession } from "../shared/files.js";
import type { OutboundProxySummary } from "../shared/outbound-proxy.js";
import type { TransferLocation } from "../shared/transfers.js";
import type { ConnectionStatus, HostKeyPrompt, KnownHostKey, SshAuthenticationPrompt } from "../shared/trust.js";
import { ConnectionProgress } from "./ConnectionProgress.js";
import { ConnectionWorkspace, type ResumeSession, type Shell } from "./ConnectionWorkspace.js";
import { FileWorkspace } from "./FileWorkspace.js";
import { HostOverview, type SshAuditEntry } from "./HostOverview.js";
import type { HostAction } from "./HostSidebar.js";
import { QuickConnectionView } from "./QuickConnectionDialog.js";
import { ReconnectSchedule } from "./ReconnectSchedule.js";
import type { Setting } from "./SshWorkbenchChrome.js";
import {
  connectionTarget,
  lastView,
  message,
  type connectionState as sessionState,
  type DisconnectScope,
  type WorkspaceTab,
} from "./ssh-module-sessions.js";
import type { Host } from "./host-record.js";

/** A render helper, not a new owner component: the keyed pane and its contained
 * terminal/file workspace remain at their original React positions. */
export function renderSshWorkspaceTab(
  tab: WorkspaceTab,
  {
    connectionState,
    settings,
    activeTab,
    tabsId,
    active,
    transfers,
    palette,
    hostAction,
    quickTarget,
    closeTabs,
    setQuickTarget,
    openReview,
    removeTab,
    fileFocus,
    ready,
    hostOverview,
    sessionVisible,
    sidebarToggle,
    setTabs,
    narrow,
    workspaceShells,
    tunnels,
    disconnectTab,
    connect,
    openFiles,
    showTransfers,
    openTransferOrigin,
    setHostAction,
    openExec,
    hosts,
    trust,
    auth,
    setDismissed,
    disconnect,
    setError,
  }: {
    connectionState(tab: WorkspaceTab): ReturnType<typeof sessionState>;
    settings: Setting | undefined;
    activeTab: string | null;
    tabsId: string;
    active: boolean;
    transfers: boolean;
    palette: boolean;
    hostAction: HostAction | null;
    quickTarget: string | undefined;
    closeTabs(ids: readonly string[]): Promise<boolean>;
    setQuickTarget(value: string | undefined): void;
    openReview(prompt: HostKeyPrompt): void;
    removeTab(id: string): void;
    fileFocus: { id: string; path: string } | undefined;
    ready: ReadonlySet<string>;
    hostOverview(host: Host | null): ReactNode;
    sessionVisible: boolean | undefined;
    sidebarToggle: ReactNode;
    setTabs: Dispatch<SetStateAction<WorkspaceTab[]>>;
    narrow: boolean;
    workspaceShells: ReadonlySet<string> | undefined;
    tunnels(hostId?: string, shown?: boolean): ReactNode;
    disconnectTab(hostId: string, expected: DisconnectScope): Promise<void>;
    connect(host: Pick<Host, "id">): Promise<void>;
    openFiles(session: FileSession, inTab?: boolean): Promise<void>;
    showTransfers(value: boolean): void;
    openTransferOrigin(session: TransferLocation): void;
    setHostAction(action: HostAction | null): void;
    openExec(id: string): void;
    hosts: Host[];
    trust: HostKeyPrompt | undefined;
    auth: SshAuthenticationPrompt | undefined;
    setDismissed(value: string | null): void;
    disconnect(hostId: string): Promise<void>;
    setError(value: string): void;
  },
): ReactNode {
  const { host, status, busy, mismatched, isReady } = connectionState(tab);
  const shown = !settings && tab.id === activeTab;
  const connection = status?.connectionId ?? status?.attemptId;
  return (
    <div
      key={tab.id}
      className="ssh-tab-pane"
      hidden={!shown}
      role="tabpanel"
      aria-labelledby={stripTabId(tabsId, tab.id)}
    >
      {tab.quick ? (
        <QuickConnectionView
          session={tab.quick}
          active={shown && active && !transfers && !palette && !hostAction && quickTarget === undefined}
          onEnd={() => void closeTabs([tab.id])}
          onRetry={() =>
            void closeTabs([tab.id]).then((closed) => {
              if (closed) setQuickTarget(tab.quick?.endpoint);
            })
          }
          onReview={openReview}
        />
      ) : tab.file ? (
        <FileWorkspace
          active={shown}
          selectedId={tab.file.fileSessionId}
          seed={tab.file}
          onClose={() => removeTab(tab.id)}
          focus={fileFocus}
        />
      ) : mismatched ? (
        <p role="alert" className="hu-callout danger">
          已连接的目标与当前配置不同。请关闭原会话后再连接新目标。
        </p>
      ) : host ? (
        <>
          {status?.reconnect && <ReconnectSchedule progress={status.reconnect} />}
          <div className="ssh-tab-pane" hidden={!isReady}>
            {(isReady || ready.has(host.id)) && (
              <ConnectionWorkspace
                key={connection}
                host={host}
                status={status}
                resume={tab.resume}
                overview={hostOverview(host)}
                sidebarToggle={shown && sessionVisible ? sidebarToggle : null}
                onPosition={(current, shellId) => {
                  if (!connection) return;
                  setTabs((items) =>
                    items.map((item) => {
                      if (item.id !== tab.id) return item;
                      const previous = item.position?.connection === connection ? item.position : undefined;
                      const view = current === "overview" ? lastView(previous, shellId, narrow) : current;
                      const views = new Map(previous?.views);
                      if (shellId) views.set(shellId, view);
                      return { ...item, position: { connection, current, view, views, ...(shellId && { shellId }) } };
                    }),
                  );
                }}
                active={active && shown && isReady}
                workspaceShells={workspaceShells}
                tunnels={tunnels(host.id)}
                onDisconnect={(ids) => disconnectTab(host.id, { connection: connection ?? null, ids })}
                onReconnect={() => void connect(host)}
                onFiles={(session) => openFiles(session, true)}
                onTransfers={() => showTransfers(true)}
                onTransferOrigin={openTransferOrigin}
                onEdit={() => setHostAction({ kind: "edit", host })}
                onExec={() => openExec(host.id)}
              />
            )}
          </div>
          {!isReady && (
            <ConnectionProgress
              host={host}
              hosts={hosts}
              status={status}
              pending={busy}
              actions={
                busy ? (
                  <>
                    {(trust || auth) && (
                      <Button onClick={() => setDismissed(null)}>{trust ? "核对主机指纹" : "继续交互认证"}</Button>
                    )}
                    <Button onClick={() => void disconnect(host.id).catch((cause) => setError(message(cause)))}>
                      {status?.reconnect ? "取消自动重连" : "取消连接"}
                    </Button>
                  </>
                ) : (
                  <>
                    {status?.state === "key-changed" && (
                      <Button onClick={() => openReview(status.prompt)}>到已知主机复核</Button>
                    )}
                    <Button onClick={() => setHostAction({ kind: "edit", host })}>编辑路由</Button>
                    <Button variant="primary" onClick={() => void connect(host)}>
                      重新连接
                    </Button>
                  </>
                )
              }
            />
          )}
        </>
      ) : (
        <p>主机已移除。</p>
      )}
    </div>
  );
}

export function renderSshHostOverview(
  host: Host | null,
  {
    overviewHostId,
    knownKeys,
    hosts,
    group,
    byHost,
    outbound,
    openCommands,
    drawerButton,
    commandButton,
    desktop,
    showTransfers,
    audit,
    tunnels,
    connections,
    disconnect,
    setError,
    shells,
    engine,
    connect,
    chooseHost,
    resumeHost,
    openHostFiles,
    setHostAction,
    openImport,
  }: {
    overviewHostId: string | undefined;
    knownKeys: { readonly data?: KnownHostKey[] | undefined };
    hosts: Host[];
    group(id: string): string;
    byHost: ReadonlyMap<string, ConnectionStatus>;
    outbound: { readonly data?: OutboundProxySummary | undefined };
    openCommands(origin: HTMLElement | null): void;
    drawerButton: RefObject<HTMLButtonElement | null>;
    commandButton: RefObject<HTMLButtonElement | null>;
    desktop: boolean;
    showTransfers(value: boolean): void;
    audit: { readonly data?: SshAuditEntry[] | undefined };
    tunnels(hostId?: string, shown?: boolean): ReactNode;
    connections: { readonly data?: ConnectionStatus[] | undefined };
    disconnect(hostId: string, attemptId?: string): Promise<void>;
    setError(value: string): void;
    shells: { readonly data?: (Shell & { hostId: string })[] | undefined; refetch(): unknown };
    engine: ReturnType<typeof useEngine>;
    connect(host: Pick<Host, "id">): Promise<void>;
    chooseHost(host: Host): void;
    resumeHost(host: Host, shellId?: string, requestedView?: ResumeSession["view"]): void;
    openHostFiles(host: Host): Promise<void>;
    setHostAction(action: HostAction | null): void;
    openImport(origin: HTMLElement | null): void;
  },
): ReactNode {
  const saved =
    host && host.id === overviewHostId && (!host.jumpHostIds.length || host.routeDisabled)
      ? knownKeys.data?.filter((key) => !key.routeScope && key.host === host.host && key.port === host.port)
      : undefined;
  return (
    <HostOverview
      host={host}
      hosts={hosts}
      group={host ? group(host.id) : ""}
      state={host ? byHost.get(host.id)?.state : undefined}
      outbound={host?.id === overviewHostId ? outbound.data : undefined}
      savedFingerprints={saved?.map((key) => key.fingerprint)}
      fingerprint={
        host && byHost.get(host.id)?.state === "connected"
          ? connectionTarget(byHost.get(host.id), host)?.verifiedHost?.fingerprint
          : undefined
      }
      onCommands={() => openCommands(drawerButton.current ?? commandButton.current)}
      onTransfers={desktop ? () => showTransfers(true) : undefined}
      audit={audit.data ?? []}
      tunnels={host ? tunnels(host.id) : null}
      extra={
        host && connections.data?.some(({ source, hostId }) => source === "external" && hostId === host.id) ? (
          <section className="hu-card ssh-host-card ssh-host-wide">
            <h2>外部工具连接</h2>
            <p className="muted">
              外部工具正在使用此主机。断开连接会中断相关任务，如需阻止再次连接，请在设置中检查工具授权。
            </p>
            {connections.data
              .filter(
                ({ source, hostId, state }) =>
                  source === "external" && hostId === host.id && (state === "connected" || state === "connecting"),
              )
              .map(({ attemptId, state }, index) => (
                <div key={attemptId} className="ssh-workspace-controls">
                  <span>
                    连接 {index + 1} · {state === "connected" ? "已连接" : "连接中"}
                  </span>
                  <Button
                    aria-label={`断开连接 ${index + 1}`}
                    onClick={() => void disconnect(host.id, attemptId).catch((cause) => setError(message(cause)))}
                  >
                    断开
                  </Button>
                </div>
              ))}
            {shells.data
              ?.filter(
                ({ source, hostId, state }) => source === "external" && hostId === host.id && state === "running",
              )
              .map(({ id, name }) => (
                <div key={id} className="ssh-workspace-controls">
                  <span>{name}</span>
                  <Button
                    aria-label={`结束外部终端 ${name}`}
                    data-testid="ssh-external-shell-end"
                    data-shell-id={id}
                    onClick={() =>
                      void engine.call("ssh.shells.close", { id }, { write: true }).then(
                        () => shells.refetch(),
                        (cause: unknown) => setError(message(cause)),
                      )
                    }
                  >
                    结束外部终端
                  </Button>
                </div>
              ))}
          </section>
        ) : null
      }
      onConnect={(host) => void connect(host)}
      onSelect={chooseHost}
      onSessionFiles={(host) => resumeHost(host, undefined, "files")}
      onFiles={(host) => void openHostFiles(host)}
      onAction={setHostAction}
      onImport={desktop ? openImport : undefined}
    />
  );
}
