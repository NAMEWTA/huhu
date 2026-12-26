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
let progressAvailable = false;
vi.mock("../src/engine-client/react.js", () => ({
  useEngine: () => client,
  useQueryClient: () => ({}),
  useCapability: () => ({}),
  useDiscoveredCapabilities: () => ({
    data: [{ name: "vault.browserPackage.upload" }, ...(progressAvailable ? [{ name: "vault.packageProgress" }] : [])],
  }),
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

test.each([false, true])("真实浏览器包上传进度与同一作者操作关联，取消=%s", async (cancelled) => {
  progressAvailable = true;
  const endpoint = {
    baseUrl: "http://localhost",
    vaultId: "progress-test",
    host: { kind: "browser" as const, sessionId: "progress-s", draftScopeId: "progress-d", generation: "progress-g" },
  };
  let operationId: string | undefined;
  let finishUpload!: (response: Response) => void;
  let uploadSignal: AbortSignal | null | undefined;
  const progressIds: string[] = [];
  const request = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url) === "/api/v1/transfers/once") {
      uploadSignal = init?.signal;
      return new Promise<Response>((resolve, reject) => {
        finishUpload = resolve;
        uploadSignal?.addEventListener("abort", () => reject(uploadSignal?.reason), { once: true });
      });
    }
    const body = JSON.parse(String(init?.body));
    if (body.capability === "vault.browserPackage.upload") {
      operationId = body.idempotencyKey;
      return Response.json({ ok: true, data: { handle: "once" } });
    }
    if (body.capability === "vault.packageProgress") {
      progressIds.push(body.input.operationId);
      return Response.json({
        ok: true,
        data: {
          operationId,
          kind: "import",
          sequence: 1,
          progress: { phase: "unpack", processedBytes: 3, totalBytes: 12 },
        },
      });
    }
    throw Error("Unexpected fixture call");
  });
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
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<BrowserPackages readOnly={false} />));
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(request).not.toHaveBeenCalled();
    const file = host.querySelector<HTMLInputElement>("input[type=file]")!;
    const name = host.querySelector<HTMLInputElement>("[data-testid=package-restore-name]")!;
    await act(async () => {
      Object.defineProperty(file, "files", { value: [new File(["zip"], "progress.zip")] });
      file.dispatchEvent(new Event("change", { bubbles: true }));
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "restored");
      name.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      name.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(operationId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(request).toHaveBeenCalledTimes(2);
    expect(host.querySelector("[data-testid=package-progress-waiting]")).not.toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(progressIds).toEqual([operationId]);
    const progress = host.querySelector("[data-testid=package-dot-progress]");
    expect(progress?.getAttribute("aria-valuenow")).toBe("3");
    expect(progress?.getAttribute("aria-valuemax")).toBe("12");
    expect(progress?.querySelectorAll("[data-filled]")).toHaveLength(3);
    if (cancelled) {
      const cancel = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((button) =>
        button.textContent?.includes("取消导入"),
      )!;
      await act(async () => cancel.click());
      expect(uploadSignal?.aborted).toBe(true);
      expect(host.querySelector("[data-testid=package-import-result]")?.textContent).toContain("请求已取消");
    } else {
      await act(async () => finishUpload(Response.json({ ok: true, data: { files: 2, targetDir: "restored" } })));
      expect(host.querySelector("[data-testid=package-import-result]")?.textContent).toContain("已导入 2 个文件");
    }
    expect(host.querySelector("[data-testid=package-dot-progress]")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(progressIds).toEqual([operationId]);
    expect(request).toHaveBeenCalledTimes(3);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    progressAvailable = false;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
