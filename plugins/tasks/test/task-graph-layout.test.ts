import { afterEach, expect, test, vi } from "vitest";
import { layout } from "../src/ui/graph-layout.js";

const node = { width: 184, height: 60 };
const ids = ["a", "b", "c", "lone"];
const edges: [string, string][] = [
  ["a", "b"],
  ["b", "c"],
];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("没有 Worker 的环境回退到同线程排版：横排按层向右，竖排按层向下，每条依赖由直线段组成", async () => {
  const across = await layout(ids, edges, node, true, new AbortController().signal);
  expect(across.at.get("b")!.x).toBeGreaterThan(across.at.get("a")!.x);
  expect(across.at.get("c")!.x).toBeGreaterThan(across.at.get("b")!.x);
  expect(across.node).toEqual(node);
  expect([...across.paths.keys()].sort()).toEqual(["a>b", "b>c"]);
  expect(across.paths.get("a>b")).toMatch(/^M[\d. -]+( L[\d. -]+)+$/);
  const down = await layout(ids, edges, node, false, new AbortController().signal);
  expect(down.at.get("b")!.y).toBeGreaterThan(down.at.get("a")!.y);
  expect(down.at.get("b")!.x).toBe(down.at.get("a")!.x);
  expect(down.height).toBeGreaterThan(across.height);
});

test.each([
  { across: true, gap: 26 },
  { across: false, gap: 20 },
])("三节点链应用原型的 14px 内边距及 $gap px 间距", async ({ across, gap }) => {
  const size = { width: across ? 150 : 116, height: 54 };
  const result = await layout(["a", "b", "c"], edges, size, across, new AbortController().signal);
  expect(result.at.get("a")).toEqual({ x: 14, y: 14 });
  const axis = across ? "x" : "y";
  const step = (across ? size.width : size.height) + gap;
  expect(result.at.get("b")![axis]).toBeCloseTo(14 + step);
  expect(result.at.get("c")![axis]).toBeCloseTo(14 + step * 2);
  expect(across ? result.width : result.height).toBeCloseTo(28 + step * 2 + (across ? size.width : size.height));
});

// ELK's real message protocol is shared by the bundled implementation and the worker.
async function fakeWorkers() {
  const { default: Bundled } = await import("elkjs/lib/elk.bundled.js");
  const elk = new Bundled();
  const workers: FakeWorker[] = [];
  class FakeWorker extends EventTarget {
    onmessage: ((event: MessageEvent) => void) | null = null;
    private answerLayout: (() => Promise<void>) | undefined;
    terminate = vi.fn();

    constructor(readonly url: string) {
      super();
      workers.push(this);
    }

    postMessage(message: { id: number; cmd: string; graph?: never }) {
      const reply = (data: unknown) =>
        this.onmessage?.(new MessageEvent("message", { data: { id: message.id, data } }));
      if (message.cmd === "register") reply(undefined);
      else this.answerLayout = async () => reply(await elk.layout(message.graph!));
    }

    complete() {
      return this.answerLayout!();
    }
  }
  vi.stubGlobal("Worker", FakeWorker);
  return workers;
}

test("两个图有各自的 Worker，取消 A 会结算其 promise，B 仍能完成", async () => {
  const workers = await fakeWorkers();
  const a = new AbortController();
  const b = new AbortController();
  const leaving = layout(ids, edges, node, true, a.signal);
  const entering = layout(ids, edges, node, false, b.signal);
  expect(workers.map(({ url }) => url)).toEqual([
    expect.stringContaining("elk-worker.min.js"),
    expect.stringContaining("elk-worker.min.js"),
  ]);
  const cancelled = expect(leaving).rejects.toMatchObject({ name: "AbortError" });
  a.abort();
  await cancelled;
  expect(workers[0]!.terminate).toHaveBeenCalledOnce();
  expect(workers[1]!.terminate).not.toHaveBeenCalled();
  await workers[1]!.complete();
  const result = await entering;
  expect(result.at.get("c")!.y).toBeGreaterThan(result.at.get("a")!.y);
  expect(workers[1]!.terminate).toHaveBeenCalledOnce();
});

test.each(["error", "messageerror"] as const)("Worker 异步 %s 事件触发同线程排版", async (event) => {
  const workers = await fakeWorkers();
  const pending = layout(ids, edges, node, true, new AbortController().signal);
  workers[0]!.dispatchEvent(new Event(event, { cancelable: true }));
  const result = await pending;
  expect(workers[0]!.terminate).toHaveBeenCalledOnce();
  expect(result.at.get("b")!.x).toBeGreaterThan(result.at.get("a")!.x);
});

// 回退路径在主线程加载完整 ELK 包；全量单测并行时加载可超过默认 5 秒。
test("静默 Worker 超时后回退，含环的关系仍能排版并保留两条边", async () => {
  const workers = await fakeWorkers();
  vi.useFakeTimers();
  const pending = layout(
    ["a", "b"],
    [
      ["a", "b"],
      ["b", "a"],
    ],
    node,
    true,
    new AbortController().signal,
  );
  let settled = false;
  void pending.finally(() => {
    settled = true;
  });
  await vi.advanceTimersByTimeAsync(10_000);
  // 回退的 ELK 包何时加载完取决于机器负载，它在假时钟下排的计时器要继续推进，直到排版结束。
  await vi.waitFor(() => expect(settled).toBe(true), { timeout: 25_000, interval: 20 });
  vi.useRealTimers();
  const result = await pending;
  expect(workers[0]!.terminate).toHaveBeenCalledOnce();
  expect([...result.at.keys()]).toEqual(expect.arrayContaining(["a", "b"]));
  expect([...result.paths.values()]).toEqual([expect.stringMatching(/^M/), expect.stringMatching(/^M/)]);
}, 30_000);
