import { existsSync } from "node:fs";
import path from "node:path";
import MailComposer from "nodemailer/lib/mail-composer";
import SMTPConnection from "nodemailer/lib/smtp-connection";
import { errors, PluginManifestSchema, type HomeWidgetDefinition } from "@huhu/contracts";
import {
  builtinPluginMeta as meta,
  type BuiltinPluginId,
  type BuiltinPluginMeta,
} from "@huhu/contracts/builtin-plugin-meta";
import {
  builtinMcpDirectory,
  mcpToolName,
  toolSelection,
  type CapabilityDescriptor,
  type CapabilityRegistry,
  type Dispatcher,
  type ExposureStore,
  type ExternalPlugins,
  type GatewayAudit,
  type GatewayTokens,
  type HealthCheck,
  type HomeStore,
  type McpRegistries,
  type NotificationStore,
  type PluginEntry,
  type PluginManager,
  type RunningServer,
  type TaskMcpCredentials,
  type TokenTable,
} from "@huhu/kernel";
import { machineId, type DeviceDispatchBudget, type ValidatePackageStaging, type Vault } from "@huhu/vault";
import {
  createMcpSourcePlugin,
  exportPortableMcpSources,
  MCP_SOURCES_SERVICE,
  mcpSourceDescriptors,
} from "@huhu/plugin-mcp/engine";
import tasksManifest from "@huhu/plugin-tasks/manifest" with { type: "json" };
import notesManifest from "@huhu/plugin-notes/manifest" with { type: "json" };
import ledgerManifest from "@huhu/plugin-ledger/manifest" with { type: "json" };
import * as ledger from "@huhu/plugin-ledger/engine";
import mailManifest from "@huhu/plugin-mail/manifest" with { type: "json" };
import safeManifest from "@huhu/plugin-safe/manifest" with { type: "json" };
import homecliManifest from "@huhu/plugin-homecli/manifest" with { type: "json" };
import automationsManifest from "@huhu/plugin-automations/manifest" with { type: "json" };
import versioningManifest from "@huhu/plugin-versioning/manifest" with { type: "json" };
import sshManifest from "@huhu/plugin-ssh/manifest" with { type: "json" };
import * as homecli from "@huhu/plugin-homecli/engine";
import * as automations from "@huhu/plugin-automations/engine";
import * as mail from "@huhu/plugin-mail/engine";
import * as notes from "@huhu/plugin-notes/engine";
import * as ssh from "@huhu/plugin-ssh/engine";
import { tasksHomeWidget } from "@huhu/plugin-tasks/home-widget";
import { recentNotesHomeWidget } from "@huhu/plugin-notes/shared";
import { homecliEntryHomeWidget } from "@huhu/plugin-homecli/shared";
import { sshHostsWidget } from "@huhu/plugin-ssh/shared";
import { automationSummaryWidget } from "@huhu/plugin-automations/shared";
import { gitHomeWidget } from "@huhu/plugin-versioning/shared";
import * as versioning from "@huhu/plugin-versioning/engine";
import * as safe from "@huhu/plugin-safe/engine";
import * as tasks from "@huhu/plugin-tasks/engine";
import type { ModuleCredentialHost } from "./module-credential-host.js";
import type { LocalMcpListener } from "./mcp-listener.js";
import type { createEnginePublicHost } from "./public-host.js";

export interface BuiltinEngineContext {
  vault: Vault;
  plugins: PluginManager;
  registry: CapabilityRegistry;
  dispatcherRef: { current?: Dispatcher };
  getService<T>(name: string): T | undefined;
  moduleCredentialHost: ModuleCredentialHost | undefined;
  dispatchBudget: DeviceDispatchBudget | undefined;
  taskDispatchExecutor: tasks.TaskDispatchExecutor | null | undefined;
  mailOAuth: mail.MailOAuthRuntime | undefined;
  settingsZone(): string;
  schedulingReady: Promise<void>;
  knowledgeWriter: notes.KnowledgeWriter;
  mcpVaultInstance: string;
  hasRootIdentity: boolean;
  mcpListener: LocalMcpListener;
  mcpRegistries: McpRegistries;
  taskMcp: TaskMcpCredentials;
  gatewayTokens: GatewayTokens;
  gatewayAudit: GatewayAudit;
  tokens: TokenTable;
  exposure: ExposureStore;
  notifications: NotificationStore;
  home: HomeStore;
  retainLongOperation(): () => void;
  isClosing(): boolean;
  // These dependencies are published after registration, before the respective handlers run.
  readonly external: ExternalPlugins;
  readonly server: RunningServer | undefined;
  readonly publicAccess: ReturnType<typeof createEnginePublicHost>;
  planRuntime: ReturnType<typeof automations.apply>["runtime"] | undefined;
  safeStatus: ReturnType<typeof safe.apply> | undefined;
  ledgerScopeRestoreGuard?: ledger.LedgerScopeRestoreGuard;
}

export interface BuiltinEnginePluginEntry {
  readonly meta: BuiltinPluginMeta;
  readonly capabilities: readonly CapabilityDescriptor[];
  readonly homeWidget?: { order: number; definition: HomeWidgetDefinition };
  readonly backupParticipant?: {
    snapshot: object;
    validateStaging?: ValidatePackageStaging;
    prepareStaging?: typeof notes.prepareKnowledgeRestore;
  };
  readonly health?: { order: number; check(context: BuiltinEngineContext): Promise<HealthCheck | undefined> };
  create(context: BuiltinEngineContext): PluginEntry;
}

// Registration order is also the default startup order for independent plugins.
// Runtime references are scoped to a single boot, never to this shared table.
export const builtinEngineRegistry = {
  mcp: {
    meta: meta.mcp,
    capabilities: mcpSourceDescriptors,
    create({
      vault,
      moduleCredentialHost,
      mcpVaultInstance,
      hasRootIdentity,
      mcpListener,
      plugins,
      gatewayTokens,
      registry,
      dispatcherRef,
      gatewayAudit,
    }) {
      return createMcpSourcePlugin({
        vaultInstance: mcpVaultInstance,
        hostId: machineId(),
        ...(moduleCredentialHost && { credentialHost: { ...moduleCredentialHost, vault } }),
        ...(!vault.readOnly &&
          hasRootIdentity && {
            approvalPath: path
              .relative(vault.root, path.join(vault.runtimeDir, "mcp-source-approvals.json"))
              .split(path.sep)
              .join("/"),
          }),
        publishSignal: () =>
          mcpListener.enabled() && plugins.isEnabled("mcp") ? gatewayTokens.mcpSignal() : undefined,
        endpoint: () => mcpListener.status().url,
        isBuiltinName: (name) => registry.knownNames().some((capability) => mcpToolName(capability) === name),
        builtinDirectory: () => {
          const dispatcher = dispatcherRef.current;
          return builtinMcpDirectory(
            dispatcher
              ?.discover("http")
              .map((def) => ({ name: def.name, durableIntent: dispatcher.supportsDurableIntent(def) })) ?? [],
            true,
          );
        },
        audit: (row) => gatewayAudit.add(row),
      });
    },
  },
  tasks: {
    meta: meta.tasks,
    capabilities: Object.values(tasks.taskToolDescriptors),
    homeWidget: { order: 4, definition: tasksHomeWidget },
    create: ({ settingsZone, schedulingReady, dispatchBudget, taskDispatchExecutor }) => ({
      manifest: PluginManifestSchema.parse(tasksManifest),
      apply: (ctx, api) =>
        tasks.apply(ctx, api, {
          zone: settingsZone,
          schedulingReady,
          ...(dispatchBudget && { dispatchBudget }),
          ...(taskDispatchExecutor !== undefined && { dispatchExecutor: taskDispatchExecutor }),
        }),
    }),
  },
  notes: {
    meta: meta.notes,
    capabilities: notes.notesCapabilityDescriptors,
    homeWidget: { order: 5, definition: recentNotesHomeWidget },
    backupParticipant: {
      snapshot: { knowledgePackageSelection: notes.knowledgePackageSelection },
      prepareStaging: notes.prepareKnowledgeRestore,
    },
    create: (d) => ({
      manifest: PluginManifestSchema.parse(notesManifest),
      apply: (ctx, api) =>
        void notes.apply(ctx, api, {
          zone: d.settingsZone,
          preview: d.publicAccess.previews,
          ...(d.moduleCredentialHost && { credentialHost: { ...d.moduleCredentialHost, vault: d.vault } }),
        }),
    }),
  },
  ledger: {
    meta: meta.ledger,
    capabilities: ledger.ledgerCapabilityDescriptors,
    backupParticipant: {
      snapshot: {
        withLedgerSnapshot: ledger.withLedgerSnapshot,
        ledgerPackageSelection: ledger.ledgerPackageSelection,
      },
      validateStaging: ledger.validateLedgerPackage,
    },
    create: (d) => ({
      manifest: PluginManifestSchema.parse(ledgerManifest),
      apply: (ctx, api) =>
        ledger.apply(
          ctx,
          api,
          () => d.dispatcherRef.current!,
          d.settingsZone,
          (guard) => {
            d.ledgerScopeRestoreGuard = guard;
            return () => {
              if (d.ledgerScopeRestoreGuard === guard) delete d.ledgerScopeRestoreGuard;
            };
          },
        ),
    }),
  },
  mail: {
    meta: meta.mail,
    capabilities: mail.mailCapabilityDescriptors,
    backupParticipant: {
      snapshot: {
        withMailSnapshot: mail.withMailSnapshot,
        mailPackageSelection: mail.mailPackageSelection,
        mailAccountPackageFile: mail.mailAccountPackageFile,
      },
      validateStaging: mail.validateMailPackage,
    },
    create: (d) => ({
      manifest: PluginManifestSchema.parse(mailManifest),
      apply: (ctx, api) =>
        mail.apply(
          ctx,
          api,
          d.moduleCredentialHost ? { ...d.moduleCredentialHost, vault: d.vault } : undefined,
          mail.createMailSmtpTransport({ SMTPConnection, MailComposer }),
          { notify: ({ id, ...notice }) => void d.notifications.create(notice, id) },
          d.mailOAuth,
          {
            aiCatalogDeclared: true,
            webPrincipal: d.publicAccess.principal,
            webOAuth: {
              callbackOrigin: d.publicAccess.callbackOrigin,
              issuers: d.mailOAuth?.webIssuers ?? mail.createMailWebOAuthIssuers(process.env),
            },
          },
        ),
    }),
  },
  safe: {
    meta: meta.safe,
    capabilities: safe.safeCapabilityDescriptors,
    backupParticipant: {
      snapshot: { withSafePackageSnapshot: safe.withSafePackageSnapshot },
      validateStaging: safe.validateSafePackage,
    },
    health: {
      order: 2,
      async check({ safeStatus: instance }) {
        const safeStatus = instance?.status();
        if (!safeStatus) return;
        return {
          id: "safe",
          title: "保险箱",
          status: safeStatus.corrupt ? "error" : "ok",
          detail: safeStatus.corrupt
            ? "keyring 文件损坏，保险箱不可用"
            : safeStatus.initialized
              ? safeStatus.locked
                ? "已锁定"
                : "已解锁"
              : "尚未设置",
        };
      },
    },
    create: (d) => ({
      manifest: PluginManifestSchema.parse(safeManifest),
      apply: (ctx, api) => {
        const instance = safe.apply(ctx, api, { catalogDeclared: true });
        d.safeStatus = instance;
        ctx.effect(() => () => {
          if (d.safeStatus === instance) d.safeStatus = undefined;
        });
      },
    }),
  },
  homecli: {
    meta: meta.homecli,
    capabilities: homecli.agentToolDescriptors,
    homeWidget: { order: 6, definition: homecliEntryHomeWidget },
    backupParticipant: {
      snapshot: {
        workspacePackageSnapshot: homecli.workspacePackageSnapshot,
        workspacePackageCatalog: homecli.workspacePackageCatalog,
        workspacePackagePath: homecli.workspacePackagePath,
        workspaceSpaceDirectory: homecli.workspaceSpaceDirectory,
      },
      validateStaging: homecli.validateWorkspacePackage,
    },
    health: {
      order: 1,
      async check({ getService }) {
        const cli = getService<{
          core: { probe(): Promise<{ state: string; version: string | null; error?: string }> };
        }>("homecli");
        if (!cli) return;
        // 诊断是只读动作：不为检查而拉起 Core。未运行但随包程序在 → 正常（打开终端时按需启动）
        const st = await cli.core.probe().catch((e: unknown) => ({
          state: "unavailable",
          version: null,
          error: e instanceof Error ? e.message : String(e),
        }));
        return st.state === "connected"
          ? { id: "herdr", title: "Herdr Core", status: "ok", detail: `已连接${st.version ? ` · ${st.version}` : ""}` }
          : st.state === "idle"
            ? { id: "herdr", title: "Herdr Core", status: "ok", detail: "未运行，打开 Agent 终端时按需启动" }
            : {
                id: "herdr",
                title: "Herdr Core",
                status: "error",
                detail: st.error ?? "未启动或连接失败",
                action: { label: "重启 Core", target: "homecli", capability: "homecli.runtime.coreRestart" },
              };
      },
    },
    create(d) {
      const { dispatchBudget, moduleCredentialHost, mcpListener, plugins, gatewayTokens, getService, taskMcp } = d;
      const homecliBin = process.env["HUHU_HOMECLI_HC_BIN"];
      const borrowedCoreEndpoint = process.env["HUHU_HOMECLI_CORE_ENDPOINT"];
      const borrowedCoreSession = process.env["HUHU_HOMECLI_CORE_SESSION"];
      return {
        manifest: PluginManifestSchema.parse(homecliManifest),
        apply: (ctx, api) =>
          void homecli.apply(ctx, api, {
            webSessionPrincipal: d.publicAccess.principal,
            ...(dispatchBudget && { dispatchBudget }),
            ...(homecliBin && { herdrBin: homecliBin }),
            ...(borrowedCoreEndpoint && {
              borrowedCore: {
                endpoint: borrowedCoreEndpoint,
                ...(borrowedCoreSession && { session: borrowedCoreSession }),
              },
            }),
            ...(moduleCredentialHost && {
              ...(process.platform === "darwin" && {
                agyDispatch: {
                  root: path.join(
                    path.dirname(moduleCredentialHost.localRoot),
                    "homecli",
                    "agy-dispatch",
                    moduleCredentialHost.localVaultInstanceId,
                  ),
                },
              }),
              codexDispatch: {
                root: path.join(
                  path.dirname(moduleCredentialHost.localRoot),
                  "homecli",
                  "codex-dispatch",
                  moduleCredentialHost.localVaultInstanceId,
                ),
                helper: process.env["HUHU_CODEX_DISPATCH_HELPER"],
                nodeBin: process.env["HUHU_NODE_BIN"],
                binary: process.env["HUHU_CODEX_DISPATCH_BIN"],
                home: process.env["HUHU_CODEX_DISPATCH_HOME"],
                taskMcp: {
                  available: () =>
                    !!d.server && mcpListener.enabled() && plugins.isEnabled("mcp") && plugins.isEnabled("tasks"),
                  issue: ({ key, authorization }, runtime) => {
                    const server = d.server;
                    if (!server || !mcpListener.enabled() || !plugins.isEnabled("mcp")) return;
                    const generation = gatewayTokens.mcpSignal();
                    const current = () =>
                      !generation.aborted &&
                      mcpListener.enabled() &&
                      plugins.isEnabled("mcp") &&
                      plugins.isEnabled("homecli") &&
                      plugins.isEnabled("tasks") &&
                      getService<(dispatchKey: typeof key, grant: typeof authorization) => boolean>(
                        "taskMcpAuthorization",
                      )?.(key, authorization) === true;
                    if (!current()) return;
                    const token = taskMcp.issue({ ...runtime, current, tools: authorization.tools });
                    return { url: `http://127.0.0.1:${server.port}/mcp`, token };
                  },
                },
              },
            }),
          }),
      };
    },
  },
  automations: {
    meta: meta.automations,
    capabilities: [
      ...Object.values(automations.automationToolDescriptors),
      ...Object.values(automations.terminalApprovalDescriptors),
    ],
    homeWidget: { order: 3, definition: automationSummaryWidget },
    create(d) {
      const {
        settingsZone,
        schedulingReady,
        mcpRegistries,
        tokens,
        mcpVaultInstance,
        gatewayTokens,
        plugins,
        exposure,
        moduleCredentialHost,
        notifications,
        home,
      } = d;
      return {
        manifest: PluginManifestSchema.parse(automationsManifest),
        apply: (ctx, api) => {
          const cli = () =>
            api.service<{ spaces: { list(): { id: string; root: string }[] }; detector: homecli.AgentDetector }>(
              "homecli",
            );
          const { runtime: scheduler } = automations.apply(ctx, api, {
            zone: settingsZone,
            schedulingReady,
            taskScanPrincipalCurrent: (caller, subject) =>
              mcpRegistries.hasPrincipal(caller, subject) || (caller !== "mcp" && tokens.hasPrincipal(caller, subject)),
            planPrincipalCurrent: ([instance, kind, subject]) => {
              if (instance !== mcpVaultInstance || kind !== "web") return false;
              try {
                return gatewayTokens.list().some(({ id, purpose }) => id === subject && purpose === "web");
              } catch {
                return false;
              }
            },
            planSourceReason: (id) => plugins.status(id)?.reasonCode,
            planCallerGrants: () => {
              const current = exposure.snapshot();
              return (
                ["preview", "createUser", "update", "pause", "resume", "delete", "restoreDefaults", "runNow"] as const
              ).filter((operation) => toolSelection(current, `automations.plans.${operation}`) === true);
            },
            externalPlanActions: () => d.external.automationActionIds(),
            planExternalRetry: (request) => d.external.authorizeAutomationRetry(request),
            isClosing: d.isClosing,
            ...(moduleCredentialHost && {
              localApprovals: {
                root: moduleCredentialHost.localRoot,
                vaultInstanceId: moduleCredentialHost.localVaultInstanceId,
              },
            }),
            cliAvailable: (p) =>
              cli()
                ?.detector.cached()
                .some((entry) => entry.id === p && entry.installed && entry.path && entry.headless) ?? false,
            // HomeCLI seeds paths without spawning tools. Only a scan needs a fresh probe.
            refreshClis: async () => {
              await cli()?.detector.detect();
            },
            spaceState: (id) => {
              const s = cli()
                ?.spaces.list()
                .find((x) => x.id === id);
              return s
                ? existsSync(s.root)
                  ? { state: "ok", root: s.root }
                  : { state: "inaccessible" }
                : { state: "missing" };
            },
            reminderNotifications: {
              send: ({ id, ...notification }) => void notifications.create(notification, id),
              has: (id) => notifications.has(id),
            },
            focusDeadline: home.focusDeadline(),
          });
          d.planRuntime = scheduler;
          ctx.effect(() => () => {
            if (d.planRuntime === scheduler) d.planRuntime = undefined;
          });
        },
      };
    },
  },
  versioning: {
    meta: meta.versioning,
    capabilities: versioning.versioningCapabilityDescriptors,
    homeWidget: { order: 2, definition: gitHomeWidget },
    create: (d) => {
      const { knowledgeWriter, vault, plugins, notifications, moduleCredentialHost, getService } = d;
      return {
        manifest: PluginManifestSchema.parse(versioningManifest),
        apply: (ctx, api) =>
          void versioning.apply(ctx, api, {
            safeSnapshots: safe.safeGitSnapshots(api.vault.files),
            managedHistory: notes.managedKnowledgeHistory(knowledgeWriter, vault.files),
            knowledgeSync: notes.knowledgeSyncPolicy(vault.files, knowledgeWriter, () => plugins.isEnabled("notes")),
            candidateValidation: tasks.taskSyncValidation(vault.root),
            scopeSources: {
              async ledger(includeAttachments, signal) {
                if (!plugins.isEnabled("ledger")) return null;
                return ledger.withLedgerSnapshot(vault.files, () => {
                  signal.throwIfAborted();
                  const selection = ledger.ledgerScopeSelection(vault.files, includeAttachments);
                  signal.throwIfAborted();
                  if (!plugins.isEnabled("ledger")) return null;
                  return {
                    revision: selection.revision,
                    paths: selection.paths,
                    attachmentPaths: selection.attachmentPaths,
                    projectedPaths: [...selection.computedFiles.keys()],
                  };
                });
              },
              async captureLedger(includeAttachments, expectedRevision, paths, signal) {
                if (!plugins.isEnabled("ledger") || paths.length > 20_000 || new Set(paths).size !== paths.length)
                  return null;
                return ledger.withLedgerSnapshot(vault.files, () => {
                  signal.throwIfAborted();
                  const selection = ledger.ledgerScopeSelection(vault.files, includeAttachments);
                  if (selection.revision !== expectedRevision) return null;
                  const bytes = new Map<string, Uint8Array>();
                  let total = 0;
                  for (const relative of paths) {
                    signal.throwIfAborted();
                    const content = selection.readSnapshotFile(relative);
                    total += content.byteLength;
                    if (total > 64 * 1024 * 1024) return null;
                    bytes.set(relative, content);
                  }
                  signal.throwIfAborted();
                  return plugins.isEnabled("ledger") ? bytes : null;
                });
              },
              async ledgerBackup(files, bookId, includeAttachments, signal) {
                signal.throwIfAborted();
                if (!plugins.isEnabled("ledger")) return null;
                const archive = ledger.exportScopeLedgerBackup(files, bookId, includeAttachments);
                signal.throwIfAborted();
                return plugins.isEnabled("ledger") ? archive : null;
              },
              async settleLedgerRestore(context, previewId, decision) {
                const guard = d.ledgerScopeRestoreGuard;
                if (!guard) return null;
                // This is a private composition closure, not an unscoped plugin service.
                const ownerCurrent = () => {
                  context.signal.throwIfAborted();
                  context.assertCapabilityCurrent?.();
                  const capabilities = d.dispatcherRef.current?.discover("desktop");
                  if (
                    context.caller !== "desktop" ||
                    context.delegatedBy ||
                    !plugins.isEnabled("ledger") ||
                    d.ledgerScopeRestoreGuard !== guard ||
                    !capabilities?.some(({ name }) => name === "ledger.backups.status") ||
                    (decision === "abandon" && !capabilities.some(({ name }) => name === "ledger.backups.cancel"))
                  )
                    throw errors.permissionDenied("账本原恢复回查");
                };
                ownerCurrent();
                const result = await guard(context, previewId, decision, ownerCurrent);
                ownerCurrent();
                return result;
              },
              async mcp(signal) {
                signal.throwIfAborted();
                if (!plugins.isEnabled("mcp")) return null;
                const service = getService<{
                  store: {
                    read(): {
                      data: { sources: Parameters<typeof exportPortableMcpSources>[0] };
                      rejectedCount: number;
                    };
                  };
                }>(MCP_SOURCES_SERVICE);
                if (!service) return null;
                const { data, rejectedCount } = service.store.read();
                const document = exportPortableMcpSources(data.sources);
                signal.throwIfAborted();
                if (!plugins.isEnabled("mcp") || getService(MCP_SOURCES_SERVICE) !== service) return null;
                // Only the existing A09 portable declaration leaves its owner;
                // no live MCP source config, command, URL or grants enter versioning.
                return { document, rejectedCount };
              },
            },
            notifyHistoryFailure: (id, title) => {
              notifications.create(
                {
                  title,
                  module: "versioning",
                  body: "请检查本机 Git 和存储。保留的版本会自动重试，也可重新启用「版本与同步」后重试。",
                },
                id,
              );
            },
            ...(moduleCredentialHost && { credentialHost: { ...moduleCredentialHost, vault } }),
          }),
      };
    },
  },
  ssh: {
    meta: meta.ssh,
    capabilities: Object.values(ssh.sshCapabilityDescriptors),
    homeWidget: { order: 1, definition: sshHostsWidget },
    backupParticipant: {
      snapshot: { sshPortablePackageFiles: ssh.sshPortablePackageFiles },
      validateStaging: ssh.validateSshPackage,
    },
    create: (d) => ({
      manifest: PluginManifestSchema.parse(sshManifest),
      apply: (ctx, api) => {
        ssh.apply(
          ctx,
          api,
          d.moduleCredentialHost ? { ...d.moduleCredentialHost, vault: d.vault } : undefined,
          !d.vault.files.readOnly && d.hasRootIdentity
            ? {
                runtimeDir: d.vault.runtimeDir,
                vaultInstance: d.mcpVaultInstance,
                retainActivity: d.retainLongOperation,
              }
            : undefined,
          { webPrincipal: d.publicAccess.principal, browserDownload: d.publicAccess.handles },
        );
      },
    }),
  },
} satisfies { [Id in BuiltinPluginId]: BuiltinEnginePluginEntry & { meta: { id: Id } } };

export const builtinEnginePlugins: readonly BuiltinEnginePluginEntry[] = Object.values(builtinEngineRegistry);

export function registerBuiltinPlugins(context: BuiltinEngineContext) {
  for (const entry of builtinEnginePlugins) {
    const plugin = entry.create(context);
    const { id, activation, defaultEnabled, hasBackgroundGuards } = entry.meta;
    const manifest = plugin.manifest;
    if (
      manifest.id !== id ||
      manifest.origin !== "builtin" ||
      manifest.activation !== activation ||
      manifest.defaultEnabled !== defaultEnabled ||
      (hasBackgroundGuards && activation !== "vault-open")
    ) {
      throw new Error(`Inconsistent builtin plugin manifest: ${id}`);
    }
    context.plugins.register(plugin);
  }
}
