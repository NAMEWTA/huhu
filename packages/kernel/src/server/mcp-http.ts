import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { getRequestListener } from "@hono/node-server";
import {
  errors,
  MCP_ENTRY_KINDS,
  mcpSessionSubject,
  type Caller,
  type McpEntryKind,
  type McpSessionIdentity,
  type McpSessionPrincipal,
} from "@huhu/contracts";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  CancelledNotificationSchema,
  isInitializeRequest,
  isJSONRPCRequest,
  type RequestId,
} from "@modelcontextprotocol/sdk/types.js";
import { createMcpServer, mcpRouteError, resolveMcpToolName } from "../mcp.js";
import { discoverCapabilities, httpFailure, unknownTool } from "./capability-http.js";
import type { EngineServerDeps } from "./http-app.js";
import { MAX_BODY_BYTES } from "./ingress.js";
import type { RecoveryRecord } from "./mcp-recovery.js";
import type { McpRecovery, McpSessionResources } from "./mcp-registries.js";
import type { TaskMcpCredential as Credential } from "./task-mcp.js";

export type McpSessionDeps = Pick<
  EngineServerDeps,
  "dispatcher" | "registry" | "events" | "mcpHttp" | "mcpSignal" | "externalMcpTools"
>;

type Session = McpSessionPrincipal & {
  credential: Credential;
  transport: WebStandardStreamableHTTPServerTransport;
  requests: Map<RequestId, AbortController>;
  expires(): boolean;
  touch(): void;
  close(): void;
};
type SessionAdmission = {
  credential: Credential;
  identity: McpSessionIdentity;
  service: AbortSignal | undefined;
  recovery: McpRecovery | undefined;
  recovered: boolean;
  release(): void;
};

const idleMs = 30 * 60_000;
const maxAgeMs = 8 * 60 * 60_000;
const requestSignal = new AsyncLocalStorage<AbortSignal | undefined>();
const hash = (handle: string) => createHash("sha256").update(handle).digest("hex");
const closed = () => ({ ok: false as const, error: errors.permissionDenied("MCP 会话已关闭").toJSON() });
const recoveryMeta = "huhu.dev/session-recovery";
const recoverySecret = /^[A-Za-z0-9_-]{43}$/;

function withSessionLifetime(response: Promise<Response>, signal: AbortSignal): Promise<Response> {
  return new Promise((resolve, reject) => {
    const abort = () => resolve(Response.json(closed(), { status: 401 }));
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    void response.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

/** One registry belongs to one listener and is discarded with its Vault and service generation. */
export class McpSessions {
  private readonly generation = randomUUID();
  private readonly byHandle = new Map<string, Session>();
  private readonly bySubject = new Map<string, Session>();
  private readonly shutdown = new AbortController();

  constructor(
    private readonly deps: McpSessionDeps,
    private readonly resources: McpSessionResources,
  ) {}

  enabled(): boolean {
    return !this.shutdown.signal.aborted && this.deps.mcpHttp?.enabled() === true;
  }

  private current(session: Session): boolean {
    if (session.expires() || !this.enabled() || (session.credential.task && !session.credential.task.active()))
      session.close();
    return !session.signal.aborted;
  }

  hasPrincipal(caller: Caller, subject: string): boolean {
    const session = this.bySubject.get(subject);
    return !!session && session.identity.caller === caller && this.current(session);
  }

  private find(handle: string, credential: Credential): Session | undefined {
    if (!/^[A-Za-z0-9_-]{43}$/.test(handle)) return undefined;
    const session = this.byHandle.get(hash(handle));
    if (!session || session.credential.signal !== credential.signal || !this.current(session)) return undefined;
    session.touch();
    return session;
  }

  close(): void {
    this.shutdown.abort();
  }

  private resolveTool(name: string): string | undefined {
    return resolveMcpToolName(this.deps.registry.knownNames(), name);
  }

  private create({ credential, identity, service, recovery, recovered, release }: SessionAdmission): Session {
    const { task } = credential;
    const { caller } = identity;
    const subject = mcpSessionSubject(identity);
    const lifetime = new AbortController();
    const signal = AbortSignal.any([
      lifetime.signal,
      credential.signal,
      this.shutdown.signal,
      ...(service ? [service] : []),
    ]);
    const deadline = Date.now() + maxAgeMs;
    let expires = deadline;
    let timer: NodeJS.Timeout | undefined;
    let digest: string | undefined;
    const transport = new WebStandardStreamableHTTPServerTransport({
      enableJsonResponse: true,
      sessionIdGenerator: () => randomBytes(32).toString("base64url"),
      onsessioninitialized: (handle) => {
        digest = hash(handle);
        this.byHandle.set(digest, session);
        session.touch();
      },
      onsessionclosed: () => {
        recovery?.store.revoke(recovery.binding, identity.clientSessionId);
      },
    });
    const session: Session = {
      identity,
      ...(recovered && { recovered: true as const }),
      credential,
      signal,
      transport,
      requests: new Map(),
      expires: () => Date.now() >= expires,
      touch: () => {
        clearTimeout(timer);
        expires = Math.min(Date.now() + idleMs, deadline);
        timer = setTimeout(session.close, expires - Date.now());
        timer.unref();
      },
      close: () => lifetime.abort(),
    };
    this.bySubject.set(subject, session);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        if (digest) this.byHandle.delete(digest);
        this.bySubject.delete(subject);
        release();
        void transport.close();
      },
      { once: true },
    );
    const { dispatcher } = this.deps;
    const externalPrincipal = (): McpSessionPrincipal => {
      const request = requestSignal.getStore();
      return {
        identity,
        signal: request ? AbortSignal.any([signal, request]) : signal,
        ...(session.recovered && { recovered: true as const }),
        ...(task && { taskTools: task.tools, taskActive: () => this.current(session) }),
      };
    };
    const allowsBuiltin = (capability: string) =>
      !task || task.tools.some((tool) => tool.sourceId === "builtin" && tool.upstreamIdentity === capability);
    const call = async (capability: string, input: unknown, intentKey?: string) => {
      if (!this.current(session) || (task && (!task.submitted() || !allowsBuiltin(capability)))) return closed();
      // Independent transport attempts share a persistent intent only when the tool caller supplies one.
      const result = await dispatcher.call(
        caller,
        {
          capability,
          input,
          requestId: randomUUID(),
          idempotencyKey: randomUUID(),
          ...(intentKey !== undefined && { intentKey }),
        },
        requestSignal.getStore(),
        externalPrincipal(),
      );
      return this.current(session) ? result : closed();
    };
    const mcp = createMcpServer(
      {
        list: () =>
          this.current(session)
            ? discoverCapabilities(dispatcher, caller).filter(({ name }) => allowsBuiltin(name))
            : [],
        ...(task && { toolsOnly: true }),
        callTool: async (name, input, intentKey) => {
          const capability = this.resolveTool(name);
          return !this.current(session)
            ? closed()
            : capability
              ? call(capability, input, intentKey)
              : unknownTool(name);
        },
        call,
        ...(!task && {
          operation: (lookup) => (this.current(session) ? dispatcher.readOperation(caller, session, lookup) : closed()),
        }),
        ...(this.deps.externalMcpTools && {
          external: {
            list: async (kind: McpEntryKind) => {
              if (!this.current(session)) return [];
              const result = (await this.deps.externalMcpTools?.()?.list(externalPrincipal(), kind)) ?? [];
              return this.current(session) ? result : [];
            },
            call: async (name, input) => {
              if (!this.current(session) || (task && !task.submitted())) return undefined;
              const upstream = this.deps.externalMcpTools?.();
              if (this.resolveTool(name)) {
                if (upstream?.ownsName(name)) throw mcpRouteError("ambiguous-entry");
                return undefined;
              }
              return upstream?.call(externalPrincipal(), name, input);
            },
            read: async (uri: string) =>
              this.current(session) ? this.deps.externalMcpTools?.()?.read(externalPrincipal(), uri) : undefined,
            get: async (name: string, args: Record<string, string>) =>
              this.current(session) ? this.deps.externalMcpTools?.()?.get(externalPrincipal(), name, args) : undefined,
            ownsName: (name: string) => this.deps.externalMcpTools?.()?.ownsName(name) ?? false,
          },
        }),
      },
      "0.0.1",
    );
    // In JSON response mode the SDK waits for a reply for each request ID.
    // Abort dispatch while allowing that reply to settle the HTTP response.
    mcp.setNotificationHandler(CancelledNotificationSchema, ({ params }) => {
      if (params.requestId !== undefined) session.requests.get(params.requestId)?.abort();
    });
    mcp.onclose = session.close;
    if (this.deps.externalMcpTools && !task) {
      let initialized = false;
      mcp.oninitialized = () => {
        if (initialized || !this.current(session)) return;
        initialized = true;
        const notify = (kinds: readonly McpEntryKind[]) => {
          if (!this.current(session)) return;
          if (kinds.includes("tool")) void mcp.sendToolListChanged().catch(() => undefined);
          if (kinds.includes("resource") || kinds.includes("resource-template"))
            void mcp.sendResourceListChanged().catch(() => undefined);
          if (kinds.includes("prompt")) void mcp.sendPromptListChanged().catch(() => undefined);
        };
        const detachTools = this.deps.externalMcpTools?.()?.subscribe(notify);
        const detachEvents = this.deps.events.subscribe((event) => {
          if (
            event.type === "plugin.stateChanged" ||
            (event.type === "entity.changed" &&
              "kind" in event.payload &&
              (event.payload.kind === "tool-access" || event.payload.kind === "plugins"))
          )
            notify(MCP_ENTRY_KINDS);
        });
        signal.addEventListener(
          "abort",
          () => {
            detachTools?.();
            detachEvents();
          },
          { once: true },
        );
      };
    }
    void mcp.connect(transport).catch(session.close);
    const onMessage = transport.onmessage;
    transport.onmessage = (message, extra) => {
      const signal = isJSONRPCRequest(message) ? session.requests.get(message.id)?.signal : undefined;
      requestSignal.run(signal, () => onMessage?.(message, extra));
    };
    return session;
  }

  async handle(credential: Credential, req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader("cache-control", "no-store");
    const send = (status: number, message: string, code = -32000) => {
      if (status === 429) res.setHeader("retry-after", "1");
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", error: { code, message }, id: null }));
    };
    if (req.method !== "POST" && req.method !== "GET" && req.method !== "DELETE") return send(405, "方法不受支持");
    const raw = req.headers["mcp-session-id"];
    if (Array.isArray(raw)) return send(400, "Mcp-Session-Id 无效");
    let session = raw === undefined ? undefined : this.find(raw, credential);
    if (raw !== undefined && !session) return send(404, "MCP 会话不存在", -32001);
    const release = this.resources.reserveRequest(credential.credentialId, session?.signal);
    if (!release) return send(429, "并发调用过多");
    const requests = new Map<RequestId, AbortController>();
    res.once("close", () => {
      for (const request of requests.values()) request.abort();
      release();
    });
    const service = this.deps.mcpSignal?.();
    let body: unknown;
    if (req.method === "POST") {
      if (Number(req.headers["content-length"]) > MAX_BODY_BYTES) return send(413, "请求体过大");
      const chunks: Buffer[] = [];
      let total = 0;
      for await (const chunk of req as AsyncIterable<Buffer>) {
        total += chunk.length;
        if (total > MAX_BODY_BYTES) return send(413, "请求体过大");
        chunks.push(chunk);
      }
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        return send(400, "请求不是合法 JSON", -32700);
      }
    }
    if (credential.caller !== "http" || credential.signal.aborted || service?.aborted || !this.enabled())
      return send(401, "MCP 会话已关闭");
    const initializing = !session;
    let recovery: McpRecovery | undefined;
    let previous: RecoveryRecord | undefined;
    if (initializing) {
      if (!isJSONRPCRequest(body) || !isInitializeRequest(body)) return send(400, "请先初始化 MCP 会话");
      recovery = this.resources.recoveryFor(credential);
      const { [recoveryMeta]: proof, ...rest } = body.params._meta ?? {};
      if (proof !== undefined) {
        if (!recovery || typeof proof !== "string" || !recoverySecret.test(proof)) return send(403, "MCP 会话无法恢复");
        previous = recovery.store.lookup(recovery.binding, proof);
        if (!previous) return send(403, "MCP 会话无法恢复");
        body = { ...body, params: { ...body.params, _meta: rest } };
      }
      const identity: McpSessionIdentity = {
        caller: credential.caller,
        entry: "mcp-http",
        credentialId: credential.credentialId,
        clientSessionId: previous?.clientSessionId ?? randomUUID(),
        vaultInstance: this.resources.vaultInstance ?? this.generation,
        serviceGeneration: this.generation,
      };
      const subject = mcpSessionSubject(identity);
      const slot = this.resources.claimSession(credential.credentialId, subject);
      if (!slot.ok) {
        return slot.reason === "quota" ? send(429, "MCP 会话数量已达上限") : send(403, "MCP 会话无法恢复");
      }
      try {
        session = this.create({
          credential,
          identity,
          service,
          recovery,
          recovered: previous !== undefined,
          release: slot.release,
        });
      } catch (error) {
        this.bySubject.get(subject)?.close();
        slot.release();
        throw error;
      }
    }
    if (!session || !this.current(session)) return send(404, "MCP 会话不存在", -32001);
    const admitted = session;
    for (const message of Array.isArray(body) ? body : [body]) {
      if (!isJSONRPCRequest(message)) continue;
      if (requests.has(message.id) || admitted.requests.has(message.id)) return send(400, "MCP 请求 ID 重复");
      requests.set(message.id, new AbortController());
    }
    for (const [id, controller] of requests) admitted.requests.set(id, controller);
    const listener = getRequestListener(
      async (webRequest) => {
        const response = admitted.transport.handleRequest(webRequest, { parsedBody: body });
        // DELETE closes the SDK transport itself and returns the termination response.
        const result = await (req.method === "DELETE" ? response : withSessionLifetime(response, admitted.signal));
        result.headers.set("cache-control", req.method === "GET" ? "no-store, no-transform" : "no-store");
        if (initializing && recovery && result.ok) {
          const reply = (await result.json()) as { result?: { _meta?: Record<string, unknown> } };
          if (!this.current(admitted))
            return Response.json(closed(), { status: 401, headers: { "cache-control": "no-store" } });
          if (reply.result) {
            try {
              const proof = recovery.store.issue(recovery.binding, admitted.identity.clientSessionId, previous);
              reply.result._meta = { ...reply.result._meta, [recoveryMeta]: proof };
            } catch {
              admitted.close();
              return Response.json(httpFailure(503, "MCP 会话恢复状态无法保存"), {
                status: 503,
                headers: { "cache-control": "no-store" },
              });
            }
          }
          result.headers.delete("content-length");
          return Response.json(reply, { status: result.status, headers: result.headers });
        }
        return result;
      },
      { overrideGlobalObjects: false },
    );
    try {
      await listener(req, res);
    } finally {
      for (const id of requests.keys()) admitted.requests.delete(id);
      if (initializing && (!admitted.transport.sessionId || res.statusCode !== 200)) admitted.close();
    }
  }
}
