// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { test, expect, vi } from "vitest";
import { BrowserPackages } from "../src/settings/BrowserPackages.js";
import { EngineClient, browserSessionLifetime } from "../src/engine-client/client.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };
let client: EngineClient;
vi.mock("../src/engine-client/react.js", () => ({
  useEngine: () => client,
  useQueryClient: () => ({}),
  useCapability: () => ({}),
  useDiscoveredCapabilities: () => ({ data: [{ name: "vault.browserPackage.upload" }] }),
}));
test.each([
  [200, "已导入 2 个文件"],
  [413, "超过授权大小"],
  [401, "操作结果未知"],
  [502, "HTTP 502"],
] as const)("本机 ZIP 上传 HTTP %i 展示结果并冻结失效会话", async (status, expected) => {
  const endpoint = {
    baseUrl: "http://localhost",
    vaultId: "test",
    host: { kind: "browser" as const, sessionId: "s", draftScopeId: "d", generation: "g" },
  };
  const result =
    status === 200
      ? { ok: true, data: { files: 2, targetDir: "restored" } }
      : {
          ok: false,
          error: {
            code: status === 401 ? "PERMISSION_DENIED" : "INVALID_INPUT",
            message: "超过授权大小",
            retryable: false,
            details: { outcome: status === 401 ? "unknown" : "rejected" },
          },
        };
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ok: true, data: { handle: "once" } }))
    .mockResolvedValueOnce(status === 502 ? new Response("not json", { status }) : Response.json(result, { status }));
  client = new EngineClient(endpoint, request);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<BrowserPackages readOnly={false} />));
    const file = host.querySelector<HTMLInputElement>("input[type=file]")!;
    const name = host.querySelector<HTMLInputElement>("[data-testid=package-restore-name]")!;
    await act(async () => {
      Object.defineProperty(file, "files", { value: [new File(["zip"], "source.zip")] });
      file.dispatchEvent(new Event("change", { bubbles: true }));
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "restored");
      name.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      name.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenLastCalledWith(
      "/api/v1/transfers/once",
      expect.objectContaining({ method: "PUT", redirect: "error", credentials: "same-origin" }),
    );
    const text = host.querySelector("[data-testid=package-import-result]")?.textContent;
    expect(text).toContain(expected);
    expect(text).not.toContain("[object Object]");
    expect(text?.includes("操作结果未知")).toBe(status === 401 || status === 502);
    expect(browserSessionLifetime(endpoint)?.signal.aborted).toBe(status === 401);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
