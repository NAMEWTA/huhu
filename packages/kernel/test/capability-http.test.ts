import { Hono } from "hono";
import { expect, test, vi } from "vitest";
import { registerCapabilityHttp, type CapabilityHttpEnv } from "../src/server/capability-http.js";
import { MAX_CONCURRENT_PER_TOKEN } from "../src/server/ingress.js";
import type { Dispatcher } from "../src/dispatcher.js";

test.each(["web", "http", "desktop"] as const)(
  "同类 %s 主体独立限流，429 暴露重试信息且请求结束后释放",
  async (kind) => {
    const app = new Hono<CapabilityHttpEnv>();
    let release!: () => void;
    const wait = new Promise<void>((r) => {
      release = r;
    });
    const call = vi.fn(async (_caller: string, _request: unknown, _signal: AbortSignal, subject: string) => {
      if (subject !== "B") await wait;
      return { ok: true, data: subject };
    });
    registerCapabilityHttp(app, { call } as unknown as Dispatcher, (c) => {
      const key = c.req.header("key")!;
      return kind === "web"
        ? { caller: `web:${c.req.header("session")}`, subject: key }
        : kind === "desktop"
          ? { caller: kind, subject: kind, credentialId: key }
          : { caller: kind, subject: key };
    });
    const send = (key: string, session = key) =>
      app.request("/api/v1/call", {
        method: "POST",
        headers: { key, session },
        body: JSON.stringify({ capability: "vault.info", input: {}, requestId: "request" }),
      });
    const held = Array.from({ length: MAX_CONCURRENT_PER_TOKEN }, () => send("A"));
    try {
      await expect.poll(() => call.mock.calls.length).toBe(MAX_CONCURRENT_PER_TOKEN);
      const excess = await send("A", "other");
      expect(excess.status).toBe(429);
      expect(excess.headers.get("retry-after")).toBe("1");
      expect(await excess.json()).toMatchObject({
        ok: false,
        error: {
          code: "INTERNAL",
          message: "并发调用过多",
          retryable: true,
          details: { outcome: "rejected", retryAfterMs: 1000 },
        },
      });
      const other = send("B");
      await expect.poll(() => call.mock.calls.length).toBe(MAX_CONCURRENT_PER_TOKEN + 1);
      release();
      expect((await other).status).toBe(200);
    } finally {
      release();
      await Promise.all(held);
    }
    expect((await send("A")).status).toBe(200);
  },
);
