import type { RequestListener } from "node:http";
import { errors, type GatewayMcpStatus } from "@huhu/contracts";
import {
  attachPublicWorkbenchStreams,
  createPublicCapabilityHttpHandler,
  createPublicHostHttpHandler,
  createPublicMcpHttpHandler,
  createPublicWebSessionHttp,
  createTransferHttpHandler,
  McpRegistries,
  McpSessionResources,
  McpSessions,
  PublicHostConfigService,
  PublicHtmlPreviews,
  registerPublicHostCapabilities,
  TransferHandles,
  WebSessions,
  type GatewayTokens,
  type KnowledgeAccessGate,
  type McpSessionDeps,
  type PublicHostHttpOptions,
  type PublicHostStatus,
  type PublicTerminalAccess,
  type TokenTable,
  type WebSessionGeneration,
  type WebSessionPrincipal,
} from "@huhu/kernel";
import {
  MAIL_WEB_ATTACHMENTS_SERVICE,
  MAIL_WEB_OAUTH_SERVICE,
  type MailWebAttachmentUpload,
  type MailWebOAuthCallback,
} from "@huhu/plugin-mail/engine";
import { SSH_PUBLIC_TERMINAL_ACCESS } from "@huhu/plugin-ssh/engine";
import type { EngineMode, Vault } from "@huhu/vault";

interface Options extends McpSessionDeps {
  vault: Vault;
  vaultInstance: string;
  assetRoot?: string;
  hostVersion: string;
  webVersion: string;
  engineMode: EngineMode;
  localMcpStatus(): GatewayMcpStatus;
  tokens: TokenTable;
  keys: GatewayTokens;
  registries: McpRegistries;
  resources: McpSessionResources;
  knowledgeAccess: KnowledgeAccessGate;
  enginePhase: PublicHostHttpOptions["enginePhase"];
  pluginEnabled(id: string): boolean;
  getService<T>(name: string): T | undefined;
}

/** One public generation at a time, sharing the private Engine's Vault, dispatcher and MCP resource limits. */
export function createEnginePublicHost(options: Options) {
  const { vault, vaultInstance, dispatcher, tokens, keys, knowledgeAccess } = options;
  const sessions = new WebSessions({
    vaultId: vault.id,
    vaultInstance,
    policy: {
      ttlMs: 24 * 60 * 60_000,
      maxSessionsPerKey: 16,
      maxSessions: 256,
      failuresPerAddress: { attempts: 10, windowMs: 5 * 60_000 },
      failuresGlobal: { attempts: 120, windowMs: 60_000 },
    },
    authenticateKey: (key) => keys.authenticateKey(key),
    sessionsChanged: (id) => options.events.publish("entity.changed", { kind: "gateway", id, op: "updated" }),
  });
  let active: { generation: WebSessionGeneration; mcp: RequestListener } | undefined;
  const principal = (caller: string, subject: string) => active?.generation.principal(caller, subject) ?? null;
  const generation = (id: string) => (id === active?.generation.generation ? active : undefined);
  const webSessions = createPublicWebSessionHttp({
    vaultInstance,
    dispatcher,
    generation: (id) => generation(id)?.generation,
    hostVersion: options.hostVersion,
    webVersion: options.webVersion,
  });
  const handles = new TransferHandles(vaultInstance);
  const previews = new PublicHtmlPreviews({
    root: vault.root,
    session: principal,
    allowPath: (actor, path) => options.pluginEnabled("notes") && knowledgeAccess.guard(actor).allowPath(path),
  });
  const capabilities = createPublicCapabilityHttpHandler({
    dispatcher,
    tokens,
    webSessions,
    uploadMailAttachment: async (...args) => {
      const upload =
        options.pluginEnabled("mail") && options.getService<MailWebAttachmentUpload>(MAIL_WEB_ATTACHMENTS_SERVICE);
      if (!upload || vault.readOnly) throw errors.permissionDenied("上传邮件附件");
      return upload(...args);
    },
  });
  function terminal(id: string) {
    const ssh = id.startsWith("ssh-");
    if (!options.pluginEnabled(ssh ? "ssh" : "homecli")) return undefined;
    return options.getService<PublicTerminalAccess>(ssh ? SSH_PUBLIC_TERMINAL_ACCESS : "publicTerminalAccess:homecli");
  }
  const hostStatus = (): PublicHostStatus => host.status();
  const handler = createPublicHostHttpHandler({
    ...(options.assetRoot && { assetRoot: options.assetRoot }),
    hostStatus,
    assetManifest: () => host.rendererManifest(),
    enginePhase: options.enginePhase,
    mcpHandler: (id) => generation(id)?.mcp,
    webSessions,
    handlers: {
      capabilities,
      mailAttachment: capabilities,
      transfer: createTransferHttpHandler({ handles, webSessions, stagingRoot: vault.runtimeDir }),
      preview: previews.handle,
      mailOAuth(req, res, ingress) {
        res.setHeader("cache-control", "no-store");
        res.setHeader("referrer-policy", "no-referrer");
        res.setHeader("x-content-type-options", "nosniff");
        if (ingress.via !== "proxy" || !ingress.origin.startsWith("https:")) {
          res.writeHead(403).end("邮箱授权需要已配置的 HTTPS 地址");
          return;
        }
        const callback =
          options.pluginEnabled("mail") && options.getService<MailWebOAuthCallback>(MAIL_WEB_OAUTH_SERVICE);
        if (!callback) {
          res.writeHead(404).end("邮箱授权不可用");
          return;
        }
        callback(req, res, ingress.origin);
      },
    },
  });
  const host = new PublicHostConfigService(vault, {
    ...(options.assetRoot && { assetRoot: options.assetRoot }),
    handler,
    onStatusChanged: () => options.events.publish("entity.changed", { kind: "gateway", id: "host", op: "updated" }),
    onBound(server, id) {
      const streams = attachPublicWorkbenchStreams(server, {
        events: options.events,
        generation: id,
        hostStatus,
        webSessions,
        knowledgeAccess,
        plansEnabled: () => options.pluginEnabled("automations"),
        terminal: {
          ownerOf: (id, viewer) => terminal(id)?.ownerOf(id, viewer),
          bridge: (id, socket, settings, viewer) => terminal(id)?.bridge(id, socket, settings, viewer) ?? false,
        },
      });
      const registry = new McpSessions(options, options.resources);
      const current = sessions.openGeneration(id);
      const binding = { generation: current, mcp: createPublicMcpHttpHandler(registry, tokens) };
      active = binding;
      options.registries.add(registry);
      return () => {
        if (active === binding) active = undefined;
        options.registries.remove(registry);
        current.close();
        registry.close();
        streams.close();
      };
    },
  });
  const accessKeys: Pick<GatewayTokens, "list" | "create" | "revoke"> = {
    list: () => keys.list(),
    create(input) {
      vault.assertWritable();
      const result = keys.create(input);
      options.events.publish("entity.changed", { kind: "gateway", id: result.id, op: "created" });
      return result;
    },
    revoke(id) {
      vault.assertWritable();
      const revoked = keys.revoke(id);
      if (revoked) options.events.publish("entity.changed", { kind: "gateway", id, op: "deleted" });
      return revoked;
    },
  };
  registerPublicHostCapabilities(options.registry, host, accessKeys, {
    engineMode: options.engineMode,
    mcp: () => ({ ...options.localMcpStatus(), enabled: options.mcpHttp?.enabled() === true }),
    sessionCurrent: (caller, subject) => principal(caller, subject) !== null,
    countSessions: (id) => sessions.countForKey(id),
  });
  return {
    host,
    keys: accessKeys,
    principal,
    callbackOrigin(session: WebSessionPrincipal): string | undefined {
      const current = principal(session.caller, session.subject);
      const status = host.status();
      return current &&
        status.state === "running" &&
        current.origin.startsWith("https:") &&
        current.origin === status.publicOrigin
        ? current.origin
        : undefined;
    },
    handles,
    previews,
    async close() {
      await host.close();
      sessions.close();
      previews.close();
    },
  };
}
