import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  CAPABILITY_AVAILABILITIES,
  CAPABILITY_SCOPES,
  CapabilityCatalogEntrySchema,
  GatewayMcpStatusSchema,
  McpLocalPortSchema,
  PluginSelectionResultSchema,
  PluginStatusSchema,
  type PluginStatus,
  ToolAccessResourcesSchema,
  ToolAccessSnapshotSchema,
  errors,
  HuhuError,
  isWorkbenchCaller,
  toJsonSchema,
  type CapabilityAvailability,
  type CapabilityCatalogEntry,
  type CapabilityRisk,
  type GatewayMcpStatus,
  type ToolAccessIdGroup,
  type ToolAccessResources,
} from "@huhu/contracts";
import { z } from "zod";
import {
  bindCapability,
  describeSchema,
  defineCapabilityDescriptor,
  type CapabilityContext,
  type CapabilityDefinition,
  type CapabilityRegistry,
} from "./define.js";
import {
  activeSshManagementGrant,
  sshManagementChanges,
  toolResourceChanges,
  toolResourceIds,
  toolSelection,
  type ExposureStore,
} from "../exposure.js";
import { auditRecordSchema, type AuditRecord } from "../gateway-audit.js";
import type { GatewayTokens } from "../gateway-tokens.js";
import type { PluginManager } from "../plugin-manager.js";
import type { PluginPreferences } from "../plugin-preferences.js";
import type { ExternalPlugins } from "../plugins/external.js";

/** Kernel tools are bound for the life of a Vault. Declare their metadata from the same definition as the handler. */
export function registerKernelCapability<I, O>(
  registry: CapabilityRegistry,
  definition: CapabilityDefinition<I, O> & { risk?: CapabilityRisk; title?: string },
): () => void {
  const { handler, risk = "normal", title = definition.name, ...contract } = definition;
  const descriptor = defineCapabilityDescriptor({ ...contract, title, description: title, risk });
  registry.declareDescriptors("kernel", [descriptor]);
  return registry.register(bindCapability(descriptor, handler));
}

export const durableExternal = { idempotency: "durable", externalIntentRequired: true } as const;

const pluginConfirmation = z.strictObject({
  id: z.string(),
  expectedVersion: z.string().optional(),
  alsoEnabled: z.array(z.string()).optional(),
  alsoDisabled: z.array(z.string()).optional(),
  trustContent: z.string().optional(),
});

function publicPluginStatus(caller: string, { error, contentDigest, ...status }: PluginStatus): PluginStatus {
  return isWorkbenchCaller(caller)
    ? { ...status, ...(error && { error }), ...(contentDigest && { contentDigest }) }
    : status;
}

function matchesConfirmation(actual: readonly string[], confirmation: readonly string[] = []): boolean {
  return actual.length === confirmation.length && [...confirmation].sort().every((id, i) => id === actual[i]);
}

const unavailableReasons = {
  "not-found": "能力不存在或插件未安装",
  "plugin-disabled": "所属插件已停用",
  "plugin-failed": "所属插件启动或运行失败",
  "handler-missing": "所属插件已启用，处理函数尚未注册",
};

const policyChanges = z.array(z.strictObject({ capability: z.string().min(1), exposed: z.boolean() })).max(1000);
const policySelection = z.strictObject({
  changes: policyChanges.default([]),
  resources: ToolAccessResourcesSchema.optional(),
});
const policyRevision = z.int().nonnegative();
const catalogRevision = z.string().regex(/^[a-f0-9]{64}$/);
const policyTarget = z.strictObject({
  capability: z.string(),
  plugin: z.string(),
  title: z.string(),
  risk: z.enum(["normal", "high"]),
  scope: z.enum(CAPABILITY_SCOPES),
  availability: z.enum(CAPABILITY_AVAILABILITIES),
  selected: z.boolean().nullable(),
  exposed: z.boolean(),
});

/** 注册内核的插件与能力目录能力（interfaces.md §2：plugins.*、capabilities.list）。 */
export function registerSystemCapabilities(
  registry: CapabilityRegistry,
  plugins: PluginManager,
  preferences: PluginPreferences,
  exposure: Pick<ExposureStore, "snapshot" | "setMany"> & { publishPolicyChange?(): void },
  assertWritable: () => void,
  gateway?: {
    resourceValidators?: Partial<Record<ToolAccessIdGroup, (ids: readonly string[]) => boolean>>;
    audit?: { list(): AuditRecord[]; clear(): void };
    mcp?: {
      status(): GatewayMcpStatus;
      update(settings: { enabled: boolean; port?: number }): GatewayMcpStatus;
    };
    tokens: Pick<GatewayTokens, "list">;
  },
  external?: Pick<ExternalPlugins, "admission" | "contentDigest" | "trust">,
): () => void {
  const toolKeys = () => gateway?.tokens.list().filter(({ purpose }) => purpose === "tool") ?? [];
  const availabilityOf = (
    owner: string | undefined,
    handlerBound: boolean,
    declared: boolean,
  ): CapabilityAvailability | "not-found" => {
    if (!owner) return "not-found";
    if (plugins.isEnabled(owner)) return handlerBound ? "active" : "handler-missing";
    if (declared && plugins.isAwaitingActivation(owner)) return "active";
    const state = plugins.state(owner);
    return state === "failed" ? "plugin-failed" : state ? "plugin-disabled" : "not-found";
  };
  function catalog() {
    const entries = new Map(
      registry
        .knownNames()
        .sort()
        .flatMap((name) => {
          const handler = registry.get(name);
          const descriptor = registry.getDescriptor(name);
          const cap = descriptor ?? handler;
          const availability = availabilityOf(cap?.plugin, !!handler, !!descriptor);
          if (!cap?.exposable || availability === "not-found") return [];
          return [
            [
              name,
              {
                cap,
                availability,
                title: descriptor?.title ?? name,
                risk: descriptor?.risk ?? (cap.scope === "read" ? "normal" : "high"),
                individualExposure: descriptor?.individualExposure,
              },
            ],
          ] as const;
        }),
    );
    const identity = [...entries].map(([name, { cap, availability, risk, title, individualExposure }]) => [
      name,
      cap.plugin,
      cap.scope,
      availability,
      risk,
      title,
      individualExposure ?? false,
      // 预览、提交入口和落盘前均核对当前元数据，展示缓存不能证明授权目录未变。
      toJsonSchema(cap.input),
      toJsonSchema(cap.output, "output"),
    ]);
    return { revision: createHash("sha256").update(JSON.stringify(identity)).digest("hex"), entries };
  }
  function verifiedChanges(raw: z.infer<typeof policyChanges>, entries: ReturnType<typeof catalog>["entries"]) {
    const changes = new Map<string, boolean>();
    for (const { capability, exposed } of raw) {
      if (!entries.has(capability)) throw errors.invalidInput(`${capability} 不在可开放的工具目录中`);
      if (changes.has(capability) && changes.get(capability) !== exposed)
        throw errors.invalidInput(`${capability} 有冲突的开放选择`);
      changes.set(capability, exposed);
    }
    if (changes.size > 1) {
      for (const [capability, exposed] of changes) {
        if (exposed && entries.get(capability)?.individualExposure)
          throw errors.invalidInput(`${capability} 只能逐项开放`);
      }
    }
    return [...changes].map(([capability, exposed]) => ({ capability, exposed }));
  }

  function checkResourceSelection(
    caller: string,
    resources: ToolAccessResources | undefined,
    policy: Parameters<typeof toolResourceChanges>[0],
  ) {
    if (caller !== "desktop" && resources?.["knowledge.scopes"]) throw errors.permissionDenied("知识资源授权");
    if (caller !== "desktop" && resources?.["ssh.management"]) throw errors.permissionDenied("SSH 配置管理授权");
    const grants = sshManagementChanges(policy, resources)?.added.filter(({ subject }) => subject !== "cli");
    if (grants?.length) {
      const subjects = new Set(toolKeys().map(({ id }) => `mcp:${id}`));
      if (grants.some(({ subject }) => !subjects.has(subject))) throw errors.invalidInput("SSH 管理授权主体不存在");
    }
    for (const { group, added } of toolResourceChanges(policy, resources)) {
      if (added.length && !gateway?.resourceValidators?.[group]?.(added))
        throw errors.invalidInput(`资源组 ${group} 包含不存在的对象`);
    }
  }

  let pluginChanges: Promise<unknown> = Promise.resolve();
  const changeSelection = (
    context: CapabilityContext,
    choice: boolean | null,
    confirmation: z.infer<typeof pluginConfirmation>,
  ) => {
    const run = pluginChanges.then(async () => {
      context.signal.throwIfAborted();
      context.assertCapabilityCurrent?.();
      assertWritable();
      const { id, expectedVersion, trustContent } = confirmation;
      if (id === "kernel") throw errors.invalidInput("内核始终运行");
      const target = plugins.status(id);
      if (!target) throw errors.notFound("插件");
      const plan = plugins.selectionPlan(id, choice);
      if (!plan) throw errors.invalidInput("插件清单无效");
      const workbench = isWorkbenchCaller(context.caller);
      if (!workbench && [...plan.affected].some((pluginId) => plugins.status(pluginId)?.origin === "external")) {
        throw errors.permissionDenied("外部入口只能启停内置插件");
      }
      if ((!workbench || expectedVersion !== undefined) && expectedVersion !== target.version)
        throw errors.versionConflict(target.version);
      const { alsoEnabled, alsoDisabled } = plan;
      if (
        !matchesConfirmation(alsoEnabled, confirmation.alsoEnabled) ||
        !matchesConfirmation(alsoDisabled, confirmation.alsoDisabled)
      ) {
        throw new HuhuError("INVALID_INPUT", "应确认连带启停的插件集合", {
          details: { reason: "dependency-confirmation", alsoEnabled, alsoDisabled },
        });
      }
      const admission = plan.enabled && target.origin === "external" ? external?.admission(id) : null;
      const requiresTrust = admission === "untrusted" || admission === "hash-mismatch";
      if (requiresTrust || trustContent !== undefined) {
        if (!workbench || !external || !plan.enabled || target.origin !== "external")
          throw errors.permissionDenied("确认外部插件内容");
        const digest = external.contentDigest(id);
        if (trustContent !== undefined && digest !== trustContent) throw errors.versionConflict(digest ?? "");
        if (!digest || trustContent === undefined) {
          throw new HuhuError("INVALID_INPUT", "请确认当前外部插件内容", {
            details: { reason: admission ?? "untrusted" },
          });
        }
      }
      const changes = new Map<string, boolean | null>([
        [id, choice],
        ...alsoEnabled.map((dep) => [dep, true] as const),
      ]);
      await preferences.update(changes);
      try {
        if (trustContent !== undefined) await external!.trust(id, trustContent);
        if (!plan.enabled && id === "mcp" && gateway?.mcp?.status().enabled) gateway.mcp.update({ enabled: false });
      } finally {
        try {
          await plugins.reconcile({ ids: [...changes.keys()] });
        } finally {
          plugins.selectionChanged(plan.affected);
        }
      }
      for (const pluginId of plan.affected) {
        const error = plugins.cleanupError(pluginId);
        if (error)
          throw new HuhuError(error.code, `插件未接单，尚无法确认设备资源已清理。${error.message}`, {
            retryable: false,
            details: { outcome: "unknown", runtimeState: "inactive", pluginId },
          });
      }
      const status = plugins.status(id);
      if (!status) throw errors.notFound("插件");
      return { ...publicPluginStatus(context.caller, status), alsoEnabled, alsoDisabled };
    });
    pluginChanges = run.catch(() => undefined);
    return run;
  };

  const offs = [
    registerKernelCapability(registry, {
      name: "plugins.list",
      plugin: "kernel",
      scope: "read",
      exposable: true,
      defaultExposed: false,
      input: z.strictObject({}),
      output: z.array(PluginStatusSchema),
      handler: ({ caller }) =>
        preferences.forDisplay(() => plugins.list().map((plugin) => publicPluginStatus(caller, plugin))),
    }),
    registerKernelCapability(registry, {
      name: "plugins.preferences.status",
      plugin: "kernel",
      scope: "read",
      exposable: true,
      defaultExposed: false,
      input: z.strictObject({}),
      output: z.object({ state: z.enum(["ready", "missing", "unrecognized"]), revision: z.int().nonnegative() }),
      handler: () => preferences.status(),
    }),
    registerKernelCapability(registry, {
      name: "plugins.setEnabled",
      plugin: "kernel",
      scope: "admin",
      risk: "high",
      ...durableExternal,
      exposable: true,
      defaultExposed: false,
      input: pluginConfirmation.extend({ enabled: z.boolean() }),
      output: PluginSelectionResultSchema,
      handler: (context, { enabled, ...confirmation }) => changeSelection(context, enabled, confirmation),
    }),
    registerKernelCapability(registry, {
      name: "plugins.resetToDefault",
      plugin: "kernel",
      scope: "admin",
      risk: "high",
      ...durableExternal,
      exposable: true,
      defaultExposed: false,
      input: pluginConfirmation,
      output: PluginSelectionResultSchema,
      handler: (context, confirmation) => changeSelection(context, null, confirmation),
    }),
    registerKernelCapability(registry, {
      name: "gateway.get",
      plugin: "kernel",
      scope: "read",
      exposable: true,
      defaultExposed: false,
      input: z.object({}),
      output: z.object({
        mcp: GatewayMcpStatusSchema,
        tokens: z.number(),
        toolAccess: ToolAccessSnapshotSchema,
        canManageToolPolicy: z.boolean(),
      }),
      handler: ({ caller }) => {
        const policy = exposure.snapshot();
        const toolAccess =
          policy.state === "ready" && caller !== "desktop"
            ? {
                state: policy.state,
                revision: policy.revision,
                choices: policy.choices,
                ...(isWorkbenchCaller(caller) &&
                  policy.resources?.["ssh.hosts"] && { resources: { "ssh.hosts": policy.resources["ssh.hosts"] } }),
              }
            : policy;
        const mcp = gateway?.mcp?.status() ?? {
          enabled: false,
          url: null,
          activePort: null,
          configuredPort: null,
          restartRequired: false,
        };
        return { mcp, tokens: toolKeys().length, toolAccess, canManageToolPolicy: caller === "desktop" };
      },
    }),
    registerKernelCapability(registry, {
      name: "gateway.mcp.update",
      plugin: "kernel",
      scope: "admin",
      risk: "high",
      exposable: false,
      defaultExposed: false,
      input: z.strictObject({ enabled: z.boolean(), port: McpLocalPortSchema.optional() }),
      output: GatewayMcpStatusSchema,
      handler: ({ signal }, { enabled, port }) => {
        signal.throwIfAborted();
        if (!gateway?.mcp) throw errors.invalidInput("MCP 监听器不可用");
        return gateway.mcp.update({ enabled, ...(port !== undefined && { port }) });
      },
    }),
    registerKernelCapability(registry, {
      name: "gateway.update",
      plugin: "kernel",
      scope: "admin",
      risk: "high",
      exposable: false,
      defaultExposed: false,
      input: z.object({ capability: z.string(), exposed: z.boolean() }),
      output: z.object({ exposed: z.boolean(), revision: z.int().nonnegative() }),
      handler: async (_c, i) => {
        const cap = registry.getDescriptor(i.capability) ?? registry.get(i.capability);
        if (!cap) throw errors.capabilityNotFound(i.capability);
        // exposable:false 的能力只能从其内部入口调用。
        if (i.exposed && !cap.exposable) throw errors.invalidInput(`${i.capability} 不允许对外开放`);
        const { revision, changed } = await exposure.setMany([i]);
        if (changed) exposure.publishPolicyChange?.();
        return { exposed: i.exposed, revision };
      },
    }),
    registerKernelCapability(registry, {
      name: "gateway.policy.preview",
      plugin: "kernel",
      scope: "read",
      exposable: true,
      defaultExposed: false,
      input: policySelection.extend({
        expectedRevision: policyRevision.optional(),
        catalogRevision: catalogRevision.optional(),
      }),
      output: z.strictObject({
        revision: policyRevision,
        catalogRevision,
        targets: z.array(policyTarget),
        resources: ToolAccessResourcesSchema.optional(),
      }),
      handler: ({ caller }, { changes, resources, expectedRevision, catalogRevision: expectedCatalog }) => {
        if ((resources && !isWorkbenchCaller(caller)) || (caller.startsWith("web:") && (!resources || changes.length)))
          throw errors.permissionDenied("预览工具开放策略");
        if (!changes.length && !resources) throw errors.invalidInput("需要选择工具或资源");
        const policy = exposure.snapshot();
        if (policy.state === "error") throw errors.invalidInput(policy.message, { reason: policy.reason });
        const current = catalog();
        if (expectedRevision !== undefined && expectedRevision !== policy.revision)
          throw errors.versionConflict(String(policy.revision));
        if (expectedCatalog !== undefined && expectedCatalog !== current.revision)
          throw errors.versionConflict(current.revision);
        checkResourceSelection(caller, resources, policy);
        const targets = verifiedChanges(changes, current.entries).map(({ capability, exposed }) => {
          const { cap, availability, risk, title } = current.entries.get(capability)!;
          return {
            capability,
            exposed,
            plugin: cap.plugin,
            scope: cap.scope,
            availability,
            risk,
            title,
            selected: toolSelection(policy, capability),
          };
        });
        return {
          revision: policy.revision,
          catalogRevision: current.revision,
          targets,
          ...(resources && { resources }),
        };
      },
    }),
    registerKernelCapability(registry, {
      name: "gateway.policy.update",
      plugin: "kernel",
      scope: "write",
      risk: "high",
      exposable: false,
      defaultExposed: false,
      input: policySelection.extend({ expectedRevision: policyRevision, catalogRevision }),
      output: z.strictObject({ revision: policyRevision, changed: z.boolean() }),
      handler: async ({ caller }, input) => {
        const { resources } = input;
        if (!isWorkbenchCaller(caller) || (caller !== "desktop" && (!resources || input.changes.length)))
          throw errors.permissionDenied("更新工具开放策略");
        if (!input.changes.length && !resources) throw errors.invalidInput("需要选择工具或资源");
        const current = catalog();
        const assertCatalog = (revision: string) => {
          if (revision !== input.catalogRevision) throw errors.versionConflict(revision);
        };
        assertCatalog(current.revision);
        const changes = verifiedChanges(input.changes, current.entries);
        const saved = await exposure.setMany(
          changes,
          input.expectedRevision,
          () => {
            assertCatalog(catalog().revision);
            checkResourceSelection(caller, resources, exposure.snapshot());
          },
          resources,
        );
        if (saved.changed) exposure.publishPolicyChange?.();
        return saved;
      },
    }),
    registerKernelCapability(registry, {
      name: "gateway.audit.list",
      plugin: "kernel",
      scope: "read",
      risk: "high",
      exposable: true,
      defaultExposed: false,
      input: z.object({}),
      output: z.array(auditRecordSchema),
      handler: ({ caller }) => {
        const records = (gateway?.audit?.list() ?? []).slice().reverse();
        if (isWorkbenchCaller(caller)) return records;
        const policy = exposure.snapshot();
        return records.filter(
          ({ capability }) => registry.get(capability)?.exposable && toolSelection(policy, capability) === true,
        );
      },
    }),
    registerKernelCapability(registry, {
      name: "gateway.audit.clear",
      plugin: "kernel",
      scope: "admin",
      risk: "high",
      exposable: false,
      defaultExposed: false,
      input: z.object({}),
      output: z.object({ ok: z.literal(true) }),
      handler: () => (gateway?.audit?.clear(), { ok: true as const }),
    }),
    registerKernelCapability(registry, {
      // 测试台：不执行能力，只回答"以 CLI / MCP / HTTP 身份调用它，现在会不会被允许"
      name: "gateway.check",
      plugin: "kernel",
      scope: "read",
      exposable: true,
      defaultExposed: false,
      input: z.object({ capability: z.string() }),
      output: z.object({
        found: z.boolean(),
        scope: z.enum(CAPABILITY_SCOPES).nullable(),
        availability: z.enum([...CAPABILITY_AVAILABILITIES, "not-found"]),
        identities: z.array(
          z.object({ identity: z.enum(["cli", "mcp", "http"]), allowed: z.boolean(), reason: z.string() }),
        ),
      }),
      handler: (_c, i) => {
        const handler = registry.get(i.capability);
        const descriptor = registry.getDescriptor(i.capability);
        const cap = handler ?? descriptor;
        const availability = availabilityOf(registry.knownPlugin(i.capability), !!handler, !!descriptor);
        const policy = exposure.snapshot();
        const verdict = (identity: "cli" | "mcp" | "http"): { allowed: boolean; reason: string } => {
          if (availability !== "active") return { allowed: false, reason: unavailableReasons[availability] };
          if (!cap) return { allowed: false, reason: unavailableReasons["handler-missing"] };
          if (!cap.exposable) return { allowed: false, reason: "该能力永不对外开放" };
          if (policy.state === "error") return { allowed: false, reason: policy.message };
          if (toolSelection(policy, cap.name) !== true)
            return { allowed: false, reason: "尚未开放：先在上面打开它的开关" };
          const managesSsh =
            identity === "cli" && cap.resourceGuarded === "ssh.hosts" && activeSshManagementGrant(policy, identity);
          if (cap.resourceGuarded && !managesSsh && !toolResourceIds(policy, cap.resourceGuarded).length)
            return { allowed: false, reason: "尚未选择此能力所需的授权资源" };
          if (identity === "mcp" && gateway?.mcp?.status().enabled !== true)
            return { allowed: false, reason: "MCP 服务已关闭" };
          const requirement = cap.externalIntentRequired
            ? "（需要持久意图键）"
            : cap.scope === "write" || cap.scope === "execute"
              ? "（需要幂等键）"
              : "";
          return { allowed: true, reason: `允许调用${requirement}` };
        };
        return {
          found: availability !== "not-found",
          scope: availability === "not-found" ? null : (descriptor?.scope ?? cap?.scope ?? null),
          availability,
          identities: (["cli", "mcp", "http"] as const).map((identity) => ({ identity, ...verdict(identity) })),
        };
      },
    }),
    registerKernelCapability(registry, {
      name: "capabilities.list",
      plugin: "kernel",
      scope: "read",
      exposable: true,
      defaultExposed: false,
      // 管理目录可包含停用项；CLI 和 MCP 使用已认证的发现入口。
      input: z.object({ includeInactive: z.boolean().optional() }),
      output: z.array(CapabilityCatalogEntrySchema),
      handler: (_c, i) => {
        const policy = exposure.snapshot();
        const names = registry.knownNames().sort((a, b) => a.localeCompare(b));
        const entries: CapabilityCatalogEntry[] = [];
        for (const name of names) {
          const plugin = registry.knownPlugin(name);
          if (!plugin) continue;
          const active = registry.get(name);
          const descriptor = registry.getDescriptor(name);
          const availability = availabilityOf(plugin, !!active, !!descriptor);
          if (availability === "not-found" || (!i.includeInactive && availability !== "active")) continue;
          const definition = descriptor ?? (availability === "active" ? active : undefined);
          const selected = toolSelection(policy, name);
          entries.push({
            name,
            plugin,
            availability,
            scope: definition?.scope ?? null,
            ...(descriptor && { title: descriptor.title, description: descriptor.description, risk: descriptor.risk }),
            ...(descriptor?.individualExposure && { individualExposure: true }),
            exposable: definition?.exposable ?? false,
            selected,
            exposed: availability === "active" && definition?.exposable === true && selected === true,
            input: definition ? describeSchema(definition.input) : null,
            output: definition ? describeSchema(definition.output, "output") : null,
          });
        }
        return entries;
      },
    }),
  ];
  return () => offs.forEach((o) => o());
}

import { PlanOccurrenceLinkSchema, SettingsSchema, mergeSettings, type Settings } from "@huhu/contracts";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import type { Notification, NotificationStore } from "../notifications.js";

const NotificationDto = z.object({
  id: z.string(),
  title: z.string(),
  module: z.string(),
  body: z.string().optional(),
  occurrence: PlanOccurrenceLinkSchema.optional(),
  at: z.string(),
  read: z.boolean(),
});
const notificationIds = z.array(z.string().min(1)).max(1000);
const revisionHash = z.string().regex(/^[a-f0-9]{64}$/);
const SettingsView = SettingsSchema.extend({ revision: revisionHash.optional() });
const SettingsZone = SettingsSchema.shape.dateTime.unwrap().shape.zone.unwrap();
const ZoneBoundary = z.object({ zoneChangedAt: z.iso.datetime().optional() });
const ExternalSettingsPatch = z.strictObject({
  appearance: SettingsSchema.shape.appearance.unwrap().strict().partial().optional(),
  editor: SettingsSchema.shape.editor.unwrap().strict().partial().optional(),
  dateTime: SettingsSchema.shape.dateTime.unwrap().strict().partial().optional(),
  storage: SettingsSchema.shape.storage.unwrap().strict().partial().optional(),
});

function visibleNotification(notification: Notification): boolean {
  return notification.module === "home" && notification.title === "专注完成" && notification.body === undefined;
}

/** External Focus readers keep the original notification DTO; the occurrence link is workbench-only. */
function withoutOccurrence(notification: Notification): Omit<Notification, "occurrence"> {
  const item: Partial<Notification> = { ...notification };
  delete item.occurrence;
  return item as Omit<Notification, "occurrence">;
}

function settingsRevision(settings: Settings): string {
  return createHash("sha256").update(JSON.stringify(settings)).digest("hex");
}

function publicSettings(settings: Settings) {
  return { ...settings, shortcuts: {}, revision: settingsRevision(settings) };
}

let lastSettings: { file: string; source: string; stamp?: string; settings: Settings } | undefined;

function readSettingsState(settingsFile: string, source?: string) {
  let raw: unknown;
  try {
    raw = JSON.parse(source ?? readFileSync(settingsFile, "utf8"));
  } catch {
    raw = {};
  }
  const parsed = SettingsSchema.safeParse(raw);
  const settings = parsed.success ? parsed.data : SettingsSchema.parse({});
  const boundary = ZoneBoundary.safeParse(raw);
  return { settings, zoneChangedAt: boundary.success ? boundary.data.zoneChangedAt : undefined };
}

/** 读取 settings.json；缺失或损坏时按默认值（原文件保留）。 */
export function readSettingsFile(settingsFile: string, displayOnly = false): Settings {
  // 调度也读取时区，先比较实际内容，更新操作另走 readSettingsState 实时核对。
  let source: string;
  let stamp: string | undefined;
  try {
    if (displayOnly) {
      const entry = statSync(settingsFile, { bigint: true });
      stamp = [entry.dev, entry.ino, entry.size, entry.mtimeNs, entry.ctimeNs].join("/");
      if (lastSettings?.file === settingsFile && lastSettings.stamp === stamp)
        return structuredClone(lastSettings.settings);
    }
    source = readFileSync(settingsFile, "utf8");
  } catch {
    lastSettings = undefined;
    return SettingsSchema.parse({});
  }
  if (lastSettings?.file !== settingsFile || lastSettings.source !== source) {
    lastSettings = { file: settingsFile, source, settings: readSettingsState(settingsFile, source).settings };
  }
  if (stamp) lastSettings.stamp = stamp;
  return structuredClone(lastSettings.settings);
}

export function readSettingsZoneChangedAt(settingsFile: string): string | undefined {
  return readSettingsState(settingsFile).zoneChangedAt;
}

// 在同一次同步调用中完成版本检查后的落盘，损坏的原件先保留副本。
export function writeStateJson(file: string, value: unknown, now: () => number = Date.now): void {
  mkdirSync(path.dirname(file), { recursive: true });
  if (existsSync(file)) {
    try {
      JSON.parse(readFileSync(file, "utf8"));
    } catch {
      copyFileSync(file, `${file}.corrupt-${now()}`);
    }
  }
  const tmp = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(value, null, 2), { flag: "wx", flush: true, mode: 0o600 });
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
}

/** Register the per-Vault notification and settings tools. */
export function registerNotificationAndSettings(
  registry: CapabilityRegistry,
  store: NotificationStore,
  settingsFile: string,
  onSettingsChanged?: (zoneChanged: boolean) => void,
): () => void {
  const publicTool = { plugin: "kernel", exposable: true, defaultExposed: false } as const;
  function checkNotificationIds(ids: string[], readOnly = false): void {
    const visible = new Set(
      store
        .list()
        .filter((notification) => visibleNotification(notification) && (!readOnly || notification.read))
        .map(({ id }) => id),
    );
    if (ids.some((id) => !visible.has(id))) throw errors.notFound("通知");
  }
  const offs = [
    registerKernelCapability(registry, {
      name: "notifications.list",
      ...publicTool,
      scope: "read",
      risk: "high",
      input: z.object({ unreadOnly: z.boolean().optional(), module: z.string().optional() }),
      output: z.array(NotificationDto),
      handler: ({ caller }, i) => {
        const items = store.list({
          ...(i.unreadOnly ? { unreadOnly: true } : {}),
          ...(i.module ? { module: i.module } : {}),
        });
        return isWorkbenchCaller(caller) ? items : items.filter(visibleNotification).map(withoutOccurrence);
      },
    }),
    registerKernelCapability(registry, {
      name: "notifications.markRead",
      ...publicTool,
      scope: "write",
      ...durableExternal,
      input: z.object({ ids: z.union([notificationIds, z.literal("all")]) }),
      output: z.object({ changed: z.number() }),
      handler: ({ caller }, { ids }) => {
        if (!isWorkbenchCaller(caller)) {
          if (ids === "all") throw errors.invalidInput("请指定通知 ID");
          checkNotificationIds(ids);
        }
        return { changed: store.markRead(ids) };
      },
    }),
    registerKernelCapability(registry, {
      name: "notifications.delete",
      ...publicTool,
      scope: "write",
      risk: "high",
      ...durableExternal,
      input: z.object({ ids: notificationIds.min(1) }),
      output: z.object({ changed: z.number() }),
      handler: ({ caller }, { ids }) => {
        if (!isWorkbenchCaller(caller)) checkNotificationIds(ids);
        return { changed: store.delete(ids) };
      },
    }),
    registerKernelCapability(registry, {
      name: "notifications.clearRead",
      ...publicTool,
      scope: "write",
      risk: "high",
      ...durableExternal,
      input: z.object({ ids: notificationIds.optional() }),
      output: z.object({ changed: z.number() }),
      handler: ({ caller }, { ids }) => {
        if (isWorkbenchCaller(caller) && ids === undefined) return { changed: store.clearRead() };
        if (ids === undefined) throw errors.invalidInput("请指定已读通知 ID");
        checkNotificationIds(ids, true);
        return { changed: store.delete(ids) };
      },
    }),
    registerKernelCapability(registry, {
      name: "settings.get",
      ...publicTool,
      scope: "read",
      input: z.object({}),
      output: SettingsView,
      handler: ({ caller }) =>
        isWorkbenchCaller(caller)
          ? readSettingsFile(settingsFile, true)
          : publicSettings(readSettingsFile(settingsFile)),
    }),
    registerKernelCapability(registry, {
      name: "settings.update",
      ...publicTool,
      scope: "admin",
      risk: "high",
      ...durableExternal,
      input: z.object({ patch: z.record(z.string(), z.unknown()), expectedRevision: revisionHash.optional() }),
      output: SettingsView,
      handler: ({ caller }, i) => {
        const workbench = isWorkbenchCaller(caller);
        const { settings: current, zoneChangedAt } = readSettingsState(settingsFile);
        if (!workbench) {
          const revision = settingsRevision(current);
          if (i.expectedRevision !== revision) throw errors.versionConflict(revision);
          const patch = ExternalSettingsPatch.safeParse(i.patch);
          if (!patch.success || !isDeepStrictEqual(patch.data, i.patch)) throw errors.invalidInput("设置范围或值无效");
        }
        const dateTime = i.patch["dateTime"];
        if (dateTime && typeof dateTime === "object" && "zone" in dateTime && dateTime.zone !== null) {
          if (!SettingsZone.safeParse(dateTime.zone).success) throw errors.invalidInput("请输入有效的 IANA 时区");
        }
        const next = mergeSettings(current, i.patch);
        const zoneChanged = current.dateTime.zone !== next.dateTime.zone;
        const nextBoundary = zoneChanged ? new Date().toISOString() : zoneChangedAt;
        writeStateJson(settingsFile, { ...next, zoneChangedAt: nextBoundary });
        lastSettings = undefined;
        if (!isDeepStrictEqual(current, next)) onSettingsChanged?.(zoneChanged);
        return workbench ? next : publicSettings(next);
      },
    }),
  ];
  return () => offs.forEach((o) => o());
}
