import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { getRequestListener } from "@hono/node-server";
import { isAutomationPlanEvent, type HuhuEvent } from "@huhu/contracts";
import { Hono } from "hono";
import type { EventBus } from "../context.js";
import type { Dispatcher } from "../dispatcher.js";
import type { KnowledgeAccessGate } from "../knowledge-access.js";
import { httpFailure, registerCapabilityHttp, type CapabilityHttpEnv } from "./capability-http.js";
import { registerMailAttachmentHttp, type MailAttachmentUpload } from "./mail-attachment-http.js";
import { bearerFrom } from "./ingress.js";
import type { PublicHostStatus } from "./public-host-config.js";
import { checkPublicIngress, type PublicIngressMatch } from "./public-ingress.js";
import type { PublicWebSessionHttp } from "./public-web-session-http.js";
import type { TokenTable } from "./tokens.js";
import {
  attachWorkbenchStreams,
  type AuthenticatedTerminalBridge,
  type WorkbenchStreamPrincipal,
} from "./ws-workbench.js";

type WebAuthentication = Pick<PublicWebSessionHttp, "hasSessionCookie" | "authenticate">;

// A router outlives listener restarts. Only stamp reads for its authenticated listener generation.
type Watermark = ReturnType<typeof attachWorkbenchStreams>["watermark"];
const journals = new WeakMap<WebAuthentication, Map<string, Watermark>>();

/** Mount on the public router's capabilities route, using its validated ingress. */
export function createPublicCapabilityHttpHandler({
  dispatcher,
  tokens,
  webSessions,
  uploadMailAttachment,
}: {
  dispatcher: Dispatcher;
  tokens: Pick<TokenTable, "principal">;
  webSessions: WebAuthentication;
  uploadMailAttachment?: MailAttachmentUpload;
}) {
  const app = new Hono<CapabilityHttpEnv>();
  const matches = new WeakMap<IncomingMessage, PublicIngressMatch>();
  registerCapabilityHttp(
    app,
    dispatcher,
    (c) => {
      const request = c.env.incoming;
      const ingress = matches.get(request);
      const unauthorized = () => c.json(httpFailure(401, "未授权"), 401, { "cache-control": "no-store" });
      if (!ingress) return unauthorized();
      if (request.headers.authorization !== undefined) {
        if (webSessions.hasSessionCookie(request.headers.cookie, ingress))
          return c.json(httpFailure(400, "ambiguous-credentials"), 400, { "cache-control": "no-store" });
        if (request.headersDistinct.authorization?.length !== 1) return unauthorized();
        const principal = tokens.principal(bearerFrom(request.headers.authorization));
        return principal?.caller === "http" ? principal : unauthorized();
      }
      return webSessions.authenticate(request.headers.cookie, ingress) ?? unauthorized();
    },
    (principal, request) => {
      const ingress = matches.get(request);
      return ingress && journals.get(webSessions)?.get(ingress.generation)?.(principal);
    },
  );
  if (uploadMailAttachment) registerMailAttachmentHttp(app, uploadMailAttachment);
  const listener = getRequestListener(app.fetch);
  return (req: IncomingMessage, res: ServerResponse, ingress: PublicIngressMatch): void => {
    matches.set(req, ingress);
    void listener(req, res);
  };
}

export interface PublicTerminalAccess {
  ownerOf(
    terminalId: string,
    viewer: WorkbenchStreamPrincipal,
  ): Pick<WorkbenchStreamPrincipal, "caller" | "subject"> | undefined;
  bridge: AuthenticatedTerminalBridge;
}

interface PublicWorkbenchStreamsOptions {
  events: EventBus;
  generation: string;
  hostStatus(): PublicHostStatus;
  webSessions: WebAuthentication;
  knowledgeAccess?: Pick<KnowledgeAccessGate, "allowsEvent" | "guard">;
  plansEnabled?(): boolean;
  terminal?: PublicTerminalAccess;
}

/** Attach once per public listener generation, and close with that generation. */
export function attachPublicWorkbenchStreams(
  server: Server,
  {
    events,
    generation,
    hostStatus,
    webSessions,
    knowledgeAccess,
    plansEnabled,
    terminal,
  }: PublicWorkbenchStreamsOptions,
) {
  const streams = attachWorkbenchStreams(server, {
    events,
    authorize(req, terminalRequest) {
      const ingress = checkPublicIngress(req, hostStatus(), true);
      if (!ingress.ok) return { status: ingress.status };
      if (ingress.generation !== generation) return { status: 401 };
      const bearerProtocol = String(req.headers["sec-websocket-protocol"] ?? "")
        .split(",")
        .some((value) => value.trim().startsWith("bearer."));
      if (req.headers["mcp-session-id"] !== undefined) return { status: 400 };
      if (req.headers.authorization !== undefined || bearerProtocol) {
        return { status: webSessions.hasSessionCookie(req.headers.cookie, ingress) ? 400 : 401 };
      }
      const principal = webSessions.authenticate(req.headers.cookie, ingress);
      if (!principal) return { status: 401 };
      return terminalRequest || knowledgeAccess ? principal : { status: 403 };
    },
    filterEvent(_caller, event, principal) {
      if (isAutomationPlanEvent(event.type, event.payload) && !plansEnabled?.()) return null;
      if (!knowledgeAccess?.allowsEvent(principal, event.type, event.payload)) return null;
      if (event.type === "vault.fileChanged" && knowledgeAccess.guard(principal).active) {
        const { noteIndex: _delta, ...payload } = event.payload as Record<string, unknown>;
        return { ...event, payload } as HuhuEvent;
      }
      return event;
    },
    ...(terminal && {
      terminal: terminal.bridge,
      authorizeTerminal(terminalId: string, principal: WorkbenchStreamPrincipal) {
        const owner = terminal.ownerOf(terminalId, principal);
        return owner?.caller === principal.caller && owner.subject === principal.subject;
      },
    }),
  });
  const generations = journals.get(webSessions) ?? new Map<string, Watermark>();
  journals.set(webSessions, generations);
  generations.set(generation, streams.watermark);
  return {
    ...streams,
    close() {
      if (generations.get(generation) === streams.watermark) generations.delete(generation);
      streams.close();
    },
  };
}
