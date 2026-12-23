import { test, expect, vi } from "vitest";
import { callCapability, discoverCapabilities, readCapabilityOperation } from "../src/commands/call.js";
test("CLI 调用、回执及目录保留 429 等待值，非 JSON 回退到状态码", async () => {
  const conn = { baseUrl: "http://127.0.0.1:1", token: "test" };
  const error = { code: "INTERNAL", message: "限流", retryable: true };
  const replies = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ok: false, error }, { status: 429, headers: { "retry-after": "2" } }))
    .mockResolvedValueOnce(
      Response.json(
        { ok: false, error: { ...error, details: { retryAfterMs: 500 } } },
        { status: 429, headers: { "retry-after": "2" } },
      ),
    )
    .mockResolvedValueOnce(new Response("gateway", { status: 429, headers: { "retry-after": "3" } }))
    .mockResolvedValueOnce(Response.json({ error: "private" }, { status: 403 }));
  vi.stubGlobal("fetch", replies);
  try {
    expect(await callCapability(conn, "test.write", {})).toMatchObject({
      ok: false,
      error: { ...error, details: { retryAfterMs: 2000 } },
    });
    expect(await readCapabilityOperation(conn, { capability: "test.write", intentKey: "original" })).toMatchObject({
      error: { details: { retryAfterMs: 500 } },
    });
    expect(await discoverCapabilities(conn)).toMatchObject({
      error: { message: "HTTP 429", retryable: true, details: { retryAfterMs: 3000 } },
    });
    expect(await discoverCapabilities(conn)).toMatchObject({
      error: { message: "HTTP 403", code: "PERMISSION_DENIED" },
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
