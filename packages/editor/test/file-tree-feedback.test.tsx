// @vitest-environment jsdom
import { FILE_TREE_TAG_NAME } from "@pierre/trees";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { Bot, Link2, Lock } from "lucide-react";
import { createRef, type ReactNode } from "react";
import { Toaster } from "sonner";
import { expect, test, vi } from "vitest";
import { HostConfigProvider } from "../src/host/config-provider";
import { DocumentProvider } from "../src/host/document-context";
import { createHostFetch, hostFetch, registerHostRoutes } from "../src/host/host-fetch";
import { filesRoutes, type HostFsEntry } from "../src/host/routes/files";
import { applyExtensionBadges } from "../src/vendor/open-knowledge/app/src/components/file-tree-extension-badge";
import {
  AGENT_DECORATION_ICON_ID,
  FILE_TREE_DECORATION_SYMBOLS,
  LINK_DECORATION_ICON_ID,
  RESTRICTED_DECORATION_ICON_ID,
} from "../src/vendor/open-knowledge/app/src/components/file-tree-icon-sprite";
import {
  FileTree,
  type FileTreeHandle,
  type HostTreeMenuItems,
} from "../src/vendor/open-knowledge/app/src/components/FileTree";
import { PageListProvider } from "../src/vendor/open-knowledge/app/src/components/PageListContext";
import { SidebarProvider } from "../src/vendor/open-knowledge/app/src/components/ui/sidebar";
import { TooltipProvider } from "../src/vendor/open-knowledge/app/src/components/ui/tooltip";
import {
  emitFileTreeMenuActionDelete,
  emitFileTreeMenuActionDuplicate,
  emitFileTreeMenuActionImportTemplate,
  emitFileTreeMenuActionRename,
} from "../src/vendor/open-knowledge/app/src/lib/file-tree-menu-action-events";
import { TreeRefresh, type DirectoryFilter, type WatchDirectories } from "../src/host/tree-refresh";
import { useFileTreeListing } from "../src/vendor/open-knowledge/app/src/components/use-file-tree-listing";
import { attachOkFetch, OkFetchContext } from "../src/vendor/open-knowledge/app/src/lib/ok-fetch";
import "./vendor-jsdom-setup";

vi.mock("@lingui/core/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("@lingui/react/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));

const target = { kind: "doc", docName: "source", target: "source" } as const;
const path = "source.md";
const destination = "renamed.md";
const newEntry = (path: string): HostFsEntry => ({
  name: path,
  path,
  kind: "file",
  size: 5,
  mtimeMs: 1_700_000_000_000,
});

function renderTree(children: ReactNode) {
  return render(children, {
    wrapper: ({ children }) => (
      <TooltipProvider>
        <HostConfigProvider>
          <DocumentProvider>
            <PageListProvider>
              <SidebarProvider>{children}</SidebarProvider>
            </PageListProvider>
          </DocumentProvider>
        </HostConfigProvider>
      </TooltipProvider>
    ),
  });
}

function inlineFolderTree(entries: HostFsEntry[]) {
  const createFolder = vi.fn(async ({ path }: { path: string }) => {
    if (entries.some((entry) => entry.path === path)) throw new Error("目录名已占用");
    entries.push({ ...newEntry(path), kind: "dir" });
    return { path };
  });
  const request = createHostFetch(
    filesRoutes({
      list: async () => ({ entries: [...entries] }),
      isDisplayHidden: () => false,
      showHidden: () => true,
      createPage: vi.fn(),
      createFolder,
      duplicate: vi.fn(),
      rename: vi.fn(),
      workspace: () => ({ root: "/vault", separator: "/" }),
    }),
  );
  const writes: string[] = [];
  const stop = attachOkFetch((url, init) => {
    if (init?.method === "POST") writes.push(String(url));
    return request(url, init);
  });
  const tree = createRef<FileTreeHandle>();
  const onDelete = vi.fn();
  const root = () => document.querySelector(FILE_TREE_TAG_NAME)?.shadowRoot;
  const input = () => root()?.querySelector("input");
  const begin = async () => {
    await act(async () => tree.current!.startCreating("folder", ""));
    await waitFor(() => expect(input()).toBeInstanceOf(HTMLInputElement));
    return input()!;
  };
  const content = (
    visibleFilePaths: ReadonlySet<string> | null,
    menuItems?: HostTreeMenuItems,
    onHide?: () => void,
  ) => (
    <>
      <FileTree
        ref={tree}
        requestSystemDelete={onDelete}
        visibleFilePaths={visibleFilePaths}
        menuItems={menuItems}
        onHide={onHide}
      />
      <Toaster />
    </>
  );
  const view = renderTree(content(null));
  return {
    showHide: (onHide?: () => void) => view.rerender(content(null, undefined, onHide)),
    showMenu: (items: HostTreeMenuItems) => view.rerender(content(null, items)),
    showOnly: (...paths: string[]) => view.rerender(content(new Set(paths))),
    entries,
    createFolder,
    onDelete,
    writes,
    root,
    input,
    begin,
    view,
    close() {
      cleanup();
      stop();
      window.location.hash = "";
    },
  };
}

test("已打开的文件树菜单随本树收藏状态更新，提交只调用新动作", async () => {
  const { showMenu, root, close } = inlineFolderTree([newEntry(path)]);
  const original = vi.fn();
  const updated = vi.fn();
  const capture = () => () => true;
  const favorite = vi.fn<HostTreeMenuItems["items"]>(() => [{ id: "favorite", label: "收藏", onSelect: original }]);
  try {
    showMenu({ capture, items: favorite });
    const row = () => root()?.querySelector(`[data-item-path="${path}"]`);
    await waitFor(() => expect(row()).toBeInstanceOf(HTMLElement));
    fireEvent.contextMenu(row()!, { composed: true });
    await screen.findByRole("menuitem", { name: "收藏" });
    expect(favorite).toHaveBeenCalledWith(path, "file", expect.any(Function));
    showMenu({ capture, items: () => [{ id: "favorite", label: "取消收藏", onSelect: updated }] });
    const action = await screen.findByRole("menuitem", { name: "取消收藏" });
    expect(screen.queryByRole("menuitem", { name: "收藏" })).toBeNull();
    fireEvent.keyDown(action, { key: "Enter" });
    await waitFor(() => expect(updated).toHaveBeenCalledOnce());
    expect(original).not.toHaveBeenCalled();
  } finally {
    close();
  }
});

test("重绘同一路径不能替仍打开的菜单续期，重新打开后才使用当前对象", async () => {
  const { showMenu, root, close } = inlineFolderTree([newEntry(path)]);
  const submit = vi.fn();
  const expired = vi.fn();
  let revision = 1;
  const model = (): HostTreeMenuItems => ({
    capture() {
      const opened = revision;
      return () => opened === revision;
    },
    items(_path, _kind, current) {
      return [{ id: "move", label: "移动到", onSelect: () => (current() ? submit(revision) : expired()) }];
    },
  });
  const row = () => root()?.querySelector(`[data-item-path="${path}"]`);
  const action = () => screen.findByRole("menuitem", { name: "移动到" });
  try {
    showMenu(model());
    await waitFor(() => expect(row()).toBeInstanceOf(HTMLElement));
    fireEvent.contextMenu(row()!, { composed: true });
    await action();
    revision++;
    showMenu(model());
    fireEvent.keyDown(await action(), { key: "Enter" });
    await waitFor(() => expect(expired).toHaveBeenCalledOnce());
    expect(submit).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("menuitem", { name: "移动到" })).toBeNull());
    fireEvent.contextMenu(row()!, { composed: true });
    fireEvent.click(await action());
    await waitFor(() => expect(submit).toHaveBeenCalledExactlyOnceWith(2));
  } finally {
    close();
  }
});

test("文件夹行内创建只在提交时写一次，取消、切走和文件删除均不调用上游清理", async () => {
  const { entries, createFolder, onDelete, writes, root, input, begin, view, close } = inlineFolderTree([
    newEntry(path),
  ]);
  try {
    await waitFor(() => expect(root()?.querySelector('[data-item-path="source.md"]')).toBeInstanceOf(HTMLElement));
    const first = await begin();
    expect(writes).toEqual([]);
    fireEvent.keyDown(first, { key: "Escape" });
    await waitFor(() => expect(input()).toBeNull());
    expect(createFolder).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();

    const abandoned = await begin();
    fireEvent.input(abandoned, { target: { value: "未确认" } });
    fireEvent.blur(abandoned);
    await waitFor(() => expect(input()).toBeNull());
    expect(writes).toEqual([]);

    const blank = await begin();
    fireEvent.input(blank, { target: { value: "   " } });
    fireEvent.keyDown(blank, { key: "Enter" });
    if (input()) fireEvent.keyDown(input()!, { key: "Escape" });
    await waitFor(() => expect(input()).toBeNull());
    expect(writes).toEqual([]);

    const next = await begin();
    const name = next.value;
    expect(name).toBe("New Folder");
    fireEvent.keyDown(next, { key: "Enter" });
    await waitFor(() => expect(createFolder).toHaveBeenCalledExactlyOnceWith({ path: name }));
    await waitFor(() => expect(input()).toBeNull());
    await act(async () => emitFileTreeMenuActionDelete(target));
    await waitFor(() => expect(onDelete).toHaveBeenCalledExactlyOnceWith([path]));
    await begin();
    view.unmount();
    expect(writes).toEqual(["/api/create-folder"]);
    expect(entries.map(({ path }) => path)).toEqual([path, name]);
    expect(onDelete).toHaveBeenCalledOnce();
  } finally {
    close();
  }
});

test("新建目录避开当前标签隐藏的同名文件，写入失败恢复最新标签", async () => {
  const { createFolder, showOnly, begin, root, close } = inlineFolderTree([
    newEntry(path),
    newEntry("New Folder"),
    newEntry("second.md"),
  ]);
  const hasRow = (name: string) => !!root()?.querySelector(`[data-item-path="${name}"]`);
  try {
    await waitFor(() => expect(hasRow("New Folder")).toBe(true));
    showOnly(path);
    await waitFor(() => expect(hasRow("New Folder")).toBe(false));
    const field = await begin();
    expect(field.value).toBe("New Folder 2");
    const gate = Promise.withResolvers<{ path: string }>();
    createFolder.mockImplementationOnce(() => gate.promise);
    fireEvent.input(field, { target: { value: "候选" } });
    fireEvent.keyDown(field, { key: "Enter" });
    await waitFor(() => expect(createFolder).toHaveBeenCalledExactlyOnceWith({ path: "候选" }));
    showOnly("second.md");
    await waitFor(() => expect(hasRow("second.md")).toBe(true));
    gate.reject(new Error("目录创建被拒"));
    await screen.findByText("目录创建被拒");
    expect(hasRow("second.md")).toBe(true);
    expect(hasRow(path)).toBe(false);
    expect(hasRow("候选/")).toBe(false);
  } finally {
    close();
  }
});

test("空目录给首个文件夹命名时拦截外部拖入，取消后仍能再次命名", async () => {
  const { begin, writes, close } = inlineFolderTree([]);
  // jsdom does not provide DragEvent. Keep the native capture path through the shadow root.
  if (!globalThis.DragEvent) vi.stubGlobal("DragEvent", class extends MouseEvent {});
  try {
    await waitFor(() => expect(document.querySelector(".file-tree-empty-text")).not.toBeNull());
    const field = await begin();
    const dataTransfer = { types: ["Files"], files: [new File(["content"], "sample.txt")], dropEffect: "copy" };
    expect(fireEvent.dragOver(field, { dataTransfer })).toBe(false);
    expect(dataTransfer.dropEffect).toBe("none");
    expect(fireEvent.drop(field, { dataTransfer })).toBe(false);
    fireEvent.keyDown(field, { key: "Escape" });
    await waitFor(() => expect(document.querySelector(".file-tree-empty-text")).not.toBeNull());
    expect(document.querySelector(FILE_TREE_TAG_NAME)).toBeNull();
    const again = await begin();
    expect(again.value).toBe("New Folder");
    expect(writes).toEqual([]);
  } finally {
    close();
    vi.unstubAllGlobals();
  }
});

test("空目录在命名时出现同名文件夹，冲突后不删除外部新建的对象", async () => {
  const { entries, createFolder, onDelete, writes, begin, close } = inlineFolderTree([]);
  try {
    await waitFor(() => expect(document.querySelector(".file-tree-empty-text")).not.toBeNull());
    const field = await begin();
    expect(writes).toEqual([]);
    const taken = "外部目录";
    entries.push({ ...newEntry(taken), kind: "dir" });
    fireEvent.input(field, { target: { value: taken } });
    fireEvent.keyDown(field, { key: "Enter" });
    await screen.findByText("目录名已占用");
    expect(createFolder).toHaveBeenCalledExactlyOnceWith({ path: taken });
    expect(writes).toEqual(["/api/create-folder"]);
    expect(onDelete).not.toHaveBeenCalled();
    expect(entries.map(({ path }) => path)).toEqual([taken]);
  } finally {
    close();
  }
});

test.each(["web", "desktop"])("%s 文件树初次列举、窗口恢复和打开路径菜单均不探测外部代理", async (host) => {
  const detectProtocol = vi.fn(async () => ({ installed: false }));
  const list = vi.fn(async () => ({ entries: [newEntry(path)] }));
  const request = createHostFetch(
    filesRoutes({
      list,
      isDisplayHidden: () => false,
      showHidden: () => true,
      createPage: vi.fn(),
      createFolder: vi.fn(),
      duplicate: vi.fn(),
      rename: vi.fn(),
      workspace: () => ({ root: "/vault", separator: "/" }),
    }),
  );
  const requests: string[] = [];
  const stop = attachOkFetch((input, init) => {
    requests.push(String(input));
    return request(input, init);
  });
  vi.stubGlobal("okDesktop", host === "desktop" ? { platform: "win32", shell: { detectProtocol } } : undefined);
  try {
    renderTree(<FileTree requestSystemDelete={vi.fn()} />);
    const row = () =>
      document.querySelector(FILE_TREE_TAG_NAME)?.shadowRoot?.querySelector(`[data-item-path="${path}"]`);
    await waitFor(() => expect(row()).toBeInstanceOf(HTMLElement));
    const listed = list.mock.calls.length;
    expect(listed).toBeGreaterThan(0);
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(listed));
    fireEvent.contextMenu(row()!, { composed: true });
    const copy = await screen.findByRole("menuitem", { name: "Copy path" });
    fireEvent.keyDown(copy, { key: "ArrowRight" });
    const full = await screen.findByRole("menuitem", { name: "Full path" });
    expect(full.getAttribute("aria-disabled")).toBeNull();
    expect(requests).toContain("/api/workspace");
    expect(requests).not.toContain("/api/installed-agents");
    expect(detectProtocol).not.toHaveBeenCalled();
  } finally {
    cleanup();
    stop();
    vi.unstubAllGlobals();
  }
});

test.each([
  { id: LINK_DECORATION_ICON_ID, Icon: Link2 },
  { id: AGENT_DECORATION_ICON_ID, Icon: Bot },
  { id: RESTRICTED_DECORATION_ICON_ID, Icon: Lock },
])("文件树标识 $id 与 Lucide 图标图形一致", ({ id, Icon }) => {
  const sprite = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">${FILE_TREE_DECORATION_SYMBOLS}</svg>`,
    "image/svg+xml",
  );
  const symbol = sprite.getElementById(id)!;
  const view = render(<Icon />);
  const icon = view.container.querySelector("svg")!;
  expect(symbol.getAttribute("viewBox")).toBe(icon.getAttribute("viewBox"));
  expect(symbol.getAttribute("stroke")).toBe("currentColor");
  expect(Array.from(symbol.children)).toEqual(Array.from(icon.children));
  view.unmount();
});

test("虚拟行复用时更新目录计数，切到文件后清除目录说明", () => {
  const root = document.createElement("div");
  const row = root.appendChild(document.createElement("div"));
  row.dataset.type = "item";
  row.dataset.itemPath = "会议/";
  const count = (path: string) => (path === "会议" ? { text: "2", description: "2 个文件（含子目录）" } : undefined);
  applyExtensionBadges(root, count);
  applyExtensionBadges(root, count);
  expect(row.querySelectorAll("[data-ok-ext-badge]")).toHaveLength(1);
  expect(row.textContent).toBe("2");
  expect(row.getAttribute("aria-description")).toBe("2 个文件（含子目录）");
  row.dataset.itemPath = "README";
  applyExtensionBadges(root, count);
  expect(row.querySelector("[data-ok-ext-badge]")).toBeNull();
  expect(row.hasAttribute("aria-description")).toBe(false);
});

test.each([
  {
    endpoint: "/api/duplicate-path",
    invoke: () => emitFileTreeMenuActionDuplicate(target),
    result: "copy.md",
    toast: "File duplicated",
  },
  {
    endpoint: "/api/rename-path",
    invoke: () => emitFileTreeMenuActionRename(target),
    rename: true,
    result: destination,
  },
  {
    endpoint: "/api/template/import",
    invoke: () => emitFileTreeMenuActionImportTemplate(target, false),
    result: "模板/source.md",
    toast: "Template imported",
  },
  { endpoint: "/api/create-folder", createFolder: true },
  { endpoint: "/api/documents", listing: true },
  { endpoint: "/api/workspace", workspace: true },
  { endpoint: "/api/upload", upload: true, result: "upload.txt" },
])(
  "H04 resource tree $endpoint reflects accepted operations and rejected writes",
  async ({ endpoint, invoke, result, toast, createFolder, rename, listing, upload, workspace }) => {
    for (const failed of [true, false]) {
      const folders: string[] = [];
      const folderWrites: string[] = [];
      const tree = createRef<FileTreeHandle>();
      const row = (path: string) =>
        document.querySelector(FILE_TREE_TAG_NAME)?.shadowRoot?.querySelector(`[data-item-path="${path}"]`) ?? null;
      const failure = "Vault 写入暂时不可用";
      let entries = upload ? [] : [newEntry(path)];
      const change = (next: HostFsEntry[]): void => {
        if (failed) throw new Error(failure);
        entries = next;
      };
      const dispose = registerHostRoutes(
        filesRoutes({
          list: async () => {
            if (listing && failed) throw new Error(failure);
            return { entries };
          },
          listDocumentPaths: async () => entries,
          isDisplayHidden: () => false,
          showHidden: () => true,
          rename: async () => {
            change([newEntry(destination)]);
            return { moved: { [path]: destination } };
          },
          duplicate: async () => {
            change([...entries, newEntry("copy.md")]);
            return { path: "copy.md", paths: ["copy.md"] };
          },
          importTemplate: async () => {
            change([...entries, newEntry("模板/source.md")]);
            return { path: "模板/source.md" };
          },
          createPage: async ({ path }) => ({ path }),
          createFolder: async ({ path }) => {
            if (failed) throw new Error(failure);
            folders.push(path);
            entries.push({ ...newEntry(path), kind: "dir" });
            return { path };
          },
          upload: async ({ file }) => {
            change([newEntry(file.name)]);
            return { path: file.name };
          },
          workspace: () => {
            if (workspace && failed) throw new Error(failure);
            return { root: "/vault", separator: "/" };
          },
        }),
      );
      const responses: Response[] = [];
      let listed = false;
      const stop = attachOkFetch(async (input, init) => {
        const response = await hostFetch(input, init);
        if (createFolder && init?.method === "POST") folderWrites.push(String(input));
        if (String(input).startsWith("/api/documents?showAll=true")) {
          listed = true;
          if (listing) responses.push(response.clone());
        } else if (String(input) === endpoint && !listing) responses.push(response.clone());
        return response;
      });
      try {
        renderTree(
          <>
            <FileTree ref={tree} requestSystemDelete={vi.fn()} />
            <Toaster />
          </>,
        );
        await waitFor(() => expect(listed).toBe(true));
        if (workspace) {
          await waitFor(() => expect(responses.map(({ status }) => status)).toEqual([failed ? 500 : 200]));
          const file = await waitFor(() => {
            const file = row(path);
            expect(file).not.toBeNull();
            return file!;
          });
          fireEvent.contextMenu(file, { composed: true });
          const copy = await screen.findByRole("menuitem", { name: "Copy path" });
          fireEvent.keyDown(copy, { key: "ArrowRight" });
          const full = await screen.findByRole("menuitem", { name: "Full path" });
          expect(full.getAttribute("aria-disabled")).toBe(failed ? "true" : null);
          if (failed) expect(await responses[0]!.json()).toMatchObject({ code: "HOST_ERROR" });
          return;
        }
        if (upload) {
          const dropZone = await screen.findByRole("region", { name: "File drop zone" });
          const file = new File(["Test content"], "upload.txt", { type: "text/plain" });
          fireEvent.drop(dropZone, { dataTransfer: { files: [file], types: ["Files"] } });
        } else if (!listing) {
          await waitFor(() => expect(row(path)).not.toBeNull());
          await act(async () => {
            if (createFolder) tree.current!.startCreating("folder", "");
            else invoke!();
          });
        }
        if (rename || createFolder) {
          const input = await waitFor(() => {
            const field = document.querySelector(FILE_TREE_TAG_NAME)?.shadowRoot?.querySelector("input");
            expect(field).toBeInstanceOf(HTMLInputElement);
            return field!;
          });
          if (createFolder) expect(responses).toHaveLength(0);
          fireEvent.input(input, { target: { value: createFolder ? "项目目录" : "renamed" } });
          fireEvent.keyDown(input, { key: "Enter" });
        }
        await waitFor(() => expect(responses.map(({ status }) => status)).toContain(failed ? 500 : 200));
        if (failed) {
          const error = await screen.findByText(failure);
          expect(error.closest("[data-sonner-toast], [role=alertdialog], [role=alert]")).not.toBeNull();
          expect(entries.map((entry) => entry.path)).toEqual(upload ? [] : [path]);
          expect(await responses[0]!.json()).toMatchObject({ code: "HOST_ERROR" });
        } else {
          if (toast) {
            await screen.findByText(toast);
            expect(entries.map((entry) => entry.path)).toContain(result);
          } else if (listing) {
            await waitFor(() => expect(row(path)).not.toBeNull());
          } else if (createFolder) {
            expect(folders).toEqual(["项目目录"]);
            await waitFor(() => expect(row(`${folders[0]}/`)).not.toBeNull());
          } else if (result) {
            await waitFor(() => expect(row(result)).not.toBeNull());
            expect(row(path)).toBeNull();
          } else {
            await waitFor(() => expect(row(path)).toBeNull());
            expect(entries).toEqual([]);
          }
          expect(screen.queryByText(failure)).toBeNull();
        }
        if (createFolder) expect(folderWrites).toEqual(["/api/create-folder"]);
      } finally {
        cleanup();
        stop();
        dispose();
        window.location.hash = "";
      }
    }
  },
);

test("B10 实际宿主文件树已选图像的 Enter 再打开同一资产，长按不重复投递", async () => {
  const photo = "B10-host-photo.svg";
  const sibling = "B10-host-other.svg";
  const entries = [newEntry(photo), newEntry(sibling)];
  const openTarget = vi.fn();
  const write = vi.fn(async () => {
    throw new Error("ordinary keyboard fixture must not write");
  });
  const dispose = registerHostRoutes(
    filesRoutes({
      list: async () => ({ entries }),
      listDocumentPaths: async () => entries,
      isDisplayHidden: () => false,
      showHidden: () => true,
      rename: write,
      duplicate: write,
      createPage: write,
      createFolder: write,
      upload: write,
      workspace: () => ({ root: "/vault", separator: "/" }),
    }),
  );
  const stop = attachOkFetch((input, init) => hostFetch(input, init));
  try {
    render(
      <TooltipProvider>
        <HostConfigProvider>
          <DocumentProvider
            host={{
              activeTarget: { kind: "asset", target: photo, assetPath: photo, mediaKind: null },
              activeDocName: null,
              openTarget,
            }}
          >
            <PageListProvider>
              <SidebarProvider>
                <FileTree requestSystemDelete={vi.fn()} />
              </SidebarProvider>
            </PageListProvider>
          </DocumentProvider>
        </HostConfigProvider>
      </TooltipProvider>,
    );
    const selected = () =>
      document
        .querySelector(FILE_TREE_TAG_NAME)
        ?.shadowRoot?.querySelector<HTMLElement>(
          '[role="treeitem"][data-item-path="' + photo + '"][aria-selected="true"]',
        );
    await waitFor(() => expect(selected()).toBeInstanceOf(HTMLElement));
    selected()!.focus();
    await waitFor(() => expect((selected()!.getRootNode() as ShadowRoot).activeElement).toBe(selected()));
    openTarget.mockClear();
    const press = async (repeat = false) => {
      const event = new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        composed: true,
        cancelable: true,
        repeat,
      });
      await act(() => {
        selected()!.dispatchEvent(event);
      });
      return event.defaultPrevented;
    };
    expect(await press()).toBe(true);
    expect(openTarget).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ kind: "asset", target: photo, assetPath: photo }),
      expect.anything(),
    );
    expect(await press(true)).toBe(true);
    expect(openTarget).toHaveBeenCalledTimes(1);
    expect(selected()).toBeTruthy();
    expect((selected()!.getRootNode() as ShadowRoot).activeElement).toBe(selected());
    expect(write).not.toHaveBeenCalled();
  } finally {
    cleanup();
    stop();
    dispose();
    window.location.hash = "";
  }
});

test("定向目录更新只向文件路由列举受影响的展开目录，窗口恢复仍校准根与全部展开目录", async () => {
  let invalidate: ((affected: DirectoryFilter) => void) | undefined;
  const watch: WatchDirectories = (listener) => {
    invalidate = listener;
    return () => {
      invalidate = undefined;
    };
  };
  const listing = vi.fn(async (dir: string, signal?: AbortSignal) => {
    signal?.throwIfAborted();
    const entries: HostFsEntry[] = dir
      ? [{ kind: "file", path: dir + "/a.md", name: "a.md", size: 1, mtimeMs: 1 }]
      : ["left", "right"].map((path) => ({ name: path, path, kind: "dir" }));
    return { entries };
  });
  const request = createHostFetch(
    filesRoutes({
      list: listing,
      isDisplayHidden: () => false,
      showHidden: () => false,
      createPage: vi.fn(),
      createFolder: vi.fn(),
      duplicate: vi.fn(),
      rename: vi.fn(),
      workspace: () => ({ root: "/", separator: "/" }),
    }),
  );
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TreeRefresh value={watch}>
      <OkFetchContext value={request}>{children}</OkFetchContext>
    </TreeRefresh>
  );
  const view = renderHook(
    () =>
      useFileTreeListing({
        showHiddenFiles: false,
        showOnlyMarkdownFiles: false,
        showOkFolders: false,
        messages: {
          fallbackErrorTitle: "fallback",
          schemaMismatchTitle: "schema",
          couldNotReachServerTitle: "connection",
        },
      }),
    { wrapper },
  );
  try {
    await waitFor(() => expect(view.result.current.documents).toHaveLength(2));
    act(() => view.result.current.observeExpandedFolderPaths(["left/", "right/"]));
    await waitFor(() => expect(view.result.current.documents).toHaveLength(4));
    const dirs = () => listing.mock.calls.map(([dir]) => dir);
    const pending = Promise.withResolvers<{ entries: HostFsEntry[] }>();
    listing.mockImplementationOnce(() => pending.promise);
    listing.mockClear();
    await act(async () => invalidate?.((dir) => dir === "left"));
    expect(dirs()).toEqual(["left"]);
    const pendingSignal = listing.mock.calls[0]?.[1];
    await act(async () => invalidate?.((dir) => dir === "left"));
    expect(pendingSignal?.aborted).toBe(true);
    expect(dirs()).toEqual(["left"]);
    await act(async () => {
      pending.resolve({ entries: [] });
    });
    await waitFor(() => expect(dirs()).toEqual(["left", "left"]));
    expect(view.result.current.documents).toHaveLength(4);
    listing.mockClear();
    await act(async () => invalidate?.((dir) => dir === ""));
    expect(dirs()).toEqual([""]);
    listing.mockClear();
    act(() => view.result.current.observeExpandedFolderPaths(["right/"]));
    await act(async () => invalidate?.((dir) => dir === "left"));
    expect(dirs()).toEqual([]);
    act(() => view.result.current.observeExpandedFolderPaths(["left/", "right/"]));
    await waitFor(() => expect(dirs()).toEqual(["left"]));
    listing.mockClear();
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(dirs().sort()).toEqual(["", "left", "right"]));
  } finally {
    view.unmount();
  }
  expect(invalidate).toBeUndefined();
});

test("B07 真实文件树菜单不能把隐藏操作交给重授后的写入方", async () => {
  const { root, close, showHide } = inlineFolderTree([newEntry(path)]);
  const old = vi.fn(),
    fresh = vi.fn();
  const row = () => root()?.querySelector(`[data-item-path="${path}"]`);
  const action = () => screen.findByRole("menuitem", { name: /Hide this file|隐藏此文件|隐藏此文档|隐藏该文件/i });
  try {
    await waitFor(() => expect(row()).toBeInstanceOf(HTMLElement));
    fireEvent.contextMenu(row()!, { composed: true });
    expect((await action()).getAttribute("aria-disabled")).toBe("true");
    fireEvent.keyDown(await action(), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    showHide(old);
    fireEvent.contextMenu(row()!, { composed: true });
    await action();
    showHide();
    showHide(fresh);
    await waitFor(async () => expect((await action()).getAttribute("aria-disabled")).toBe("true"));
    fireEvent.keyDown(await action(), { key: "Enter" });
    expect(fresh).not.toHaveBeenCalled();
    expect(old).not.toHaveBeenCalled();
    fireEvent.keyDown(await action(), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    fireEvent.contextMenu(row()!, { composed: true });
    fireEvent.keyDown(await action(), { key: "Enter" });
    await waitFor(() => expect(fresh).toHaveBeenCalledExactlyOnceWith(path, "file"));
    expect(old).not.toHaveBeenCalled();
  } finally {
    close();
  }
});
