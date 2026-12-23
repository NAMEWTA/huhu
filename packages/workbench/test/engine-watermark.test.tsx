// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserSessionLifetime, EngineClient, type EngineEndpoint } from "../src/engine-client/client.js";
import {
  EngineProvider,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
} from "../src/engine-client/react.js";
import { queryKey } from "../src/engine-client/query.js";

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
  const a = useCapability<number>("tasks.list");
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
  expect(policy).toHaveBeenCalledTimes(4);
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
