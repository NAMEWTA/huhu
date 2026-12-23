// @vitest-environment jsdom
import { EngineProvider } from "@huhu/workbench";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FileViewer, UnindexedFileViewer } from "../src/ui/viewers/FileViewer.js";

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
let handlers: Record<string, (input: Record<string, unknown>) => Response | Promise<Response>>;
const opened = vi.fn();
let serial = 0;
let vault = "";

beforeEach(() => {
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
    return Promise.resolve((handlers[capability] ?? (() => ok(null)))(input));
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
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
async function waitFor(assert: () => void) {
  await vi.waitFor(async () => {
    await act(() => delay(0));
    assert();
  });
}

it("routes an image to the folding image viewer and shows its size in the details", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  await show(<FileViewer path="pics/a.png" size={2048} mtimeMs={5} ownsCommands onOpenFile={opened} />);
  await waitFor(() =>
    expect(container.querySelector('[data-testid="file-image"]')?.getAttribute("src")).toBe(
      "data:image/png;base64,AAAA",
    ),
  );
  expect(container.querySelector('[data-testid="file-card"]')!.getAttribute("data-viewer")).toBe("image");
  expect(container.querySelector('[data-testid="file-size-footer"]')).toBeNull();
  expect([...container.querySelectorAll("dd")].map((cell) => cell.textContent)).toContain("2.0 KiB");
  expect(container.querySelector(".hu-collapsible-header")).not.toBeNull();
});

it("shows an oversized image as an unpreviewable file without reading it", async () => {
  handlers["settings.get"] = () => ok({ dateTime: { zone: "America/New_York" } });
  await show(
    <FileViewer path="pics/huge.png" size={11 * MIB} mtimeMs={Date.parse("2026-12-17T00:09:00Z")} ownsCommands />,
  );
  await waitFor(() =>
    expect(container.querySelector('[data-testid="file-unknown"]')!.textContent).toContain("12月16日 19:09"),
  );
  expect(container.querySelector('[data-testid="file-size-footer"]')?.parentElement?.textContent).toContain(
    "12月16日 19:09",
  );
  expect(container.querySelector('[data-testid="file-unknown"]')!.textContent).toContain("文件超过 10 MiB");
  expect(container.querySelector(".hu-collapsible-header")).toBeNull();
  expect(reads()).toEqual([]);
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
  await waitFor(() =>
    expect(container.querySelector('[data-testid="file-image"]')?.getAttribute("src")).toBe(
      "data:image/png;base64,BBBB",
    ),
  );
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
  await waitFor(() =>
    expect(container.querySelector('[data-testid="file-image"]')?.getAttribute("src")).toBe(
      "data:image/png;base64,NEWW",
    ),
  );
});

it("reports a file that vanished without reading anything", async () => {
  handlers["vault.list"] = () => ok({ entries: [] });
  await show(<UnindexedFileViewer path="pics/gone.png" ownsCommands />);
  await waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toBe("文件已不存在"));
  expect(reads()).toEqual([]);
});
