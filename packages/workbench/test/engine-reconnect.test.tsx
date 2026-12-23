// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { EngineProvider, useCapability } from "../src/engine-client/react.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

test("首次订阅补上首读后的变更，重连无需重放也能用原身份重读列表、依赖图和回执", async () => {
  const sockets: Socket[] = [];
  class Socket {
    onopen?: () => void;
    onclose?: () => void;
    onmessage?: (message: { data: string }) => void;
    constructor(readonly url: string) {
      sockets.push(this);
    }
    close() {
      this.onclose?.();
    }
  }
  const endpoint = {
    baseUrl: "http://127.0.0.1:1",
    host: { kind: "desktop" as const, token: "t" },
    vaultId: "vault-a",
  };
  const task = "task-a";
  const receipt = { taskId: task, dispatchId: "dispatch-a" };
  const requests = vi.fn(async (_url: string, options: RequestInit) => {
    const { capability, input } = JSON.parse(String(options.body)) as { capability: string; input: unknown };
    const data =
      capability === "tasks.list"
        ? [{ id: task, folderId: connected ? "folder-b" : null }]
        : capability === "tasks.dependencies.graph"
          ? { graphVersion: connected ? "v2" : "v1" }
          : { ...receipt, state: connected ? "running" : beforeSubscription ? "queued" : "pending", input };
    return new Response(JSON.stringify({ ok: true, data }));
  });
  let connected = false;
  let beforeSubscription = false;
  function Snapshot() {
    const list = useCapability("tasks.list", { category: "all" });
    const graph = useCapability("tasks.dependencies.graph");
    const original = useCapability("tasks.dispatch.read", receipt);
    return <output>{JSON.stringify([list.data, graph.data, original.data])}</output>;
  }

  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("fetch", requests);
  vi.useFakeTimers();
  const element = document.createElement("div");
  const root = createRoot(element);
  try {
    await act(async () =>
      root.render(
        <EngineProvider endpoint={endpoint}>
          <Snapshot />
        </EngineProvider>,
      ),
    );
    await act(() => vi.advanceTimersByTimeAsync(20));
    expect(element.textContent).toContain("pending");
    const mounted = element.firstChild;
    sockets[0]!.onopen?.();
    beforeSubscription = true;
    await act(async () => {
      sockets[0]!.onmessage?.({ data: JSON.stringify({ type: "hello", seq: 7, epoch: "epoch-a" }) });
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(element.textContent).toContain("queued");
    expect(element.firstChild).toBe(mounted);
    sockets[0]!.close();
    connected = true;
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(sockets).toHaveLength(2);
    expect(new URL(sockets[1]!.url).searchParams.get("lastSeq")).toBe("7");
    await act(async () => {
      sockets[1]!.onopen?.();
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(JSON.parse(element.textContent!)).toEqual([
      [{ id: task, folderId: "folder-b" }],
      { graphVersion: "v2" },
      { ...receipt, state: "running", input: receipt },
    ]);
    expect(element.firstChild).toBe(mounted);
    const bodies = requests.mock.calls.map(([, options]) => JSON.parse(String(options.body)));
    expect(bodies.filter(({ capability }) => capability === "tasks.dispatch.read").map(({ input }) => input)).toEqual([
      receipt,
      receipt,
      receipt,
    ]);
    expect(bodies.every((body) => !("idempotencyKey" in body) && !("intentKey" in body))).toBe(true);
  } finally {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
