import path from "node:path";
import type { Context } from "@huhu/cordis";
import { errors, isWorkbenchCaller } from "@huhu/contracts";
import {
  bindCapability,
  OperationReceipts,
  type AuthorizedDownload,
  type CapabilityContext,
  type HuhuApi,
} from "@huhu/kernel";
import { sshCapabilityDescriptors } from "./capabilities.js";
import { registerSshAuthentication } from "./authentication-capability.js";
import { registerQuickConnections } from "./quick-connection-capabilities.js";
import { registerSshConfigSync } from "./config-sync.js";
import { HostDirectory } from "./directory.js";
import { registerSshDraft } from "./draft-connection.js";
import { registerHostAuthorities } from "./host-authorities.js";
import { hostPackageFiles } from "./vault-hosts.js";
import { HostConfigurations, type SshCredentialHost } from "./host-configurations.js";
import { HostIntents } from "./host-intents.js";
import { registerSshKeys } from "./key-library-capabilities.js";
import { keyLibraryPackageFile } from "./key-library.js";
import { OutboundProxies, effectiveOutboundProxy, outboundProxyPackageFiles } from "./outbound-proxies.js";
import { registerOutboundProxies } from "./outbound-proxy-capabilities.js";
import { registerDeviceProxies } from "./device-proxy-capabilities.js";
import { DeviceProxies } from "./device-proxies.js";
import { dialOutboundProxy } from "./outbound-proxy-dial.js";
import { SshManager } from "./manager.js";
import { WorkspaceTemplates } from "./workspace-templates.js";
import { WorkspaceRuns } from "./workspace-runs.js";
import { registerSftpBookmarks } from "./file-bookmarks.js";
import { FileSessions } from "./file-sessions.js";
import { Transfers } from "./transfers.js";
import { TransferRecovery } from "./transfer-recovery.js";
import { Archives } from "./archives.js";
import { PublicArchives } from "./public-archives.js";
import { ForwardRules } from "./forward-rules.js";
import { ForwardRuns } from "./forward-runs.js";
import { MonitorPanels } from "./monitor-panels.js";
import { MonitorPlans } from "./monitor-plans.js";
import { Monitors } from "./monitors.js";
import { SshPreferences } from "./preferences.js";
import {
  authorizedResourceRoute,
  boundSshRoutes,
  readBoundRoute,
  readPortableHosts,
  readResourceRoute,
  selectedSshHosts,
} from "./public-resources.js";
import { connectionIdentity } from "./workspace-target.js";
import { type EditHostRoutes } from "./route-edits.js";
import { PublicSshProbes } from "./public-probes.js";
import { PublicExecJobs, type RetainActivity } from "./public-jobs.js";
import { PublicFileSessions } from "./public-files.js";
import { PublicForwarding } from "./public-forwarding.js";
import { PublicMonitors } from "./public-monitors.js";
import { PublicShells } from "./public-shells.js";
import { PublicTransfers } from "./public-transfers.js";
import { PublicWorkspaces } from "./public-workspaces.js";
import { registerSshProxyShare } from "./proxy-share.js";
import { registerShortcuts } from "./shortcuts.js";
import { registerSshTerminalBridge, type SshWebPrincipalLookup } from "./terminal-bridge.js";
import { registerSshRecordings } from "./terminal-recordings.js";
import { registerScp } from "./scp-capabilities.js";
import { registerPrivilegedFiles } from "./privileged-file-capabilities.js";
import { registerSshWorkspacePanes } from "./workspace-pane-capability.js";
import { registerClientUploads } from "./client-uploads.js";
import { WorkbenchDownloads } from "./workbench-downloads.js";
import { ForwardPlans } from "./forward-plans.js";
import { registerMonitoring } from "./monitor-handlers.js";
import { registerWorkspaceRoutes } from "./workspace-route-handlers.js";
import { registerHostManagement } from "./host-management-handlers.js";
import { registerConnections } from "./connection-handlers.js";
import { registerFileSessions } from "./file-session-handlers.js";
import { registerSftp } from "./sftp-handlers.js";

export { sshCapabilityDescriptors } from "./capabilities.js";
export { SshManager } from "./manager.js";
export { SSH_PUBLIC_TERMINAL_ACCESS } from "./terminal-bridge.js";

export function hasSavedSshHosts(files: HuhuApi["vault"]["files"], ids: readonly string[]): boolean {
  return readPortableHosts(files, new Set(ids)).length === ids.length;
}

export function savedSshHostIds(files: HuhuApi["vault"]["files"]): string[] {
  return readPortableHosts(files).map(({ id }) => id);
}

export function sshPortablePackageFiles(files: HuhuApi["vault"]["files"], fullBackup = false) {
  return [...hostPackageFiles(files, fullBackup), keyLibraryPackageFile(files), ...outboundProxyPackageFiles(files)];
}

export function validateSshPackage(files: HuhuApi["vault"]["files"]) {
  hostPackageFiles(files, true);
}

export interface SshOptions {
  knownHosts?: { file: string; files: HuhuApi["vault"]["files"] };
  webPrincipal?: SshWebPrincipalLookup;
  browserDownload?: {
    issue(download: AuthorizedDownload): string;
  };
}

function createRuntime(
  ctx: Context,
  api: HuhuApi,
  credentialHost?: SshCredentialHost,
  execJobs?: { runtimeDir: string; vaultInstance: string; retainActivity?: RetainActivity },
  { webPrincipal, browserDownload, knownHosts }: SshOptions = {},
) {
  const requireWebSession = ({ caller, subject, delegatedBy }: CapabilityContext) => {
    if (!caller.startsWith("web:") || !subject || delegatedBy) throw errors.permissionDenied("SSH 工作台 Web 会话");
    const session = webPrincipal?.(caller, subject);
    if (!session || session.caller !== caller || session.subject !== subject || session.signal.aborted)
      throw errors.permissionDenied("SSH 工作台 Web 会话");
    return session;
  };
  const root = path.join(api.vault.stateDir, "ssh");
  const hosts = new HostConfigurations(credentialHost, api.vault.files);
  const directory = new HostDirectory(hosts, api.vault.files);
  const visibleHosts = (context: CapabilityContext) =>
    readPortableHosts(api.vault.files, selectedSshHosts(context)).sort((left, right) =>
      left.name.localeCompare(right.name),
    );
  const templates = new WorkspaceTemplates(api.vault.files, hosts);
  const forwardRules = new ForwardRules(api.vault.files, hosts);
  const monitorPanels = new MonitorPanels(api.vault.files, hosts);
  const routeReferences = (ids: ReadonlySet<string>) => ({
    templates: templates
      .list()
      .filter(({ panes }) => panes.some(({ hostId }) => ids.has(hostId)))
      .map(({ id, name, revision }) => ({ id, name, revision })),
    rules: forwardRules
      .list()
      .filter(({ hostId }) => ids.has(hostId))
      .map(({ id, name, revision }) => ({ id, name, revision })),
  });
  const preview = (edit: EditHostRoutes) => hosts.previewRoutes(edit, routeReferences);
  const verifyPreview = (edit: EditHostRoutes) => {
    const current = preview(edit);
    if (edit.previewRevision === undefined) {
      if (
        current.hosts.some(({ id }) => !edit.targets.some(({ hostId }) => hostId === id)) ||
        current.templates.length ||
        current.rules.length
      )
        throw errors.invalidInput("请先预览受影响的 SSH 路由和资源");
    } else if (edit.previewRevision !== current.revision) throw errors.versionConflict(current.revision);
  };
  const preferences = new SshPreferences(api.vault.files);
  const outboundProxies = new OutboundProxies(api.vault.files, credentialHost);
  const deviceProxies =
    credentialHost?.localRoot && credentialHost.localVaultInstanceId
      ? new DeviceProxies({
          localRoot: credentialHost.localRoot,
          localVaultInstanceId: credentialHost.localVaultInstanceId,
        })
      : undefined;
  const assertHostUnused = (id: string) => {
    templates.assertUnused(id);
    forwardRules.assertUnused(id);
  };
  const manager = new SshManager({
    hosts,
    knownHostsFile: knownHosts?.file,
    ...(knownHosts && { knownHostsFiles: knownHosts.files }),
    auditDir: path.join(root, "audit"),
    ...(execJobs && {
      externalAudit: { directory: path.join(execJobs.runtimeDir, "ssh-audit"), vaultInstance: execJobs.vaultInstance },
    }),
    withManagedAuth: (host, connect) => hosts.withAuthentication(host, connect),
    publish: (t, p) => api.events.publish(t, p),
    now: () => new Date(),
    connectionPreferences: () => preferences.runtime().connection,
    onConnectionRemoved: () => {
      transfers.reconcileLostConnections();
      clientUploads.reconcileLostConnections();
    },
    ...(deviceProxies && {
      deviceProxy: {
        commands: deviceProxies,
        currentRoute: (hostId: string) => connectionIdentity(readResourceRoute(api.vault.files, hostId).chain),
      },
    }),
    outbound: {
      resolve: (host) => effectiveOutboundProxy(api.vault.files, host),
      dial: (proxy, target, signal, assertCurrent) =>
        outboundProxies.dial(proxy, target, signal, dialOutboundProxy, assertCurrent),
    },
  });
  const runs = new WorkspaceRuns(api.vault.files, hosts, templates, manager, (id) =>
    api.events.publish("entity.changed", { kind: "ssh-workspace-run", id, op: "updated" }),
  );
  const operations = execJobs && {
    ...execJobs,
    receipts: new OperationReceipts(path.join(execJobs.runtimeDir, "ssh-exec-intents.ndjson")),
  };
  const hostIntents =
    execJobs &&
    new HostIntents(
      new OperationReceipts(path.join(execJobs.runtimeDir, "ssh-host-intents.ndjson")),
      execJobs.vaultInstance,
    );
  const boundHost = (
    context: CapabilityContext,
    binding: { hostId: string; routeRevision: string; expectedRevision: string },
  ) => {
    const chain = readBoundRoute(api.vault.files, context, binding);
    const target = chain.at(-1)!;
    if (target.revision !== binding.expectedRevision) throw errors.versionConflict(target.revision);
    return { target, ids: chain.map(({ id }) => id) };
  };
  const configurationRoutes = (context: CapabilityContext, bindings: Parameters<typeof boundSshRoutes>[2]) => {
    const read = () => boundSshRoutes(api.vault.files, context, bindings);
    return {
      authorize: () => [...read().values()].flatMap(({ route }) => route.map(({ hostId }) => hostId)),
      require: (hostIds: readonly string[]) => {
        const routes = read();
        const required = new Set(hostIds);
        if (routes.size !== required.size || [...required].some((id) => !routes.has(id)))
          throw errors.notFound("当前授权内的 SSH 配置绑定");
        return routes;
      },
    };
  };
  const publicProbes = new PublicSshProbes(api.vault.files, manager, operations, (id) =>
    api.events.publish("entity.changed", { kind: "ssh-external-connection", id, op: "updated" }),
  );
  const publicJobs = operations
    ? new PublicExecJobs(
        api.vault.files,
        publicProbes,
        operations.receipts,
        operations.vaultInstance,
        manager,
        operations.retainActivity,
        (id) => api.events.publish("entity.changed", { kind: "ssh-exec-job", id, op: "updated" }),
      )
    : undefined;
  const publicShells = new PublicShells(publicProbes, hostIntents, credentialHost, (id) =>
    api.events.publish("entity.changed", { kind: "ssh-external-shell", id, op: "updated" }),
  );
  const publicWorkspaces = new PublicWorkspaces(
    api.vault.files,
    publicProbes,
    publicShells,
    templates,
    hostIntents,
    (id) => api.events.publish("entity.changed", { kind: "ssh-workspace-run", id, op: "updated" }),
  );
  const publicFiles = new PublicFileSessions(manager, publicProbes, publicShells, hostIntents, credentialHost, (id) => {
    publicTransfers.releaseFileSession(id);
    api.events.publish("entity.changed", { kind: "ssh-external-file-session", id, op: "updated" });
  });
  const publicTransfers = new PublicTransfers(publicFiles, manager, hostIntents, (id) =>
    api.events.publish("entity.changed", { kind: "ssh-transfer", id, op: "updated" }),
  );
  const files = new FileSessions(manager);
  registerSftpBookmarks(api, files, requireWebSession);
  const clientUploads = registerClientUploads(api, manager, files, publicFiles);
  const workbenchDownloads = new WorkbenchDownloads(manager, files);
  registerScp(api, files, manager);
  registerPrivilegedFiles(api, files, manager);
  const archives = new Archives(files, manager);
  const publicArchives = new PublicArchives(publicFiles);
  const transfers = new Transfers(
    files,
    manager,
    (id) => api.events.publish("entity.changed", { kind: "ssh-transfer", id, op: "updated" }),
    () => preferences.runtime().transfer.parallel,
    false,
    execJobs &&
      new TransferRecovery(path.join(execJobs.runtimeDir, "ssh-transfer-recovery.json"), execJobs.vaultInstance),
  );
  const forwarding = new ForwardRuns(forwardRules, manager, (id) => {
    api.events.publish("entity.changed", { kind: "ssh-forward-run", id, op: "updated" });
  });
  new ForwardPlans(api, forwardRules, forwarding);
  const publicForwarding = new PublicForwarding(api.vault.files, forwardRules, publicProbes, hostIntents, (id) =>
    api.events.publish("entity.changed", { kind: "ssh-forward-run", id, op: "updated" }),
  );
  const monitorPlans = new MonitorPlans(api, monitorPanels);
  const monitors = new Monitors(monitorPanels, manager, monitorPlans);
  monitorPlans.register(monitors);
  const publicMonitors = new PublicMonitors(monitorPanels, manager, publicProbes, hostIntents, (id) =>
    api.events.publish("entity.changed", { kind: "ssh-external-monitor", id, op: "updated" }),
  );
  registerSshKeys(api, hosts);
  registerOutboundProxies(api, outboundProxies, hosts, deviceProxies);
  registerDeviceProxies(api, deviceProxies);
  registerHostAuthorities(api, hosts, manager);
  registerShortcuts(api);
  registerSshDraft(api, hosts, manager);
  registerSshAuthentication(api, manager);
  const disposeQuickConnections = registerQuickConnections(api, manager);
  registerSshConfigSync(api, hosts);
  const proxyShare = registerSshProxyShare(api, manager);
  registerSshWorkspacePanes(api, runs, publicWorkspaces);
  const recordings =
    execJobs &&
    registerSshRecordings(
      api,
      manager,
      path.join(execJobs.runtimeDir, "ssh-recordings"),
      () => preferences.runtime().recording,
    );
  api.events.subscribe((event) => {
    if (event.type !== "entity.changed" || !("kind" in event.payload)) return;
    if (event.payload.kind === "tool-access") {
      publicJobs?.revokeUnauthorized();
      publicForwarding.revokeUnauthorized();
      publicWorkspaces.revokeUnauthorized();
      publicProbes.revokeUnauthorized();
      clientUploads.reconcileLostConnections();
    }
    if (event.payload.kind === "ssh-host" || event.payload.kind === "ssh-outbound-proxy")
      publicProbes.revalidateRoutes();
    if (event.payload.kind === "ssh-forward") publicForwarding.revalidateRules();
    if (event.payload.kind === "ssh-monitor-panel") publicMonitors.revalidatePanels();
    if (event.payload.kind === "automation-plan") monitors.refreshPlans();
  });
  ctx.effect(() => () => {
    hosts.dispose();
    disposeQuickConnections();
    clientUploads.dispose();
    workbenchDownloads.dispose();
    publicJobs?.dispose();
    publicProbes.dispose();
    publicWorkspaces.dispose();
    publicShells.dispose();
    publicTransfers.dispose();
    publicFiles.dispose();
    monitors.dispose();
    publicMonitors.dispose();
    publicForwarding.dispose();
    forwarding.dispose();
    transfers.dispose();
    files.dispose();
    runs.dispose();
    recordings?.dispose();
    proxyShare.dispose();
    deviceProxies?.dispose();
    manager.disposeAll();
  });

  return {
    api,
    preferences,
    publicMonitors,
    monitors,
    manager,
    monitorPanels,
    monitorPlans,
    hostIntents,
    configurationRoutes,
    forwardRules,
    publicForwarding,
    forwarding,
    templates,
    runs,
    publicWorkspaces,
    requireWebSession,
    hosts,
    directory,
    credentialHost,
    visibleHosts,
    preview,
    verifyPreview,
    boundHost,
    assertHostUnused,
    publicProbes,
    publicJobs,
    publicFiles,
    files,
    archives,
    publicArchives,
    transfers,
    publicTransfers,
    workbenchDownloads,
    browserDownload,
    webPrincipal,
    publicShells,
  };
}

export type SshRuntime = ReturnType<typeof createRuntime>;

export function apply(
  ctx: Context,
  api: HuhuApi,
  credentialHost?: SshCredentialHost,
  execJobs?: { runtimeDir: string; vaultInstance: string; retainActivity?: RetainActivity },
  options: SshOptions = {},
): { manager: SshManager } {
  const runtime = createRuntime(ctx, api, credentialHost, execJobs, options);
  const {
    webPrincipal,
    manager,
    preferences,
    transfers,
    directory,
    visibleHosts,
    publicProbes,
    publicJobs,
    requireWebSession,
    publicShells,
  } = runtime;
  api.defineCapability(bindCapability(sshCapabilityDescriptors.settingsGet, () => preferences.get()));
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.settingsUpdate, async ({ caller, signal }, input) => {
      const saved = await preferences.update(input, signal);
      // Applying an external default must not dispatch work already queued by the workbench.
      if (input.change.section === "transfer" && (caller === "desktop" || caller.startsWith("plugin:")))
        transfers.preferencesChanged();
      return saved;
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.hostsDirectory, (context, i) =>
      directory.list(i, isWorkbenchCaller(context.caller) ? undefined : visibleHosts(context)),
    ),
  );
  api.defineCapability(
    bindCapability(
      sshCapabilityDescriptors.resourcesHostGet,
      (context, i) => authorizedResourceRoute(api.vault.files, context, i.hostId).view,
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.resourcesConnectionStart, (context, input) =>
      publicProbes.start(context, input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.resourcesConnectionGet, (context, input) =>
      publicProbes.read(context, input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.resourcesConnectionList, (context) => publicProbes.list(context)),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.resourcesTrustDecide, (context, input) =>
      publicProbes.decide(context, input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.keyboardRespond, (context, input) =>
      publicProbes.respondKeyboard(context, input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.passwordRespond, (context, input) =>
      publicProbes.respondPassword(context, input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.jobsList, (context, { hostId }) => {
      if (!publicJobs) return [];
      return isWorkbenchCaller(context.caller) ? publicJobs.workbenchList(hostId) : publicJobs.list(context, hostId);
    }),
  );
  if (publicJobs) {
    api.defineCapability(
      bindCapability(sshCapabilityDescriptors.jobsPrepare, (context, input) => publicJobs.prepare(context, input)),
    );
    api.defineCapability(
      bindCapability(sshCapabilityDescriptors.jobsStart, (context, input) => publicJobs.start(context, input)),
    );
    api.defineCapability(
      bindCapability(sshCapabilityDescriptors.jobsGet, (context, input) => publicJobs.get(context, input.jobId)),
    );
    api.defineCapability(
      bindCapability(sshCapabilityDescriptors.jobsOutputRead, (context, input) => publicJobs.read(context, input)),
    );
    api.defineCapability(
      bindCapability(sshCapabilityDescriptors.jobsCancel, (context, input) =>
        isWorkbenchCaller(context.caller)
          ? publicJobs.cancelWorkbench(input.jobId)
          : publicJobs.cancel(context, input.jobId),
      ),
    );
  }
  registerMonitoring(runtime);
  registerWorkspaceRoutes(runtime);
  registerHostManagement(runtime);
  registerConnections(runtime);
  registerFileSessions(runtime);
  registerSftp(runtime);
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.shellsOpen, (context, input) => {
      if (isWorkbenchCaller(context.caller)) {
        const owner = webPrincipal && context.caller !== "desktop" ? requireWebSession(context) : undefined;
        return manager.openWorkbenchShell(input.hostId, { cols: input.cols, rows: input.rows }, context.signal, owner);
      }
      if (!("attemptId" in input)) throw errors.invalidInput("打开外部 SSH 终端需要连接和意图键");
      return publicShells.open(context, input);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.shellsList, (context, { hostId }) =>
      isWorkbenchCaller(context.caller)
        ? [...manager.listShells(hostId), ...publicShells.workbenchList(hostId)]
        : publicShells.list(context, hostId),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.shellsClose, (context, input) => {
      if (isWorkbenchCaller(context.caller)) {
        const id = "id" in input ? input.id : input.shellId;
        return { closed: publicShells.closeWorkbench(id) || manager.closeShell(id) };
      }
      if (!("shellId" in input)) throw errors.invalidInput("关闭外部 SSH 终端需要 shellId 和意图键");
      return publicShells.close(context, input);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.shellsRead, (context, input) => publicShells.read(context, input)),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.shellsWrite, (context, input) => publicShells.write(context, input)),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.shellsResize, (context, input) => publicShells.resize(context, input)),
  );
  registerSshTerminalBridge(api, manager, webPrincipal);
  return { manager };
}
