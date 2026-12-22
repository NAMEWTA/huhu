import enginePackage from "../package.json" with { type: "json" };
import { createEnginePublicHost } from "./public-host.js";
import type { PublicHostConfig } from "@huhu/contracts";
import { syncBundledSkills } from "./bundled-skills.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, renameSync, rmSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import MailComposer from "nodemailer/lib/mail-composer";
import SMTPConnection from "nodemailer/lib/smtp-connection";
import { z } from "zod";
import trashItem from "trash";
import {
  CapabilityRegistry,
  Dispatcher,
  PluginManager,
  PluginPreferences,
  type PluginAdmission,
  defineCapability,
  createHuhuContext,
  EventBus,
  GatewayAudit,
  IdempotencyStore,
  OperationReceipts,
  TokenTable,
  TaskMcpCredentials,
  NotificationStore,
  EventLog,
  describeEvent,
  ExposureStore,
  KnowledgeAccessGate,
  toolResourceIds,
  toolSelection,
  ExternalPlugins,
  GatewayTokens,
  mcpToolName,
  builtinMcpDirectory,
  type ExternalMcpTools,
  type CapabilityContext,
  registerHealthCapabilities,
  type HealthCheck,
  type LocalCredentialProtection,
  registerNotificationAndSettings,
  readSettingsFile,
  HomeStore,
  registerHomeCapabilities,
  registerPackageCapabilities,
  registerExternalPluginCapabilities,
  registerKernelCapability,
  registerSystemCapabilities,
  registerVaultCapabilities,
  startEngineServer,
  type RunningServer,
  McpRegistries,
  McpSessionResources,
  type PublicHostStartMode,
} from "@huhu/kernel";
import { MCP_SOURCES_SERVICE, createMcpSourcePlugin, mcpSourceDescriptors } from "@huhu/plugin-mcp/engine";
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
import { errors, HuhuError, PluginManifestSchema, type Caller } from "@huhu/contracts";
import type { HerdrCore } from "@huhu/herdr-client";
import type { PrivateMailAttachmentRequest, SelectDraftAttachmentResult } from "@huhu/plugin-mail/desktop-attachments";
import {
  directoryInstance,
  endpointRootBinding,
  loadDeviceDispatchBudget,
  machineId,
  OperationLog,
  readEngineEndpoint,
  SemanticRepository,
  SystemDeletion,
  inspectSystemDeletion,
  type SystemTrashPort,
  Vault,
  VaultIndex,
  VaultWatcher,
  type DeviceDispatchBudget,
  type EngineEndpointRecord,
  type EngineMode,
} from "@huhu/vault";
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
import { createModuleCredentialHost, type ModuleCredentialHost } from "./module-credential-host.js";
import { addDesktopMailAttachment } from "./mail-desktop-attachment.js";
import { LocalMcpListener } from "./mcp-listener.js";
import { startLocalControl } from "./local-control.js";

export type EndpointDescriptor = EngineEndpointRecord;

export interface BootOptions {
  signal?: AbortSignal;
  vaultPath: string;
  create?: boolean;
  readOnly?: boolean;
  port?: number;
  /** 由桌面宿主传入的已构建工作台资源目录。 */
  webAssetsDir?: string;
  /** 桌面宿主提供的当前用户应用数据目录。 */
  desktopUserData?: string;
  /** 仅供进程内测试替换系统钥匙串。 */
  moduleCredentialProtection?: LocalCredentialProtection;
  moduleCredentialRoot?: string;
  publicHost?: { mode: PublicHostStartMode; overrides?: Partial<PublicHostConfig> };
  /** 仅供进程内测试替换任务执行器，避免拉起真实外部 CLI。 */
  taskDispatchExecutor?: tasks.TaskDispatchExecutor | null;
  /** 当前桌面宿主的邮箱授权配置与可信浏览器入口。 */
  mailOAuth?: mail.MailOAuthRuntime;
  moveToSystemTrash?: SystemTrashPort;
  lifecycle?: { mode: EngineMode; requestStop(): void };
}

export interface RunningEngine {
  vault: Vault;
  port: number;
  rendererToken: string;
  cliToken: string;
  descriptorPath: string;
  server: RunningServer;
  index: VaultIndex;
  dispatcher: Dispatcher;
  registry: CapabilityRegistry;
  events: EventBus;
  lastLongOperationActivity(): number;
  /** 仅供 Engine 进程内受信模块和验证入口使用。 */
  moduleCredentialHost?: ModuleCredentialHost;
  publicHost: ReturnType<typeof createEnginePublicHost>["host"];
  addMailDraftAttachment(request: PrivateMailAttachmentRequest, signal: AbortSignal): Promise<SelectDraftAttachmentResult>;
  /** 按顺序关闭：拒绝新写 → 通知客户端 → 停服务 → 释放锁 → 删除端点描述。 */
  shutdown(): Promise<void>;
}

export function endpointPath(vault: Pick<Vault, "runtimeDir">): string {
  return path.join(vault.runtimeDir, "engine.json");
}

/** 读取端点描述；陈旧记录留给持有写者锁的进程替换。 */
export function readLiveEndpoint(vault: Pick<Vault, "runtimeDir" | "root">): EndpointDescriptor | null {
  const local = readEngineEndpoint(vault.root, endpointPath(vault));
  return local.state === "running" ? local.endpoint : null;
}

type Cleanup = () => void | Promise<void>;

export async function boot(opts: BootOptions): Promise<RunningEngine> {
  const releases: Cleanup[] = [];
  const stops: (() => void)[] = [];
  let closed: Promise<void> | undefined;
  const shutdown = () =>
    (closed ??= (async () => {
      const failures: unknown[] = [];
      // Fence new work before unwinding each acquired resource, even on partial boot.
      for (const stop of stops) {
        try {
          stop();
        } catch (error) {
          failures.push(error);
        }
      }
      for (const release of releases.reverse()) {
        try {
          await release();
        } catch (error) {
          failures.push(error);
        }
      }
      if (failures.length) throw new AggregateError(failures, "Engine 资源释放失败");
    })());
  try {
    opts.signal?.throwIfAborted();
    return await startEngine(
      opts,
      (fn) => releases.push(fn),
      (fn) => stops.push(fn),
      shutdown,
    );
  } catch (error) {
    try {
      await shutdown();
    } catch (cleanup) {
      throw new AggregateError([error, cleanup], "Engine 启动回滚失败", { cause: error });
    }
    throw error;
  }
}

async function startEngine(opts: BootOptions, defer: (fn: Cleanup) => void, onStop: (fn: () => void) => void, shutdown: () => Promise<void>): Promise<RunningEngine> {
  const registry = new CapabilityRegistry();
  registry.declareDescriptors("notes", notes.notesCapabilityDescriptors);
  registry.declareDescriptors("ledger", ledger.ledgerCapabilityDescriptors);
  registry.declareDescriptors("tasks", Object.values(tasks.taskToolDescriptors));
  registry.declareDescriptors("mail", mail.mailCapabilityDescriptors);
  registry.declareDescriptors("ssh", Object.values(ssh.sshCapabilityDescriptors));
  registry.declareDescriptors("safe", safe.safeCapabilityDescriptors);
  registry.declareDescriptors("versioning", versioning.versioningCapabilityDescriptors);
  registry.declareDescriptors("homecli", homecli.agentToolDescriptors);
  registry.declareDescriptors("automations", Object.values(automations.automationToolDescriptors));
  registry.declareDescriptors("automations", Object.values(automations.terminalApprovalDescriptors));
  registry.declareDescriptors("mcp", mcpSourceDescriptors);

  const vault = await Vault.open(opts.vaultPath, { ...(opts.create !== undefined ? { create: opts.create } : {}), ...(opts.readOnly !== undefined ? { readOnly: opts.readOnly } : {}) });
  defer(() => vault.close());
  opts.signal?.throwIfAborted();
  const credentialRoot = opts.moduleCredentialRoot ?? opts.desktopUserData;
  const moduleCredentialHost = credentialRoot ? createModuleCredentialHost(vault, credentialRoot, opts.moduleCredentialProtection) : undefined;
  const runtime = vault.runtimeDir;
  let activeOperations = 0;
  let lastOperationEnd = 0;
  const retainLongOperation = () => {
    activeOperations++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      activeOperations--;
      lastOperationEnd = Date.now();
    };
  };
  mkdirSync(runtime, { recursive: true, mode: 0o700 });
  const rootIdentity = directoryInstance(vault.root);
  const mcpVaultInstance = rootIdentity ? JSON.stringify([vault.id, ...rootIdentity]) : vault.id;
  const tokens = new TokenTable();
  const taskMcp = new TaskMcpCredentials();
  defer(() => taskMcp.close());
  let server: RunningServer;
  const gatewayTokens = new GatewayTokens(path.join(vault.stateDir, "gateways.json"), tokens);
  const mcpListener = new LocalMcpListener(vault, gatewayTokens);
  const dispatchBudget: DeviceDispatchBudget | undefined = !vault.readOnly && process.getuid ? loadDeviceDispatchBudget(vault.root) : undefined;
  const index = new VaultIndex(vault.root);
  defer(() => index.close());
  onStop(() => index.cancel());
  registerVaultCapabilities(registry, vault, index);
  const events = new EventBus(() => vault.id);
  defer(
    events.subscribe((event) => {
      if (event.type === "plugin.stateChanged" || (event.type === "entity.changed" && "kind" in event.payload && ["task", "task-run"].includes(event.payload.kind ?? ""))) taskMcp.recheck();
    }),
  );
  const operations = new OperationLog(vault.files, path.join(vault.stateDir, "operations"));
  const repo = new SemanticRepository(vault.files, operations);
  repo.onWritten = (paths) => index.refreshPaths(paths);
  const deletion = new SystemDeletion(
    vault.files,
    opts.moveToSystemTrash ??
      (async (request) => {
        const item = inspectSystemDeletion(vault.root, request.path);
        if (item.revision !== request.revision) throw errors.versionConflict(item.revision);
        try {
          await trashItem(item.absolute, { glob: false });
          return !existsSync(item.absolute);
        } catch {
          return false;
        }
      }),
  );
  let skillProblems: string[] = [];
  let synchronizing: Promise<void> | undefined;
  const syncSkills = (signal?: AbortSignal) =>
    (synchronizing ??= syncBundledSkills(vault.files, operations, signal)
      .then((problems) => {
        skillProblems = problems;
      })
      .finally(() => {
        synchronizing = undefined;
      }));
  // 仅持有写锁的 Engine 能回滚未完成事务和同步技能。
  if (!vault.readOnly) {
    operations.recover();
    await syncSkills(opts.signal);
  }
  const watcher = new VaultWatcher({
    root: vault.root,
    receipts: vault.files.receipts,
    onChanges: (changes) => {
      index.applyChanges(changes);
      for (const c of changes) events.publish("vault.fileChanged", { path: c.path, change: c.change, ...(c.from ? { from: c.from } : {}) });
    },
    onDirChanges: (paths) => {
      for (const p of paths) events.publish("vault.dirChanged", { path: p });
    },
    onDegraded: () => undefined,
  });
  defer(() => watcher.close({ flush: true }));
  await watcher.start((snapshot) => index.build(opts.signal, snapshot), opts.signal);
  opts.signal?.throwIfAborted();
  const dispatcherRef: { current?: Dispatcher } = {};
  const {
    root: cordisRoot,
    facade,
    getService,
  } = createHuhuContext({
    registry,
    events,
    vault: { repo, files: vault.files, index, deletion, vaultId: vault.id, stateDir: vault.stateDir },
    call: async (caller, capability, input, idempotencyKey, signal) => {
      const r = await dispatcherRef.current!.call(caller, { capability, input, requestId: `${caller}-${Date.now()}`, ...(idempotencyKey ? { idempotencyKey } : {}) }, signal);
      if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code });
      return r.data;
    },
  });
  const knowledgeWriter = new notes.KnowledgeWriter(vault.files, operations);
  registerPackageCapabilities(registry, vault, {
    browserTransfers: {
      principal: (caller, subject) => publicAccess.principal(caller, subject),
      issue: (transfer) => publicAccess.handles.issue(transfer),
    },
    withSnapshot: async (read, signal, desktop, includeAttachments) => {
      const activeAgent = desktop && plugins.isEnabled("homecli") ? getService<{ core: HerdrCore }>("homecli") : undefined;
      const workspace = desktop ? await homecli.workspacePackageSnapshot(vault, signal, activeAgent?.core) : undefined;
      const spaceCatalog = desktop ? homecli.workspacePackageCatalog(vault.files) : new Map<string, Buffer>();
      return ledger.withLedgerSnapshot(vault.files, () =>
        safe.withSafePackageSnapshot(vault.files, (safeFiles) =>
          mail.withMailSnapshot(vault.files, async () => {
            await knowledgeWriter.settled();
            signal.throwIfAborted();
            const mailSelection = mail.mailPackageSelection(vault.files);
            const definitions = [mail.mailAccountPackageFile(vault.files), ...ssh.sshPortablePackageFiles(vault.files)];
            const portableDefinitions = new Set(definitions.map(({ path }) => path));
            const knowledgeSelection = notes.knowledgePackageSelection(vault.files, knowledgeWriter, desktop, portableDefinitions);
            const ledgerSelection = desktop ? ledger.ledgerPackageSelection(vault.files, includeAttachments) : undefined;
            const computedFiles = new Map(ledgerSelection?.computedFiles);
            if (workspace) computedFiles.set(homecli.workspacePackagePath, workspace.bytes);
            for (const [file, bytes] of spaceCatalog) computedFiles.set(file, bytes);
            return read(signal, {
              computedFiles,
              externalFiles: portableDefinitions,
              includeFile(relative) {
                const normalized = relative.toLowerCase();
                if (normalized === homecli.workspacePackagePath) return relative === normalized && workspace !== undefined;
                if (normalized.startsWith(`${homecli.workspaceSpaceDirectory}/`)) return spaceCatalog.has(relative);
                if (normalized.startsWith(".huhu/ssh/hosts/") || normalized.startsWith(".huhu/ssh/credentials/")) return portableDefinitions.has(relative);
                if (normalized.startsWith(".huhu/safe/")) return safeFiles.has(relative);
                if (ledgerSelection?.includeFile(relative) === false || !knowledgeSelection.includeFile(relative)) return false;
                return mailSelection.includeFile(relative);
              },
              verifyFiles(files) {
                const written = new Map(files.map(({ path, sha256 }) => [path, sha256]));
                for (const [path, expected] of workspace?.spaceFiles ?? []) {
                  if (written.get(path) !== expected) throw new HuhuError("VERSION_CONFLICT", "备份期间工作区已变化，请重新导出", { retryable: true });
                }
                for (const { path, sha256 } of definitions) {
                  if ((written.get(path) ?? null) !== sha256) throw new HuhuError("VERSION_CONFLICT", "备份期间 Mail 或 SSH 定义已变化，请重新导出");
                }
                for (const [path, expected] of safeFiles) {
                  if (written.get(path) !== expected) throw new HuhuError("VERSION_CONFLICT", "备份所需的保险箱文件已变化或未完整收录，请重新核对后导出");
                }
                knowledgeSelection.verifyFiles(written);
                mailSelection.verifyFiles(written);
                ledgerSelection?.verifyFiles(written);
              },
            });
          }),
        ),
      );
    },
    prepareStaging(files, originalId) {
      return notes.prepareKnowledgeRestore(files, knowledgeWriter, originalId === vault.id);
    },
    validateStaging(files, restored) {
      safe.validateSafePackage(files);
      ssh.validateSshPackage(files);
      mail.validateMailPackage(files, restored);
      ledger.validateLedgerPackage(files, restored);
      homecli.validateWorkspacePackage(files, restored);
    },
  });
  const safeRef: { current?: { status(): { corrupt: boolean; initialized: boolean; locked: boolean } } } = {};
  const preferences = new PluginPreferences(vault.files);
  const plugins: PluginManager = new PluginManager(cordisRoot, facade, events, {
    selection: (id) => preferences.selection(id),
    admission: (id): PluginAdmission | null => external.admission(id),
    contentDigest: (id): string | undefined => external.contentDigest(id),
  });
  defer(() => plugins.disposeAll());
  plugins.onRegister = (m, pendingInstall) => {
    if (m.origin === "external") external.declare(m, pendingInstall);
    else registry.declare(m.id, m.contributes.capabilities, pendingInstall);
  };
  plugins.onUnregister = (id) => registry.forgetPlugin(id);
  const mcpRegistries = new McpRegistries();
  let closing = false;
  let planRuntime: ReturnType<typeof automations.apply>["runtime"] | undefined;
  let startScheduling!: () => void;
  const schedulingReady = new Promise<void>((resolve) => {
    startScheduling = resolve;
  });
  const gatewayAudit = new GatewayAudit(path.join(runtime, "gateway-audit.ndjson"));
  const exposure = new ExposureStore(vault.files);
  let sshGrantTimer: NodeJS.Timeout | undefined;
  const attachmentLifetime = new AbortController();
  onStop(() => {
    closing = true;
    clearTimeout(sshGrantTimer);
    attachmentLifetime.abort();
  });
  onStop(() => planRuntime?.stop());
  const publishToolAccess = () => events.publish("entity.changed", { kind: "tool-access", id: "policy", op: "updated" });
  function scheduleSshGrantExpiry() {
    clearTimeout(sshGrantTimer);
    if (closing) return;
    const policy = exposure.snapshot();
    const now = Date.now();
    const next = (policy.state === "ready" ? (policy.resources?.["ssh.management"] ?? []) : []).reduce((earliest, { expiresOn }) => {
      if (!expiresOn) return earliest;
      const end = Date.parse(`${expiresOn}T00:00:00Z`) + 86_400_000;
      return end > now ? Math.min(earliest, end) : earliest;
    }, Infinity);
    if (!Number.isFinite(next)) return;
    sshGrantTimer = setTimeout(
      () => {
        if (Date.now() >= next) publishToolAccess();
        scheduleSshGrantExpiry();
      },
      Math.min(next - now, 2_147_483_647),
    ).unref();
  }
  const loadKnowledge = () => notes.knowledgeAccessState(vault.files, knowledgeWriter, plugins.isEnabled("notes"));
  const knowledgeAccess = new KnowledgeAccessGate(vault.root, loadKnowledge, () => toolResourceIds(exposure.snapshot(), "knowledge.scopes"));
  plugins.register(
    createMcpSourcePlugin({
      vaultInstance: mcpVaultInstance,
      hostId: machineId(),
      ...(moduleCredentialHost && { credentialHost: { ...moduleCredentialHost, vault } }),
      ...(!vault.readOnly && rootIdentity && { approvalPath: path.relative(vault.root, path.join(runtime, "mcp-source-approvals.json")).split(path.sep).join("/") }),
      publishSignal: () => (mcpListener.enabled() && plugins.isEnabled("mcp") ? gatewayTokens.mcpSignal() : undefined),
      endpoint: () => mcpListener.status().url,
      isBuiltinName: (name) => registry.knownNames().some((capability) => mcpToolName(capability) === name),
      builtinDirectory: () => {
        const dispatcher = dispatcherRef.current;
        return builtinMcpDirectory(dispatcher?.discover("http").map((def) => ({ name: def.name, durableIntent: dispatcher.supportsDurableIntent(def) })) ?? [], true);
      },
      audit: (row) => gatewayAudit.add(row),
    }),
  );
  // 设置里的时区实时生效：每次取“今天”时读取 settings.json（文件很小）
  const settingsFile = path.join(vault.stateDir, "settings.json");
  const settingsZone = () => readSettingsFile(settingsFile).dateTime.zone;
  plugins.register({
    manifest: PluginManifestSchema.parse(tasksManifest),
    apply: (ctx, api) => tasks.apply(ctx, api, { zone: settingsZone, schedulingReady, ...(dispatchBudget && { dispatchBudget }), ...(opts.taskDispatchExecutor !== undefined && { dispatchExecutor: opts.taskDispatchExecutor }) }),
  });
  plugins.register({
    manifest: PluginManifestSchema.parse(notesManifest),
    apply: (ctx, api) => void notes.apply(ctx, api, { zone: settingsZone, preview: publicAccess.previews, ...(moduleCredentialHost && { credentialHost: { ...moduleCredentialHost, vault } }) }),
  });
  plugins.register({
    manifest: PluginManifestSchema.parse(ledgerManifest),
    apply: (ctx, api) => ledger.apply(ctx, api, () => dispatcherRef.current!, settingsZone),
  });
  plugins.register({
    manifest: PluginManifestSchema.parse(mailManifest),
    apply: (ctx, api) =>
      mail.apply(
        ctx,
        api,
        moduleCredentialHost ? { ...moduleCredentialHost, vault } : undefined,
        mail.createMailSmtpTransport({ SMTPConnection, MailComposer }),
        { notify: ({ id, ...notice }) => void notifications.create(notice, id) },
        opts.mailOAuth,
        { aiCatalogDeclared: true, webPrincipal: publicAccess.principal, webOAuth: { callbackOrigin: publicAccess.callbackOrigin, issuers: opts.mailOAuth?.webIssuers ?? mail.createMailWebOAuthIssuers(process.env) } },
      ),
  });
  plugins.register({
    manifest: PluginManifestSchema.parse(safeManifest),
    apply: (ctx, api) => {
      safeRef.current = safe.apply(ctx, api, { catalogDeclared: true });
    },
  });
  const homecliBin = process.env["HUHU_HOMECLI_HC_BIN"];
  const borrowedCoreEndpoint = process.env["HUHU_HOMECLI_CORE_ENDPOINT"];
  const borrowedCoreSession = process.env["HUHU_HOMECLI_CORE_SESSION"];
  plugins.register({
    manifest: PluginManifestSchema.parse(homecliManifest),
    apply: (ctx, api) =>
      void homecli.apply(ctx, api, {
        webSessionPrincipal: publicAccess.principal,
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
            agyDispatch: { root: path.join(path.dirname(moduleCredentialHost.localRoot), "homecli", "agy-dispatch", moduleCredentialHost.localVaultInstanceId) },
          }),
          codexDispatch: {
            root: path.join(path.dirname(moduleCredentialHost.localRoot), "homecli", "codex-dispatch", moduleCredentialHost.localVaultInstanceId),
            helper: process.env["HUHU_CODEX_DISPATCH_HELPER"],
            nodeBin: process.env["HUHU_NODE_BIN"],
            binary: process.env["HUHU_CODEX_DISPATCH_BIN"],
            home: process.env["HUHU_CODEX_DISPATCH_HOME"],
            taskMcp: {
              available: () => !!server && mcpListener.enabled() && plugins.isEnabled("mcp") && plugins.isEnabled("tasks"),
              issue: ({ key, authorization }, runtime) => {
                if (!server || !mcpListener.enabled() || !plugins.isEnabled("mcp")) return;
                const generation = gatewayTokens.mcpSignal();
                const current = () =>
                  !generation.aborted &&
                  mcpListener.enabled() &&
                  plugins.isEnabled("mcp") &&
                  plugins.isEnabled("homecli") &&
                  plugins.isEnabled("tasks") &&
                  getService<(dispatchKey: typeof key, grant: typeof authorization) => boolean>("taskMcpAuthorization")?.(key, authorization) === true;
                if (!current()) return;
                const token = taskMcp.issue({ ...runtime, current, tools: authorization.tools });
                return { url: `http://127.0.0.1:${server.port}/mcp`, token };
              },
            },
          },
        }),
      }),
  });
  const notifications = new NotificationStore(
    path.join(vault.stateDir, "notifications.ndjson"),
    () => new Date(),
    ({ id, title, module, occurrence }) => events.publish("notification.created", { id, title, module, ...(occurrence && { occurrence }) }),
  );
  const RecentNote = z.object({ path: z.string(), title: z.string(), folder: z.string(), updatedAt: z.string(), snippet: z.string() });
  const recentNotes = async (notes: { path: string; title: string }[], readText: (relative: string) => Promise<string>) => {
    const updated = (relative: string) => index.entry(relative)?.mtimeMs ?? 0;
    const recent = [...notes].sort((left, right) => updated(right.path) - updated(left.path)).slice(0, 4);
    return Promise.all(
      recent.map(async ({ path: relative, title }) => ({
        path: relative,
        title,
        folder: relative.includes("/") ? relative.slice(0, relative.lastIndexOf("/")) : "根目录",
        updatedAt: new Date(updated(relative)).toISOString(),
        snippet: (await readText(relative))
          .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "")
          .replace(/[#*`>[\]]/g, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 62),
      })),
    );
  };
  const callHomeDependency = (ctx: CapabilityContext, capability: string, input: unknown) => {
    const principal = ctx.session ? { identity: ctx.session, signal: ctx.signal } : (ctx.subject ?? ctx.caller);
    return dispatcherRef.current?.call(ctx.caller as Caller, { capability, input, requestId: ctx.requestId }, ctx.signal, principal);
  };
  // 首页的委托读取和响应投影都复核调用者的当前授权。
  registerKernelCapability(registry, {
    name: "home.notes.recent",
    plugin: "kernel",
    scope: "read",
    risk: "high",
    exposable: true,
    defaultExposed: false,
    input: z.object({}),
    output: z.array(RecentNote),
    handler: async (hc) => {
      const notes = await callHomeDependency(hc, "notes.list", { filter: "all" });
      if (!notes) throw new HuhuError("INTERNAL", "笔记读取暂不可用");
      if (!notes.ok) throw new HuhuError(notes.error.code, notes.error.message);
      return recentNotes(notes.data as { path: string; title: string }[], async (relative) => {
        const result = await callHomeDependency(hc, "notes.read", { path: relative });
        return result?.ok ? (result.data as { text: string }).text : "";
      });
    },
  });
  registry.register(
    defineCapability({
      name: "home.summary",
      plugin: "kernel",
      scope: "read",
      exposable: true,
      defaultExposed: true,
      input: z.object({}),
      output: z.object({
        vault: z.object({ id: z.string(), name: z.string() }),
        tasksToday: z.number(),
        tasksOpen: z.number(),
        notes: z.number(),
        plansEnabled: z.number(),
        recentNotes: z.array(RecentNote),
        enabled: z.object({ tasks: z.boolean(), notes: z.boolean(), automations: z.boolean(), homecli: z.boolean() }),
      }),
      handler: async (hc) => {
        const ask = async <T>(cap: string, input: unknown, fallback: T): Promise<T> => {
          if (!plugins.isEnabled(cap.split(".")[0]!)) return fallback; // 对应插件停用：该卡片为空，不报错
          const r = await callHomeDependency(hc, cap, input);
          return r?.ok ? (r.data as T) : fallback;
        };
        const open = await ask<{ id: string }[]>("tasks.list", { status: ["open"] }, []);
        const today = await ask<{ id: string }[]>("tasks.list", { category: "today", status: ["open"] }, []);
        const notesList = await ask<{ path: string; title: string }[]>("notes.list", { filter: "all" }, []);
        const plans = await ask("automations.plans.summary", {}, { enabled: 0 });
        return {
          vault: { id: vault.id, name: vault.info.name },
          tasksToday: today.length,
          tasksOpen: open.length,
          notes: notesList.length,
          plansEnabled: plans.enabled,
          recentNotes: await recentNotes(notesList, async (relative) => (await ask("notes.read", { path: relative }, { text: "" })).text),
          enabled: { tasks: plugins.isEnabled("tasks"), notes: plugins.isEnabled("notes"), automations: plugins.isEnabled("automations"), homecli: plugins.isEnabled("homecli") },
        };
      },
    }),
  );
  const eventLog = new EventLog(path.join(vault.stateDir, "diagnostics", "events.ndjson"));
  registerHealthCapabilities(registry, {
    plugins,
    events: eventLog,
    fileProblems: () => repo.problemList(),
    index,
    vault: { readOnly: vault.readOnly, id: vault.id },
    watcherMode: () => watcher.mode,
    extra: async () => {
      const out: HealthCheck[] = [];
      if (skillProblems.length) out.push({ id: "bundled-skills", title: "自带技能", status: "warning", detail: skillProblems.join("\n") });
      // Herdr Core：Agent 终端的运行时依赖；不可用时给出“重启 Core”
      const cli = plugins.isEnabled("homecli") ? getService<{ core: { probe(): Promise<{ state: string; version: string | null; error?: string }> } }>("homecli") : undefined;
      if (cli) {
        // 诊断是只读动作：不为检查而拉起 Core。未运行但随包程序在 → 正常（打开终端时按需启动）
        const st = await cli.core.probe().catch((e: unknown) => ({ state: "unavailable", version: null, error: e instanceof Error ? e.message : String(e) }));
        out.push(
          st.state === "connected"
            ? { id: "herdr", title: "Herdr Core", status: "ok", detail: `已连接${st.version ? ` · ${st.version}` : ""}` }
            : st.state === "idle"
              ? { id: "herdr", title: "Herdr Core", status: "ok", detail: "未运行，打开 Agent 终端时按需启动" }
              : { id: "herdr", title: "Herdr Core", status: "error", detail: st.error ?? "未启动或连接失败", action: { label: "重启 Core", target: "homecli", capability: "homecli.runtime.coreRestart" } },
        );
      }
      const safeStatus = plugins.isEnabled("safe") ? safeRef.current?.status() : undefined;
      if (safeStatus)
        out.push({ id: "safe", title: "保险箱", status: safeStatus.corrupt ? "error" : "ok", detail: safeStatus.corrupt ? "keyring 文件损坏，保险箱不可用" : safeStatus.initialized ? (safeStatus.locked ? "已锁定" : "已解锁") : "尚未设置" });
      return out;
    },
  });
  registerNotificationAndSettings(registry, notifications, settingsFile, (zoneChanged) => {
    events.publish("entity.changed", { kind: "settings", id: zoneChanged ? "date-time-zone" : "settings", op: "updated" });
  });
  const home = new HomeStore({
    dir: path.join(vault.stateDir, "home"),
    now: () => new Date(),
    zone: settingsZone,
    deadlineAvailable: () => !vault.readOnly && plugins.isEnabled("automations") && getService<boolean>("focusDeadlines") === true,
    focusChanged: () => events.publish("entity.changed", { kind: "home-focus", id: "focus", op: "updated" }),
  });
  registerHomeCapabilities(registry, home, vault, [sshHostsWidget, gitHomeWidget, automationSummaryWidget, tasksHomeWidget, recentNotesHomeWidget, homecliEntryHomeWidget], () => {
    events.publish("entity.changed", { kind: "home-dashboard", id: "home", op: "updated" });
  });
  registerSystemCapabilities(
    registry,
    plugins,
    preferences,
    {
      snapshot: () => exposure.snapshot(),
      setMany: (changes, revision, assertCatalog, resources) => exposure.setMany(changes, revision, assertCatalog, resources),
      publishPolicyChange: () => {
        scheduleSshGrantExpiry();
        publishToolAccess();
        if (knowledgeAccess.guard({ caller: "desktop", subject: "desktop" }).active) events.publish("knowledge.policyChanged", {});
      },
    },
    () => vault.files.assertWritable(),
    {
      tokens: gatewayTokens,
      mcp: {
        status: () => {
          const status = mcpListener.status();
          return { ...status, enabled: status.enabled && plugins.isEnabled("mcp") };
        },
        update: (settings) => {
          if (settings.enabled && !plugins.isEnabled("mcp")) throw errors.pluginDisabled("mcp");
          const status = mcpListener.update(settings);
          events.publish("entity.changed", { kind: "gateway", id: "mcp", op: "updated" });
          return status;
        },
      },
      audit: gatewayAudit,
      resourceValidators: {
        "ssh.hosts": (ids) => ssh.hasSavedSshHosts(vault.files, ids),
        "knowledge.scopes": (ids) => {
          try {
            const known = new Set(loadKnowledge().grants.map(({ scope }) => scope.scopeId));
            return ids.every((id) => known.has(id));
          } catch {
            return false;
          }
        },
      },
    },
    {
      admission: (id) => external.admission(id),
      contentDigest: (id) => external.contentDigest(id),
      trust: (id, digest) => external.trust(id, digest),
    },
  );
  plugins.register({
    manifest: PluginManifestSchema.parse(automationsManifest),
    apply: (ctx, api) => {
      const cli = () => api.service<{ spaces: { list(): { id: string; root: string }[] }; detector: homecli.AgentDetector }>("homecli");
      const { runtime: scheduler } = automations.apply(ctx, api, {
        zone: settingsZone,
        schedulingReady,
        taskScanPrincipalCurrent: (caller, subject) => mcpRegistries.hasPrincipal(caller, subject) || (caller !== "mcp" && tokens.hasPrincipal(caller, subject)),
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
          return (["preview", "createUser", "update", "pause", "resume", "delete", "restoreDefaults", "runNow"] as const).filter((operation) => toolSelection(current, `automations.plans.${operation}`) === true);
        },
        externalPlanActions: () => external.automationActionIds(),
        planExternalRetry: (request) => external.authorizeAutomationRetry(request),
        isClosing: () => closing,
        ...(moduleCredentialHost && { localApprovals: { root: moduleCredentialHost.localRoot, vaultInstanceId: moduleCredentialHost.localVaultInstanceId } }),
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
          return s ? (existsSync(s.root) ? { state: "ok", root: s.root } : { state: "inaccessible" }) : { state: "missing" };
        },
        reminderNotifications: { send: ({ id, ...notification }) => void notifications.create(notification, id), has: (id) => notifications.has(id) },
        focusDeadline: home.focusDeadline(),
      });
      planRuntime = scheduler;
      ctx.effect(() => () => {
        if (planRuntime === scheduler) planRuntime = undefined;
      });
    },
  });
  plugins.register({
    manifest: PluginManifestSchema.parse(versioningManifest),
    apply: (ctx, api) =>
      void versioning.apply(ctx, api, {
        safeSnapshots: safe.safeGitSnapshots(api.vault.files),
        managedHistory: notes.managedKnowledgeHistory(knowledgeWriter, vault.files),
        knowledgeSync: notes.knowledgeSyncPolicy(vault.files, knowledgeWriter, () => plugins.isEnabled("notes")),
        candidateValidation: tasks.taskSyncValidation(vault.root),
        notifyHistoryFailure: (id, title) => {
          notifications.create({ title, module: "versioning", body: "请检查本机 Git 和存储。保留的版本会自动重试，也可重新启用「版本与同步」后重试。" }, id);
        },
        ...(moduleCredentialHost && { credentialHost: { ...moduleCredentialHost, vault } }),
      }),
  });
  plugins.register({
    manifest: PluginManifestSchema.parse(sshManifest),
    apply: (ctx, api) => {
      ssh.apply(
        ctx,
        api,
        moduleCredentialHost ? { ...moduleCredentialHost, vault } : undefined,
        !vault.files.readOnly && rootIdentity ? { runtimeDir: runtime, vaultInstance: JSON.stringify([vault.id, ...rootIdentity]), retainActivity: retainLongOperation } : undefined,
        { webPrincipal: publicAccess.principal, browserDownload: publicAccess.handles },
      );
    },
  });
  // 外部包、授权和本机信任从 Vault 原目录读取，运行状态回退临时目录时也一样。
  const external: ExternalPlugins = new ExternalPlugins({
    root: vault.root,
    plugins,
    preferences,
    registry,
    dispatcher: () => dispatcherRef.current!,
    vaultInstance: rootIdentity ? JSON.stringify([vault.id, ...rootIdentity]) : vault.id,
    ...(process.env["HUHU_EXAMPLES_DIR"] ? { examplesDir: process.env["HUHU_EXAMPLES_DIR"] } : {}),
    readOnly: vault.files.readOnly,
    assertWritable: () => vault.files.assertWritable(),
  });
  registerExternalPluginCapabilities(registry, external);
  external.load(plugins.list().map((p) => p.id));
  const real = new Dispatcher({
    registry,
    knowledgeAccess,
    audit: gatewayAudit,
    readOnly: vault.files.readOnly,
    idempotency: new IdempotencyStore(path.join(runtime, "idempotency.ndjson")),
    ...(!vault.files.readOnly &&
      rootIdentity && {
        operations: {
          ledger: new OperationReceipts(path.join(runtime, "invocation-intents.ndjson")),
          vaultInstance: JSON.stringify([vault.id, ...rootIdentity]),
        },
      }),
    isPluginEnabled: (id) => plugins.isEnabled(id),
    isAwaitingActivation: (id) => plugins.isAwaitingActivation(id),
    activateOnDemand: (id) => plugins.activateOnDemand(id),
    toolAccess: () => exposure.snapshot(),
    sshManagementHostIds: () => ssh.savedSshHostIds(vault.files),
    grantedPermissions: (id) => (plugins.originOf(id) === "external" ? external.grantsOf(id) : plugins.permissionsOf(id)),
    pluginOrigin: (id) => plugins.originOf(id),
  });
  dispatcherRef.current = real;
  onStop(() => real.beginClose());
  onStop(() => {
    events.publish("engine.closing", {});
  });
  const mcpOptions = {
    mcpHttp: { enabled: () => mcpListener.enabled() && plugins.isEnabled("mcp") },
    externalMcpTools: () => (plugins.isEnabled("mcp") ? getService<ExternalMcpTools>(MCP_SOURCES_SERVICE) : undefined),
    mcpSignal: () => gatewayTokens.mcpSignal(),
    vaultInstance: mcpVaultInstance,
    ...(!vault.files.readOnly && rootIdentity && { mcpRecovery: { directory: runtime, generation: () => gatewayTokens.mcpRecoveryGeneration() } }),
    dispatcher: real,
    registry,
    events,
    tokens,
  };
  const resources = new McpSessionResources(mcpOptions);
  let ready = false;
  const publicAccess = createEnginePublicHost({
    ...mcpOptions,
    resources,
    registries: mcpRegistries,
    vault,
    keys: gatewayTokens,
    knowledgeAccess,
    getService,
    ...(opts.webAssetsDir && { assetRoot: opts.webAssetsDir }),
    hostVersion: enginePackage.version,
    webVersion: enginePackage.version,
    engineMode: opts.lifecycle?.mode ?? "temporary",
    enginePhase: () => (closing ? "closing" : ready ? "ready" : "starting"),
    localMcpStatus: () => mcpListener.status(),
    pluginEnabled: (id) => plugins.isEnabled(id),
  });
  defer(() => publicAccess.close());
  opts.signal?.throwIfAborted();
  await plugins.reconcile({ origin: "builtin" });
  opts.signal?.throwIfAborted();
  let lastSync = "";
  defer(
    events.subscribe((e) => {
      if (e.type === "engine.closing") closing = true;
      if (closing && e.type === "plugin.stateChanged") return; // 关闭时的批量停用不是用户操作，不进事件日志
      if (e.type === "sync.statusChanged") {
        const st = String((e.payload as { status?: string }).status ?? "");
        if (st === lastSync) return; // 同步状态频繁重复上报：只记录变化
        lastSync = st;
      }
      const titleOf = (kind: string, id: string): string | null => {
        if (kind === "archive") return id.replace(/\/+$/, "").split("/").at(-1) ?? null; // 档案按路径标识，标题就是文件夹名
        try {
          const d = repo.read(kind as never, id).data as Record<string, unknown>;
          const t = d["title"] ?? d["name"];
          return typeof t === "string" ? t : null;
        } catch {
          return null; // 已删除或不是语义文件
        }
      };
      const r = describeEvent(e, titleOf);
      if (r) {
        try {
          eventLog.append(r);
        } catch {
          // 日志写不进去不能影响业务
        }
      }
    }),
  );

  const rendererToken = tokens.issue("desktop");
  const cliToken = tokens.issue("cli");
  const terminal: NonNullable<Parameters<typeof startEngineServer>[0]["terminal"]> = (id, ws, options) => {
    if (id.startsWith("hc-terminal-") && !options.allowHandoff) return false;
    const bridge = getService<(i: string, w: typeof ws, x: typeof options) => Promise<boolean>>(id.startsWith("ssh-") ? "terminalBridge:ssh" : "terminalBridge:homecli");
    return bridge ? bridge(id, ws, options) : false;
  };
  const port = mcpListener.port ?? opts.port;
  try {
    server = await startEngineServer({
      ...mcpOptions,
      taskMcp,
      terminal,
      mcpResources: resources,
      ...(port !== undefined ? { port } : {}),
    });
    defer(() => server.close());
    mcpListener.bound(server.port);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EADDRINUSE") {
      throw Object.assign(new Error(`Engine 无法使用本机端口 ${port}，该端口已被占用`, { cause: error }), { code: "EADDRINUSE" });
    }
    throw error;
  }

  // 只读引擎不取写者锁，也不能覆盖或删除写者的端点描述
  mcpRegistries.add(server.mcpRegistry);
  defer(() => {
    mcpRegistries.remove(server.mcpRegistry);
  });
  opts.signal?.throwIfAborted();
  // 外部扩展可通过私有回环访问 Engine，监听就绪后才执行入口。
  await plugins.reconcile({ origin: "external" });
  opts.signal?.throwIfAborted();
  await exposure.initialize(registry.knownNames());
  opts.signal?.throwIfAborted();
  const descriptorPath = endpointPath(vault);
  const lifecycle = !vault.readOnly && process.getuid ? opts.lifecycle : undefined;
  const descriptor: EndpointDescriptor = {
    pid: process.pid,
    port: server.port,
    vaultId: vault.id,
    rootBinding: endpointRootBinding(vault.root),
    cliToken,
    startedAt: new Date().toISOString(),
    mode: lifecycle?.mode ?? "temporary",
    ...(lifecycle && { instance: randomUUID() }),
  };
  if (!vault.readOnly) {
    const temp = `${descriptorPath}.${randomUUID()}.tmp`;
    defer(async () => {
      await synchronizing;
    });
    try {
      if (lifecycle) defer(await startLocalControl(descriptor, rendererToken, lifecycle.requestStop, syncSkills, publicAccess));
      opts.signal?.throwIfAborted();
      await publicAccess.host.start(opts.publicHost?.mode ?? "optional", opts.publicHost?.overrides);
      opts.signal?.throwIfAborted();
      writeFileSync(temp, JSON.stringify(descriptor), { mode: 0o600 });
      renameSync(temp, descriptorPath);
      defer(() => rmSync(descriptorPath, { force: true }));
    } finally {
      rmSync(temp, { force: true });
    }
  }

  ready = true;
  startScheduling();
  scheduleSshGrantExpiry();
  return {
    publicHost: publicAccess.host,
    vault,
    port: server.port,
    rendererToken,
    cliToken,
    descriptorPath,
    server,
    index,
    dispatcher: real,
    registry,
    events,
    lastLongOperationActivity: () => (activeOperations > 0 ? Date.now() : lastOperationEnd),
    ...(moduleCredentialHost ? { moduleCredentialHost } : {}),
    addMailDraftAttachment: (request, signal) => {
      if (request.vaultId !== vault.id || vault.readOnly) return Promise.resolve({ status: "failed", reason: "unavailable" });
      return addDesktopMailAttachment(getService<mail.MailDraftAttachments>(mail.MAIL_DRAFT_ATTACHMENTS_SERVICE), request, AbortSignal.any([signal, attachmentLifetime.signal]));
    },
    shutdown,
  };
}
