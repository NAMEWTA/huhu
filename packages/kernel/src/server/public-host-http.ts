import { httpFailure } from "./capability-http.js";
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import type { RendererManifest } from "@huhu/contracts/renderer-assets";
import { MCP_HTTP_PATH } from "@huhu/contracts";
import { createMcpHttpHandler, type McpSessions } from "./http-app.js";
import { bearerFrom } from "./ingress.js";
import type { PublicHostStatus } from "./public-host-config.js";
import { checkPublicIngress, type PublicIngressMatch } from "./public-ingress.js";
import type { PublicWebSessionHttp } from "./public-web-session-http.js";
import type { TokenTable } from "./tokens.js";
import { isWebEmojiAssetPath, webAssets } from "./web-assets.js";

type EnginePhase = "starting" | "ready" | "closing";
type RouteKind = "session" | "capabilities" | "mailAttachment" | "transfer" | "mailOAuth" | "preview";
type PublicRouteHandler = (req: IncomingMessage, res: ServerResponse, ingress: PublicIngressMatch) => void;

export interface PublicHostHttpOptions {
  assetRoot?: string;
  assetManifest?(): RendererManifest | undefined;
  hostStatus(): PublicHostStatus;
  enginePhase(): EnginePhase;
  /** Select the handler that belongs to the active public listener. */
  mcpHandler?(generation: string): RequestListener | undefined;
  webSessions: PublicWebSessionHttp;
  handlers?: Partial<Record<Exclude<RouteKind, "session">, PublicRouteHandler>>;
}

type Route = { kind: RouteKind; methods: readonly string[]; json: boolean };
const session: Route = { kind: "session", methods: ["POST", "DELETE"], json: true };
const bootstrap: Route = { kind: "session", methods: ["GET"], json: true };
const capabilityCall: Route = { kind: "capabilities", methods: ["POST"], json: true };
const capabilityRead: Route = { kind: "capabilities", methods: ["GET"], json: true };
const attachment: Route = { kind: "mailAttachment", methods: ["POST"], json: true };
const transfer: Route = { kind: "transfer", methods: ["GET", "PUT"], json: true };
const mailOAuth: Route = { kind: "mailOAuth", methods: ["GET"], json: false };
const preview: Route = { kind: "preview", methods: ["GET", "HEAD"], json: false };
const exactRoutes = new Map<string, Route>([
  ["/api/v1/session", session],
  ["/api/v1/bootstrap", bootstrap],
  ["/api/v1/call", capabilityCall],
  ["/api/v1/capabilities", capabilityRead],
  ["/api/v1/operations", capabilityRead],
  ["/mail/oauth/callback", mailOAuth],
]);

function publicRoute(pathname: string): Route | undefined {
  const exact = exactRoutes.get(pathname);
  if (exact) return exact;
  if (/^\/api\/v1\/mail\/attachments\/[^/]+$/.test(pathname)) return attachment;
  if (/^\/api\/v1\/transfers\/[^/]+$/.test(pathname)) return transfer;
  if (/^\/preview\/[^/]+\/.+$/.test(pathname)) return preview;
  return undefined;
}

function send(res: ServerResponse, status: number, message: string, json = false): void {
  res.writeHead(status, {
    "cache-control": "no-store",
    "content-type": json ? "application/json" : "text/plain; charset=utf-8",
  });
  res.end(json ? JSON.stringify(httpFailure(status, message)) : message);
}

/** Build with each public generation's MCP registry and the Engine's Tool token table. */
export function createPublicMcpHttpHandler(
  sessions: McpSessions,
  tokens: Pick<TokenTable, "principal">,
): RequestListener {
  return createMcpHttpHandler({
    sessions,
    admit(req) {
      const credential = tokens.principal(bearerFrom(req.headers.authorization));
      return credential?.caller === "http" ? { ok: true, credential } : { ok: false, status: 401, reason: "未授权" };
    },
  });
}

/** The public Node listener routes protocols before serving files or the workbench shell. */
export function createPublicHostHttpHandler(options: PublicHostHttpOptions): RequestListener {
  const assets = options.assetRoot && webAssets(options.assetRoot, options.assetManifest);
  return (req, res) => {
    const pathname = req.url?.split("?", 1)[0];
    if (!pathname?.startsWith("/") || pathname.startsWith("//")) return send(res, 404, "路径不存在");

    const host = options.hostStatus();
    const probe = pathname === "/healthz" || pathname === "/readyz";
    const read = req.method === "GET" || req.method === "HEAD";
    const isMcp = pathname === MCP_HTTP_PATH;
    const isApi = pathname === "/api" || pathname.startsWith("/api/");
    const emoji = isApi && isWebEmojiAssetPath(pathname);
    const route = publicRoute(pathname);
    const bearer = route?.kind === "capabilities" ? bearerFrom(req.headers.authorization) : undefined;
    const allowedMethod = route?.methods.includes(req.method ?? "") === true;
    const opaquePreview =
      route?.kind === "preview" &&
      options.handlers?.preview !== undefined &&
      allowedMethod &&
      /^\/preview\/[a-f0-9]{32}\//.test(pathname);
    const ingress = checkPublicIngress(req, host, allowedMethod && !read && !bearer, opaquePreview);
    // The two plain-text probes can still report lifecycle while the Engine has no active binding.
    if (!ingress.ok && !(probe && host.state !== "running"))
      return send(res, ingress.status, ingress.reason, isMcp || (isApi && !emoji));

    if (isMcp && ingress.ok) {
      const handler = options.mcpHandler?.(ingress.generation);
      if (!handler) return send(res, 404, "MCP 服务未启用", true);
      return handler(req, res);
    }
    if (probe) {
      if (!read) {
        res.setHeader("allow", "GET, HEAD");
        return send(res, 405, "方法不受支持");
      }
      if (pathname === "/healthz") return send(res, 200, "ok");
      const phase = options.enginePhase();
      if (phase === "closing" || host.state === "closing") return send(res, 503, "closing");
      if (phase === "ready" && host.state === "running") return send(res, 200, "ready");
      return send(res, 503, "starting");
    }

    if (route && ingress.ok) {
      if (!allowedMethod) {
        res.setHeader("allow", route.methods.join(", "));
        return send(res, 405, "方法不受支持", route.json);
      }
      if (route.kind === "session") return options.webSessions.handle(req, res, ingress);
      if (route.kind === "capabilities" && bearer && options.webSessions.hasSessionCookie(req.headers.cookie, ingress))
        return send(res, 400, "ambiguous-credentials", true);
      const handler = options.handlers?.[route.kind];
      if (!handler) return send(res, 404, "路径不存在", route.json);
      return handler(req, res, ingress);
    }
    if (isApi && !emoji) return send(res, 404, "路径不存在", true);
    if (pathname.startsWith(`${MCP_HTTP_PATH}/`)) return send(res, 404, "路径不存在", true);
    if (pathname.startsWith("/mail/oauth/callback/")) return send(res, 404, "路径不存在");
    if (assets) return assets(req, res);
    return send(res, 503, "Web 工作台构建资源不可用");
  };
}
