import { httpFailure } from "./capability-http.js";
import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { WebBootstrapSchema } from "@huhu/contracts";
import { parse as parseCookie, serialize as serializeCookie } from "hono/utils/cookie";
import type { Dispatcher } from "../dispatcher.js";
import { bearerFrom } from "./ingress.js";
import type { PublicIngressMatch } from "./public-ingress.js";
import type { WebSessionGeneration, WebSessionPrincipal } from "./web-sessions.js";

export interface PublicWebSessionHttpOptions {
  vaultInstance: string;
  generation(id: string): WebSessionGeneration | undefined;
  dispatcher: Pick<Dispatcher, "discover">;
  hostVersion: string;
  webVersion: string;
}

export interface PublicWebSessionHttp {
  hasSessionCookie(cookie: string | undefined, ingress: PublicIngressMatch): boolean;
  authenticate(cookie: string | undefined, ingress: PublicIngressMatch): WebSessionPrincipal | null;
  handle(req: IncomingMessage, res: ServerResponse, ingress: PublicIngressMatch): void;
}

const maxCookieAgeSeconds = 400 * 24 * 60 * 60;

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

/** The public router supplies a validated origin and the active listener generation. */
export function createPublicWebSessionHttp(options: PublicWebSessionHttpOptions): PublicWebSessionHttp {
  const { vaultInstance, dispatcher, hostVersion, webVersion } = options;
  const hostTag = createHash("sha256").update(vaultInstance).digest("hex").slice(0, 12);
  const secure = (origin: string) => origin.startsWith("https:");
  const cookieName = (origin: string) => `${secure(origin) ? "__Host-" : ""}huhu-s-${hostTag}`;
  const cookieOptions = (origin: string) => ({
    httpOnly: true,
    sameSite: "Strict" as const,
    path: "/",
    secure: secure(origin),
  });
  const tokenFrom = (header: string | undefined, origin: string) => {
    const name = cookieName(origin);
    return parseCookie(header ?? "", name)[name];
  };
  const currentGeneration = (ingress: PublicIngressMatch) => {
    const current = options.generation(ingress.generation);
    return current?.generation === ingress.generation ? current : undefined;
  };
  const authenticate = (header: string | undefined, ingress: PublicIngressMatch) => {
    const principal = currentGeneration(ingress)?.authenticate(tokenFrom(header, ingress.origin));
    return principal?.vaultInstance === vaultInstance && principal.origin === ingress.origin ? principal : null;
  };

  return {
    hasSessionCookie(header, ingress) {
      const name = cookieName(ingress.origin);
      // Business requests reject the ambiguity even when the named cookie is stale or malformed.
      return (
        header?.split(";").some((part) => {
          const equals = part.indexOf("=");
          return equals >= 0 && part.slice(0, equals).trim() === name;
        }) ?? false
      );
    },
    authenticate,
    handle(req, res, ingress) {
      res.setHeader("cache-control", "no-store");
      res.setHeader("referrer-policy", "no-referrer");
      const generation = currentGeneration(ingress);
      if (!generation) return json(res, 503, httpFailure(503, "公开会话服务不可用"));
      const { origin } = ingress;
      if (req.method === "POST") {
        const login = generation.login({
          origin,
          webKey: bearerFrom(req.headers.authorization),
          previousToken: tokenFrom(req.headers.cookie, origin),
          remoteAddress: req.socket.remoteAddress,
        });
        if (!login.ok) {
          const wait = login.reason === "rate-limited" ? login.retryAfter : 1;
          if (login.status === 429) res.setHeader("retry-after", wait);
          const message = {
            "invalid-key": "Web Key 不可用",
            "rate-limited": "登录尝试过多",
            "session-capacity": "Web 会话数量已达上限",
            "generation-closed": "公开会话服务不可用",
          }[login.reason];
          return json(res, login.status, httpFailure(login.status, message, undefined, wait * 1000));
        }
        if (login.principal.vaultInstance !== vaultInstance) {
          generation.logout(login.token);
          return json(res, 503, httpFailure(503, "公开会话服务不可用"));
        }
        const maxAge = Math.min(
          maxCookieAgeSeconds,
          Math.max(0, Math.ceil((login.principal.expiresAt - Date.now()) / 1_000)),
        );
        res.setHeader(
          "set-cookie",
          serializeCookie(cookieName(origin), login.token, { ...cookieOptions(origin), maxAge }),
        );
        return res.writeHead(204).end();
      }

      if (req.method === "DELETE") {
        res.setHeader(
          "set-cookie",
          serializeCookie(cookieName(origin), "", { ...cookieOptions(origin), maxAge: 0, expires: new Date(0) }),
        );
        if (!authenticate(req.headers.cookie, ingress) || !generation.logout(tokenFrom(req.headers.cookie, origin)))
          return json(res, 401, httpFailure(401, "会话不可用"));
        return res.writeHead(204).end();
      }

      const principal = authenticate(req.headers.cookie, ingress);
      if (!principal) return json(res, 401, httpFailure(401, "会话不可用"));
      try {
        const bootstrap = WebBootstrapSchema.parse({
          vaultId: principal.vaultId,
          vaultInstance,
          sessionId: principal.sessionId,
          generation: principal.generation,
          hostVersion,
          webVersion,
          capabilities: dispatcher.discover(principal.caller).map(({ name }) => ({ name })),
          draftScopeId: createHash("sha256")
            .update(JSON.stringify(["huhu-draft", vaultInstance, principal.subject]))
            .digest("base64url"),
        });
        return json(res, 200, bootstrap);
      } catch {
        return json(res, 500, httpFailure(500, "工作台引导数据不可用"));
      }
    },
  };
}
