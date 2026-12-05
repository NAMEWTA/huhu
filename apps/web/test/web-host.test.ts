import { afterEach, expect, test, vi } from "vitest";
import { browserEndpoint } from "../src/web-host.js";

afterEach(() => vi.unstubAllGlobals());

test.each([undefined, "0.0.3"])("浏览器引导沿用服务器提供的 Host 版本 %s", async (hostVersion) => {
  const origin = "http://127.0.0.1:4315";
  vi.stubGlobal("location", new URL("/notes/sample.md", origin));
  const fetch = vi.fn().mockResolvedValue(Response.json({ vaultId: "vault-fixture", generation: "gen-1", sessionId: "session-1", hostVersion }));
  vi.stubGlobal("fetch", fetch);
  const signal = new AbortController().signal;

  expect(await browserEndpoint(signal)).toEqual({
    baseUrl: origin,
    vaultId: "vault-fixture",
    generation: "gen-1",
    browserSessionId: "session-1",
    ...(hostVersion && { hostVersion }),
  });
  expect(fetch).toHaveBeenCalledExactlyOnceWith(new URL("/api/v1/bootstrap", origin), { signal });
});
