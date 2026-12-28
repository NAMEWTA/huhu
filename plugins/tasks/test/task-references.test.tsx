// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { RichEditorPort } from "@huhu/editor/rich";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserSessionLifetime, type EngineEndpoint } from "../../../packages/workbench/src/engine-client/client.js";
import { EngineProvider, useCapability, useQueryClient } from "../../../packages/workbench/src/engine-client/react.js";
import { queryKey } from "../../../packages/workbench/src/engine-client/query.js";
import type { ReferenceIndex } from "../../../packages/workbench/src/resources/useReferenceIndex.js";
import { TaskRelatedReferences } from "../src/ui/TaskReferenceRows.js";
import { TaskReferenceScope } from "../src/ui/TaskReferences.js";
import { TaskMarkdownInput, TaskMarkdownView } from "../src/ui/compact.js";
import { deferred } from "./ui-task-fixture.js";

vi.mock("@huhu/workbench", async () => ({
  ...(await import("../../../packages/workbench/src/engine-client/client.js")),
  ...(await import("../../../packages/workbench/src/engine-client/react.js")),
  ...(await import("../../../packages/workbench/src/engine-client/query.js")),
  ...(await import("../../../packages/workbench/src/resources/useReferenceIndex.js")),
}));
vi.mock("@huhu/editor/reading", () => ({ CompactMarkdownReader: () => null }));
type Input = {
  id: string;
  onPort(port: RichEditorPort | null): void;
  referenceSearch: ReferenceIndex["search"];
  pages: ReferenceIndex["pages"];
};
const fields = new Map<string, Input>();
vi.mock("@huhu/editor/rich", () => ({
  CompactMarkdownInput(props: Input) {
    fields.set(props.id, props);
    return <output>{props.pages.map(({ path }) => path)}</output>;
  },
  CompactMarkdownView({ pages, onOpenPath }: { pages: Input["pages"]; onOpenPath(path: string): void }) {
    return pages.map(({ path }) => (
      <button key={path} onClick={() => onOpenPath(path)}>
        {path}
      </button>
    ));
  },
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const endpointFor = (sessionId: string): EngineEndpoint => ({
  baseUrl: location.origin,
  vaultId: "vault",
  host: { kind: "browser", generation: "server", sessionId, draftScopeId: "key" },
});
const key = queryKey("vault", "vault.indexSnapshot");
const snapshot = (path: string) => ({ revision: 1, entries: [{ path, type: "file" }] });
const requests: { capability: string; input: unknown; signal: AbortSignal; finish(path: string): void }[] = [];
let endpoint: EngineEndpoint;
let root: ReturnType<typeof createRoot>;
let element: HTMLElement;
let qc: ReturnType<typeof useQueryClient>;

class Socket {
  static current: Socket;
  sequence = 0;
  onmessage?: (message: { data: string }) => void;
  constructor() {
    Socket.current = this;
  }
  close() {}
}
function emit(type: string) {
  Socket.current.onmessage!({
    data: JSON.stringify({ type, vaultId: "vault", seq: ++Socket.current.sequence, payload: {} }),
  });
}
function Client() {
  qc = useQueryClient();
  return null;
}
function Reminder({ id }: { id: string }) {
  useCapability("automations.plans.list", { limit: 20, reminderTaskId: id });
  return null;
}
const port = {} as RichEditorPort;
const onPort = vi.fn();
const input = (id: string) => <TaskMarkdownInput key={id} id={id} value="" onChange={() => {}} onPort={onPort} />;
const connect = (id: string) => act(() => fields.get(id)!.onPort(port));
const settle = (ms = 20) => act(() => vi.advanceTimersByTimeAsync(ms));
async function render(children: ReactNode, active = true) {
  await act(async () => {
    root.render(
      <EngineProvider endpoint={endpoint}>
        <Client />
        <TaskReferenceScope active={active}>{children}</TaskReferenceScope>
      </EngineProvider>,
    );
  });
  await act(async () => {
    await import("@huhu/editor/rich");
  });
  await settle();
}
async function finish(index: number, path: string) {
  await act(async () => {
    requests[index]!.finish(path);
    await vi.advanceTimersByTimeAsync(20);
  });
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("fetch", (_url: string, options: RequestInit) => {
    if (String(_url).endsWith("/api/v1/capabilities?view=names")) return Promise.resolve(new Response("[]"));
    const { capability, input } = JSON.parse(String(options.body)) as { capability: string; input: unknown };
    // Intentionally allow late responses after abort to exercise Query cancellation.
    const response = deferred<Response>();
    requests.push({
      capability,
      input,
      signal: options.signal!,
      finish: (path) => response.resolve(new Response(JSON.stringify({ ok: true, data: snapshot(path) }))),
    });
    return response.promise;
  });
  vi.useFakeTimers();
  endpoint = endpointFor("first");
  element = document.createElement("div");
  root = createRoot(element);
  await render(null);
});
afterEach(() => {
  act(() => root.unmount());
  qc.clear();
  fields.clear();
  onPort.mockClear();
  requests.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("正文和评论有端口才读取，关闭后换行复用在途请求，已挂载的补全和双链跟随缓存更新", async () => {
  await render([input("body"), input("comment")]);
  const body = fields.get("body")!;
  expect(requests).toHaveLength(0);
  connect("body");
  connect("comment");
  expect(onPort).toHaveBeenCalledWith(port);
  expect(requests).toMatchObject([{ capability: "vault.indexSnapshot", input: {} }]);
  act(() => body.onPort(null));
  expect(onPort).toHaveBeenLastCalledWith(null);
  expect(qc.getQueryCache().find({ queryKey: key })!.isActive()).toBe(true);
  await render(null);
  expect(qc.getQueryCache().find({ queryKey: key })!.isActive()).toBe(false);
  expect(requests[0]!.signal.aborted).toBe(false);
  await render(input("next"));
  const search = fields.get("next")!.referenceSearch;
  connect("next");
  expect(requests).toHaveLength(1);
  await finish(0, "a.md");
  expect(search("a")).toEqual([{ path: "a.md", kind: "file" }]);
  expect(element.textContent).toBe("a.md");
  act(() => {
    qc.setQueryData(key, snapshot("b.md"));
  });
  await settle();
  expect(fields.get("next")!.referenceSearch).toBe(search);
  expect(search("b")[0]?.path).toBe("b.md");
  expect(element.textContent).toBe("b.md");
  act(() => fields.get("next")!.onPort(null));
  expect(search("")).toEqual([]);
});

test("只读链接无需端口，过期刷新在换行期间不中断，连续变更仅补读一次，无读者时只标陈旧", async () => {
  const open = vi.fn();
  const view = <TaskMarkdownView id="read" value="[[a.md]]" onOpen={open} />;
  await render(view);
  await finish(0, "a.md");
  element.querySelector("button")!.click();
  expect(open).toHaveBeenCalledWith("a.md");
  await render(null);
  await settle(5_001);
  await render(view);
  expect(requests).toHaveLength(2);
  await render(null);
  await render(input("another"));
  connect("another");
  expect(requests[1]!.signal.aborted).toBe(false);
  act(() => {
    emit("vault.dirChanged");
    emit("vault.dirChanged");
  });
  expect(requests).toHaveLength(2);
  await finish(1, "b.md");
  expect(requests).toHaveLength(3);
  await finish(2, "c.md");
  expect(element.textContent).toBe("c.md");
  await render(null);
  act(() => emit("vault.dirChanged"));
  await settle();
  expect(requests).toHaveLength(3);
  expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
});

test("不同任务的提醒独立取消，显式取消、非活动面板及离开工作台均释放索引读取", async () => {
  await render(<Reminder id="a" />);
  await render(<Reminder id="b" />);
  await render(input("body"));
  expect(requests.map(({ input, signal }) => [input, signal.aborted])).toEqual([
    [{ limit: 20, reminderTaskId: "a" }, true],
    [{ limit: 20, reminderTaskId: "b" }, true],
  ]);
  connect("body");
  await act(async () => {
    await qc.cancelQueries({ queryKey: key, exact: true });
  });
  expect(requests[2]!.signal.aborted).toBe(true);
  await render(input("body"), false);
  await render(input("body"));
  await render(input("body"), false);
  expect(requests[3]!.signal.aborted).toBe(true);
  await render(input("body"));
  await render(null);
  expect(requests[4]!.signal.aborted).toBe(false);
  act(() => root.render(null));
  expect(requests[4]!.signal.aborted).toBe(true);
});

test("浏览器重同步清退旧结果后原编辑器重新订阅，撤权中断旧读并清空候选", async () => {
  await render(input("body"));
  const search = fields.get("body")!.referenceSearch;
  connect("body");
  await finish(0, "private.md");
  act(() => emit("vault.dirChanged"));
  act(() => emit("resync"));
  expect(requests[1]!.signal.aborted).toBe(true);
  expect(search("")).toEqual([]);
  expect(element.textContent).toBe("");
  await finish(2, "public.md");
  await finish(1, "late.md");
  expect(search("")[0]?.path).toBe("public.md");
  act(() => emit("vault.dirChanged"));
  act(() => {
    emit("knowledge.policyChanged");
    // A selection can run before React commits the cleared list.
    expect(search("")).toEqual([]);
  });
  expect(requests[3]!.signal.aborted).toBe(true);
  expect(element.textContent).toBe("");
  expect(requests).toHaveLength(5);
  expect(requests[4]!.signal.aborted).toBe(false);
  await finish(4, "allowed.md");
  await finish(3, "old.md");
  expect(element.textContent).toBe("allowed.md");
  expect(search("")[0]?.path).toBe("allowed.md");
});

test("同库切换连接和会话均隔离旧快照，冻结和关闭期间不重发", async () => {
  await render(input("body"));
  const search = fields.get("body")!.referenceSearch;
  connect("body");
  await finish(0, "first.md");
  act(() => emit("vault.dirChanged"));
  const original = qc;
  endpoint = endpointFor("second");
  await render(input("body"));
  expect(qc).not.toBe(original);
  expect(requests[1]!.signal.aborted).toBe(true);
  expect(search("")).toEqual([]);
  // Each engine generation mounts a fresh editor. Old completion callbacks
  // stay empty, even after a late response and a successful read on the new one.
  function reconnect() {
    const next = fields.get("body")!.referenceSearch;
    expect(next("")).toEqual([]);
    connect("body");
    return next;
  }
  const second = reconnect();
  await finish(2, "second.md");
  await finish(1, "late.md");
  expect(second("")[0]?.path).toBe("second.md");
  expect(search("")).toEqual([]);
  endpoint = endpointFor("second");
  await render(input("body"));
  expect(second("")).toEqual([]);
  const frozen = reconnect();
  act(() => browserSessionLifetime(endpoint)!.abort());
  expect(requests[3]!.signal.aborted).toBe(true);
  await finish(3, "frozen.md");
  expect(frozen("")).toEqual([]);
  expect(requests).toHaveLength(4);
  endpoint = endpointFor("third");
  await render(input("body"));
  const closed = reconnect();
  act(() => emit("engine.closing"));
  expect(requests[4]!.signal.aborted).toBe(true);
  await finish(4, "closed.md");
  expect(closed("")).toEqual([]);
  expect(requests).toHaveLength(5);
  act(() => emit("hello"));
  await settle();
  expect(closed("")).toEqual([]);
  expect(requests).toHaveLength(5);
  endpoint = endpointFor("fourth");
  await render(input("body"));
  const reopened = reconnect();
  await finish(5, "reopened.md");
  expect(reopened("")[0]?.path).toBe("reopened.md");
  for (const stale of [search, second, frozen, closed]) expect(stale("")).toEqual([]);
});

test("可写任务仍需知识库开放引用新建，撤权会中止核对并保留现有目标跳转", async () => {
  const open = vi.fn();
  const path = "项目/新笔记.md";
  const existing = "项目/已有笔记.mdx";
  const references = [path, existing].map((target) => ({
    path: target,
    exists: false,
    kind: "file" as const,
    from: "task",
  }));
  const button = (label: string) =>
    [...element.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
  const grant = async (enabled: boolean) => {
    act(() => {
      qc.setQueriesData(
        { queryKey: ["vault", "capabilities.discovered"] },
        enabled ? [{ name: "notes.referenceCreate" }] : [],
      );
    });
    await settle();
  };
  await render(<TaskRelatedReferences references={references} onOpen={open} canCreate />);
  expect(button("核对新建笔记")).toBeUndefined();
  await finish(0, existing);
  expect(button(existing)).toBeTruthy();
  expect(button("核对新建笔记")).toBeUndefined();
  await grant(true);
  act(() => button("核对新建笔记")!.click());
  expect(requests[1]).toMatchObject({ capability: "notes.referenceCreate", input: { action: "prepare", path } });
  await grant(false);
  expect(requests[1]!.signal.aborted).toBe(true);
  expect(button("核对新建笔记")).toBeUndefined();
  act(() => button(existing)!.click());
  expect(open).toHaveBeenCalledWith(existing, expect.any(Function));
  expect(requests).toHaveLength(2);
});
