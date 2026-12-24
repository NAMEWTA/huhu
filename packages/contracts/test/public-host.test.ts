import {
  AccessKeyCreateInputSchema,
  AccessKeyCreateResultSchema,
  AccessKeyMetadataSchema,
  PublicHostConfigSchema,
  WEB_MODULE_ROUTES,
  WebBootstrapSchema,
  formatWebLocation,
  parseWebLocation,
  stablePrincipal,
  type AccessKeyCreateInput,
  type PublicHostConfig,
  type WebBootstrap,
} from "@huhu/contracts";
import { describe, expect, test } from "vitest";
import { STABLE_PRINCIPAL_EXAMPLES } from "./fixtures/stable-principal.js";

describe("stablePrincipal", () => {
  test.each(STABLE_PRINCIPAL_EXAMPLES)(
    "preserves the authenticated subject for $caller",
    ({ caller, subject, expected }) => {
      expect(stablePrincipal(caller, subject)).toEqual(expected);
    },
  );

  test("scopes persistent operation owners to the physical Vault and Web Key", () => {
    const [first, second, otherKey] = STABLE_PRINCIPAL_EXAMPLES;
    const vaultInstance = JSON.stringify(["vault-example", "32:100", "1000"]);
    const otherInstance = JSON.stringify(["vault-example", "32:200", "2000"]);
    const owner = (instance: string, { caller, subject }: (typeof STABLE_PRINCIPAL_EXAMPLES)[number]) =>
      JSON.stringify([instance, ...stablePrincipal(caller, subject)]);

    expect(owner(vaultInstance, first)).toBe(JSON.stringify([vaultInstance, "web", "tok-keya01"]));
    expect(owner(vaultInstance, first)).toBe(owner(vaultInstance, second));
    expect(owner(vaultInstance, first)).not.toBe(owner(vaultInstance, otherKey));
    expect(owner(vaultInstance, first)).not.toBe(owner(otherInstance, first));
    expect(first.caller).not.toBe(second.caller);
  });
});

describe("access keys", () => {
  test.each(["web", "tool"] as const)("requires a declared %s purpose throughout the API", (purpose) => {
    const input: AccessKeyCreateInput = { name: "Workbench", purpose };
    const metadata = { ...input, id: "tok-example", createdAt: "2026-12-05T00:00:00.000Z" };
    const created = { id: metadata.id, purpose, token: "example-token" };

    expect(AccessKeyCreateInputSchema.parse(input)).toEqual(input);
    expect(AccessKeyMetadataSchema.parse(metadata)).toEqual(metadata);
    expect(AccessKeyCreateResultSchema.parse(created)).toEqual(created);
    expect(AccessKeyMetadataSchema.safeParse({ ...metadata, purpose: undefined }).success).toBe(false);
    expect(AccessKeyCreateResultSchema.safeParse({ id: metadata.id, token: created.token }).success).toBe(false);
    expect(AccessKeyMetadataSchema.safeParse({ ...metadata, token: created.token }).success).toBe(false);
    expect(AccessKeyMetadataSchema.safeParse({ ...metadata, hash: "example-hash" }).success).toBe(false);
  });

  test.each([undefined, "desktop", "Web", "", null])("rejects a missing or unknown purpose (%s)", (purpose) => {
    expect(AccessKeyCreateInputSchema.safeParse({ name: "Workbench", purpose }).success).toBe(false);
  });
});

describe("PublicHostConfig", () => {
  const config = { enabled: true, bind: "127.0.0.1", port: 8080 } satisfies PublicHostConfig;

  test.each([
    config,
    { enabled: false, bind: "0.0.0.0", port: 0 },
    { enabled: true, bind: "192.168.20.1", port: 65_535, publicOrigin: "http://huhu.lan:8080" },
    { enabled: true, bind: "::", port: 8443, publicOrigin: "https://huhu.example.test/" },
    { enabled: true, bind: "::1", port: 8443, publicOrigin: "https://[::1]:8443" },
    { enabled: true, bind: "::ffff:192.168.1.2", port: 8443 },
  ] satisfies PublicHostConfig[])("accepts $bind on port $port", (input) => {
    expect(PublicHostConfigSchema.parse(input)).toEqual(input);
  });

  test.each(["localhost", "", "127.1", "256.0.0.1", "[::1]", "::1%eth0", "0.0.0.0:8080", "https://192.168.0.1"])(
    "rejects invalid bind %s",
    (bind) => {
      expect(PublicHostConfigSchema.safeParse({ ...config, bind }).success).toBe(false);
    },
  );

  test.each([-1, 65_536, 80.5, "8080", 22, 6_000])("rejects invalid or browser-blocked port %s", (port) => {
    expect(PublicHostConfigSchema.safeParse({ ...config, port }).success).toBe(false);
  });

  test.each([
    "https:huhu.example.test",
    "https:///huhu.example.test",
    "//huhu.example.test",
    "ftp://huhu.example.test",
    "https://user:pass@huhu.example.test",
    "https://@huhu.example.test",
    "https://huhu.example.test/workbench",
    "https://huhu.example.test/internal/..",
    "https://huhu.example.test/.",
    "https://huhu.example.test?",
    "https://huhu.example.test/#",
    "https://huhu.example.test\\",
    "https://huhu.example.test:65536",
  ])("rejects a non-root or malformed origin (%s)", (publicOrigin) => {
    expect(PublicHostConfigSchema.safeParse({ ...config, publicOrigin }).success).toBe(false);
  });
});

describe("WebBootstrap", () => {
  const bootstrap = {
    vaultId: "vault-example",
    vaultInstance: "vault-instance-a",
    sessionId: "session-a",
    generation: "generation-a",
    hostVersion: "0.0.3",
    webVersion: "0.0.3",
    capabilities: [{ name: "tasks.list" }],
    draftScopeId: "E83s9uBgSuFXgniM9kuzUnq7NzDM6Rxh1BFMw152iAk",
  } satisfies WebBootstrap;

  test("parses the same JSON projection on the server and the browser", () => {
    const response = WebBootstrapSchema.parse(bootstrap);
    expect(WebBootstrapSchema.parse(JSON.parse(JSON.stringify(response)))).toEqual(bootstrap);
    const nextSession = { ...bootstrap, sessionId: "session-b", generation: "generation-b" };
    expect(WebBootstrapSchema.parse(nextSession).draftScopeId).toBe(response.draftScopeId);
  });

  test.each(Object.keys(bootstrap))("requires the %s field", (field) => {
    expect(WebBootstrapSchema.safeParse({ ...bootstrap, [field]: undefined }).success).toBe(false);
  });

  test.each(["token", "webKey", "webKeyId", "sessionToken", "rendererToken", "cookie"])(
    "rejects the extra %s field",
    (field) => {
      expect(WebBootstrapSchema.safeParse({ ...bootstrap, [field]: "example" }).success).toBe(false);
    },
  );

  test("validates the draft scope and the capability names", () => {
    expect(WebBootstrapSchema.safeParse({ ...bootstrap, draftScopeId: "tok-keya01" }).success).toBe(false);
    expect(WebBootstrapSchema.safeParse({ ...bootstrap, draftScopeId: `${bootstrap.draftScopeId}=` }).success).toBe(
      false,
    );
    expect(WebBootstrapSchema.safeParse({ ...bootstrap, capabilities: [{ name: "" }] }).success).toBe(false);
    expect(
      WebBootstrapSchema.safeParse({ ...bootstrap, capabilities: [{ name: "tasks.list", token: "example" }] }).success,
    ).toBe(false);
  });
});

describe("WEB_MODULE_ROUTES", () => {
  test("covers the 15 registered Workbench modules and their unique paths", () => {
    const modules = [
      "home",
      "notes",
      "tasks",
      "ledger",
      "mail",
      "safe",
      "homecli",
      "ssh",
      "automations",
      "versioning",
      "mcp",
      "gateway",
      "health",
      "plugins",
      "settings",
    ];
    const paths = WEB_MODULE_ROUTES.map(({ module, segment }) => [module, `/${segment}`]);
    expect(paths).toEqual(modules.map((module) => [module, module === "mcp" ? "/mcp-management" : `/${module}`]));
    expect(new Set(WEB_MODULE_ROUTES.map(({ segment }) => segment)).size).toBe(WEB_MODULE_ROUTES.length);
  });

  test("leaves protocol, control, and static-resource paths outside module fallback", () => {
    // Emoji is currently served under /api/local-emoji. Reserve stand-alone asset names too.
    const reserved = new Set([
      "api",
      "ws",
      "mcp",
      "healthz",
      "readyz",
      "preview",
      "attach",
      "stop",
      "status",
      "control",
      "host",
      "access",
      "index.html",
      "desktop.html",
      "web.html",
      "appearance-init.js",
      "renderer-assets.json",
      "assets",
      "cmaps",
      "standard_fonts",
      "wasm",
      "emoji",
      "local-emoji",
    ]);
    for (const { segment } of WEB_MODULE_ROUTES) {
      expect(segment).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(reserved.has(segment)).toBe(false);
    }
  });

  test("round-trips every module and nested Unicode targets through browser pathnames", () => {
    expect(parseWebLocation("/")).toEqual({ module: "home" });
    for (const { module, segment } of WEB_MODULE_ROUTES) {
      expect(formatWebLocation({ module })).toBe(`/${segment}`);
      expect(parseWebLocation(`/${segment}/`)).toEqual({ module });
      const location = { module, target: "东港/预算 #1?50%.md" };
      const pathname = formatWebLocation(location);
      expect(new URL(pathname, "https://huhu.invalid").pathname).toBe(pathname);
      expect(parseWebLocation(pathname)).toEqual(location);
    }
    expect(parseWebLocation("/notes/%252F.md")).toEqual({ module: "notes", target: "%2F.md" });
  });

  test("keeps unknown, malformed and protocol paths outside workbench navigation", () => {
    for (const path of [
      "/unknown",
      "/index.html",
      "/desktop.html",
      "/web.html",
      "/appearance-init.js",
      "/renderer-assets.json",
      "/api/v1/session",
      "/mcp",
      "/mail/oauth/callback",
      "/mail/oauth/callback/extra",
      "/notes/unfinished%2",
      "/tasks/id?other=1",
    ]) {
      expect(parseWebLocation(path)).toBeNull();
    }
    expect(() => formatWebLocation({ module: "mail", target: "oauth/callback" })).toThrow();
    expect(parseWebLocation("/mail/accounts")).toEqual({ module: "mail", target: "accounts" });
  });
});
