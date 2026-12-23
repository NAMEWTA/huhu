// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { createHostFetch } from "../src/host/host-fetch";
import { PageListProvider, usePageList } from "../src/vendor/open-knowledge/app/src/components/PageListContext";
import {
  buildPagesByBasenameIndex,
  buildPagesBySlugIndex,
  getPageListCache,
} from "../src/vendor/open-knowledge/app/src/editor/page-list-cache";
import { OkFetchContext } from "../src/vendor/open-knowledge/app/src/lib/ok-fetch";

vi.mock("@lingui/core/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("@/editor/page-list-cache", { spy: true });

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
