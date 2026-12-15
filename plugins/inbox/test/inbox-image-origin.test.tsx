// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, Suspense, useSyncExternalStore, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

interface Row {
  path: string;
  id: string;
  title: string;
  body: string;
  source: string;
  status: "pending" | "processed" | "dismissed";
  result: { kind: string; id: string } | null;
  version: string;
  createdAt: string;
}

const store = vi.hoisted(() => ({
  version: 0,
  listeners: new Set<() => void>(),
  rows: [] as unknown[],
  pages: [] as { path: string }[],
  notify() {
    store.version++;
    for (const listener of store.listeners) listener();
  },
}));

// The real reader hands the click on an embedded picture to the host as onOpenPath; this stand-in renders one picture and a trigger that does the same.
vi.mock("@huhu/editor/reading", () => ({
  CompactMarkdownReader: ({ id, value, renderFallback }: { id: string; value: string; renderFallback?: (view: { id: string; value: string; className: string }) => ReactNode }) => (
    <Suspense fallback={null}>{renderFallback?.({ id, value, className: "" })}</Suspense>
  ),
}));
vi.mock("@huhu/editor/rich", () => ({
  CompactMarkdownView: ({ onOpenPath }: { onOpenPath?(path: string): void }) => (
    <figure>
      <img src="vault-asset://%E9%99%84%E4%BB%B6/a.png" alt="a.png" />
      <button type="button" data-testid="open-picture" onClick={() => onOpenPath?.("附件/a.png")}>
        打开图片
      </button>
      <button type="button" data-testid="open-note" onClick={() => onOpenPath?.("笔记/想法.md")}>
        打开笔记
      </button>
    </figure>
  ),
  CompactMarkdownInput: () => null,
}));
vi.mock("@huhu/workbench", () => {
  const call = vi.fn(async (capability: string, input: { id: string }) => {
    if (capability === "inbox.dismiss") {
      const row = (store.rows as Row[]).find((entry) => entry.id === input.id);
      if (row) row.status = "dismissed";
    }
  });
  const engine = { vaultId: "vault", call };
  const subscribe = (listener: () => void) => {
    store.listeners.add(listener);
    return () => store.listeners.delete(listener);
  };
  const empty: Record<string, unknown> = { "vault.info": { readOnly: false }, "archives.types.list": [], "tasks.attention": [], "mail.outbox.list": { operations: [] }, "vault.readBinary": { base64: "AA==" } };
  return {
    SystemDeleteDialog: () => null,
    requestOpenMailDelivery: vi.fn(),
    requestOpenPath: vi.fn(),
    requestOpenTask: vi.fn(),
    useQuickActions: () => [],
    useDiscoveredCapabilities: () => ({ data: ["inbox.capture", "inbox.dismiss", "inbox.delete", "inbox.update"].map((name) => ({ name })) }),
    useEngine: () => engine,
    useQueryClient: () => ({ invalidateQueries: () => store.notify() }),
    useReferenceIndex: () => ({ pages: store.pages, search: () => [] }),
    useTaskAutomationViews: () => undefined,
    useCapability: (capability: string) => {
      useSyncExternalStore(subscribe, () => store.version);
      return { data: capability === "inbox.list" ? store.rows : empty[capability], isPending: false, error: null };
    },
  };
});

const { InboxModule } = await import("../src/ui/InboxModule.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let paneWidth = 1000;
const observers = new Set<(entries: { contentRect: { width: number } }[]) => void>();

const row = (id: string, title: string, status: Row["status"], body = `${title}的正文`): Row => ({
  path: `.huhu/inbox/captures/${id}.md`,
  id,
  title,
  body,
  source: "quick",
  status,
  result: status === "processed" ? { kind: "note", id: "n1" } : null,
  version: "1",
  createdAt: "2026-12-01T08:00:00.000Z",
});

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: (entries: { contentRect: { width: number } }[]) => void) {}
      observe() {
        observers.add(this.callback);
      }
      disconnect() {
        observers.delete(this.callback);
      }
    },
  );
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const width = this.classList.contains("hu-master-detail") ? paneWidth : 0;
    return { width, height: 600, top: 0, left: 0, right: width, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
  store.rows = [row("c1", "第一条", "pending"), row("c2", "第二条", "pending"), row("c3", "第三条", "pending"), row("p1", "已整理的想法", "processed"), row("d1", "已归档的想法", "dismissed")];
  store.pages = [];
  paneWidth = 1000;
  observers.clear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const { requestOpenPath } = await import("@huhu/workbench");

async function mount(onNavigate = vi.fn()) {
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <InboxModule onNavigate={onNavigate} />
      </MotionProvider>,
    ),
  );
  return onNavigate;
}
const click = (element: Element) => act(() => (element as HTMLElement).click());
const picture = () => host.querySelector<HTMLImageElement>("figure img")!;

type Origin = { vaultId: string; backLabel: string; restore(): Promise<HTMLImageElement | null> };
const originOfLastOpen = () => vi.mocked(requestOpenPath).mock.calls.at(-1)![2] as unknown as Origin;

beforeEach(() => vi.mocked(requestOpenPath).mockClear());

test("opening a picture from a record hands Notes the record as its origin and the shared-image arrival key", async () => {
  const onNavigate = await mount();
  await click(host.querySelector('[data-testid="open-picture"]')!);
  expect(onNavigate).toHaveBeenCalledWith("notes");
  expect(requestOpenPath).toHaveBeenCalledTimes(1);
  const [target, literal, origin] = vi.mocked(requestOpenPath).mock.calls[0]!;
  expect(target).toBe("附件/a.png");
  expect(literal).toBe(false);
  expect(origin).toMatchObject({ vaultId: "vault", backLabel: "返回收集记录" });
});

test("the pushed reader renders a standalone Vault image with its own file strip and keeps the thumbnail as the return trigger", async () => {
  paneWidth = 420;
  store.pages = [{ path: "附件/a.png" }, { path: "附件/b.jpg" }];
  store.rows = [row("c1", "海岸笔记", "pending", "沿步道向下看。\n\n![[a.png|海岸线]]\n\n```md\n![[b.jpg]]\n```")];
  await mount();
  await click(host.querySelector('[data-testid="capture-item"]')!);
  const attachment = host.querySelector<HTMLButtonElement>('[data-testid="inbox-attachment"][aria-label="打开关联图片 a.png"]')!;
  expect(attachment.querySelector("img")?.getAttribute("alt")).toBe("海岸线");
  expect(attachment.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,AA==");
  expect(attachment.textContent).toContain("a.png");
  expect(host.querySelectorAll('[data-testid="inbox-attachment"]')).toHaveLength(1);
  await click(attachment);
  expect(requestOpenPath).toHaveBeenLastCalledWith("附件/a.png", false, expect.any(Object));

  let returning!: Promise<HTMLImageElement | null>;
  await act(async () => {
    returning = originOfLastOpen().restore();
  });
  expect(await returning).toBe(attachment.querySelector("img"));
  expect(document.activeElement).toBe(attachment);
});

test("opening something that is not a picture keeps the plain request without an origin", async () => {
  const onNavigate = await mount();
  await click(host.querySelector('[data-testid="open-note"]')!);
  expect(requestOpenPath).toHaveBeenCalledWith("笔记/想法.md");
  expect(onNavigate).toHaveBeenCalledWith("notes");
});

test("returning from the picture detail reopens the same record and puts focus on the picture that was opened", async () => {
  const onNavigate = await mount();
  // The newest record is selected by default.
  const opened = host.querySelector("h2.inbox-knowledge-inbox-detail-title")!.textContent;
  expect(opened).toBe("第三条");
  await click(host.querySelector('[data-testid="open-picture"]')!);
  const origin = originOfLastOpen();
  // Notes' detail is on screen; the user has wandered off to another record in the meantime.
  await click(host.querySelectorAll('[role="tabpanel"]:not([inert]) [data-testid="capture-item"]')[2]!);
  expect(host.querySelector("h2.inbox-knowledge-inbox-detail-title")!.textContent).not.toBe(opened);
  // The arrival promise settles from an effect, so it must not be awaited inside act.
  let returning!: Promise<HTMLImageElement | null>;
  await act(async () => {
    returning = origin.restore();
  });
  const arrived = await returning;
  expect(onNavigate).toHaveBeenLastCalledWith("inbox");
  expect(host.querySelector("h2.inbox-knowledge-inbox-detail-title")!.textContent).toBe(opened);
  // The transition's other end is the picture inside the record, and that picture holds focus.
  expect(arrived).toBe(picture());
  expect(document.activeElement).toBe(picture());
});

test("when the picture never appears the focus lands on the record title and the transition still ends", async () => {
  vi.useFakeTimers();
  try {
    await mount();
    await click(host.querySelector('[data-testid="open-picture"]')!);
    const origin = originOfLastOpen();
    host.querySelector("figure img")!.remove();
    // The stand-in reader keeps its single picture out of the DOM, like a reader that has not drawn it yet.
    let returning!: Promise<HTMLImageElement | null>;
    await act(async () => {
      returning = origin.restore();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    expect(await returning).toBeNull();
    expect(document.activeElement).toBe(host.querySelector("h2.inbox-knowledge-inbox-detail-title"));
  } finally {
    vi.useRealTimers();
  }
});
