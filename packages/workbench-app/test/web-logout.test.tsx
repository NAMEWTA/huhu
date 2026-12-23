// @vitest-environment jsdom
import { act, useContext, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { createPortal, flushSync } from "react-dom";
import { expect, vi, test, onTestFinished } from "vitest";
import {
  BrowserLogoutContext,
  EngineProvider,
  EngineClient,
  browserDraftStorage,
  browserSessionLifetime,
  registerDirtyDoc,
  useQueryClient,
  queryKey,
  type EngineEndpoint,
} from "@huhu/workbench";
import { BrowserRoot } from "../../../apps/web/src/main.js";
import type { BrowserEndpoint } from "../../../apps/web/src/web-host.js";

let cache: ReturnType<typeof useQueryClient>;
let last: string;
function Editor({ endpoint }: { endpoint: EngineEndpoint }) {
  const logout = useContext(BrowserLogoutContext);
  cache = useQueryClient();
  useLayoutEffect(() => {
    cache.setQueryData(queryKey("v", "notes.read"), "sensitive");
    const off = registerDirtyDoc({
      revision: () => 1,
      saveRevision: async () => false,
      label: "file",
      drain: async () => {},
      isDirty: () => true,
      save: async () => false,
      keepDraft: async () => {},
      checkpoint: () => browserDraftStorage(endpoint, "note")!.write(last),
    });
    browserSessionLifetime(endpoint)!.signal.addEventListener("abort", off, { once: true });
    return off;
  }, [endpoint]);
  return (
    <>
      <button onClick={() => logout?.()}>退出</button>
      <div hidden>受限正文</div>
      {createPortal(<span>受限弹层</span>, document.body)}
    </>
  );
}
vi.mock("@huhu/workbench-app", () => ({
  WorkbenchApp: ({
    endpoint,
    onConnection,
  }: {
    endpoint: EngineEndpoint;
    onConnection: (s: "connected" | "reconnecting") => void;
  }) => (
    <EngineProvider onConnection={onConnection} endpoint={endpoint} commitBoundary={flushSync}>
      <Editor endpoint={endpoint} />
    </EngineProvider>
  ),
}));

test.each([
  ...["http", "delete401", "ws", "call"].flatMap((order) =>
    ["keep", "clear", "export"].map((policy) => ({ order, policy })),
  ),
  ...["retry", "failed", "switch", "storage", "local"].map((order) => ({ order, policy: "clear" })),
])("退出 $policy 顺序 $order 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS", async ({ policy, order }) => {
  const endpoint: BrowserEndpoint = {
    baseUrl: location.origin,
    vaultId: "v",
    vaultInstance: "instance",
    hostVersion: "1",
    webVersion: "1",
    capabilities: [],
    host: { kind: "browser", draftScopeId: "a".repeat(43), generation: "1", sessionId: "s" },
  };
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let disconnect!: () => void;
  const wsClose = vi.fn();
  vi.stubGlobal(
    "WebSocket",
    class {
      onclose?: () => void;
      constructor() {
        disconnect = () => {
          wsClose();
          this.onclose?.();
        };
      }
      close = wsClose;
    },
  );
  Object.assign(HTMLDialogElement.prototype, {
    showModal() {
      this.setAttribute("open", "");
    },
    close() {
      this.removeAttribute("open");
    },
  });
  const animation = vi.fn(() => ({ cancel: vi.fn(), finished: new Promise(() => {}) }));
  Object.assign(Element.prototype, { animate: animation, scrollIntoView: vi.fn() });
  const host = document.body.appendChild(document.createElement("div"));
  host.id = "root";
  const root = createRoot(host);
  onTestFinished(() => {
    act(() => root.unmount());
    host.remove();
    localStorage.clear();
    sessionStorage.clear();
    delete (Element.prototype as { animate?: unknown }).animate;
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  let release!: (r: Response) => void;
  const response = new Promise<Response>((r) => {
    release = r;
  });
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockReturnValue(response);
  let loggedIn = false;
  const login = vi.fn(() => {
    loggedIn = true;
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    if (init.method === "DELETE") return request(url, init);
    if (new URL(String(url)).pathname === "/api/v1/session") return login();
    if (loggedIn)
      return Response.json({
        vaultId: "v",
        vaultInstance: "instance",
        generation: "2",
        sessionId: "new",
        draftScopeId: "a".repeat(43),
        hostVersion: "1",
        webVersion: "1",
        capabilities: [],
      });
    return new Response(null, { status: 401 });
  });
  const download = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const exported = vi.fn((_object: Blob | MediaSource) => "blob:test");
  const TestURL = class extends URL {};
  Object.assign(TestURL, { createObjectURL: exported, revokeObjectURL: vi.fn() });
  vi.stubGlobal("URL", TestURL);
  last = "first";
  await act(async () => root.render(<BrowserRoot initial={Promise.resolve(endpoint)} />));
  const click = async (text: string) =>
    act(async () => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!.click());
  await click("退出");
  await act(async () => document.querySelector<HTMLInputElement>('input[value="' + policy + '"]')!.click());
  await click("确认退出");
  expect(document.body.textContent).toContain("未能确认退出");
  expect(document.body.textContent).toContain("受限正文");
  expect(browserSessionLifetime(endpoint)!.signal.aborted).toBe(false);
  if (order === "storage") {
    const err = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw Error("quota");
    });
    await click("确认退出");
    expect(document.body.textContent).toContain("无法保留");
    expect(request).toHaveBeenCalledTimes(1);
    err.mockRestore();
  }
  const confirm = [...document.querySelectorAll("button")].find((b) => b.textContent === "确认退出")!;
  await act(async () => {
    confirm.click();
    confirm.click();
  });
  expect(request).toHaveBeenCalledTimes(2);
  expect(animation).toHaveBeenCalled();
  expect(request.mock.calls[1]![1]).toMatchObject({ method: "DELETE" });
  last = "last during request";
  if (order === "switch") {
    await act(async () => {
      history.replaceState({}, "", "#key=relogin");
      window.dispatchEvent(new Event("hashchange"));
    });
    expect(login).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("受限正文");
  }
  if (["ws", "call", "retry", "failed", "local"].includes(order)) {
    await act(async () => {
      if (order !== "call") disconnect();
      else await expect(new EngineClient(endpoint).call("notes.read", {})).rejects.toThrow();
    });
    expect(browserSessionLifetime(endpoint)!.signal.aborted).toBe(true);
    expect(cache.getQueryCache().getAll()).toHaveLength(0);
    expect(document.body.textContent).not.toContain("受限正文");
    expect(document.body.textContent).not.toContain("受限弹层");
    expect(JSON.stringify(localStorage)).toContain(last);
    expect(download).not.toHaveBeenCalled();
    browserSessionLifetime(endpoint)!.abort();
  }
  const removal = vi.spyOn(Storage.prototype, "removeItem");
  if (order === "local")
    removal.mockImplementationOnce(() => {
      throw Error("denied");
    });
  if (order === "retry" || order === "failed") {
    await act(async () => {
      release(new Response(null, { status: 503 }));
      await response;
    });
    expect(document.body.textContent).toContain("未能确认退出");
    expect(JSON.stringify(localStorage)).toContain(last);
    if (order === "failed") {
      await click("保留草稿并结束");
      expect(request).toHaveBeenCalledTimes(2);
      expect(JSON.stringify(localStorage)).toContain(last);
      return;
    }
    request.mockResolvedValueOnce(new Response(null, { status: 401 }));
    await click("重试");
    expect(request).toHaveBeenCalledTimes(3);
  }
  await act(async () => {
    release(new Response(null, { status: order === "delete401" ? 401 : 204 }));
    await response;
    await Promise.resolve();
  });
  if (order === "switch") {
    expect(login).toHaveBeenCalledOnce();
    expect(document.body.textContent).toContain("受限正文");
    expect(JSON.stringify(localStorage)).not.toContain(last);
    return;
  }
  expect(browserSessionLifetime(endpoint)!.signal.aborted).toBe(true);
  expect(cache.getQueryCache().getAll()).toHaveLength(0);
  expect(document.body.textContent).not.toContain("受限正文");
  expect(document.body.textContent).not.toContain("受限弹层");
  if (order === "local") {
    expect(JSON.stringify(localStorage)).toContain(last);
    await click("重试");
    expect(request).toHaveBeenCalledTimes(2);
  }
  expect(document.querySelector("#web-key")).toBeTruthy();
  expect(wsClose).toHaveBeenCalled();
  const saved = JSON.stringify(localStorage);
  if (policy === "clear") expect(saved).not.toContain("last during request");
  else expect(saved).toContain("last during request");
  if (policy === "export") {
    expect(download).toHaveBeenCalledOnce();
    const reader = new FileReader();
    const parsed = new Promise((resolve) => {
      reader.onload = () => resolve(reader.result);
    });
    reader.readAsText(exported.mock.calls[0]![0] as Blob);
    expect(await parsed).toContain("last during request");
  }
});
