import type { createEnginePublicHost } from "./public-host.js";
import { createBootTransport } from "./boot-transport.js";
import type { PublicHostConfig } from "@huhu/contracts";
import { startVaultRuntime } from "./boot-vault.js";
import { registerGateway } from "./boot-gateway.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  CapabilityRegistry,
  Dispatcher,
  PluginManager,
  PluginPreferences,
  type PluginAdmission,
  type EventBus,
  GatewayAudit,
  IdempotencyStore,
  OperationReceipts,
  TokenTable,
  TaskMcpCredentials,
  NotificationStore,
  ExposureStore,
  ExternalPlugins,
  GatewayTokens,
  type LocalCredentialProtection,
  registerNotificationAndSettings,
  readSettingsFile,
  HomeStore,
  registerExternalPluginCapabilities,
  type RunningServer,
  McpRegistries,
  type PublicHostStartMode,
} from "@huhu/kernel";
import type { PrivateMailAttachmentRequest, SelectDraftAttachmentResult } from "@huhu/plugin-mail/desktop-attachments";
import {
  directoryInstance,
  endpointRootBinding,
  loadDeviceDispatchBudget,
  readEngineEndpoint,
  type SystemTrashPort,
  Vault,
  type VaultIndex,
  type DeviceDispatchBudget,
  type EngineEndpointRecord,
  type EngineMode,
} from "@huhu/vault";
import * as mail from "@huhu/plugin-mail/engine";
import * as notes from "@huhu/plugin-notes/engine";
import * as ssh from "@huhu/plugin-ssh/engine";
import type * as tasks from "@huhu/plugin-tasks/engine";
import { createModuleCredentialHost, type ModuleCredentialHost } from "./module-credential-host.js";
import { addDesktopMailAttachment } from "./mail-desktop-attachment.js";
import { LocalMcpListener } from "./mcp-listener.js";
import { startLocalControl } from "./local-control.js";
import { builtinEnginePlugins, registerBuiltinPlugins, type BuiltinEngineContext } from "./builtin-engine-registry.js";
import { registerBootHealth, subscribeEventLog } from "./boot-health.js";
import { registerHomeSummary, registerHomeWidgets } from "./boot-home-summary.js";
import { registerPackageHooks } from "./boot-package-hooks.js";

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
  /** 仅供进程内测试注入数据键故障。 */
  moduleCredentialProtection?: LocalCredentialProtection;
  moduleCredentialRoot?: string;
  publicHost?: { mode: PublicHostStartMode; overrides?: Partial<PublicHostConfig> };
  /** 仅供进程内测试替换任务执行器，避免拉起真实外部 CLI。 */
  taskDispatchExecutor?: tasks.TaskDispatchExecutor | null;
  /** 当前桌面宿主的邮箱授权配置与可信浏览器入口。 */
  mailOAuth?: mail.MailOAuthRuntime;
  moveToSystemTrash?: SystemTrashPort;
  /** Desktop-owned sibling entry. Never derive a code path from a Vault. */
  initialIndexReader?: URL;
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
  addMailDraftAttachment(
    request: PrivateMailAttachmentRequest,
    signal: AbortSignal,
  ): Promise<SelectDraftAttachmentResult>;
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

async function startEngine(
  opts: BootOptions,
  defer: (fn: Cleanup) => void,
  onStop: (fn: () => void) => void,
  shutdown: () => Promise<void>,
): Promise<RunningEngine> {
  const registry = new CapabilityRegistry();
  for (const entry of builtinEnginePlugins) registry.declareDescriptors(entry.meta.id, entry.capabilities);
  const vault = await Vault.open(opts.vaultPath, {
    ...(opts.create !== undefined ? { create: opts.create } : {}),
    ...(opts.readOnly !== undefined ? { readOnly: opts.readOnly } : {}),
  });
  defer(() => vault.close());
  opts.signal?.throwIfAborted();
  const credentialRoot = opts.moduleCredentialRoot ?? opts.desktopUserData;
  const moduleCredentialHost = credentialRoot
    ? createModuleCredentialHost(vault, credentialRoot, opts.moduleCredentialProtection)
    : undefined;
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
  vault.files.readOnlyRoot?.assertCurrent();
  mkdirSync(runtime, { recursive: true, mode: 0o700 });
  const rootIdentity = vault.files.readOnlyRoot?.instance ?? directoryInstance(vault.root);
  const mcpVaultInstance = rootIdentity ? JSON.stringify([vault.id, ...rootIdentity]) : vault.id;
  const tokens = new TokenTable();
  const taskMcp = new TaskMcpCredentials();
  defer(() => taskMcp.close());
  let server: RunningServer;
  const gatewayTokens = new GatewayTokens(path.join(vault.stateDir, "gateways.json"), tokens);
  const mcpListener = new LocalMcpListener(vault, gatewayTokens);
  const dispatchBudget: DeviceDispatchBudget | undefined =
    !vault.readOnly && process.getuid ? loadDeviceDispatchBudget(vault.root) : undefined;
  const {
    index,
    events,
    operations,
    repo,
    watcher,
    cordisRoot,
    facade,
    getService,
    dispatcherRef,
    syncSkills,
    settleSkills,
    skillProblems,
  } = await startVaultRuntime(vault, registry, taskMcp, opts, defer, onStop);
  const knowledgeWriter = new notes.KnowledgeWriter(vault.files, operations);
  registerPackageHooks(
    registry,
    vault,
    knowledgeWriter,
    getService,
    () => plugins,
    () => publicAccess,
  );
  const preferences = new PluginPreferences(vault.files);
  const plugins: PluginManager = new PluginManager(cordisRoot, facade, events, {
    selection: (id) => preferences.selection(id),
    admission: (id): PluginAdmission | null => external.admission(id),
    contentDigest: (id): string | undefined => external.contentDigest(id),
  });
  defer(() => plugins.disposeAll());
  // Already-admitted asynchronous watcher publication settles while the
  // existing plugin event consumers (including opt-in history) are still live.
  defer(() => watcher.waitForPrepared());
  plugins.onRegister = (m, pendingInstall) => {
    if (m.origin === "external") external.declare(m, pendingInstall);
    else registry.declare(m.id, m.contributes.capabilities, pendingInstall);
  };
  plugins.onUnregister = (id) => registry.forgetPlugin(id);
  const mcpRegistries = new McpRegistries();
  const lifetime = { closing: false };
  let context: BuiltinEngineContext | undefined;
  let startScheduling!: () => void;
  const schedulingReady = new Promise<void>((resolve) => {
    startScheduling = resolve;
  });
  const gatewayAudit = new GatewayAudit(path.join(runtime, "gateway-audit.ndjson"));
  const exposure = new ExposureStore(vault.files);
  let gateway: ReturnType<typeof registerGateway> | undefined;
  const attachmentLifetime = new AbortController();
  onStop(() => {
    lifetime.closing = true;
    gateway?.stop();
    attachmentLifetime.abort();
  });
  onStop(() => context?.planRuntime?.stop());

  // 设置里的时区实时生效：每次取“今天”时读取 settings.json（文件很小）
  const settingsFile = path.join(vault.stateDir, "settings.json");
  const settingsZone = () => readSettingsFile(settingsFile).dateTime.zone;
  const notifications = new NotificationStore(
    path.join(vault.stateDir, "notifications.ndjson"),
    () => new Date(),
    ({ id, title, module, occurrence }) =>
      events.publish("notification.created", { id, title, module, ...(occurrence && { occurrence }) }),
  );
  const home = new HomeStore({
    dir: path.join(vault.stateDir, "home"),
    now: () => new Date(),
    zone: settingsZone,
    deadlineAvailable: () =>
      !vault.readOnly && plugins.isEnabled("automations") && getService<boolean>("focusDeadlines") === true,
    focusChanged: () => events.publish("entity.changed", { kind: "home-focus", id: "focus", op: "updated" }),
  });
  context = {
    vault,
    registry,
    plugins,
    dispatcherRef,
    getService,
    moduleCredentialHost,
    dispatchBudget,
    taskDispatchExecutor: opts.taskDispatchExecutor,
    mailOAuth: opts.mailOAuth,
    settingsZone,
    schedulingReady,
    knowledgeWriter,
    mcpVaultInstance,
    hasRootIdentity: !!rootIdentity,
    mcpListener,
    mcpRegistries,
    taskMcp,
    gatewayTokens,
    gatewayAudit,
    tokens,
    exposure,
    notifications,
    home,
    retainLongOperation,
    isClosing: () => lifetime.closing,
    get external() {
      return external;
    },
    get server() {
      return server;
    },
    get publicAccess() {
      return publicAccess;
    },
    planRuntime: undefined,
    safeStatus: undefined,
  };
  registerBuiltinPlugins(context);
  registerHomeSummary(registry, vault, index, plugins, dispatcherRef);
  const eventLog = registerBootHealth(context, repo, index, watcher, skillProblems);
  registerNotificationAndSettings(registry, notifications, settingsFile, (zoneChanged) => {
    events.publish("entity.changed", {
      kind: "settings",
      id: zoneChanged ? "date-time-zone" : "settings",
      op: "updated",
    });
  });
  registerHomeWidgets(registry, home, vault, events);
  gateway = registerGateway(context, events, preferences);
  const { knowledgeAccess, scheduleSshGrantExpiry } = gateway;
  // 外部包、授权和本机信任从 Vault 原目录读取，运行状态回退临时目录时也一样。
  const external: ExternalPlugins = new ExternalPlugins({
    root: vault.root,
    plugins,
    preferences,
    registry,
    dispatcher: () => dispatcherRef.current!,
    vaultInstance: mcpVaultInstance,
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
          vaultInstance: mcpVaultInstance,
        },
      }),
    isPluginEnabled: (id) => plugins.isEnabled(id),
    isAwaitingActivation: (id) => plugins.isAwaitingActivation(id),
    activateOnDemand: (id) => plugins.activateOnDemand(id),
    toolAccess: () => exposure.snapshot(),
    sshManagementHostIds: () => ssh.savedSshHostIds(vault.files),
    grantedPermissions: (id) =>
      plugins.originOf(id) === "external" ? external.grantsOf(id) : plugins.permissionsOf(id),
    pluginOrigin: (id) => plugins.originOf(id),
  });
  dispatcherRef.current = real;
  onStop(() => real.beginClose());
  onStop(() => {
    events.publish("engine.closing", {});
  });
  const { publicAccess, listen, markReady } = createBootTransport(context, real, events, knowledgeAccess, opts, defer);
  opts.signal?.throwIfAborted();
  await plugins.reconcile({ origin: "builtin" });
  opts.signal?.throwIfAborted();
  defer(subscribeEventLog(events, eventLog, repo, lifetime));

  const rendererToken = tokens.issue("desktop");
  const cliToken = tokens.issue("cli");
  server = await listen();
  opts.signal?.throwIfAborted();
  // 外部扩展可通过私有回环访问 Engine，监听就绪后才执行入口。
  await plugins.reconcile({ origin: "external" });
  opts.signal?.throwIfAborted();
  await exposure.initialize(registry.knownNames());
  opts.signal?.throwIfAborted();
  // 只读引擎不取写者锁，也不能覆盖或删除写者的端点描述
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
    defer(settleSkills);
    try {
      if (lifecycle)
        defer(await startLocalControl(descriptor, rendererToken, lifecycle.requestStop, syncSkills, publicAccess));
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
  vault.files.readOnlyRoot?.assertCurrent(0);
  markReady();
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
      if (request.vaultId !== vault.id || vault.readOnly)
        return Promise.resolve({ status: "failed", reason: "unavailable" });
      return addDesktopMailAttachment(
        getService<mail.MailDraftAttachments>(mail.MAIL_DRAFT_ATTACHMENTS_SERVICE),
        request,
        AbortSignal.any([signal, attachmentLifetime.signal]),
      );
    },
    shutdown,
  };
}
