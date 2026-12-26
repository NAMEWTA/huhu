// @vitest-environment jsdom
import type { VaultIndexSnapshot } from "@huhu/contracts";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { useReferenceCandidates, useReferenceIndex, type ReferenceIndex } from "../src/resources/useReferenceIndex.js";

const query = vi.hoisted(() => ({ data: undefined as VaultIndexSnapshot | undefined, observe: vi.fn() }));
vi.mock("../src/engine-client/react.js", () => ({
  useCapability: () => {
    query.observe();
    return query;
  },
}));
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

test("两个编辑器共用目录快照，换库后旧补全函数使用新库同修订的内容", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const root = createRoot(document.createElement("div"));
  const results: ReferenceIndex[] = [];
  function Editor({ index }: { index: number }) {
    results[index] = useReferenceIndex();
    return null;
  }
  const render = () =>
    act(() =>
      root.render(
        <>
          <Editor index={0} />
          <Editor index={1} />
        </>,
      ),
    );
  try {
    query.data = { revision: 1, entries: [{ path: "甲库文档.md", type: "file", size: 8, mtimeMs: 1 }] };
    await render();
    const original = results[0]!;
    expect(original.pages).toBe(results[1]!.pages);
    expect(original.exists("甲库文档.md#标题")).toBe(true);

    query.data = { revision: 1, entries: [{ path: "乙库文件夹", type: "dir", size: 0, mtimeMs: 1 }] };
    await render();
    expect(results[0]!.pages).toBe(results[1]!.pages);
    expect(results[0]!.pages).not.toBe(original.pages);
    expect(results[0]!.exists("甲库文档.md")).toBe(false);
    expect(results[0]!.exists("乙库文件夹")).toBe(true);
    expect(original.search("")).toEqual([{ path: "乙库文件夹/", kind: "folder" }]);
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

test("已有订阅的正文共享候选，撤权清空已注册的搜索函数，重授同修订不复活旧路径", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const root = createRoot(document.createElement("div"));
  let current!: ReturnType<typeof useReferenceCandidates>;
  function Surface({ snapshot }: { snapshot?: VaultIndexSnapshot | undefined }) {
    current = useReferenceCandidates(snapshot?.entries);
    return null;
  }
  const render = (snapshot?: VaultIndexSnapshot) => act(() => root.render(<Surface snapshot={snapshot} />));
  query.observe.mockClear();
  try {
    await render({ revision: 3, entries: [{ path: "旧项目.md", type: "file", size: 9, mtimeMs: 1 }] });
    const { search, pages } = current;
    expect(search("旧")).toEqual([{ path: "旧项目.md", kind: "file" }]);
    await render();
    expect(current.search).toBe(search);
    expect(current.pages).not.toBe(pages);
    expect(current.pages).toEqual([]);
    expect(search("")).toEqual([]);
    await render({ revision: 3, entries: [{ path: "授权目录", type: "dir", size: 0, mtimeMs: 2 }] });
    expect(search("")).toEqual([{ path: "授权目录/", kind: "folder" }]);
    expect(query.observe).not.toHaveBeenCalled();
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
