// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { createHostFetch } from "../src/host/host-fetch";
import { PageListProvider, usePageList } from "../src/vendor/open-knowledge/app/src/components/PageListContext";
import {
  buildPagesByBasenameIndex,
  buildPagesBySlugIndex,
  getPageListCache,
} from "../src/vendor/open-knowledge/app/src/editor/page-list-cache";
import type { Editor } from "@tiptap/core";
import { TooltipProvider } from "@/components/ui/tooltip";
import { WikiLinkPropPanel } from "@/editor/extensions/WikiLinkPropPanel";
import "./vendor-jsdom-setup";
import { showWorkbenchFeedback } from "@huhu/ui";
import { useCreateLinkedPage } from "@/editor/extensions/use-create-linked-page";
import { useHeadings } from "@/editor/extensions/use-headings";
import { bindHostWikiPages } from "@/lib/host-features";
import { attachOkFetch, bindEditorFetch, OkFetchContext } from "../src/vendor/open-knowledge/app/src/lib/ok-fetch";

vi.mock("@lingui/core/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("@huhu/ui", async (original) => ({
  ...(await original<typeof import("@huhu/ui")>()),
  showWorkbenchFeedback: vi.fn(),
}));
vi.mock("@/editor/page-list-cache", { spy: true });
vi.mock("@lingui/react/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("@/components/InteractionPropPanel", () => ({
  InteractionPropPanel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/editor/link-preview/use-internal-doc-preview", () => ({ useInternalDocPreview: () => null }));

test("发布页面列表后，React 和编辑器按需读取同一份 Wiki 索引，刷新后使用新名单", async () => {
  let names = ["Z/Café", "A/Café"];
  const request = createHostFetch({
    "GET /api/pages": () => ({ pages: names.map((docName) => ({ docName, title: docName, size: 0, modified: "" })) }),
  });
  const list = renderHook(usePageList, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <OkFetchContext value={request}>
        <PageListProvider>{children}</PageListProvider>
      </OkFetchContext>
    ),
  });
  try {
    await waitFor(() => expect(list.result.current.loading).toBe(false));
    const original = getPageListCache()!;
    expect(original.pages.has("A/Café")).toBe(true);
    expect(buildPagesBySlugIndex).not.toHaveBeenCalled();
    expect(buildPagesByBasenameIndex).not.toHaveBeenCalled();

    expect(list.result.current.pagesBySlug.get("a-cafe")).toBe("A/Café");
    expect(original.pagesBySlug).toBe(list.result.current.pagesBySlug);
    expect(buildPagesBySlugIndex).toHaveBeenCalledTimes(1);
    expect(buildPagesByBasenameIndex).not.toHaveBeenCalled();

    expect(original.pagesByBasename?.get("cafe")).toBe("A/Café");
    expect(list.result.current.pagesByBasename).toBe(original.pagesByBasename);
    expect(buildPagesByBasenameIndex).toHaveBeenCalledTimes(1);

    names = ["Z/Café"];
    await act(async () => list.result.current.refetch());
    expect(list.result.current.pages.has("A/Café")).toBe(false);
    expect(buildPagesBySlugIndex).toHaveBeenCalledTimes(1);
    expect(buildPagesByBasenameIndex).toHaveBeenCalledTimes(1);
    expect(getPageListCache()?.pagesByBasename?.get("cafe")).toBe("Z/Café");
    expect(list.result.current.pagesBySlug.has("a-cafe")).toBe(false);
    expect(original.pagesByBasename?.get("cafe")).toBe("A/Café");
  } finally {
    list.unmount();
  }
});

test("新宿主的清单未到或请求失败时，属性面板不能使用旧标题、资源、临时页面和链接", async () => {
  const source = (name: string) => ({ pages: [{ docName: name, title: name + " title", size: 1, modified: "" }] });
  const gate = Promise.withResolvers<ReturnType<typeof source>>();
  const original = createHostFetch({
    "GET /api/pages": () => source("First"),
    "GET /api/documents": () => ({
      documents: [
        { kind: "asset", path: "First.png" },
        { kind: "folder", path: "Folder" },
        { kind: "file", path: "First.txt" },
      ],
    }),
  });
  let failed = false;
  let request = original;
  const next = createHostFetch({
    "GET /api/pages": () => {
      if (failed) throw new Error("list unavailable");
      return gate.promise;
    },
    "GET /api/documents": () => ({ documents: [{ kind: "asset", path: "Second.png" }] }),
  });
  const list = renderHook(usePageList, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <OkFetchContext value={request}>
        <PageListProvider>{children}</PageListProvider>
      </OkFetchContext>
    ),
  });
  const empty = () => {
    const view = list.result.current;
    expect(view.wikiSnapshot).toBeNull();
    for (const value of [
      view.pages,
      view.pageTitles,
      view.pageMeta,
      view.assetPaths,
      view.folderPaths,
      view.filePaths,
      view.pagesBySlug,
      view.pagesByBasename,
    ])
      expect(value.size).toBe(0);
  };
  try {
    await waitFor(() => expect(list.result.current.assetPaths.has("First.png")).toBe(true));
    const addFirst = list.result.current.addPage;
    act(() => addFirst("Draft"));
    expect(list.result.current.pages.has("Draft")).toBe(true);
    request = next;
    list.rerender();
    expect(list.result.current.loading).toBe(true);
    empty();
    act(() => addFirst("LateDraft"));
    await act(async () => gate.resolve(source("Second")));
    await waitFor(() => expect(list.result.current.pages.has("Second")).toBe(true));
    expect([...list.result.current.pages]).toEqual(["Second"]);
    expect([...list.result.current.assetPaths]).toEqual(["Second.png"]);
    failed = true;
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await act(async () => list.result.current.refetch());
      expect(list.result.current.error).toBeTruthy();
      expect(list.result.current.loading).toBe(false);
      empty();
    } finally {
      warn.mockRestore();
    }
  } finally {
    gate.resolve(source("Second"));
    list.unmount();
  }
});

test("已有节点的属性面板在换库后等待新清单，失败时不能跳转或新建", async () => {
  const gate = Promise.withResolvers<never>();
  const original = createHostFetch({
    "GET /api/pages": () => ({ pages: [{ docName: "Target", title: "First title", modified: "", size: 1 }] }),
  });
  const next = createHostFetch({ "GET /api/pages": () => gate.promise });
  const editor = {
    state: { doc: { nodeAt: () => ({ attrs: { target: "Target", alias: null, anchor: null }, nodeSize: 1 }) } },
    view: { dom: document.createElement("div") },
  } as unknown as Editor;
  const denied = vi.fn(() => false);
  function Status() {
    const { loading, error } = usePageList();
    return <output>{loading ? "pending" : error ? "failed" : "ready"}</output>;
  }
  const panel = (request: typeof fetch) => (
    <OkFetchContext value={request}>
      <PageListProvider>
        <Status />
        <TooltipProvider>
          <WikiLinkPropPanel editor={editor} getPos={() => 1} onClose={() => {}} onNavigate={denied} />
        </TooltipProvider>
      </PageListProvider>
    </OkFetchContext>
  );
  const view = render(panel(original));
  const label = () => view.container.querySelector('[data-slot="wiki-link-prop-panel-text"]');
  const unavailable = () => {
    expect(label()?.tagName).toBe("SPAN");
    expect(label()?.hasAttribute("href")).toBe(false);
    expect(view.container.querySelector('[data-slot="wiki-link-prop-panel-create"]')).toBeNull();
  };
  try {
    await view.findByText("ready");
    expect(label()?.hasAttribute("href")).toBe(true);
    expect(fireEvent.click(label()!)).toBe(false);
    expect(denied).toHaveBeenCalledWith(false);
    view.rerender(panel(next));
    unavailable();
    expect(view.getByText("pending")).toBeTruthy();
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await act(async () => gate.reject(new Error("unavailable")));
      await view.findByText("failed");
      unavailable();
    } finally {
      warn.mockRestore();
    }
  } finally {
    view.unmount();
  }
});

test("编辑链接时，只向当前宿主查询标题，迟到响应不能串库", async () => {
  const response = (text: string) => ({ docName: "Target", headings: [{ level: 2, text, slug: "entry" }] });
  const fallback = vi.fn(createHostFetch({ "GET /api/page-headings": () => response("wrong") }));
  const release = attachOkFetch(fallback);
  const late = Promise.withResolvers<ReturnType<typeof response>>();
  const first = vi.fn(createHostFetch({ "GET /api/page-headings": () => response("one") }));
  let request: typeof fetch = first;
  const hook = renderHook(({ enabled }) => useHeadings("Target", enabled), {
    initialProps: { enabled: false },
    wrapper: ({ children }: { children: ReactNode }) => <OkFetchContext value={request}>{children}</OkFetchContext>,
  });
  try {
    expect(first).not.toHaveBeenCalled();
    hook.rerender({ enabled: true });
    await waitFor(() => expect(hook.result.current?.[0]?.text).toBe("one"));
    const slow = vi.fn(createHostFetch({ "GET /api/page-headings": () => late.promise }));
    request = slow;
    hook.rerender({ enabled: true });
    expect(hook.result.current).toBeNull();
    request = createHostFetch({ "GET /api/page-headings": () => response("three") });
    hook.rerender({ enabled: true });
    expect(slow.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    await waitFor(() => expect(hook.result.current?.[0]?.text).toBe("three"));
    await act(async () => late.resolve(response("two")));
    expect(hook.result.current?.[0]?.text).toBe("three");
    hook.rerender({ enabled: false });
    expect(hook.result.current).toBeNull();
    expect(fallback).not.toHaveBeenCalled();
  } finally {
    late.resolve(response("two"));
    hook.unmount();
    release();
  }
});

test.each(["换库", "停放", "只读", "当前", "刷新", "重开", "链接被替换"] as const)(
  "创建缺页后只允许当前可写宿主修改与导航 · %s",
  async (mode) => {
    const gate = Promise.withResolvers<{ docName: string }>();
    const create = vi.fn(() => gate.promise);
    const first = createHostFetch({ "GET /api/pages": () => ({ pages: [] }), "POST /api/create-page": create });
    const second = createHostFetch({ "GET /api/pages": () => ({ pages: [] }) });
    const dispatch = vi.fn();
    const close = vi.fn();
    const openDocument = vi.fn();
    const node = { attrs: { target: "Missing", alias: null, anchor: null }, nodeSize: 1 };
    let current = node;
    const instance = {
      isEditable: true,
      state: { doc: { nodeAt: () => current }, tr: { setNodeMarkup: vi.fn() } },
      view: { dom: document.createElement("div"), dispatch },
    };
    const editor = instance as unknown as Editor;
    const release = bindEditorFetch(editor, first);
    const host = { session: {}, snapshot: null, openDocument, openAsset: vi.fn() };
    const stop = bindHostWikiPages(editor, host);
    const panel = (request: typeof fetch) => (
      <OkFetchContext value={request}>
        <PageListProvider>
          <TooltipProvider>
            <WikiLinkPropPanel editor={editor} getPos={() => 1} onClose={close} onNavigate={() => false} />
          </TooltipProvider>
        </PageListProvider>
      </OkFetchContext>
    );
    const view = render(panel(first));
    const hash = window.location.hash;
    let unbind: (() => void) | undefined;
    try {
      const action = await view.findByText("Create page");
      fireEvent.click(action);
      expect(create).toHaveBeenCalledTimes(1);
      if (mode === "换库" || mode === "刷新") {
        unbind = bindEditorFetch(editor, second);
        act(() => {
          bindHostWikiPages(editor, { ...host, session: mode === "换库" ? {} : host.session });
        });
        view.rerender(panel(second));
      }
      if (mode === "停放") act(() => stop());
      if (mode === "链接被替换") current = { ...node };
      if (mode === "重开") {
        view.rerender(<></>);
        view.rerender(panel(first));
      }
      if (mode === "重开" || mode === "刷新") {
        const creating = await view.findByText("Creating...");
        expect(creating.closest("button")?.disabled).toBe(true);
        fireEvent.click(creating);
        expect(create).toHaveBeenCalledTimes(1);
      }
      if (mode === "只读") {
        instance.isEditable = false;
        view.rerender(panel(first));
        for (const name of ["Edit", "Remove"])
          expect(view.getByRole("button", { name }).hasAttribute("disabled")).toBe(true);
      }
      await act(async () => gate.resolve({ docName: "Missing # 2" }));
      const calls = ["当前", "刷新", "重开"].includes(mode) ? 1 : 0;
      expect(dispatch).toHaveBeenCalledTimes(calls);
      expect(close).toHaveBeenCalledTimes(mode === "重开" ? 0 : calls);
      expect(openDocument).toHaveBeenCalledTimes(calls);
      if (calls) expect(openDocument).toHaveBeenCalledWith("Missing # 2");
      expect(window.location.hash).toBe(hash);
      if (mode === "换库") expect((await view.findByText("Create page")).closest("button")?.disabled).toBe(false);
    } finally {
      view.unmount();
      gate.resolve({ docName: "Missing # 2" });
      stop();
      release();
      unbind?.();
      window.location.hash = hash;
    }
  },
);

test.each([false, true])("创建链接页失败由工作台反馈，离开原文档后不提示 · 停放 %s", async (park) => {
  vi.mocked(showWorkbenchFeedback).mockClear();
  const gate = Promise.withResolvers<Response>();
  const request = vi.fn<typeof fetch>(() => gate.promise);
  const editor = { isEditable: true } as Editor;
  const add = vi.fn();
  const close = vi.fn();
  const update = vi.fn(() => true);
  const release = bindEditorFetch(editor, request);
  const stop = bindHostWikiPages(editor, { session: {}, snapshot: null, openDocument: vi.fn(), openAsset: vi.fn() });
  const hook = renderHook(() => useCreateLinkedPage(editor, "draft", add, close), {
    wrapper: ({ children }: { children: ReactNode }) => <OkFetchContext value={request}>{children}</OkFetchContext>,
  });
  try {
    await act(async () => {
      const result = hook.result.current.createLinkedPage(
        { initialDir: "", suggestedName: "draft" },
        update,
        "创建失败",
      );
      expect(request).toHaveBeenCalledTimes(1);
      if (park) stop();
      gate.reject(new Error("本次创建未成功"));
      await result;
    });
    expect(showWorkbenchFeedback).toHaveBeenCalledTimes(park ? 0 : 1);
    if (!park) expect(showWorkbenchFeedback).toHaveBeenCalledWith("本次创建未成功", "error");
    expect(add).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(hook.result.current.isCreating).toBe(false);
  } finally {
    hook.unmount();
    if (!park) stop();
    release();
  }
});
