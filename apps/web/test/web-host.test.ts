import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserEndpoint, loginWithWebKey, logoutBrowserSession, takeWebKey } from "../src/web-host.js";

const origin = "http://127.0.0.1:4315";
const bootstrap = {
  vaultId: "vault-test",
  vaultInstance: "physical-1",
  generation: "active-1",
  sessionId: "session-1",
  draftScopeId: "a".repeat(43),
  hostVersion: "server-test",
  webVersion: "web-test",
  capabilities: [{ name: "vault.info" }],
};
const signal = new AbortController().signal;

beforeEach(() => vi.stubGlobal("location", new URL("/notes/%E7%AC%94%E8%AE%B0.md", origin)));
afterEach(() => vi.unstubAllGlobals());

test("清理链接中的 Web Key 时保留深链与其他片段，失败后不恢复凭据", async () => {
  const location = new URL("/notes/%E7%AC%94%E8%AE%B0.md?line=3#key=test-key&tab=notes", origin);
  vi.stubGlobal("location", location);
  vi.stubGlobal("history", {
    state: { module: "notes" },
    replaceState: vi.fn((_state, _title, url: URL) => {
      location.href = url.href;
    }),
  });
  const fetch = vi.fn(() => {
    expect(location.href).toBe(origin + "/notes/%E7%AC%94%E8%AE%B0.md?line=3#tab=notes");
    return Promise.resolve(new Response(null, { status: 401 }));
  });
  vi.stubGlobal("fetch", fetch);
  const key = takeWebKey();
  expect(fetch).not.toHaveBeenCalled();
  expect(key).toBe("test-key");
  await expect(loginWithWebKey(key!, signal)).rejects.toMatchObject({
    message: expect.stringContaining("网页访问密钥无效"),
    clearKey: true,
  });
  expect(takeWebKey()).toBeNull();
});

test("登录后从 bootstrap 取得会话、稳定草稿范围和两侧版本", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json(bootstrap));
  vi.stubGlobal("fetch", fetch);
  expect(await loginWithWebKey("test-key", signal)).toEqual({
    baseUrl: origin,
    vaultId: bootstrap.vaultId,
    vaultInstance: bootstrap.vaultInstance,
    hostVersion: bootstrap.hostVersion,
    webVersion: bootstrap.webVersion,
    capabilities: bootstrap.capabilities,
    host: {
      kind: "browser",
      sessionId: bootstrap.sessionId,
      draftScopeId: bootstrap.draftScopeId,
      generation: bootstrap.generation,
    },
  });
  expect(fetch.mock.calls[0]).toEqual([
    new URL("/api/v1/session", origin),
    expect.objectContaining({
      method: "POST",
      credentials: "same-origin",
      redirect: "error",
      headers: { authorization: "Bearer test-key" },
    }),
  ]);
  expect(fetch.mock.calls[1]).toEqual([
    new URL("/api/v1/bootstrap", origin),
    { cache: "no-store", redirect: "error", credentials: "same-origin", signal },
  ]);
});

test("区分会话失效、网络错误与限流，登出只调用当前源", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "retry-after": "45" } }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  expect(await browserEndpoint(signal)).toBeNull();
  await expect(browserEndpoint(signal)).rejects.toThrow("无法连接");
  await expect(loginWithWebKey("test", signal)).rejects.toMatchObject({ retryAfterSeconds: 45 });
  await logoutBrowserSession(signal);
  expect(fetch.mock.lastCall).toEqual([
    new URL("/api/v1/session", origin),
    { method: "DELETE", credentials: "same-origin", cache: "no-store", redirect: "error", signal },
  ]);
});
