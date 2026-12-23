import {
  AccessKeyCreateInputSchema,
  AccessKeyCreateResultSchema,
  AccessKeyMetadataSchema,
  HostAccessStatusSchema,
  PublicHostConfigSchema,
  PublicHostStatusSchema,
  WorkbenchAccessKeySchema,
  errors,
  isWorkbenchCaller,
  type GatewayMcpStatus,
  type HostAccessStatus,
} from "@huhu/contracts";
import { z } from "zod";
import type { GatewayTokens } from "../gateway-tokens.js";
import type { PublicHostConfigService } from "../server/public-host-config.js";
import type { CapabilityContext, CapabilityRegistry } from "./define.js";
import { registerKernelCapability } from "./system.js";

export function registerPublicHostCapabilities(
  registry: CapabilityRegistry,
  host: Pick<PublicHostConfigService, "configure" | "status">,
  keys: Pick<GatewayTokens, "list" | "create" | "revoke">,
  view: {
    engineMode: HostAccessStatus["engineMode"];
    mcp(): Pick<GatewayMcpStatus, "enabled" | "url">;
    sessionCurrent(caller: string, subject: string): boolean;
    countSessions(id: string): number;
  },
): void {
  const managed = { plugin: "kernel", exposable: false, defaultExposed: false, risk: "high" } as const;
  const empty = z.strictObject({});
  function authorize({ caller, subject }: CapabilityContext) {
    if (caller === "desktop") return;
    if (!isWorkbenchCaller(caller) || !subject || !view.sessionCurrent(caller, subject))
      throw errors.permissionDenied("Host 与访问");
  }
  registerKernelCapability(registry, {
    ...managed,
    name: "host.status",
    title: "查看公开 Host 状态",
    scope: "read",
    input: empty,
    output: HostAccessStatusSchema,
    handler: (context) => {
      authorize(context);
      const mcp = view.mcp();
      return {
        listener: host.status(),
        engineMode: view.engineMode,
        mcpEnabled: mcp.enabled,
        localMcpUrl: context.caller === "desktop" && mcp.enabled ? mcp.url : null,
      };
    },
  });
  registerKernelCapability(registry, {
    ...managed,
    name: "host.configure",
    title: "配置公开 Host",
    desktopOnly: true,
    scope: "admin",
    input: PublicHostConfigSchema,
    output: PublicHostStatusSchema,
    handler: ({ caller }, input) => {
      if (caller !== "desktop") throw errors.permissionDenied("配置公开 Host");
      return host.configure(input);
    },
  });
  registerKernelCapability(registry, {
    ...managed,
    name: "access.keys.list",
    title: "查看访问 Key",
    scope: "read",
    input: empty,
    output: z.array(WorkbenchAccessKeySchema),
    handler: (context) => {
      authorize(context);
      return keys.list().map((key) => ({ ...key, sessions: key.purpose === "web" ? view.countSessions(key.id) : 0 }));
    },
  });
  registerKernelCapability(registry, {
    ...managed,
    name: "access.keys.create",
    title: "创建访问 Key",
    scope: "admin",
    input: AccessKeyCreateInputSchema,
    output: AccessKeyCreateResultSchema,
    handler: (context, input) => {
      authorize(context);
      return keys.create(input);
    },
  });
  registerKernelCapability(registry, {
    ...managed,
    name: "access.keys.revoke",
    title: "撤销访问 Key",
    scope: "admin",
    input: AccessKeyMetadataSchema.pick({ id: true }),
    output: z.strictObject({ revoked: z.boolean() }),
    handler: (context, { id }) => {
      authorize(context);
      return { revoked: keys.revoke(id) };
    },
  });
}
