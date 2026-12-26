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
import { DocumentSession } from "../../../plugins/notes/src/ui/documents/DocumentSession.js";
import { browserNoteDraft } from "../../../plugins/notes/src/ui/documents/browser-note-draft.js";
import { browserDraftEntries, switchBrowserDraftScope } from "@huhu/workbench";
import { BrowserRoot } from "../../../apps/web/src/main.js";
import { PreviousDrafts } from "../../../apps/web/src/session-screen.js";
import type { BrowserEndpoint } from "../../../apps/web/src/web-host.js";

let cache: ReturnType<typeof useQueryClient>;
let last: string;
let currentNote: DocumentSession | undefined;
let registerEditor: boolean;
function Editor({ endpoint }: { endpoint: EngineEndpoint }) {
  const logout = useContext(BrowserLogoutContext);
  cache = useQueryClient();
  useLayoutEffect(() => {
    cache.setQueryData(queryKey("v", "notes.read"), "sensitive");
    if (!registerEditor) return;
    const off = registerDirtyDoc({
      revision: () => 1,
      saveRevision: async () => false,
      label: "file",
      drain: async () => {},
      isDirty: () => true,
      save: async () => false,
      keepDraft: async () => {},
      checkpoint: (record) =>
        currentNote ? currentNote.checkpointForBrowser(record) : browserDraftStorage(endpoint, "note")!.write(last),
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
// This suite isolates session/logout ownership. Real CSS loading, transfer and retry are signed separately in the host and slot tests.
vi.mock("@huhu/workbench-app/workspace-skin", () => ({ installWorkspaceSkin: () => Promise.resolve() }));
vi.mock("@huhu/workbench-app/workbench-surface", () => ({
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

async function mountLogout(withEditor = true) {
  registerEditor = withEditor;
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
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  const animation = vi.fn(() => ({ cancel: vi.fn(), finished: new Promise(() => {}) }));
  Object.assign(Element.prototype, { animate: animation, scrollIntoView: vi.fn() });
  const host = document.body.appendChild(document.createElement("div"));
  host.id = "root";
  const root = createRoot(host);
  const exported = vi.fn((_object: Blob | MediaSource) => "blob:test");
  const revoked = vi.fn();
  onTestFinished(async () => {
    try {
      currentNote = undefined;
      act(() => root.unmount());
      // The real download intentionally revokes its URL later. Keep the jsdom
      // fixture installed until that actual cleanup occurs, even after unmount.
      await vi.waitFor(() => expect(revoked).toHaveBeenCalledTimes(exported.mock.calls.length), { timeout: 2_000 });
      for (const result of exported.mock.results) expect(revoked).toHaveBeenCalledWith(result.value);
    } finally {
      host.remove();
      localStorage.clear();
      sessionStorage.clear();
      delete (Element.prototype as { animate?: unknown }).animate;
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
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
  const TestURL = class extends URL {};
  Object.assign(TestURL, { createObjectURL: exported, revokeObjectURL: revoked });
  vi.stubGlobal("URL", TestURL);
  last = "first";
  await act(async () => root.render(<BrowserRoot initial={Promise.resolve(endpoint)} />));
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  expect([...host.querySelectorAll("button")].some((button) => button.textContent === "退出")).toBe(true);
  const click = async (text: string) =>
    act(async () => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!.click());
  return { endpoint, click, request, release, response, login, download, exported, animation, disconnect, wsClose };
}

test.each([
  ...["http", "delete401", "ws", "call"].flatMap((order) =>
    ["keep", "clear", "export"].map((policy) => ({ order, policy })),
  ),
  ...["retry", "failed", "switch", "storage", "local"].map((order) => ({ order, policy: "clear" })),
])("退出 $policy 顺序 $order 在 HTTP 确认后同步清除旧树，失败可重试，不等动画和 WS", async ({ policy, order }) => {
  const { endpoint, click, request, release, response, login, download, exported, animation, disconnect, wsClose } =
    await mountLogout();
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

test.each([
  "before",
  "during",
  "keep",
  "clear",
  "quota",
  "lateQuota",
  "lateClear",
  "unchanged",
  "pendingAccess",
  "corrupt",
  "otherVersion",
  "inflight",
  "edited",
])("同一登录的另一页恢复并换版后按本页末稿退出 %s", async (mode) => {
  const { endpoint, click, request, release, response, download, exported, disconnect } = await mountLogout();
  request.mockReset().mockReturnValue(response);
  const calls: string[] = [];
  const saving = mode === "inflight" || mode === "edited";
  let resolveSave!: () => void;
  const waitForSave = new Promise<void>((resolve) => {
    resolveSave = resolve;
  });
  onTestFinished(() => resolveSave());
  function editor(adapter: NonNullable<ReturnType<typeof browserNoteDraft>>) {
    const session = new DocumentSession({
      engine: {
        async call<T>(name: string) {
          calls.push(name);
          if (name === "notes.save" && saving) {
            await waitForSave;
            return { version: "s2" } as T;
          }
          if (name !== "notes.read") throw Error(name);
          return { path: "a.md", text: "S", version: "s1" } as T;
        },
      },
      id: { vaultId: "v", path: "a.md", epoch: 1 },
      autosave: () => false,
      pollMs: 0,
      browserDraft: adapter,
    });
    onTestFinished(() => {
      session.releaseResources();
    });
    return session;
  }
  const a = (currentNote = editor(browserNoteDraft(endpoint, "a.md")!));
  await a.load();
  a.setText(mode === "edited" ? "A0" : "A1");
  if (saving) {
    void a.save();
    await vi.waitFor(() => expect(calls).toContain("notes.save"));
    if (mode === "edited") a.setText("A1");
  }
  const [k1] = Object.keys(localStorage);
  const original = JSON.parse(localStorage.getItem(k1!)!);
  expect(original.text).toBe("A1");
  await click("退出");
  expect(document.body.textContent).toContain("草稿 · 1");
  const policy = mode === "keep" ? "keep" : mode === "clear" || mode === "lateClear" ? "clear" : "export";
  await act(async () => document.querySelector<HTMLInputElement>('input[value="' + policy + '"]')!.click());
  const during = ["during", "lateQuota", "lateClear"].includes(mode);
  if (during) await click("确认退出");
  if (mode === "pendingAccess" || mode === "corrupt" || mode === "otherVersion") {
    if (mode === "pendingAccess") a.revalidateBrowserAccess();
    else localStorage.setItem(k1!, mode === "corrupt" ? "{" : JSON.stringify({ ...original, version: "other" }));
    await click("确认退出");
    expect(request).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("无法保留");
    return;
  }
  let k2: string | undefined, bRaw: string | undefined;
  if (mode !== "unchanged") {
    // A keeps its original module graph and owner set. Only B bootstraps after k1 exists.
    vi.resetModules();
    const page = await import("../../workbench/src/state/browser-drafts.js");
    const notes = await import("../../../plugins/notes/src/ui/documents/browser-note-draft.js");
    expect(page.switchBrowserDraftScope).not.toBe(switchBrowserDraftScope);
    const other = { ...endpoint };
    page.switchBrowserDraftScope(other);
    const b = editor(notes.browserNoteDraft(other, "a.md")!);
    await b.load();
    expect(b.getSnapshot().draft?.text).toBe("A1");
    b.restoreDraft();
    b.setText("B2");
    expect(localStorage.getItem(k1!)).toBeNull();
    [k2] = Object.keys(localStorage);
    bRaw = localStorage.getItem(k2!)!;
    expect(JSON.parse(bRaw).text).toBe("B2");
    expect(a.getSnapshot()).toMatchObject({ text: "A1", hasUnsaved: true });
    if (["quota", "lateQuota", "lateClear"].includes(mode)) {
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw Error("quota");
      });
    }
  }
  if (!during) await click("确认退出");
  expect(download).not.toHaveBeenCalled();
  if (mode === "quota") {
    expect(request).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("无法保留");
    expect(document.body.textContent).toContain("受限正文");
    return;
  }
  expect(request).toHaveBeenCalledOnce();
  if (mode === "lateQuota" || mode === "lateClear") {
    await act(async () => disconnect());
    expect(document.body.textContent).not.toContain("受限正文");
    expect(cache.getQueryCache().getAll()).toHaveLength(0);
    expect(download).not.toHaveBeenCalled();
  } else if (mode !== "during" && mode !== "unchanged") {
    expect(
      Object.values(localStorage)
        .map((value) => JSON.parse(value).text)
        .sort(),
    ).toEqual(["A1", "B2"]);
  }
  await act(async () => release(new Response(null, { status: 204 })));
  expect(document.body.textContent).not.toContain("受限正文");
  expect(calls.filter((name) => name === "notes.save")).toHaveLength(Number(saving));
  if (k2) expect(localStorage.getItem(k2)).toBe(bRaw);
  if (mode === "lateQuota" || mode === "lateClear") {
    expect(document.body.textContent).toContain("未执行清除或导出");
    expect(download).not.toHaveBeenCalled();
    return;
  }
  const next = { ...endpoint };
  switchBrowserDraftScope(next);
  const all = browserDraftEntries(next)
    .map((e) => JSON.parse(e.value).text)
    .sort();
  if (mode === "keep") {
    expect(all).toEqual(["A1", "B2"]);
    expect(() => browserNoteDraft(next, "a.md")!.read()).toThrow("多个并发草稿");
  } else if (mode === "clear") {
    expect(all).toEqual(["B2"]);
    const reopened = editor(browserNoteDraft(next, "a.md")!);
    await reopened.load();
    reopened.restoreDraft();
    expect(reopened.getSnapshot().text).toBe("B2");
  } else {
    expect(download).toHaveBeenCalledOnce();
    const raw = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsText(exported.mock.calls[0]![0] as Blob);
    });
    const entries = JSON.parse(raw);
    expect(entries).toHaveLength(1);
    expect(entries[0].resource).toBe("a.md");
    const note = JSON.parse(entries[0].value);
    expect(note).toEqual({
      text: "A1",
      baseVersion: "s1",
      version: expect.any(String),
      savedAt: expect.any(String),
      ...(saving && { outcome: "unknown" }),
      ...(mode === "inflight" && { matchesSubmitted: true }),
    });
    if (mode === "unchanged") {
      expect(Object.keys(localStorage)).toEqual([k1]);
      expect(note).toEqual(original);
    } else expect(note.version).not.toBe(original.version);
  }
});
async function failedAtLogin(withEditor = false) {
  localStorage.setItem("unrelated", "keep");
  const key = Storage.prototype.key;
  let unavailable = true;
  let failures = 0;
  vi.spyOn(Storage.prototype, "key").mockImplementation(function (this: Storage, index: number) {
    if (this === localStorage && unavailable) {
      failures++;
      throw new Error("temporarily unavailable");
    }
    return key.call(this, index);
  });
  const mounted = await mountLogout(withEditor);
  expect(failures).toBe(1);
  mounted.request.mockReset().mockReturnValue(mounted.response);
  return {
    ...mounted,
    restore() {
      unavailable = false;
    },
  };
}

test.each(["immediate", "confirm", "reopen"])("登录枚举失败后无稿，存储恢复时在原页退出 %s", async (mode) => {
  const { endpoint, restore, click, request, release, download } = await failedAtLogin();
  const original = document.querySelector("button")!;
  if (mode !== "immediate") {
    await click("退出");
    expect(document.body.textContent).toContain("未能确认本机草稿数量");
    await click("确认退出");
    expect(document.body.textContent).toContain("无法保留");
    expect(request).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
    expect(browserSessionLifetime(endpoint)!.signal.aborted).toBe(false);
    if (mode === "reopen") await click("取消");
  }
  restore();
  if (mode !== "confirm") {
    await click("退出");
    expect(document.body.textContent).toContain("当前没有尚未保存的草稿");
  }
  expect(original.isConnected).toBe(true);
  await click("确认退出");
  expect(request).toHaveBeenCalledOnce();
  expect(request.mock.calls[0]![1]).toMatchObject({ method: "DELETE" });
  expect(document.body.textContent).toContain("受限正文");
  await act(async () => release(new Response(null, { status: 204 })));
  expect(original.isConnected).toBe(false);
  expect(document.querySelector("#web-key")).toBeTruthy();
  expect(document.body.textContent).not.toContain("受限正文");
  expect(browserSessionLifetime(endpoint)!.signal.aborted).toBe(true);
  expect(download).not.toHaveBeenCalled();
  expect(localStorage.getItem("unrelated")).toBe("keep");
});

test("登录枚举失败期间同登录的另一页新写，重试不能收编、清除或部分导出", async () => {
  const { endpoint, restore, click, request, release, download } = await failedAtLogin();
  await click("退出");
  restore();
  vi.resetModules();
  const other = await import("../../workbench/src/state/browser-drafts.js");
  const b = { ...endpoint };
  other.switchBrowserDraftScope(b);
  const slot = other.browserDraftStorage(b, "a.md")!;
  slot.write("B2");
  const before = Object.entries(localStorage);
  await click("确认退出");
  await click("取消");
  await click("退出");
  expect(document.body.textContent).toContain("未能确认本机草稿数量");
  expect(document.querySelector('input[name="logout-policy"]')).toBeNull();
  await click("确认退出");
  expect(request).not.toHaveBeenCalled();
  expect(download).not.toHaveBeenCalled();
  expect(Object.entries(localStorage)).toEqual(before);
  expect(slot.read()).toBe("B2");
  expect(browserSessionLifetime(endpoint)!.signal.aborted).toBe(false);
  // B alone retires its version. A may now prove that the range is empty.
  slot.remove();
  await click("确认退出");
  expect(request).toHaveBeenCalledOnce();
  await act(async () => release(new Response(null, { status: 204 })));
  expect(document.querySelector("#web-key")).toBeTruthy();
});

test.each(["dirty", "inflight", "offline", "quota"])("登录时枚举失败，恢复后先核实未结笔记再退出 %s", async (mode) => {
  const { endpoint, restore, click, request, release, download } = await failedAtLogin(true);
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const calls: string[] = [];
  const doc = new DocumentSession({
    engine: {
      async call<T>(name: string) {
        calls.push(name);
        if (mode === "offline" && calls.length > 1) throw new TypeError("offline");
        if (name === "notes.read") return { path: "a.md", text: "S", version: "s1" } as T;
        if (name !== "notes.save") throw Error(name);
        await pending;
        return { version: "s2" } as T;
      },
    },
    id: { vaultId: "v", path: "a.md", epoch: 1 },
    autosave: () => false,
    pollMs: 0,
    browserDraft: browserNoteDraft(endpoint, "a.md")!,
  });
  currentNote = doc;
  onTestFinished(() => {
    doc.releaseResources();
    finish();
  });
  await doc.load();
  doc.setText("A1");
  if (mode === "offline") {
    expect(await doc.save()).toBe(false);
    expect(doc.getSnapshot().writeUnconfirmed).toBe(true);
  }
  if (mode === "inflight") {
    void doc.save();
    await vi.waitFor(() => expect(calls).toContain("notes.save"));
  }
  await click("退出");
  await click("确认退出");
  expect(request).not.toHaveBeenCalled();
  expect(doc.getSnapshot()).toMatchObject({ text: "A1", hasUnsaved: true });
  expect(Object.keys(localStorage)).toEqual(["unrelated"]);
  restore();
  if (mode === "quota") {
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw Error("quota");
    });
    await click("确认退出");
    expect(request).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("无法保留");
    expect(doc.getSnapshot().hasUnsaved).toBe(true);
    full.mockRestore();
  }
  await click("取消");
  await click("退出");
  expect(document.body.textContent).toContain("草稿 · 1");
  await click("确认退出");
  expect(request).toHaveBeenCalledOnce();
  await act(async () => release(new Response(null, { status: 204 })));
  const drafts = Object.entries(localStorage).filter(([key]) => key.startsWith("huhu:web-draft:"));
  expect(drafts).toHaveLength(1);
  expect(JSON.parse(drafts[0]![1])).toEqual({
    version: expect.any(String),
    savedAt: expect.any(String),
    text: "A1",
    baseVersion: "s1",
    ...((mode === "inflight" || mode === "offline") && { outcome: "unknown", matchesSubmitted: true }),
  });
  expect(calls.filter((x) => x === "notes.save")).toHaveLength(Number(mode === "inflight" || mode === "offline"));
  expect(download).not.toHaveBeenCalled();
});

test("A17 Web 断开不丢编辑树，主动重登先核实草稿，失败时可重试", async () => {
  const { endpoint, disconnect, click, request } = await mountLogout();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 503 })),
  );
  const original = document.querySelector("[hidden]")!;
  await act(async () => disconnect());
  expect(document.body.textContent).toContain("重新连接");
  expect(document.body.textContent).toContain("重新登录");
  expect(document.body.textContent).not.toContain("重启引擎");
  await click("重新连接");
  expect(original.isConnected).toBe(true);
  expect(browserSessionLifetime(endpoint)?.signal.aborted).toBe(false);
  const fail = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("quota");
  });
  last = "离线末稿";
  await click("重新登录");
  expect(document.body.textContent).toContain("无法保留");
  expect(original.isConnected).toBe(true);
  expect(browserSessionLifetime(endpoint)?.signal.aborted).toBe(false);
  fail.mockRestore();
  await click("重新登录");
  expect(JSON.stringify(localStorage)).toContain("离线末稿");
  expect(document.body.textContent).not.toContain("受限正文");
  expect(document.body.textContent).not.toContain("受限弹层");
  expect(browserSessionLifetime(endpoint)?.signal.aborted).toBe(true);
  expect(document.querySelector("#web-key")).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
});

test("A17 换身份放弃上一会话草稿时存储失败可重试，不展示旧稿内容", async () => {
  const { click } = await mountLogout(false);
  const frame = document.body.appendChild(document.createElement("div"));
  const extra = createRoot(frame);
  const discard = vi.fn().mockImplementationOnce(() => {
    throw new Error("敏感上一会话草稿");
  });
  const keep = vi.fn();
  try {
    await act(() => extra.render(<PreviousDrafts open keep={keep} discard={discard} />));
    await click("放弃上一会话草稿");
    expect(document.body.textContent).toContain("无法清除上一会话的全部草稿");
    expect(document.body.textContent).not.toContain("敏感上一会话草稿");
    expect(keep).not.toHaveBeenCalled();
    await click("放弃上一会话草稿");
    expect(discard).toHaveBeenCalledTimes(2);
  } finally {
    await act(() => extra.unmount());
    frame.remove();
  }
});
