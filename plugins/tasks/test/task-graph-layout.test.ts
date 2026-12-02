import { afterEach, expect, test, vi } from "vitest";
import { disposeLayout, layout } from "../src/ui/graph-layout.js";

const node = { width: 184, height: 60 };
const ids = ["a", "b", "c", "lone"];
const edges: [string, string][] = [
  ["a", "b"],
  ["b", "c"],
];

afterEach(async () => {
  await disposeLayout();
  vi.unstubAllGlobals();
});

test("没有 Worker 的环境回退到同线程排版：横排按层向右，竖排按层向下，每条依赖有曲线路径", async () => {
  const across = await layout(ids, edges, node, true);
  expect(across.at.get("b")!.x).toBeGreaterThan(across.at.get("a")!.x);
  expect(across.at.get("c")!.x).toBeGreaterThan(across.at.get("b")!.x);
  expect(across.node).toEqual(node);
  expect([...across.paths.keys()].sort()).toEqual(["a>b", "b>c"]);
  expect(across.paths.get("a>b")).toMatch(/^M[\d. -]+ C/);
  const down = await layout(ids, edges, node, false);
  expect(down.at.get("b")!.y).toBeGreaterThan(down.at.get("a")!.y);
  expect(down.at.get("b")!.x).toBe(down.at.get("a")!.x);
  expect(down.height).toBeGreaterThan(across.height);
});

// 用同线程的 ELK 扮演 worker：按 ELK 的消息协议应答。
async function fakeWorker(behaviour: "ok" | "fail") {
  const { default: Bundled } = await import("elkjs/lib/elk.bundled.js");
  const elk = new Bundled();
  const log = { urls: [] as string[], terminated: 0 };
  class FakeWorker {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    constructor(url: string) {
      log.urls.push(String(url));
    }
    postMessage(message: { id: number; cmd: string; graph?: never; layoutOptions?: Record<string, string> }) {
      const reply = (payload: unknown) => setTimeout(() => this.onmessage?.({ data: { id: message.id, ...(payload as object) } }), 0);
      if (message.cmd === "register") return reply({ data: undefined });
      if (behaviour === "fail") return reply({ error: { message: "worker 崩溃" } });
      elk.layout(message.graph as never, { layoutOptions: message.layoutOptions as never }).then((data) => reply({ data }));
    }
    terminate() {
      log.terminated += 1;
    }
  }
  vi.stubGlobal("Worker", FakeWorker);
  return log;
}

test("有 Worker 时通过 Worker 排版，关闭关系图时终止它", async () => {
  const log = await fakeWorker("ok");
  const result = await layout(ids, edges, node, true);
  expect(log.urls).toHaveLength(1);
  expect(log.urls[0]).toContain("elk-worker.min.js");
  expect(result.at.get("c")!.x).toBeGreaterThan(result.at.get("a")!.x);
  await layout(ids, edges, node, false);
  expect(log.urls).toHaveLength(1);
  await disposeLayout();
  expect(log.terminated).toBe(1);
});

test("worker 排版失败时丢掉它，用同线程排版重试一次", async () => {
  const log = await fakeWorker("fail");
  const result = await layout(ids, edges, node, true);
  expect(log.urls).toHaveLength(1);
  expect(log.terminated).toBe(1);
  expect(result.at.get("b")!.x).toBeGreaterThan(result.at.get("a")!.x);
});
