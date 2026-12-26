// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { TreeRefresh, type DirectoryFilter, type WatchDirectories } from "../src/host/tree-refresh";
import { createHostFetch } from "../src/host/host-fetch";
import { filesRoutes, type HostFsEntry } from "../src/host/routes/files";
import { useFileTreeListing } from "../src/vendor/open-knowledge/app/src/components/use-file-tree-listing";
import { OkFetchContext } from "../src/vendor/open-knowledge/app/src/lib/ok-fetch";
import "./vendor-jsdom-setup";

test("定向目录更新只向文件路由列举受影响的展开目录，窗口恢复仍校准根与全部展开目录", async () => {
  let invalidate: ((affected: DirectoryFilter) => void) | undefined;
  const watch: WatchDirectories = (listener) => {
    invalidate = listener;
    return () => {
      invalidate = undefined;
    };
  };
  const listing = vi.fn(async (dir: string) => {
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
    listing.mockClear();
    await act(async () => invalidate?.((dir) => dir === "left"));
    expect(dirs()).toEqual(["left"]);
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
