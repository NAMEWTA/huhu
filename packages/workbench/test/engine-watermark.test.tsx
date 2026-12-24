// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserSessionLifetime, EngineClient, type EngineEndpoint } from "../src/engine-client/client.js";
import {
  EngineProvider,
  useCapability,
  useDiscoveredCapabilities,
  useEngine,
  useEngineEvents,
  useQueryClient,
} from "../src/engine-client/react.js";
import { queryKey } from "../src/engine-client/query.js";
import { DocumentSession } from "../../../plugins/notes/src/ui/documents/DocumentSession.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
class Socket {
  static all: Socket[] = [];
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: (message: { data: string }) => void;
  constructor(readonly url: string) {
    Socket.all.push(this);
  }
  send(type: string, seq: number, epoch = "a") {
    this.onmessage?.({ data: JSON.stringify({ type, epoch, seq, vaultId: "v", payload: {} }) });
  }
  close() {
    this.onclose?.();
  }
}
let root: ReturnType<typeof createRoot>;
let element: HTMLElement;
let calls: string[];
let seq: number;
let epoch: string;
let wait: Promise<void> | undefined;
let cache: ReturnType<typeof useQueryClient>;
let endpoint: EngineEndpoint;
const policy = vi.fn();
function Read({ client }: { client: EngineClient }) {
  expect(useEngine()).toBe(client);
  cache = useQueryClient();
  const a = useCapability<number>("tasks.list", { category: "completed" });
  const b = useCapability<number>("settings.get");
  useCapability<number>("settings.get");
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged") policy();
  });
  return (
    <output>
      {a.data}/{b.data}
    </output>
  );
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  Socket.all = [];
  endpoint = {
    baseUrl: "http://fixture.test",
    vaultId: "v",
    host: { kind: "browser", sessionId: "test", generation: "1", draftScopeId: "test" },
  };
  calls = [];
  seq = 4;
  epoch = "a";
  wait = undefined;
  policy.mockClear();
  element = document.createElement("div");
  root = createRoot(element);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const tick = () => vi.advanceTimersByTimeAsync(20);
async function start() {
  const client = new EngineClient(endpoint, async (_url, init) => {
    const { capability } = JSON.parse(String(init?.body)) as { capability: string };
    calls.push(capability);
    const mark = seq;
    const generation = epoch;
    if (capability === "tasks.list") await wait;
    return new Response(JSON.stringify({ ok: true, data: mark }), {
      headers: { "x-huhu-event-epoch": generation, "x-huhu-event-seq": String(mark) },
    });
  });
  await act(async () =>
    root.render(
      <EngineProvider client={client}>
        <Read client={client} />
      </EngineProvider>,
    ),
  );
  await act(tick);
  const socket = Socket.all.at(-1)!;
  socket.onopen?.();
  return socket;
}
async function emit(socket: Socket, type: string) {
  await act(async () => {
    socket.send(type, seq, epoch);
    await tick();
  });
}
test.each(["same", "midnight", "late", "wake", "server"])(
  "日期投影 %s 按业务日补读，无关已覆盖键不重读",
  async (mode) => {
    vi.setSystemTime(new Date("2026-12-23T23:59:59Z"));
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const client = new EngineClient(endpoint, async (_url, init) => {
      const { capability, input } = JSON.parse(String(init?.body));
      const name = capability + (input?.category ?? "");
      calls.push(name);
      const today = new Date().getUTCDate() === 23;
      const data =
        capability === "settings.get"
          ? { dateTime: { zone: "UTC" } }
          : capability === "home.habits.get"
            ? { done: today }
            : capability === "home.focus.get"
              ? { completedToday: today ? 2 : 0 }
              : capability === "home.summary"
                ? { tasksToday: today ? 1 : 2 }
                : today
                  ? "A"
                  : "B";
      if (mode === "late" && today && capability !== "settings.get") await gate;
      return new Response(JSON.stringify({ ok: true, data }), {
        headers: { "x-huhu-event-epoch": epoch, "x-huhu-event-seq": String(seq) },
      });
    });
    function Reads() {
      useCapability("settings.get");
      useCapability("tasks.list", { category: "completed" });
      const a = useCapability<{ done: boolean }>("home.habits.get").data;
      const b = useCapability<{ completedToday: number }>("home.focus.get").data;
      const c = useCapability<{ tasksToday: number }>("home.summary").data;
      const d = useCapability<string>("tasks.list").data;
      const e = useCapability<string>("tasks.list", { category: "today" }).data;
      return <output>{[a?.done, b?.completedToday, c?.tasksToday, d, e].join("/")}</output>;
    }
    await act(async () =>
      root.render(
        <EngineProvider client={client}>
          <Reads />
        </EngineProvider>,
      ),
    );
    await act(tick);
    const socket = Socket.all[0]!;
    if (mode === "midnight" || mode === "late") vi.setSystemTime(new Date("2026-12-24T00:00:01Z"));
    await emit(socket, "hello");
    await act(async () => {
      release();
      await tick();
    });
    if (mode === "wake") {
      vi.setSystemTime(new Date("2026-12-24T00:00:01Z"));
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
        document.dispatchEvent(new Event("visibilitychange"));
        await tick();
      });
    }
    if (mode === "server")
      for (let n = 0; n < 2; n++)
        await act(async () => {
          socket.onmessage?.({
            data: JSON.stringify({ type: "heartbeat", seq, epoch, serverNowMs: Date.now() + 10000 }),
          });
          await tick();
        });
    expect(element.textContent).toBe(mode === "same" || mode === "server" ? "true/2/1/A/A" : "false/0/2/B/B");
    for (const name of ["settings.get", "tasks.listcompleted"]) expect(calls.filter((c) => c === name)).toHaveLength(1);
    for (const name of ["home.habits.get", "home.focus.get", "home.summary", "tasks.list", "tasks.listtoday"])
      expect(
        calls.filter((c) => c === name),
        name,
      ).toHaveLength(mode === "wake" || mode === "server" ? 3 : 2);
  },
);

test("无效时区显式唤醒补读、心跳不轮询，时区切换恢复后不重复刷新", async () => {
  let zone = "invalid";
  const client = new EngineClient(endpoint, async (_url, init) => {
    const { capability } = JSON.parse(String(init?.body));
    calls.push(capability);
    const data = capability === "settings.get" ? { dateTime: { zone } } : zone;
    return new Response(JSON.stringify({ ok: true, data }), {
      headers: { "x-huhu-event-epoch": epoch, "x-huhu-event-seq": String(seq) },
    });
  });
  function Reads() {
    useCapability("settings.get");
    useCapability("notes.list");
    const task = useCapability<string>("tasks.read", { id: "1" });
    return <output>{task.data}</output>;
  }
  await act(async () =>
    root.render(
      <EngineProvider client={client}>
        <Reads />
      </EngineProvider>,
    ),
  );
  await act(tick);
  const socket = Socket.all[0]!;
  const frame = async (type: string, payload = {}) =>
    act(async () => {
      socket.onmessage?.({
        data: JSON.stringify({ type, payload, vaultId: "v", epoch, seq, serverNowMs: Date.now() }),
      });
      await tick();
    });
  await frame("hello");
  calls = [];
  await frame("heartbeat");
  await frame("heartbeat");
  expect(calls).toEqual([]);
  await act(async () => {
    window.dispatchEvent(new Event("pageshow"));
    await tick();
  });
  expect(calls).toEqual(["tasks.read"]);
  calls = [];
  seq++;
  zone = "Asia/Taipei";
  await frame("entity.changed", { kind: "settings", id: "date-time-zone" });
  await frame("heartbeat");
  expect(calls.sort()).toEqual(["notes.list", "settings.get", "tasks.read"]);
  expect(element.textContent).toBe(zone);
});

test("核对水印期间新登记的读取者从下一次通知开始", () => {
  const client = new EngineClient(endpoint);
  const late = vi.fn();
  client.onSnapshot(() => client.onSnapshot(late));
  client.reconcileSnapshot({ epoch: "a", seq: 4 });
  expect(late).not.toHaveBeenCalled();
  const next = { epoch: "a", seq: 5 };
  client.reconcileSnapshot(next);
  expect(late.mock.calls).toEqual([[next]]);
});

test("同水印首连及健康焦点不重读，一个客户端共享外观缓存", async () => {
  const socket = await start();
  await emit(socket, "hello");
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    await tick();
  });
  expect(element.textContent).toBe("4/4");
  expect(calls).toEqual(["tasks.list", "settings.get"]);
});
test("HTTP 后、WS 前写入，首连补齐最新状态", async () => {
  const socket = await start();
  expect(element.textContent).toBe("4/4");
  seq++;
  await emit(socket, "hello");
  expect(element.textContent).toBe("5/5");
  expect(calls).toHaveLength(4);
});
test.each([true, false])("首读仍在途，迟到水印匹配时不补读，落后时跟读一次 (写入 %s)", async (changed) => {
  let release!: () => void;
  wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const socket = await start();
  if (changed) seq++;
  await emit(socket, "hello");
  expect(calls.filter((c) => c === "tasks.list")).toHaveLength(1);
  await act(async () => {
    release();
    await tick();
  });
  expect(element.textContent).toBe(seq + "/" + seq);
  expect(calls.filter((c) => c === "tasks.list")).toHaveLength(changed ? 2 : 1);
});
test("换代、断连后焦点、重连、撤权 resync 与退出均清敏", async () => {
  const socket = await start();
  const key = queryKey("v", "notes.read");
  const put = () => cache.setQueryData(key, "restricted");
  const cleared = () => expect(cache.getQueryData(key)).toBeUndefined();
  put();
  epoch = "b";
  seq = 0;
  await emit(socket, "hello");
  cleared();
  expect(element.textContent).toBe("0/0");
  put();
  seq++;
  socket.close();
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
    await tick();
  });
  cleared();
  expect(element.textContent).toBe("1/1");
  put();
  seq++;
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
    Socket.all[1]!.onopen?.();
    await tick();
  });
  cleared();
  expect(element.textContent).toBe("2/2");
  put();
  seq++;
  await emit(Socket.all[1]!, "resync");
  cleared();
  expect(element.textContent).toBe("3/3");
  expect(policy).toHaveBeenCalledTimes(2);
  put();
  await act(async () => browserSessionLifetime(endpoint)!.abort());
  cleared();
  expect(element.textContent).toBe("");
});
test("心跳过期后可见性恢复立即重拉，旧连接迟到消息无效", async () => {
  const socket = await start();
  await emit(socket, "hello");
  seq++;
  await act(async () => {
    vi.setSystemTime(Date.now() + 40_000);
    document.dispatchEvent(new Event("visibilitychange"));
    await tick();
  });
  expect(element.textContent).toBe("5/5");
  await emit(socket, "resync");
  expect(calls).toHaveLength(4);
});

test.each(["unchanged", "pending", "clean", "dirty"])("首连门控真实 DocumentSession 和首页摘要 %s", async (mode) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const engine = new EngineClient(endpoint, async (_url, init) => {
    const { capability } = JSON.parse(String(init?.body));
    calls.push(capability);
    const version = String(seq);
    const data =
      capability === "notes.read" ? { text: "content" + version, path: "one.md", version } : "content" + version;
    if (capability === "notes.read" && version === "4") await gate;
    return new Response(JSON.stringify({ ok: true, data }), {
      headers: { "x-huhu-event-epoch": epoch, "x-huhu-event-seq": version },
    });
  });
  function Summary() {
    return <output>{useCapability<string>("home.summary").data}</output>;
  }
  const doc = new DocumentSession({
    engine,
    id: { vaultId: "v", path: "one.md", epoch: 1 },
    autosave: () => false,
    pollMs: 0,
    browserDraft: { read: () => null, write: () => "d", discard: () => {} },
  });
  try {
    const loading = doc.load();
    await act(async () =>
      root.render(
        <EngineProvider client={engine}>
          <Summary />
        </EngineProvider>,
      ),
    );
    await act(tick);
    if (mode !== "pending") {
      release();
      await loading;
      expect(doc.getSnapshot().text).toBe("content4");
    }
    if (mode === "dirty") doc.setText("local draft");
    if (mode !== "unchanged") seq++;
    await emit(Socket.all[0]!, "hello");
    release();
    await loading;
    await act(tick);
    expect(element.textContent).toBe("content" + seq);
    expect(calls.filter((name) => name === "notes.read")).toHaveLength(mode === "unchanged" ? 1 : 2);
    expect(calls.filter((name) => name === "home.summary")).toHaveLength(2);
    if (mode === "dirty")
      expect(doc.getSnapshot()).toMatchObject({ text: "local draft", hasUnsaved: true, state: "conflict" });
    else expect(doc.getSnapshot().text).toBe("content" + seq);
  } finally {
    doc.releaseResources();
  }
});

test("N+1 插件事件在无初值首读后补读一次，未证明事件覆盖的查询同水印仍定向读取", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const engine = new EngineClient(endpoint, async (url, init) => {
    const name = new URL(String(url)).pathname.endsWith("/capabilities")
      ? "capabilities.discovered"
      : JSON.parse(String(init?.body)).capability;
    calls.push(name);
    const mark = seq;
    if (name !== "storage.stats" && mark === 4) await gate;
    const data = name === "capabilities.discovered" ? [{ name: "active" + mark }] : { ok: true, data: mark };
    return new Response(JSON.stringify(data), {
      headers: { "x-huhu-event-epoch": epoch, "x-huhu-event-seq": String(mark) },
    });
  });
  function List() {
    const list = useCapability<number>("plugins.list");
    const disco = useDiscoveredCapabilities();
    const storage = useCapability<number>("storage.stats");
    return (
      <output>
        {list.data}/{disco.data?.[0]?.name}/{storage.data}
      </output>
    );
  }
  await act(async () =>
    root.render(
      <EngineProvider client={engine}>
        <List />
      </EngineProvider>,
    ),
  );
  await act(tick);
  const socket = Socket.all[0]!;
  await emit(socket, "hello");
  expect(calls.filter((x) => x === "storage.stats")).toHaveLength(2);
  seq++;
  await emit(socket, "plugin.stateChanged");
  await act(async () => {
    release();
    await tick();
  });
  expect(element.textContent).toBe("5/active5/4");
  for (const name of ["plugins.list", "capabilities.discovered"])
    expect(calls.filter((c) => c === name)).toHaveLength(2);
});

test("hello 后保险箱解锁，仍在等待的首次状态读取只追加一次新读", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const client = new EngineClient(endpoint, async () => {
    const mark = seq;
    calls.push(String(mark));
    if (mark === 4) await gate;
    return new Response(JSON.stringify({ ok: true, data: { locked: mark === 4 } }), {
      headers: { "x-huhu-event-epoch": epoch, "x-huhu-event-seq": String(mark) },
    });
  });
  function Status() {
    const safe = useCapability<{ locked: boolean }>("safe.status");
    return <output>{safe.data && (safe.data.locked ? "locked" : "unlocked")}</output>;
  }
  await act(async () =>
    root.render(
      <EngineProvider client={client}>
        <Status />
      </EngineProvider>,
    ),
  );
  await act(tick);
  const socket = Socket.all[0]!;
  await emit(socket, "hello");
  seq++;
  await emit(socket, "safe.unlocked");
  await act(async () => {
    release();
    await tick();
  });
  expect(calls).toEqual(["4", "5"]);
  expect(element.textContent).toBe("unlocked");
});
