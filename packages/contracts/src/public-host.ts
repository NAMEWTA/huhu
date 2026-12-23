import { z } from "zod";
import { CapabilityDiscoveryEntrySchema, isBlockedHttpPort } from "./capability.js";

export const AccessKeyPurposeSchema = z.enum(["web", "tool"]);
export type AccessKeyPurpose = z.infer<typeof AccessKeyPurposeSchema>;

export const AccessKeyMetadataSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  createdAt: z.iso.datetime(),
  purpose: AccessKeyPurposeSchema,
});
export type AccessKeyMetadata = z.infer<typeof AccessKeyMetadataSchema>;

export const AccessKeyCreateInputSchema = AccessKeyMetadataSchema.pick({ name: true, purpose: true });
export type AccessKeyCreateInput = z.infer<typeof AccessKeyCreateInputSchema>;

/** 创建时一次返回明文。列表使用 AccessKeyMetadataSchema。 */
export const AccessKeyCreateResultSchema = AccessKeyMetadataSchema.pick({ id: true, purpose: true }).extend({
  token: z.string().min(1),
});
export type AccessKeyCreateResult = z.infer<typeof AccessKeyCreateResultSchema>;

// 先限制为原始根地址，避免 URL 解析将点路径、反斜杠等归一化成合法输入。
const PublicOriginSchema = z
  .string()
  .trim()
  .regex(/^https?:\/\/[^/?#\\\s@]+\/?$/i, "公开 Origin 只能包含 HTTP(S) 协议、主机和可选端口")
  .pipe(z.url());

export const PublicHostConfigSchema = z.strictObject({
  enabled: z.boolean(),
  bind: z.union([z.ipv4(), z.ipv6()]),
  // 端口 0 由系统分配。实际端口仍由监听器检查。
  port: z
    .int()
    .min(0)
    .max(65_535)
    .refine((port) => !isBlockedHttpPort(port), "此端口被浏览器禁止用于 HTTP"),
  /** 比较请求来源时，使用 URL.origin 的标准序列化。 */
  publicOrigin: PublicOriginSchema.optional(),
});
export type PublicHostConfig = z.infer<typeof PublicHostConfigSchema>;

const HostFailureSchema = z.enum([
  "port-in-use",
  "address-unavailable",
  "permission-denied",
  "browser-blocked-port",
  "bind-failed",
  "read-only",
  "vault-mismatch",
  "settings-unavailable",
  "settings-invalid",
  "assets-unavailable",
  "close-failed",
]);
export const PublicHostStateSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("stopped"), reason: z.enum(["not-configured", "disabled", "closed"]) }),
  z.object({ state: z.literal("starting") }),
  z.object({ state: z.literal("closing") }),
  z.object({ state: z.literal("error"), reason: HostFailureSchema, message: z.string() }),
  z.object({
    state: z.literal("running"),
    generation: z.string().min(1),
    port: z.int().min(1).max(65535),
    bind: PublicHostConfigSchema.shape.bind,
    publicOrigin: PublicOriginSchema.optional(),
    addresses: z.array(z.object({ url: PublicOriginSchema, interfaceName: z.string().nullable() })),
  }),
]);
export type PublicHostState = z.infer<typeof PublicHostStateSchema>;
export const PublicHostStatusSchema = PublicHostStateSchema.and(
  z.object({ requested: PublicHostConfigSchema.nullable() }),
);
export type PublicHostStatus = z.infer<typeof PublicHostStatusSchema>;

export const HostAccessStatusSchema = z.strictObject({
  listener: PublicHostStatusSchema,
  engineMode: z.enum(["temporary", "resident"]),
  mcpEnabled: z.boolean(),
  localMcpUrl: z.url().nullable(),
});
export type HostAccessStatus = z.infer<typeof HostAccessStatusSchema>;
export const WorkbenchAccessKeySchema = AccessKeyMetadataSchema.extend({ sessions: z.int().nonnegative() });
export type WorkbenchAccessKey = z.infer<typeof WorkbenchAccessKeySchema>;

/** Prefer the address that served this browser when it belongs to the running listener. */
export function publicHostOrigin(status: PublicHostStatus, browserOrigin?: string): string | undefined {
  if (status.state !== "running") return undefined;
  if (
    browserOrigin &&
    (status.publicOrigin === browserOrigin || status.addresses.some(({ url }) => url === browserOrigin))
  )
    return browserOrigin;
  return (
    status.publicOrigin ??
    status.addresses.find((address) => address.interfaceName !== null)?.url ??
    status.addresses[0]?.url
  );
}

export function webKeyLink(status: PublicHostStatus, token: string, browserOrigin?: string): string | undefined {
  const origin = publicHostOrigin(status, browserOrigin);
  if (!origin) return undefined;
  const url = new URL(origin);
  url.hash = new URLSearchParams({ key: token }).toString();
  return url.href;
}

/** 已认证浏览器的引导数据。会话凭据只通过 HttpOnly cookie 传输。 */
export const WebBootstrapSchema = z.strictObject({
  vaultId: z.string().min(1),
  vaultInstance: z.string().min(1),
  sessionId: z.string().min(1),
  generation: z.string().min(1),
  hostVersion: z.string().min(1),
  webVersion: z.string().min(1),
  capabilities: z.array(z.strictObject({ name: CapabilityDiscoveryEntrySchema.shape.name.min(1) })),
  /** SHA-256(["huhu-draft", vaultInstance, webKeyId] 的 JSON) 的无填充 base64url。 */
  draftScopeId: z.base64url().length(43),
});
export type WebBootstrap = z.infer<typeof WebBootstrapSchema>;

export type DesktopWorkbenchEndpoint = { baseUrl: string; vaultId: string; host: { kind: "desktop"; token: string } };
export type BrowserWorkbenchEndpoint = {
  baseUrl: string;
  vaultId: string;
  host: { kind: "browser"; sessionId: string; draftScopeId: string; generation: string };
};
export type WorkbenchEndpoint = DesktopWorkbenchEndpoint | BrowserWorkbenchEndpoint;

/** 浏览器导航与服务端应用壳回退共用的模块登记。 */
export const WEB_MODULE_ROUTES = [
  { module: "home", segment: "home" },
  { module: "notes", segment: "notes" },
  { module: "tasks", segment: "tasks" },
  { module: "ledger", segment: "ledger" },
  { module: "mail", segment: "mail" },
  { module: "safe", segment: "safe" },
  { module: "homecli", segment: "homecli" },
  { module: "ssh", segment: "ssh" },
  { module: "automations", segment: "automations" },
  { module: "versioning", segment: "versioning" },
  // /mcp is the transport endpoint, including when management is disabled.
  { module: "mcp", segment: "mcp-management" },
  { module: "gateway", segment: "gateway" },
  { module: "health", segment: "health" },
  { module: "plugins", segment: "plugins" },
  { module: "settings", segment: "settings" },
] as const;
export type WebModule = (typeof WEB_MODULE_ROUTES)[number]["module"];

export interface WebLocation {
  module: WebModule;
  /** Decoded module target, for example a Vault-relative Notes path. */
  target?: string;
}

function validWebTarget(module: WebModule, parts: string[]): boolean {
  if (module === "mail" && parts[0] === "oauth" && parts[1] === "callback") return false;
  return parts.every((part) => part !== "." && part !== ".." && !/[/\\\p{Cc}]/u.test(part));
}

/** Parse a browser pathname. Unknown modules, reserved protocols and malformed encodings have no workbench location. */
export function parseWebLocation(pathname: string): WebLocation | null {
  if (pathname === "/") return { module: "home" };
  if (!pathname.startsWith("/") || /[?#]/.test(pathname)) return null;
  const [segment, ...raw] = pathname.slice(1).split("/");
  const route = WEB_MODULE_ROUTES.find((entry) => entry.segment === segment);
  if (!route) return null;
  try {
    const parts = raw.filter(Boolean).map(decodeURIComponent);
    if (!validWebTarget(route.module, parts)) return null;
    return parts.length ? { module: route.module, target: parts.join("/") } : { module: route.module };
  } catch {
    return null;
  }
}

/** Encode each target component separately so nested selections keep their path in browser history. */
export function formatWebLocation({ module, target }: WebLocation): string {
  const route = WEB_MODULE_ROUTES.find((entry) => entry.module === module);
  const parts = target?.split("/").filter(Boolean) ?? [];
  if (!route || !validWebTarget(module, parts)) throw new TypeError("无效的工作台路径");
  return "/" + [route.segment, ...parts.map(encodeURIComponent)].join("/");
}
