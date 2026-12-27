// @vitest-environment jsdom
import { observeImageUrls, expectPng, expectImagesReleased, expectRetired } from "./image-urls.js";
import { EngineProvider, browserSessionLifetime, useEngine } from "@huhu/workbench";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FileViewer, UnindexedFileViewer } from "../src/ui/viewers/FileViewer.js";
import { rememberImage } from "../src/ui/viewers/image-handoff.js";

// The text, HTML and PDF viewers pull in the editor and PDF.js; only their routing matters here.
vi.mock("../src/ui/viewers/TextFileView.js", () => ({
  TextFileView: ({ path }: { path: string }) => <div data-testid="text-view">{path}</div>,
}));
vi.mock("../src/ui/viewers/HtmlPreview.js", () => ({
  HtmlView: ({ path }: { path: string }) => <div data-testid="html-view">{path}</div>,
}));
vi.mock("../src/ui/viewers/PdfView.js", () => ({
  PdfView: ({ path }: { path: string }) => <div data-testid="pdf-view">{path}</div>,
}));
vi.mock("@huhu/editor", () => ({ MermaidBlock: () => null }));
const feedback = vi.hoisted(() => vi.fn());
vi.mock("@huhu/ui", async (original) => ({
  ...(await original<typeof import("@huhu/ui")>()),
  useWorkbenchFeedback: () => feedback,
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const ok = (data: unknown) => Response.json({ ok: true, data });
const MIB = 1024 * 1024;

type Call = { capability: string; input: Record<string, unknown> };
let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let calls: Call[];
let handlers: Record<
  string,
  (input: Record<string, unknown>, signal?: AbortSignal | null) => Response | Promise<Response>
>;
const opened = vi.fn();
let serial = 0;
let vault = "";

beforeEach(() => {
  observeImageUrls();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vault = "viewer-routing-" + ++serial;
  calls = [];
  handlers = {};
  opened.mockClear();
  feedback.mockClear();
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    const { capability, input } = JSON.parse(String(init.body)) as Call;
    calls.push({ capability, input });
    return Promise.resolve((handlers[capability] ?? (() => ok(null)))(input, init.signal));
  });
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
      this.querySelector<HTMLElement>("[autofocus]")?.focus();
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  expectImagesReleased();
});

const wrap = (node: ReactNode) => (
  <EngineProvider
    endpoint={{
      baseUrl: "http://viewer-routing.test",
      vaultId: vault,
      host: {
        kind: "browser" as const,
        sessionId: "test-session",
        draftScopeId: "test-draft-scope",
        generation: "test-generation",
      },
    }}
  >
    {node}
  </EngineProvider>
);
const show = (node: ReactNode) => act(() => root.render(wrap(node)));
const reads = () => calls.filter((call) => call.capability === "vault.readBinary").map((call) => call.input.path);
async function waitFor(assert: () => unknown) {
  await vi.waitFor(async () => {
    await act(() => delay(0));
    await assert();
  });
}

it("routes an image directly to the native viewer and shows its size in the right information area", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  await show(<FileViewer path="pics/a.png" size={2048} mtimeMs={5} ownsCommands onOpenFile={opened} />);
  await waitFor(() => expectPng(container.querySelector('[data-testid="file-image"]')?.getAttribute("src"), "AAAA"));
  expect(container.querySelector('[data-testid="file-card"]')!.getAttribute("data-viewer")).toBe("image");
  expect(container.querySelector('[data-testid="file-size-footer"]')).toBeNull();
  expect([...container.querySelectorAll("dd")].map((cell) => cell.textContent)).toContain("2.0 KiB");
  expect(container.querySelector<HTMLDialogElement>('[data-testid="notes-image-viewer"]')?.open).toBe(true);
});

it("shows an oversized image as an unpreviewable file without reading it", async () => {
  handlers["settings.get"] = () => ok({ dateTime: { zone: "America/New_York" } });
  await show(
    <FileViewer path="pics/huge.png" size={11 * MIB} mtimeMs={Date.parse("2026-12-17T00:09:00Z")} ownsCommands />,
  );
  await waitFor(() =>
    expect(container.querySelector('[data-testid="file-unknown"]')!.textContent).toContain("12月16日 19:09"),
  );
  expect(container.querySelector('[data-testid="file-size-footer"]')).toBeNull();
  expect(container.querySelector('[data-testid="file-unknown"]')!.textContent).toContain("文件超过 10 MiB");
  expect(
    container.querySelector(
      '[data-testid="notes-image-viewer"], [data-testid="notes-image-surface"], [data-testid="file-image"]',
    ),
  ).toBeNull();
  expect(reads()).toEqual([]);
});

function retryOversized() {
  const retry = [...container.querySelectorAll<HTMLButtonElement>('[data-testid="file-unknown"] button')].find(
    (button) => button.textContent === "重新读取",
  );
  expect(retry).toBeDefined();
  return act(() => retry!.click());
}

it("B10 超限图片仅在重读目录确认缩小后打开，重复超限不读原图，换库释放地址", async () => {
  const path = "pics/huge.png";
  const entry = { name: "huge.png", path, kind: "file", size: 11 * MIB, mtimeMs: 6 };
  const view = () => <FileViewer path={path} size={12 * MIB} mtimeMs={5} ownsCommands openIntent={null} />;
  handlers["vault.readBinary"] = () => ok({ base64: "NEWW" });
  handlers["vault.list"] = () => ok({ entries: [entry] });
  await show(view());
  expect(calls.filter((call) => call.capability === "vault.list")).toHaveLength(0);
  await retryOversized();
  await waitFor(() => expect(container.querySelector('[data-testid="file-size"]')?.textContent).toBe("11.0 MiB"));
  expect(reads()).toEqual([]);
  handlers["vault.list"] = ({ cursor }) =>
    cursor ? ok({ entries: [{ ...entry, size: 35, mtimeMs: 7 }] }) : ok({ entries: [], nextCursor: "next" });
  await retryOversized();
  const image = () => container.querySelector<HTMLImageElement>('[data-testid="file-image"]');
  await waitFor(() => expectPng(image()?.src, "NEWW"));
  expect(reads()).toEqual([path]);
  expect(
    calls.filter((call) => call.capability === "vault.list").map(({ input }) => [input.dir, input.cursor]),
  ).toEqual([
    ["pics", undefined],
    ["pics", undefined],
    ["pics", "next"],
  ]);
  expect(container.querySelectorAll('dialog[open][data-testid="notes-image-viewer"]')).toHaveLength(1);
  const url = image()!.src;
  vault += "-next";
  await show(view());
  expectRetired(url);
  expect(image()).toBeNull();
  expect(reads()).toEqual([path]);
});

it("B10 超限图片从未索引路径重试，受保护的新结果不读字节也不再提供外部操作", async () => {
  const path = "pics/huge.png";
  const entry = { name: "huge.png", path, kind: "file", size: 11 * MIB, mtimeMs: 6 };
  vi.stubGlobal("huhuHost", { openVaultFile: vi.fn() });
  handlers["vault.list"] = () => ok({ entries: [entry] });
  await show(<UnindexedFileViewer path={path} ownsCommands openIntent={null} />);
  await waitFor(() => expect(container.querySelector('[data-testid="file-unknown"]')).not.toBeNull());
  handlers["vault.list"] = () => ok({ entries: [{ ...entry, size: 15, protected: "internal" }] });
  await retryOversized();
  await waitFor(() => expect(container.querySelector('[data-viewer="protected"]')).not.toBeNull());
  expect(container.querySelector('[data-testid="file-open-external"]')).toBeNull();
  expect(reads()).toEqual([]);
});

it.each(["停放再唤醒", "权限变化"])("B10 超限重读发现受保护文件，%s不复活旧外部操作", async (boundary) => {
  const path = "pics/huge.png";
  const entry = { name: "huge.png", path, kind: "file", size: 11 * MIB, mtimeMs: 6 };
  const external = '[data-testid="file-open-external"]';
  const openVaultFile = vi.fn();
  vi.stubGlobal("huhuHost", { openVaultFile });
  let engine!: ReturnType<typeof useEngine>;
  let own!: (active: boolean) => void;
  function View() {
    const [active, setActive] = useState(true);
    own = setActive;
    engine = useEngine();
    return <UnindexedFileViewer path={path} ownsCommands={active} openIntent={null} />;
  }
  handlers["vault.list"] = () => ok({ entries: [entry] });
  await show(<View />);
  await waitFor(() => expect(container.querySelector(external)).not.toBeNull());
  handlers["vault.list"] = () => ok({ entries: [{ ...entry, size: 15, protected: "internal" }] });
  await retryOversized();
  await waitFor(() => expect(container.querySelector('[data-viewer="protected"]')).not.toBeNull());
  const flashes: Element[] = [];
  const observer = new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes)
        if (node instanceof Element && (node.matches(external) || node.querySelector(external))) flashes.push(node);
  });
  observer.observe(container, { subtree: true, childList: true });
  try {
    if (boundary === "停放再唤醒") {
      await act(() => own(false));
      expect(container.querySelector(external)).toBeNull();
      await act(() => own(true));
    } else {
      await act(() =>
        engine.observeSession({
          id: "scope-change",
          type: "knowledge.policyChanged",
          vaultId: vault,
          payload: {},
          at: new Date(0).toISOString(),
        }),
      );
    }
    expect(container.querySelector(external)).toBeNull();
    expect(flashes).toEqual([]);
    expect(reads()).toEqual([]);
    expect(calls.filter((call) => call.capability === "vault.list")).toHaveLength(2);
    expect(openVaultFile).not.toHaveBeenCalled();
  } finally {
    observer.disconnect();
  }
  handlers["vault.list"] = () => ok({ entries: [entry] });
  const retry = [...container.querySelectorAll("button")].find((button) => button.textContent === "重新读取");
  expect(retry).toBeDefined();
  await act(() => retry!.click());
  await waitFor(() => expect(container.querySelector(external)).not.toBeNull());
  expect(calls.filter((call) => call.capability === "vault.list")).toHaveLength(3);
  expect(reads()).toEqual([]);
});

it("B10 超限缩小后显式重读直接打开详情，不被已消费的树意图挡住", async () => {
  const path = "pics/a.png";
  const consume = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
  const intent = { vaultId: vault, path, serial: 1, origin: null, consume };
  let resize!: (size: number) => void;
  function View() {
    const [size, setSize] = useState(35);
    resize = setSize;
    return <FileViewer path={path} size={size} mtimeMs={7} ownsCommands openIntent={intent} />;
  }
  const image = () => container.querySelector<HTMLImageElement>('[data-testid="file-image"]');
  handlers["vault.readBinary"] = () => ok({ base64: "OLDD" });
  handlers["vault.list"] = () => ok({ entries: [{ name: "a.png", path, kind: "file", size: 35, mtimeMs: 7 }] });
  await show(<View />);
  await waitFor(() => expectPng(image()?.src, "OLDD"));
  expect(consume).toHaveBeenCalledOnce();
  const url = image()!.src;
  await act(() => resize(12 * MIB));
  expectRetired(url);
  const pending = Promise.withResolvers<Response>();
  handlers["vault.readBinary"] = () => pending.promise;
  await retryOversized();
  await waitFor(() => expect(reads()).toEqual([path, path]));
  expect(image()).toBeNull();
  await act(() => pending.resolve(ok({ base64: "NEWW" })));
  await waitFor(() => expectPng(image()?.src, "NEWW"));
  expect(container.querySelectorAll('dialog[open][data-testid="notes-image-viewer"]')).toHaveLength(1);
  expect(reads()).toEqual([path, path]);
});

it("B10 超限图片重读期间切库，旧元信息不能触发新库同名图片读取", async () => {
  const pending = Promise.withResolvers<Response>();
  let signal: AbortSignal | null | undefined;
  handlers["vault.list"] = (_, current) => {
    signal = current;
    return pending.promise;
  };
  const view = <FileViewer path="pics/a.png" size={11 * MIB} mtimeMs={7} ownsCommands openIntent={null} />;
  await show(view);
  await retryOversized();
  expect(signal?.aborted).toBe(false);
  vault += "-next";
  await show(view);
  expect(signal?.aborted).toBe(true);
  await act(() =>
    pending.resolve(ok({ entries: [{ name: "a.png", path: "pics/a.png", kind: "file", size: 10, mtimeMs: 9 }] })),
  );
  expect(reads()).toEqual([]);
  expect(container.querySelector('[data-testid="file-unknown"]')).not.toBeNull();
});

it("B10 超限图片重试不借用同元信息的旧图，失权立即取消请求且不回闪", async () => {
  const path = "pics/a.png";
  let engine!: ReturnType<typeof useEngine>;
  function View() {
    engine = useEngine();
    return <FileViewer path={path} size={11 * MIB} mtimeMs={5} ownsCommands openIntent={null} />;
  }
  const pending = Promise.withResolvers<Response>();
  let signal: AbortSignal | null | undefined;
  handlers["vault.list"] = () => ok({ entries: [{ name: "a.png", path, kind: "file", size: 10, mtimeMs: 9 }] });
  handlers["vault.readBinary"] = (_, current) => {
    signal = current;
    return pending.promise;
  };
  await show(<View />);
  rememberImage(engine, path, 10, 9, new Blob(["old"], { type: "image/png" }));
  await retryOversized();
  await waitFor(() => expect(reads()).toEqual([path]));
  expect(container.querySelector('[data-testid="file-image"]')).toBeNull();
  await act(() =>
    engine.observeSession({
      id: "access",
      type: "knowledge.policyChanged",
      vaultId: vault,
      payload: {},
      at: new Date(0).toISOString(),
    }),
  );
  expect(signal?.aborted).toBe(true);
  await act(() => pending.resolve(ok({ base64: "LATE" })));
  expect(container.querySelector('[data-testid="file-image"]')).toBeNull();
  expect(reads()).toEqual([path]);
  expectImagesReleased();
});

it("keeps the other viewers on their own paths", async () => {
  await show(<FileViewer path="docs/a.txt" size={10} mtimeMs={5} ownsCommands />);
  expect(container.querySelector('[data-testid="text-view"]')!.textContent).toBe("docs/a.txt");
  await show(<FileViewer path="docs/a.html" size={10} mtimeMs={5} ownsCommands />);
  expect(container.querySelector('[data-testid="html-view"]')).not.toBeNull();
  await show(<FileViewer path="docs/a.pdf" size={10} mtimeMs={5} ownsCommands />);
  await waitFor(() => expect(container.querySelector('[data-testid="pdf-view"]')!.textContent).toBe("docs/a.pdf"));
  await show(<FileViewer path="docs/a.bin" size={10} mtimeMs={5} ownsCommands />);
  expect(container.querySelector('[data-testid="file-unknown"]')!.textContent).toContain("没有文本预览");
  expect(reads()).toEqual([]);
});

it("keeps the inspector and external action in the same header and allows retry after a host error", async () => {
  const path = "docs/手册.pdf";
  const openVaultFile = vi.fn().mockRejectedValueOnce(new Error("unavailable")).mockResolvedValueOnce("revealed");
  vi.stubGlobal("huhuHost", { openVaultFile });
  handlers["vault.list"] = () => ok({ entries: [{ name: "手册.pdf", path, kind: "file", size: 256, mtimeMs: 1 }] });
  await show(<UnindexedFileViewer path={path} ownsCommands inspector={<span data-testid="inspector" />} />);
  const bar = () => container.querySelector('[data-testid="file-toolbar"]');
  await waitFor(() => expect(bar()?.querySelector('[data-testid="inspector"]')).toBeTruthy());
  expect(bar()?.querySelector(".notes-filename")?.getAttribute("title")).toBe(path);
  const action = bar()!.querySelector<HTMLButtonElement>('[data-testid="file-open-external"]')!;
  await act(async () => action.click());
  expect(feedback).toHaveBeenCalledWith("无法打开", "error");
  await act(async () => action.click());
  expect(openVaultFile.mock.calls).toEqual([[path], [path]]);
  expect(feedback).toHaveBeenLastCalledWith("这种文件不会被直接运行，已在文件夹中显示", "info");
});

it("hides both file actions for protected paths", async () => {
  vi.stubGlobal("huhuHost", { openVaultFile: vi.fn() });
  handlers["vault.list"] = () =>
    ok({ entries: [{ name: "private.txt", path: "private.txt", kind: "file", protected: "internal" }] });
  await show(<UnindexedFileViewer path="private.txt" ownsCommands inspector={<span data-testid="inspector" />} />);
  await waitFor(() => expect(container.querySelector('[data-viewer="protected"]')).toBeTruthy());
  expect(container.querySelector('[data-testid="inspector"], [data-testid="file-open-external"]')).toBeNull();
  expect(reads()).toEqual([]);
});

it("shows only the newer image when the tab switches from one picture to another", async () => {
  handlers["vault.readBinary"] = (input) => ok({ base64: input.path === "pics/a.png" ? "AAAA" : "BBBB" });
  await show(<FileViewer path="pics/a.png" size={10} mtimeMs={5} ownsCommands />);
  await show(<FileViewer path="pics/b.png" size={10} mtimeMs={5} ownsCommands />);
  await waitFor(() => expectPng(container.querySelector('[data-testid="file-image"]')?.getAttribute("src"), "BBBB"));
  expect(container.querySelectorAll('[data-testid="file-image"]')).toHaveLength(1);
});

it("hands a thumbnail click on another picture to the tab opener", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "THMB" });
  handlers["vault.list"] = () =>
    ok({
      entries: [
        { name: "a.png", path: "pics/a.png", kind: "file", size: 10, mtimeMs: 5 },
        { name: "b.png", path: "pics/b.png", kind: "file", size: 10, mtimeMs: 5 },
      ],
    });
  await show(<FileViewer path="pics/a.png" size={10} mtimeMs={5} ownsCommands onOpenFile={opened} />);
  await waitFor(() => expect(container.querySelector('[data-testid="file-image"]')).not.toBeNull());
  await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="返回图片目录"]')!.click());
  await waitFor(() => expect(container.querySelectorAll("[data-image-tile]")).toHaveLength(2));
  await act(async () => container.querySelector<HTMLButtonElement>('[data-image-path="pics/b.png"]')!.click());
  expect(opened).toHaveBeenCalledWith("pics/b.png");
});

it("opens a file the index does not know about from its real folder listing", async () => {
  handlers["vault.list"] = () =>
    ok({ entries: [{ name: "new.png", path: "pics/new.png", kind: "file", size: 10, mtimeMs: 5 }] });
  handlers["vault.readBinary"] = () => ok({ base64: "NEWW" });
  await show(<UnindexedFileViewer path="pics/new.png" ownsCommands />);
  await waitFor(() => expectPng(container.querySelector('[data-testid="file-image"]')?.getAttribute("src"), "NEWW"));
});

it("reports a file that vanished without reading anything", async () => {
  handlers["vault.list"] = () => ok({ entries: [] });
  await show(<UnindexedFileViewer path="pics/gone.png" ownsCommands />);
  await waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toBe("文件已不存在"));
  expect(reads()).toEqual([]);
});

it("B10 can retry a vanished unindexed picture from the real parent directory without speculative binary reads", async () => {
  handlers["vault.list"] = () => ok({ entries: [] });
  handlers["vault.readBinary"] = () => ok({ base64: "NEWW" });
  await show(<UnindexedFileViewer path="pics/gone.png" ownsCommands />);
  await waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toBe("文件已不存在"));
  expect(reads()).toEqual([]);
  const retry = container.querySelector<HTMLButtonElement>('[data-testid="file-lookup-error"] button');
  expect(retry?.textContent).toBe("重新读取");
  let settle!: (response: Response) => void;
  handlers["vault.list"] = () =>
    new Promise<Response>((resolve) => {
      settle = resolve;
    });
  await act(() => retry!.click());
  expect(container.querySelector('[role="status"]')?.textContent).toBe("正在读取…");
  expect(reads()).toEqual([]);
  expect(calls.filter((call) => call.capability === "vault.list").map((call) => call.input.dir)).toEqual([
    "pics",
    "pics",
  ]);
  await act(() =>
    settle(ok({ entries: [{ name: "gone.png", path: "pics/gone.png", kind: "file", size: 10, mtimeMs: 5 }] })),
  );
  await waitFor(() => expectPng(container.querySelector('[data-testid="file-image"]')?.getAttribute("src"), "NEWW"));
  expect(reads()).toEqual(["pics/gone.png"]);
  expect(container.querySelector('[data-testid="file-lookup-error"]')).toBeNull();
});

it("B10 transient unindexed directory failure retries without offering an external action for a protected result", async () => {
  const native = vi.fn();
  vi.stubGlobal("huhuHost", { openVaultFile: native });
  handlers["vault.list"] = () => Promise.reject(new Error("synthetic directory request failure"));
  await show(<UnindexedFileViewer path="docs/private.txt" ownsCommands />);
  await waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toBe("无法打开"));
  expect(container.querySelector('[data-testid="file-open-external"]')).toBeNull();
  expect(reads()).toEqual([]);
  handlers["vault.list"] = () =>
    ok({ entries: [{ name: "private.txt", path: "docs/private.txt", kind: "file", protected: "internal" }] });
  const retry = container.querySelector<HTMLButtonElement>('[data-testid="file-lookup-error"] button');
  expect(retry?.textContent).toBe("重新读取");
  await act(() => retry!.click());
  await waitFor(() => expect(container.querySelector('[data-viewer="protected"]')).toBeTruthy());
  expect(container.querySelector('[data-testid="file-open-external"]')).toBeNull();
  expect(container.querySelector('[data-testid="text-view"]')).toBeNull();
  expect(native).not.toHaveBeenCalled();
  expect(reads()).toEqual([]);
  expect(calls.filter((call) => call.capability === "vault.list").map((call) => call.input.dir)).toEqual([
    "docs",
    "docs",
  ]);
});

it("B10 returning to a path while another lookup is pending cannot revive earlier metadata before the fresh lookup", async () => {
  const endpoint = {
    baseUrl: "http://viewer-routing.test",
    vaultId: vault,
    host: {
      kind: "browser" as const,
      sessionId: "test-session",
      draftScopeId: "test-draft-scope",
      generation: "test-generation",
    },
  };
  const render = (path: string) =>
    act(() =>
      root.render(
        <EngineProvider endpoint={endpoint}>
          <UnindexedFileViewer path={path} ownsCommands />
        </EngineProvider>,
      ),
    );
  const entry = (name: string) => ({ entries: [{ name, path: "docs/" + name, kind: "file", size: 10, mtimeMs: 5 }] });
  let count = 0;
  let settleB!: (response: Response) => void;
  let settleA!: (response: Response) => void;
  handlers["vault.list"] = () => {
    count++;
    if (count === 1) return ok(entry("a.txt"));
    return new Promise<Response>((resolve) => {
      if (count === 2) settleB = resolve;
      else settleA = resolve;
    });
  };
  await render("docs/a.txt");
  await waitFor(() => expect(container.querySelector('[data-testid="text-view"]')?.textContent).toBe("docs/a.txt"));
  await render("docs/b.txt");
  expect(container.querySelector('[data-testid="text-view"]')).toBeNull();
  await render("docs/a.txt");
  expect(container.querySelector('[data-testid="text-view"]')).toBeNull();
  expect(container.querySelector('[role="status"]')?.textContent).toBe("正在读取…");
  await act(() => settleB(ok(entry("b.txt"))));
  expect(container.querySelector('[data-testid="text-view"]')).toBeNull();
  await act(() => settleA(ok({ entries: [] })));
  await waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toBe("文件已不存在"));
  expect(container.querySelector('[data-testid="text-view"]')).toBeNull();
  expect(calls.filter((call) => call.capability === "vault.list").map((call) => call.input.dir)).toEqual([
    "docs",
    "docs",
    "docs",
  ]);
  expect(reads()).toEqual([]);
});

it("B10 closing a lookup while its explicit retry is in flight never opens the returned stale image", async () => {
  handlers["vault.list"] = () => ok({ entries: [] });
  handlers["vault.readBinary"] = () => ok({ base64: "U1RBTEU=" });
  await show(<UnindexedFileViewer path="pics/late.png" ownsCommands />);
  await waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toBe("文件已不存在"));
  let settle!: (result: Response) => void;
  handlers["vault.list"] = () =>
    new Promise<Response>((resolve) => {
      settle = resolve;
    });
  await act(() => container.querySelector<HTMLButtonElement>('[data-testid="file-lookup-error"] button')!.click());
  await show(<div data-testid="closed-viewer" />);
  await act(() =>
    settle(ok({ entries: [{ name: "late.png", path: "pics/late.png", kind: "file", size: 10, mtimeMs: 5 }] })),
  );
  expect(container.querySelector('[data-testid="closed-viewer"]')).toBeTruthy();
  expect(container.querySelector('[data-testid="file-image"]')).toBeNull();
  expect(reads()).toEqual([]);
});

it("B10 same relative path in a replacement Engine session must respect the replacement directory result", async () => {
  let settle!: (result: Response) => void;
  handlers["vault.list"] = () =>
    new Promise<Response>((resolve) => {
      settle = resolve;
    });
  handlers["vault.readBinary"] = () => ok({ base64: "OLD" });
  await show(<UnindexedFileViewer path="pics/duplicate.png" ownsCommands />);
  const oldAnswer = settle;
  vault += "-replacement";
  handlers["vault.list"] = () => ok({ entries: [] });
  await show(<UnindexedFileViewer path="pics/duplicate.png" ownsCommands />);
  await waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toBe("文件已不存在"));
  await act(() =>
    oldAnswer(
      ok({ entries: [{ name: "duplicate.png", path: "pics/duplicate.png", kind: "file", size: 10, mtimeMs: 5 }] }),
    ),
  );
  expect(container.querySelector('[data-testid="file-image"]')).toBeNull();
  expect(container.querySelector('[role="alert"]')?.textContent).toBe("文件已不存在");
  expect(reads()).toEqual([]);
});

it("B10 unknown script has one centered host reveal action and an inspector, with real feedback and no read", async () => {
  const openVaultFile = vi.fn().mockResolvedValueOnce("failed").mockResolvedValueOnce("revealed");
  vi.stubGlobal("huhuHost", { openVaultFile, revealVault: vi.fn() });
  const path = "docs/普通样本.cmd";
  await show(
    <FileViewer
      path={path}
      size={37}
      mtimeMs={5}
      ownsCommands
      inspector={<button data-testid="inspector">详情</button>}
    />,
  );
  const card = container.querySelector('[data-testid="file-unknown"]')!;
  expect(card).toBeTruthy();
  expect(card.textContent).toContain(path);
  expect(card.querySelector('[data-testid="inspector"]')).not.toBeNull();
  expect(container.querySelector('[data-testid="file-toolbar"], [data-testid="file-size-footer"]')).toBeNull();
  const actions = container.querySelectorAll<HTMLButtonElement>('[data-testid="file-open-external"]');
  expect(actions).toHaveLength(1);
  expect(card.contains(actions[0]!)).toBe(true);
  expect(actions[0]!.getAttribute("aria-label")).toBe("在系统文件管理器中显示");
  await act(async () => actions[0]!.click());
  expect(feedback).toHaveBeenCalledWith("无法打开", "error");
  await act(async () => actions[0]!.click());
  expect(openVaultFile.mock.calls).toEqual([
    [path, true],
    [path, true],
  ]);
  expect(feedback).toHaveBeenLastCalledWith("这种文件不会被直接运行，已在文件夹中显示", "info");
  expect(reads()).toEqual([]);
});
it("B10 keeps the original supported desktop archive opening action but Web only offers its relative path", async () => {
  const openVaultFile = vi.fn().mockResolvedValue("opened");
  vi.stubGlobal("huhuHost", { openVaultFile });
  await show(<FileViewer path="docs/样本.zip" size={25} mtimeMs={5} ownsCommands />);
  const action = container.querySelector<HTMLButtonElement>('[data-testid="file-open-external"]')!;
  expect(action.getAttribute("aria-label")).toBe("用系统应用打开");
  await act(async () => action.click());
  expect(openVaultFile.mock.calls).toEqual([["docs/样本.zip"]]);
  vi.stubGlobal("huhuHost", undefined);
  await show(<FileViewer path="docs/其它.bin" size={35} mtimeMs={5} ownsCommands />);
  expect(container.querySelector('[data-testid="file-open-external"]')).toBeNull();
  const buttons = [...container.querySelectorAll<HTMLButtonElement>('button[aria-label="复制相对路径"]')];
  expect(buttons).toHaveLength(1);
  expect(container.querySelector('[data-testid="file-unknown"]')?.contains(buttons[0]!)).toBe(true);
  expect(openVaultFile).toHaveBeenCalledTimes(1);
  expect(reads()).toEqual([]);
});

it("B10 abandons only the old unindexed metadata request when switching files within the same live session", async () => {
  const endpoint = {
    baseUrl: "http://viewer-routing.test",
    vaultId: vault,
    host: {
      kind: "browser" as const,
      sessionId: "test-session",
      draftScopeId: "test-draft-scope",
      generation: "test-generation",
    },
  };
  const render = (path: string) =>
    act(() =>
      root.render(
        <EngineProvider endpoint={endpoint}>
          <UnindexedFileViewer path={path} ownsCommands />
        </EngineProvider>,
      ),
    );
  const old = Promise.withResolvers<Response>();
  const next = Promise.withResolvers<Response>();
  let oldSignal: AbortSignal | null | undefined;
  let nextSignal: AbortSignal | null | undefined;
  const aborted = vi.fn();
  handlers["vault.list"] = (input, signal) => {
    if (input.dir === "old") {
      oldSignal = signal;
      signal?.addEventListener(
        "abort",
        () => {
          aborted();
          old.reject(signal.reason);
        },
        { once: true },
      );
      return old.promise;
    }
    nextSignal = signal;
    return next.promise;
  };
  handlers["vault.readBinary"] = () => ok({ base64: "NEXT" });
  try {
    await render("old/a.png");
    await waitFor(() => expect(oldSignal?.aborted).toBe(false));
    const lifetime = browserSessionLifetime(endpoint)!.signal;
    expect(lifetime.aborted).toBe(false);
    await render("new/b.png");
    await waitFor(() => expect(nextSignal?.aborted).toBe(false));
    expect(browserSessionLifetime(endpoint)?.signal).toBe(lifetime);
    expect(lifetime.aborted).toBe(false);
    expect(oldSignal?.aborted).toBe(true);
    expect(aborted).toHaveBeenCalledOnce();
    expect(reads()).toEqual([]);
    await act(() =>
      next.resolve(ok({ entries: [{ name: "b.png", path: "new/b.png", kind: "file", size: 10, mtimeMs: 5 }] })),
    );
    await waitFor(() => expectPng(container.querySelector('[data-testid="file-image"]')?.getAttribute("src"), "NEXT"));
    expect(nextSignal?.aborted).toBe(false);
    expect(container.querySelector('[data-testid="file-lookup-error"]')).toBeNull();
    expect(reads()).toEqual(["new/b.png"]);
  } finally {
    old.resolve(ok({ entries: [] }));
    next.resolve(ok({ entries: [] }));
  }
});

it("B06 restored .agents entries cannot fall through to ordinary binary reads without an access marker", async () => {
  const path = ".agents/private.png";
  handlers["vault.list"] = () => ok({ entries: [{ name: "private.png", path, kind: "file", size: 8, mtimeMs: 3 }] });
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  await show(<UnindexedFileViewer path={path} ownsCommands />);
  await waitFor(() =>
    expect(container.querySelector('[data-testid="file-lookup-error"], [data-testid="file-card"]')).not.toBeNull(),
  );
  expect(reads()).toEqual([]);
  expect(container.querySelector('[data-testid="file-lookup-error"]')).toBeTruthy();
  expect(calls.filter((c) => c.capability === "vault.list").map((c) => c.input)).toEqual([
    { dir: ".agents", purpose: "workbench-files" },
  ]);
});

it("B10 unindexed lookup stops on a repeated cursor instead of accepting a later stale page", async () => {
  const path = "pics/repeat.png";
  let page = 0;
  handlers["vault.list"] = () =>
    ++page <= 2
      ? ok({ entries: [], nextCursor: "same" })
      : ok({ entries: [{ name: "repeat.png", path, kind: "file", size: 8, mtimeMs: 3 }] });
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  await show(<UnindexedFileViewer path={path} ownsCommands />);
  await waitFor(() =>
    expect(container.querySelector('[data-testid="file-lookup-error"], [data-testid="file-card"]')).not.toBeNull(),
  );
  expect(page).toBe(2);
  expect(reads()).toEqual([]);
  expect(container.querySelector('[data-testid="file-lookup-error"]')).toBeTruthy();
});
