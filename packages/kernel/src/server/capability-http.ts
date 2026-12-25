import type { IncomingMessage } from "node:http";
import {
  CapabilityOperationLookupSchema,
  CapabilityRequestSchema,
  HuhuError,
  errors,
  isWorkbenchCaller,
  toJsonSchema,
  type Caller,
} from "@huhu/contracts";
import { type Context, type Hono } from "hono";
import { createMiddleware } from "hono/factory";
import type { WorkbenchStreamPrincipal } from "./ws-workbench.js";
import type { Dispatcher } from "../dispatcher.js";
import { MAX_BODY_BYTES, MAX_CONCURRENT_PER_TOKEN } from "./ingress.js";

interface Principal {
  caller: Caller;
  subject?: string;
  credentialId?: string;
  signal?: AbortSignal;
}

export interface CapabilityHttpEnv {
  Bindings: { incoming: IncomingMessage };
  Variables: { principal: Principal };
}

export type AuthorizeCapabilityHttp = (context: Context<CapabilityHttpEnv>) => Principal | Response;

export function discoverCapabilities(dispatcher: Dispatcher, caller: Caller) {
  return dispatcher.discover(caller).map((def) => ({
    name: def.name,
    plugin: def.plugin,
    scope: def.scope,
    ...dispatcher.capabilityDescription(def.name),
    input: toJsonSchema(def.input),
    output: toJsonSchema(def.output, "output"),
    ...(dispatcher.supportsDurableIntent(def) && {
      durableIntent: true as const,
      ...(def.externalIntentRequired && { intentRequired: true as const }),
    }),
  }));
}

export const unknownTool = (name: string) => ({ ok: false as const, error: errors.capabilityNotFound(name).toJSON() });
export function httpFailure(status: number, message: string, issues?: unknown, retryAfterMs = 1000) {
  const code =
    status === 401 || status === 403
      ? "PERMISSION_DENIED"
      : status === 404
        ? "NOT_FOUND"
        : status === 409
          ? "VERSION_CONFLICT"
          : status === 429 || status >= 500
            ? "INTERNAL"
            : "INVALID_INPUT";
  const details = {
    httpStatus: status,
    outcome: status >= 500 ? "unknown" : "rejected",
    ...(status === 429 && { reason: "rate-limited", retryAfterMs }),
    ...(issues !== undefined && { issues }),
  };
  return {
    ok: false as const,
    error: new HuhuError(code, message, { retryable: status === 429 || status >= 500, details }).toJSON(),
  };
}
export function uploadFailure(status: number, message: string, handle: string, outcome: "unknown" | "rejected") {
  const failure = httpFailure(status, message);
  return {
    ok: false as const,
    error: { ...failure.error, retryable: false, details: { ...failure.error.details, outcome, handle } },
  };
}
const revokedSession = httpFailure(401, "当前会话已撤销");

/** 两个监听器共用请求契约和 Dispatcher，认证由各自的宿主提供。 */
export function registerCapabilityHttp(
  app: Hono<CapabilityHttpEnv>,
  dispatcher: Dispatcher,
  authorize: AuthorizeCapabilityHttp,
  watermark?: (
    principal: WorkbenchStreamPrincipal,
    request: IncomingMessage,
  ) => { epoch: string; seq: number } | undefined,
): void {
  const inflight = new Map<string, number>();
  app.onError((_error, c) => c.json(httpFailure(500, "引擎请求处理失败"), 500));
  app.notFound((c) => c.json(httpFailure(404, "接口不存在"), 404));
  const authenticate = createMiddleware<CapabilityHttpEnv>(async (c, next) => {
    c.header("cache-control", "no-store");
    const admitted = authorize(c);
    if (admitted instanceof Response) return admitted;
    if (c.req.header("mcp-session-id") !== undefined) return c.json(httpFailure(400, "MCP 会话只能用于 /mcp"), 400);
    c.set("principal", admitted);
    const { caller, subject = caller, signal } = admitted;
    if (signal && isWorkbenchCaller(caller)) {
      const cursor = watermark?.({ caller, subject, signal }, c.env.incoming);
      if (cursor) {
        c.header("x-huhu-event-epoch", cursor.epoch);
        c.header("x-huhu-event-seq", String(cursor.seq));
      }
    }
    await next();
  });
  app.use("/api/*", authenticate);

  app.post("/api/v1/call", async (c) => {
    c.header("cache-control", "no-store");
    const { caller, subject, signal } = c.get("principal");
    const declared = Number(c.req.header("content-length") ?? 0);
    if (Number.isNaN(declared) || declared > MAX_BODY_BYTES) return c.json(httpFailure(413, "请求体过大"), 413);

    // 无 Content-Length 的请求也按实际字节限制读取。
    const chunks: Uint8Array[] = [];
    let total = 0;
    const reader = c.req.raw.body?.getReader();
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_BODY_BYTES) {
          await reader.cancel();
          return c.json(httpFailure(413, "请求体过大"), 413);
        }
        chunks.push(value);
      }
    }
    let body: unknown;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return c.json(httpFailure(400, "请求不是合法 JSON"), 400);
    }
    const req = CapabilityRequestSchema.safeParse(body);
    if (!req.success) return c.json(httpFailure(400, "请求格式错误", req.error.issues), 400);
    if (signal?.aborted) return c.json(revokedSession, 401);
    const { credentialId } = c.get("principal");
    // Web cookies for one key share its subject. Local credentials without an
    // explicit subject have separate quotas even when their caller is equal.
    const bucket = JSON.stringify([
      caller.startsWith("web:") ? "web" : caller,
      subject && subject !== caller ? subject : (credentialId ?? caller),
    ]);
    const n = inflight.get(bucket) ?? 0;
    if (n >= MAX_CONCURRENT_PER_TOKEN) return c.json(httpFailure(429, "并发调用过多"), 429, { "retry-after": "1" });
    inflight.set(bucket, n + 1);
    try {
      const requestSignal = signal ? AbortSignal.any([c.req.raw.signal, signal]) : c.req.raw.signal;
      const result = await dispatcher.call(caller, req.data, requestSignal, subject);
      return signal?.aborted
        ? c.json(
            {
              ok: false,
              error: new HuhuError("PERMISSION_DENIED", "当前会话已撤销，操作结果请按原标识核对", {
                details: { outcome: "unknown" },
              }).toJSON(),
            },
            401,
          )
        : c.json(result);
    } finally {
      const remaining = (inflight.get(bucket) ?? 1) - 1;
      if (remaining > 0) inflight.set(bucket, remaining);
      else inflight.delete(bucket);
    }
  });

  app.get("/api/v1/capabilities", (c) => {
    c.header("cache-control", "no-store");
    const { caller, signal } = c.get("principal");
    if (signal?.aborted) return c.json(revokedSession, 401);
    if (isWorkbenchCaller(caller) && c.req.query("view") === "names") {
      const visible = dispatcher.discover(caller);
      const update = visible.find((def) => def.name === "home.dashboard.update");
      c.header("x-huhu-dashboard-intent", update && dispatcher.supportsDurableIntent(update) ? "1" : "0");
      return c.json(visible.map(({ name }) => ({ name })));
    }
    return c.json(discoverCapabilities(dispatcher, caller));
  });
  app.get("/api/v1/operations", (c) => {
    c.header("cache-control", "no-store");
    const { caller, subject = caller, signal } = c.get("principal");
    if (signal?.aborted) return c.json(revokedSession, 401);
    const lookup = CapabilityOperationLookupSchema.safeParse(c.req.query());
    if (!lookup.success)
      return c.json({ ok: false, error: errors.invalidInput("操作查询参数不符合要求", lookup.error.issues).toJSON() });
    return c.json(dispatcher.readOperation(caller, subject, lookup.data));
  });
}
