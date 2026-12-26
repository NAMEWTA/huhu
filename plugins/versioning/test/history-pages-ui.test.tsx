// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

type Entry = { id: string; path: string; title: string; at: string; source: string; size: number };
type Page = { entries: Entry[]; next: string | null; snapshot: string };
type QueryFixture = { page: Page; updated: number };
const harness = vi.hoisted(() => ({
  pages: new Map<string, QueryFixture>(),
  event: undefined as ((event: { type: string }) => void) | undefined,
  engine: { vaultId: "fixture", connectionGeneration: 1 },
  call: vi.fn<
    (name: string, input: unknown, options?: { signal?: AbortSignal; write?: boolean }) => Promise<unknown>
  >(),
  reads: [] as { name: string; input: unknown }[],
}));
vi.mock("@huhu/workbench", () => ({
  CapabilityError: class extends Error {},
  host: () => ({}),
  requestOpenPath: vi.fn(),
  useEngine: () => ({ ...harness.engine, call: harness.call }),
  useEngineEvents: (handler: typeof harness.event) => {
    harness.event = handler;
  },
  useQueryClient: () => ({ invalidateQueries: async () => undefined }),
  useCapability: (
    name: string,
    input?: { path?: string; anchor?: string; entryId?: string },
    options?: { enabled?: boolean },
  ) => {
    if (options?.enabled !== false) harness.reads.push({ name, input });
    const fixture =
      name === "history.timelinePage" ? harness.pages.get(input?.path + ":" + (input?.anchor ?? "latest")) : undefined;
    const data =
      options?.enabled === false
        ? undefined
        : name === "history.timelinePage"
          ? fixture?.page
          : name === "history.timeline"
            ? input?.path === "一.md"
              ? rows(117, 117)
              : [row(800, "二.md")]
            : name === "notes.list"
              ? [
                  { path: "一.md", title: "一" },
                  { path: "二.md", title: "二" },
                ]
              : name === "notes.read"
                ? { text: "当前正文", version: "version1" }
                : name === "history.read"
                  ? { text: "历史 " + input?.entryId }
                  : name === "settings.get"
                    ? { dateTime: { zone: "UTC" } }
                    : undefined;
    return {
      data,
      dataUpdatedAt: fixture?.updated ?? 10,
      isSuccess: data !== undefined,
      isFetching: false,
      isPending: data === undefined,
      isError: false,
      error: null,
      refetch: async () => ({ data, isSuccess: data !== undefined }),
    };
  },
}));
const { FileHistory } = await import("../src/ui/FileHistory.js");
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const firstFile = "一.md";
const secondFile = "二.md";
const snap = "a".repeat(64);
const cursor2 = "11111111-1111-4111-8111-111111111111";
const cursor3 = "22222222-2222-4222-8222-222222222222";
const asId = (n: number) => n.toString(16).padStart(40, "0");
const row = (n: number, path = firstFile): Entry => ({
  id: asId(n),
  path,
  title: "版本 " + n,
  at: "2026-12-25T00:00:00Z",
  source: "checkpoint",
  size: 0,
});
const rows = (from: number, count: number, path = firstFile) =>
  Array.from({ length: count }, (_, i) => row(from - i, path));
const page = (entries: Entry[], next: string | null = null, snapshot = snap): Page => ({ entries, next, snapshot });
const setPage = (file: string, value: Page, updated = 10, anchor = "latest") =>
  harness.pages.set(file + ":" + anchor, { page: value, updated });

let root: ReturnType<typeof createRoot>;
let host: HTMLDivElement;
let target: string;
const view = () => (
  <MotionProvider preference="reduced">
    <FileHistory
      writable={false}
      pathTarget={target}
      onTarget={(next) => {
        target = next;
        root.render(view());
      }}
    />
  </MotionProvider>
);
const render = (next = target) =>
  act(() => {
    target = next;
    root.render(view());
  });
const entries = () => Array.from(host.querySelectorAll<HTMLButtonElement>('[data-testid="history-entry"]'));
const load = () => host.querySelector<HTMLButtonElement>('[data-testid="history-load-earlier"]');
const button = (name: string) =>
  Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.trim() === name);
const click = (el: HTMLButtonElement | undefined | null) => {
  expect(el).toBeTruthy();
  expect(el?.disabled).toBe(false);
  return act(async () => el!.click());
};
beforeEach(() => {
  harness.pages.clear();
  harness.call.mockReset();
  harness.reads = [];
  harness.engine = { vaultId: "fixture", connectionGeneration: 1 };
  harness.event = undefined;
  setPage(firstFile, page(rows(117, 50), cursor2));
  setPage(secondFile, page([row(800, secondFile)]));
  target = "history/file/" + firstFile;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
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
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

test("真实用户先看到50行，主动读第二、第三父页后仍能选中准确旧版、没有写请求", async () => {
  harness.call.mockResolvedValueOnce(page(rows(67, 50), cursor3)).mockResolvedValueOnce(page(rows(17, 17)));
  await render();
  expect(entries()).toHaveLength(50);
  expect(harness.call).not.toHaveBeenCalled();
  await click(load());
  expect(entries()).toHaveLength(100);
  expect(harness.call.mock.calls[0]?.slice(0, 2)).toEqual([
    "history.timelinePage",
    { path: firstFile, cursor: cursor2 },
  ]);
  expect(harness.call.mock.calls[0]?.[2]?.signal).toBeInstanceOf(AbortSignal);
  await click(load());
  expect(entries()).toHaveLength(117);
  expect(load()).toBeNull();
  expect(harness.call.mock.calls[1]?.slice(0, 2)).toEqual([
    "history.timelinePage",
    { path: firstFile, cursor: cursor3 },
  ]);
  const oldest = entries().at(-1)!;
  expect(oldest.textContent).toContain("版本 1");
  await click(oldest);
  expect(entries().at(-1)?.getAttribute("aria-current")).toBe("true");
  expect(button("与前一版")?.disabled).toBe(true);
  expect(harness.call.mock.calls.every(([, , options]) => options?.write !== true)).toBe(true);
});

test("切换文件时取消原分页，迟到的读回不能写进新的选择", async () => {
  let finish!: (value: Page) => void;
  harness.call.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await render();
  await click(load());
  const signal = harness.call.mock.calls[0]?.[2]?.signal;
  expect(signal).toBeInstanceOf(AbortSignal);
  expect(signal?.aborted).toBe(false);
  await render("history/file/" + secondFile);
  expect(signal?.aborted).toBe(true);
  expect(entries()).toHaveLength(1);
  expect(entries()[0]?.textContent).toContain("版本 800");
  await act(() => finish(page(rows(67, 50), cursor3)));
  expect(entries()).toHaveLength(1);
  expect(entries()[0]?.textContent).toContain("版本 800");
  expect(load()).toBeNull();
});

test("同 Engine 可见策略更新时原累计行先消失，确认新快照后不能使用旧游标", async () => {
  harness.call.mockResolvedValueOnce(page(rows(67, 50), cursor3));
  await render();
  await click(load());
  expect(entries()).toHaveLength(100);
  await act(() => harness.event?.({ type: "knowledge.policyChanged" }));
  expect(entries()).toHaveLength(0);
  expect(load()).toBeNull();
  setPage(firstFile, page([row(900)], null, "b".repeat(64)), 20);
  await render();
  expect(entries()).toHaveLength(1);
  expect(entries()[0]?.textContent).toContain("版本 900");
  expect(load()).toBeNull();
  expect(harness.call).toHaveBeenCalledTimes(1);
});

test("直接旧版路由使用真实锚定页，不把第一页末项错误当作直接旧版的前一版", async () => {
  const old = row(12);
  setPage(firstFile, page([old, row(11), row(10)], cursor3), 10, old.id);
  await render(["history", "revision", old.id, firstFile].join("/"));
  expect(entries()).toHaveLength(3);
  expect(entries()[0]?.getAttribute("aria-current")).toBe("true");
  expect(button("与前一版")?.disabled).toBe(false);
  expect(harness.reads).toContainEqual({ name: "history.timelinePage", input: { path: firstFile, anchor: old.id } });
  expect(harness.reads).toContainEqual({ name: "history.read", input: { path: firstFile, entryId: asId(11) } });
  await click(button("返回最新版本"));
  expect(entries()).toHaveLength(50);
  expect(entries()[0]?.textContent).toContain("版本 117");
  expect(harness.call).not.toHaveBeenCalled();
});

test("锚定查找未达目标时明确继续，不假报本文件没有历史", async () => {
  const target = row(7);
  setPage(firstFile, page([], cursor3), 10, target.id);
  harness.call.mockResolvedValueOnce(page([target, row(6)]));
  await render(["history", "revision", target.id, firstFile].join("/"));
  expect(entries()).toHaveLength(0);
  expect(load()?.textContent).toContain("继续查找更早版本");
  expect(host.textContent).not.toContain("输入名称后保存");
  await click(load());
  expect(entries()).toHaveLength(2);
  expect(entries()[0]?.getAttribute("aria-current")).toBe("true");
  expect(harness.call.mock.calls[0]?.slice(0, 2)).toEqual([
    "history.timelinePage",
    { path: firstFile, cursor: cursor3 },
  ]);
});
