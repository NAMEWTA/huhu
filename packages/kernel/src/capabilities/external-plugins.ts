import { desiredEnabled, PluginManifestSchema, PluginStatusSchema, type PluginManifest } from "@huhu/contracts";
import { z } from "zod";
import type { ExternalPlugins } from "../plugins/external.js";
import { bindCapability, defineCapability, defineCapabilityDescriptor } from "./define.js";
import type { CapabilityRegistry } from "./define.js";

const Manifest = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  version: z.string(),
  permissions: z.array(z.string()),
  dependsOn: z.array(z.string()),
  defaultEnabled: z.boolean(),
  activation: PluginManifestSchema.shape.activation.unwrap(),
});
const Perm = z.object({ name: z.string(), capabilities: z.array(z.string()) });
const admin = { plugin: "kernel", scope: "admin" as const, exposable: false, defaultExposed: false };

function previewManifest(manifest: PluginManifest): z.infer<typeof Manifest> {
  const { id, title, description, version, permissions, dependsOn, activation } = manifest;
  return {
    id,
    title,
    description,
    version,
    permissions,
    dependsOn,
    defaultEnabled: desiredEnabled(manifest, { source: "default" }),
    activation,
  };
}

const commandProxy = defineCapabilityDescriptor({
  name: "plugins.commands.run",
  plugin: "kernel",
  title: "运行指定扩展命令",
  description: "调用已授权的扩展命令，并复核各子步骤的授权",
  scope: "execute",
  risk: "high",
  exposable: true,
  defaultExposed: false,
  individualExposure: true,
  commandInvocation: "forward",
  idempotency: "handler",
  input: z.strictObject({
    pluginId: z
      .string()
      .regex(/^[a-z][a-z0-9-]*$/)
      .max(128),
    commandId: z
      .string()
      .regex(/^[a-z][a-z0-9-]*$/)
      .max(128),
    args: z.record(z.string(), z.unknown()).default({}),
  }),
  output: z.object({ result: z.unknown(), operationId: z.string().optional() }),
  timeoutMs: 70_000,
});

/** 扩展管理与逐命令 Dispatcher 转发。 */
export function registerExternalPluginCapabilities(
  registry: CapabilityRegistry,
  external: ExternalPlugins,
): () => void {
  registry.declareDescriptors("kernel", [commandProxy]);
  const offs = [
    registry.register(
      defineCapability({
        name: "plugins.inspect",
        ...admin,
        input: z.object({ source: z.string() }),
        output: z.object({
          manifest: Manifest,
          permissions: z.array(Perm),
          publisher: z.string().optional(),
          contentDigest: z.string(),
        }),
        handler: (_c, i) => {
          const info = external.inspect(i.source);
          try {
            return {
              manifest: previewManifest(info.manifest),
              permissions: external
                .permissionInfo(info.manifest)
                .map((p) => ({ name: p.name, capabilities: [...p.capabilities] })),
              contentDigest: info.contentDigest,
              ...(info.publisher ? { publisher: info.publisher } : {}),
            };
          } finally {
            info.cleanup?.();
          }
        },
      }),
    ),
    registry.register(
      defineCapability({
        name: "plugins.install",
        ...admin,
        input: z.strictObject({
          source: z.string(),
          grants: z.array(z.string()),
          enable: z.literal(true).optional(),
          expectedDigest: z.string().min(1).optional(),
        }),
        output: PluginStatusSchema,
        timeoutMs: 60_000,
        handler: (_c, i) => external.install(i.source, i.grants, i.enable === true, i.expectedDigest),
      }),
    ),
    registry.register(
      defineCapability({
        name: "plugins.uninstall",
        ...admin,
        input: z.object({ id: z.string(), eraseData: z.boolean().default(false) }),
        output: z.object({ ok: z.literal(true) }),
        handler: async (_c, i) => (await external.uninstall(i.id, i.eraseData), { ok: true as const }),
      }),
    ),
    registry.register(
      defineCapability({
        name: "plugins.examples",
        ...admin,
        scope: "read",
        input: z.object({}),
        output: z.array(
          z.object({
            id: z.string(),
            manifest: Manifest,
            publisher: z.string(),
            tags: z.array(z.string()),
            installed: z.boolean(),
            source: z.string(),
          }),
        ),
        handler: () =>
          external.examples().map((e) => ({
            id: e.id,
            manifest: previewManifest(e.manifest),
            publisher: e.publisher,
            tags: e.tags,
            installed: e.installed,
            source: e.source,
          })),
      }),
    ),
    registry.register(
      defineCapability({
        name: "plugins.commands.list",
        ...admin,
        scope: "read",
        input: z.object({}),
        output: z.array(z.object({ pluginId: z.string(), id: z.string(), title: z.string() })),
        handler: () => external.commands(),
      }),
    ),
    registry.register(
      defineCapability({
        name: "plugins.grants.update",
        ...admin,
        input: z.strictObject({ id: z.string(), grants: z.array(z.string()) }),
        output: z.object({ ok: z.literal(true) }),
        handler: async (_context, input) => {
          await external.setGrants(input.id, input.grants);
          return { ok: true as const };
        },
      }),
    ),
    registry.register(
      bindCapability(commandProxy, (context, input) =>
        external.forwardCommand(context, input.pluginId, input.commandId, input.args),
      ),
    ),
  ];
  return () => offs.forEach((off) => off());
}
