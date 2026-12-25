// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { beforeEach, afterEach, expect, test, vi } from "vitest";
import {
  AppShell,
  ContributionRegistry,
  createUiStore,
  EngineProvider,
  useCapability,
  useQueryClient,
  useEngine,
  queryKey,
  browserSessionLifetime,
  type EngineEndpoint,
} from "../src/index.js";
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
let root: ReturnType<typeof createRoot>;
let host: HTMLElement;
let registry: ContributionRegistry;
let ui: ReturnType<typeof createUiStore>;
let cache: ReturnType<typeof useQueryClient>;
let endpoint: EngineEndpoint;
let note: string;
let tasks: number;
let locked: boolean;
let seq: number;
class Socket {
  static current: Socket;
  onmessage?: (message: { data: string }) => void;
  constructor() {
    Socket.current = this;
    seq = 0;
  }
  close() {}
  emit(type: string, payload: unknown = {}) {
    this.onmessage?.({
      data: JSON.stringify({
        type,
        epoch: "current",
        seq: type === "hello" ? 0 : ++seq,
        vaultId: endpoint.vaultId,
        payload,
      }),
    });
  }
}
function Panel({ id }: { id: string }) {
  const client = useEngine();
  cache = useQueryClient();
  const read = useCapability<string>(id === "safe" ? "safe.status" : id === "home" ? "home.summary" : "notes.read");
  const open = useCapability<number>("tasks.list");
  return (
    <section data-view={id}>
      <output>
        {read.data} / {open.data}
      </output>
      <button onClick={() => void client.call("notes.create", {}, { write: true })}>创建</button>
      <button onClick={() => void client.call("notes.save", {}, { write: true })}>编辑</button>
      <button onClick={() => void client.call("tasks.complete", {}, { write: true })}>完成</button>
    </section>
  );
}
const tick = () => vi.advanceTimersByTimeAsync(25);
const view = (id: string) => host.querySelector<HTMLElement>('[data-view="' + id + '"]');
const visit = async (id: string) => {
  await act(async () => {
    ui.getState().openModule(id);
  });
  await act(tick);
};
const render = async () => {
  await act(async () =>
    root.render(
      <EngineProvider endpoint={endpoint}>
        <AppShell ui={ui} registry={registry} vaultName="demo" engineState="ready" />
      </EngineProvider>,
    ),
  );
  await act(tick);
  await act(async () => {
    Socket.current.emit("hello");
    await tick();
  });
};
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  registry = new ContributionRegistry();
  registry.register({
    modules: ["home", "notes", "safe"].map((id, order) => ({
      id,
      title: id,
      group: "primary",
      plugin: "kernel",
      order,
      icon: null,
      component: () => <Panel id={id} />,
    })),
  });
  ui = createUiStore({ activeModule: "home", openTabs: ["home"] });
  endpoint = {
    baseUrl: "http://fixture.test",
    vaultId: "demo",
    host: { kind: "browser", sessionId: "one", draftScopeId: "one", generation: "1" },
  };
  locked = false;
  note = "受限正文";
  tasks = 2;
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const { capability } = JSON.parse(String(init.body)) as { capability: string };
    const watermark = seq;
    if (capability === "notes.create" || capability === "notes.save") {
      note = capability === "notes.create" ? "新增正文" : "编辑正文";
      Socket.current.emit("vault.fileChanged", {
        path: "Notes/demo.md",
        change: capability === "notes.create" ? "created" : "modified",
      });
    }
    if (capability === "tasks.complete") {
      tasks--;
      Socket.current.emit("task.statusChanged", { taskId: "test", from: "open", to: "done" });
    }
    const data =
      capability === "safe.status" ? (locked ? "已锁定" : "保险箱明文") : capability === "tasks.list" ? tasks : note;
    return new Response(JSON.stringify({ ok: true, data }), {
      headers: { "x-huhu-event-epoch": "current", "x-huhu-event-seq": String(watermark) },
    });
  });
  await render();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
test("Home 和 Notes 保活，双向同步新增、编辑文档和完成任务", async () => {
  await visit("notes");
  const home = view("home"),
    notes = view("notes");
  const perform = async (index: number, text: string) => {
    const page = view(ui.getState().activeModule!)!;
    await act(async () => {
      page.querySelectorAll("button")[index]!.click();
      await tick();
    });
    for (const panel of [home, notes]) expect(panel?.querySelector("output")?.textContent).toBe(text);
  };
  await perform(0, "新增正文 / 2");
  await visit("home");
  await perform(1, "编辑正文 / 2");
  await perform(2, "编辑正文 / 1");
  await visit("notes");
  await perform(2, "编辑正文 / 0");
  expect(view("home")).toBe(home);
  expect(view("notes")).toBe(notes);
});
test("Safe 离页直接卸载，锁定同时销毁旧视图与缓存", async () => {
  await visit("safe");
  const initial = view("safe")!;
  expect(initial.textContent).toContain("保险箱明文");
  await visit("home");
  expect(initial.isConnected).toBe(false);
  expect(cache.getQueryData(queryKey("demo", "safe.status"))).toBeUndefined();
  await visit("safe");
  const old = view("safe")!;
  const key = queryKey("demo", "safe.entries.list");
  cache.setQueryData(key, "保险箱明文");
  locked = true;
  act(() => Socket.current.emit("safe.locked"));
  expect(old.isConnected).toBe(false);
  expect(host.textContent).not.toContain("保险箱明文");
  expect(cache.getQueryData(key)).toBeUndefined();
  await act(tick);
  expect(view("safe")?.textContent).toContain("已锁定");
});
test.each(["resync", "knowledge.policyChanged", "logout", "identity", "vault"])(
  "%s 清除旧主体隐藏正文和查询",
  async (kind) => {
    await visit("notes");
    const previous = view("notes")!;
    await visit("home");
    const oldCache = cache;
    expect(previous.textContent).toContain("受限正文");
    expect(previous.closest("[inert]")).toBeTruthy();
    note = "已撤权";
    if (kind === "logout") act(() => browserSessionLifetime(endpoint)!.abort());
    else if (kind === "vault" || kind === "identity") {
      endpoint = {
        ...endpoint,
        vaultId: kind === "vault" ? "new" : "demo",
        host: { kind: "browser", sessionId: "two", draftScopeId: "two", generation: "2" },
      };
      await render();
    } else act(() => Socket.current.emit(kind));
    expect(previous.isConnected).toBe(false);
    expect(host.textContent).not.toContain("受限正文");
    expect(oldCache.getQueryData(queryKey("demo", "notes.read"))).toBeUndefined();
    await act(tick);
    expect(host.textContent).not.toContain("受限正文");
  },
);
