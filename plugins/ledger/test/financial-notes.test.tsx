// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { ModuleReadsActive } from "@huhu/workbench";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Book } from "../src/shared/books.js";
import type { ReferenceOwner, ReferenceView } from "../src/shared/references.js";

type Kind = ReferenceView["resource"]["kind"];
type Query = {
  data?: unknown;
  dataUpdatedAt: number;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  error: Error | null;
  refetch: () => Promise<unknown>;
};
const harness = vi.hoisted(() => ({
  queries: {} as Record<string, Query>,
  calls: [] as { capability: string; input: unknown; write: boolean }[],
  invalidation: undefined as (() => void) | undefined,
  connection: 1,
}));

vi.mock("@huhu/workbench", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/workbench")>();
  return {
    ...actual,
    useEngine: () => ({
      vaultId: "fixture-vault",
      connectionGeneration: harness.connection,
      async call(capability: string, input: unknown, options: { write: boolean }) {
        harness.calls.push({ capability, input, write: options.write });
        return { id: "fixture-receipt" };
      },
    }),
    useQueryClient: () => ({
      invalidateQueries: async () => harness.invalidation?.(),
    }),
    useCapability: (capability: string) => {
      const result = harness.queries[capability];
      if (!result) throw new Error(`Unexpected query: ${capability}`);
      return result;
    },
  };
});

const { FinancialNotes } = await import("../src/ui/FinancialNotes.js");
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const book: Book = {
  id: "398f08da-82a3-4926-b5c9-c3516b883be7",
  name: "合成账本",
  status: "active",
  schemaVersion: 1,
  defaultCurrency: "CNY",
  revision: "book-r1",
};
const owner: ReferenceOwner = { kind: "book" };
const row = (kind: Kind, status: ReferenceView["status"]): ReferenceView => ({
  id: kind === "note" ? "1e4d54a4-52e6-4cbd-8151-cc1a6b26db70" : "63498a49-9e47-4d69-8182-b8d128b12031",
  owner,
  resource: {
    kind,
    documentId: kind === "note" ? "linked-note" : "linked-archive",
    path: kind === "note" ? "Notes/关联笔记.md" : "Archives/关联档案.md",
  },
  status,
});

const plugin = (runtimeState: "active" | "inactive" | "failed", desiredEnabled: boolean) => [
  { id: "notes", runtimeState, desiredEnabled },
];
const directory = (kind: Kind) =>
  kind === "note"
    ? [{ id: "fixture-note", title: "候选笔记", path: "Notes/候选笔记.md" }]
    : [{ noteId: "fixture-archive", name: "候选档案", path: "Archives/候选档案.md" }];
const candidateName = { note: "候选笔记", archive: "候选档案" };
const directoryName = { note: "notes.list", archive: "archives.list" };
const kindName = { note: "笔记", archive: "档案" };
const query = (data: unknown, dataUpdatedAt = 10): Query => ({
  data,
  dataUpdatedAt,
  isPending: false,
  isError: false,
  isFetching: false,
  error: null,
  refetch: vi.fn(async () => undefined),
});
const observeRows = (rows: ReferenceView[], revision = "reference-r1", at = 20) => {
  harness.queries["ledger.references.list"] = {
    ...harness.queries["ledger.references.list"]!,
    data: { revision, rows },
    dataUpdatedAt: at,
  };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  harness.calls = [];
  harness.invalidation = undefined;
  harness.connection = 1;
  harness.queries = {
    "plugins.list": query(plugin("active", true)),
    "ledger.references.list": query({ revision: "reference-r1", rows: [] }, 20),
    "notes.list": query(directory("note")),
    "archives.list": query(directory("archive")),
  };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const render = (currentOwner: ReferenceOwner = owner, readsActive = true) =>
  act(() =>
    root.render(
      <ModuleReadsActive.Provider value={readsActive}>
        <MotionProvider preference="reduced">
          <FinancialNotes
            title="普通财务笔记"
            book={book}
            owner={currentOwner}
            readOnly={false}
            close={() => undefined}
            openResource={() => undefined}
          />
        </MotionProvider>
      </ModuleReadsActive.Provider>,
    ),
  );
const button = (name: string) =>
  Array.from(document.querySelectorAll("button")).find(
    (entry) => entry.textContent?.trim() === name || entry.getAttribute("aria-label") === name,
  );
const click = async (name: string) => {
  const target = button(name);
  expect(target).toBeDefined();
  expect(target?.disabled).toBe(false);
  await act(async () => target!.click());
};
const pick = async (name: string) => {
  const label = Array.from(document.querySelectorAll("label")).find((entry) => entry.textContent?.includes(name));
  const input = label?.querySelector("input[type=radio]") as HTMLInputElement | null | undefined;
  expect(input).toBeTruthy();
  await act(async () => input!.click());
};
const text = () => document.body.textContent ?? "";

test.each([
  ["note", "archive"],
  ["archive", "note"],
] as const)("只阻止 %s 目录的旧快照，仍能关联实际可用的 %s", async (unavailable, available) => {
  const failed = row(unavailable, "notes-disabled");
  const allowed = row(available, "available");
  observeRows([failed, allowed]);
  await render();
  expect(text()).toContain(`${kindName[unavailable]}目录暂不可用`);
  expect(text()).not.toContain("Notes 已停用");
  expect(harness.queries["plugins.list"]!.refetch).toHaveBeenCalledTimes(1);
  expect(button(`打开 ${allowed.resource.path}`)).toBeDefined();
  expect(button(`打开 ${failed.resource.path}`)).toBeUndefined();
  expect(button("关联已有资源")?.disabled).toBe(false);
  await click("关联已有资源");
  expect(text()).not.toContain(candidateName[unavailable]);
  expect(text()).toContain(candidateName[available]);
  await pick(candidateName[available]);
  await click("确认关联");
  expect(harness.calls).toEqual([
    {
      capability: "ledger.references.link",
      input: {
        bookId: book.id,
        owner,
        expectedRevision: "reference-r1",
        resource: { kind: available, path: directory(available)[0]!.path },
      },
      write: true,
    },
  ]);
  expect(harness.queries["plugins.list"]!.refetch).toHaveBeenCalledTimes(1);
});

test("停放页保留局部读回观察、不额外拉取，重返才核一次真实插件状态", async () => {
  observeRows([row("note", "notes-disabled")]);
  await render(owner, false);
  const refetch = harness.queries["plugins.list"]!.refetch;
  expect(refetch).not.toHaveBeenCalled();
  await render(owner, true);
  expect(refetch).toHaveBeenCalledTimes(1);
  await render(owner, false);
  observeRows([row("archive", "notes-disabled")], "reference-r2", 30);
  await render(owner, false);
  expect(refetch).toHaveBeenCalledTimes(1);
  await render(owner, true);
  expect(refetch).toHaveBeenCalledTimes(2);
  await render(owner, true);
  expect(refetch).toHaveBeenCalledTimes(2);
  expect(harness.calls).toEqual([]);
});

test("实际全插件停用读回前不能冒称停用，最后一个关联仍可按原 revision 移除", async () => {
  const failed = row("note", "notes-disabled");
  observeRows([failed]);
  await render();
  expect(text()).not.toContain("Notes 已停用");
  expect(harness.queries["plugins.list"]!.refetch).toHaveBeenCalledTimes(1);
  harness.invalidation = () => observeRows([], "reference-r2", 30);
  await click(`移除关联 ${failed.resource.path}`);
  await render();
  expect(harness.calls).toEqual([
    {
      capability: "ledger.references.unlink",
      input: { bookId: book.id, owner, referenceId: failed.id, expectedRevision: "reference-r1" },
      write: true,
    },
  ]);
  expect(text()).toContain("尚无财务笔记关联");
  harness.queries["plugins.list"] = {
    ...harness.queries["plugins.list"]!,
    data: plugin("inactive", false),
    dataUpdatedAt: 31,
  };
  await render();
  expect(text()).toContain("Notes 已停用");
  expect(button("关联已有资源")?.disabled).toBe(true);
});

test("移除最后一个暂不可用关联不恢复旧目录；同 kind 明确新读取后可以恢复", async () => {
  const failed = row("note", "notes-disabled");
  observeRows([failed]);
  await render();
  harness.invalidation = () => observeRows([], "reference-r2", 30);
  await click(`移除关联 ${failed.resource.path}`);
  await render();
  expect(text()).toContain("笔记目录暂不可用");
  expect(text()).not.toContain("Notes 已停用");
  await click("关联已有资源");
  expect(text()).not.toContain("候选笔记");
  expect(text()).toContain("候选档案");
  // A later cache completion alone does not tell us when its request began.
  harness.queries[directoryName.note] = { ...harness.queries[directoryName.note]!, dataUpdatedAt: 35 };
  await render();
  expect(text()).not.toContain("候选笔记");
  let finish!: (result: unknown) => void;
  const refetch = vi.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  harness.queries[directoryName.note] = { ...harness.queries[directoryName.note]!, refetch };
  await render();
  await click("重新读取笔记目录");
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(text()).not.toContain("候选笔记");
  harness.queries[directoryName.note] = { ...harness.queries[directoryName.note]!, dataUpdatedAt: 40 };
  await act(() => finish({ isSuccess: true, data: directory("note"), dataUpdatedAt: 40 }));
  await render();
  expect(text()).toContain("候选笔记");
  expect(text()).not.toContain("笔记目录暂不可用");
  await pick("候选笔记");
  await click("确认关联");
  expect(harness.calls).toHaveLength(2);
  expect(harness.calls[1]).toEqual({
    capability: "ledger.references.link",
    input: {
      bookId: book.id,
      owner,
      expectedRevision: "reference-r2",
      resource: { kind: "note", path: "Notes/候选笔记.md" },
    },
    write: true,
  });
});

test("新的 owner 负证被观察后，较早显式恢复请求的迟到回执不解除限制", async () => {
  observeRows([row("note", "notes-disabled")]);
  await render();
  await click("关联已有资源");
  let finish!: (result: unknown) => void;
  const refetch = vi.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  harness.queries[directoryName.note] = { ...harness.queries[directoryName.note]!, refetch };
  await render();
  await click("重新读取笔记目录");
  observeRows([row("note", "notes-disabled")], "reference-r2", 30);
  await render();
  harness.queries[directoryName.note] = { ...harness.queries[directoryName.note]!, dataUpdatedAt: 40 };
  await act(() => finish({ isSuccess: true, data: directory("note"), dataUpdatedAt: 40 }));
  await render();
  expect(text()).not.toContain("候选笔记");
  expect(text()).toContain("候选档案");
  expect(text()).toContain("笔记目录暂不可用");
  expect(harness.calls).toEqual([]);
});

test("目录正在读取或发生普通读错时不显示旧选项，也不遮住另一目录", async () => {
  await render();
  await click("关联已有资源");
  await pick("候选笔记");
  expect(button("确认关联")?.disabled).toBe(false);
  harness.queries[directoryName.note] = {
    ...harness.queries[directoryName.note]!,
    isError: true,
    error: new Error("笔记目录读取未完成"),
  };
  harness.queries[directoryName.archive] = {
    ...harness.queries[directoryName.archive]!,
    data: undefined,
    isPending: true,
  };
  await render();
  expect(text()).not.toContain("候选笔记");
  expect(text()).not.toContain("Notes 已停用");
  expect(button("确认关联")?.disabled).toBe(true);
  expect(text()).toContain("正在读取资源");
  harness.queries[directoryName.archive] = query(directory("archive"), 40);
  await render();
  expect(text()).toContain("候选档案");
  expect(text()).not.toContain("候选笔记");
  await pick("候选档案");
  expect(button("确认关联")?.disabled).toBe(false);
  harness.queries[directoryName.note] = { ...query(undefined, 0), isPending: true };
  await render();
  expect(text()).toContain("候选档案");
  expect(button("确认关联")?.disabled).toBe(false);
  expect(harness.calls).toEqual([]);
});

test.each([
  ["inactive", true],
  ["failed", true],
] as const)("插件 %s 且期望启用时只能报告当前不可用", async (runtimeState, desiredEnabled) => {
  harness.queries["plugins.list"] = query(plugin(runtimeState, desiredEnabled));
  await render();
  expect(text()).not.toContain("Notes 已停用");
  expect(text()).toContain("Notes 当前不可用");
  expect(button("关联已有资源")?.disabled).toBe(true);
});

test("已有 active 缓存但插件刷新报错时不能声称已停用，也不能发新写请求", async () => {
  harness.queries["plugins.list"] = {
    ...query(plugin("active", true)),
    isError: true,
    error: new Error("插件状态暂时无法核实"),
  };
  await render();
  expect(text()).toContain("插件状态暂时无法核实");
  expect(text()).not.toContain("Notes 已停用");
  expect(button("关联已有资源")?.disabled).toBe(true);
  expect(harness.calls).toEqual([]);
});

test("切换实际关联 owner 后既不遗留旧目录状态，也不遗留旧关联选择", async () => {
  observeRows([row("note", "notes-disabled")]);
  await render();
  await click("关联已有资源");
  expect(text()).not.toContain("候选笔记");
  let finish!: (result: unknown) => void;
  const refetch = vi.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  harness.queries[directoryName.note] = { ...harness.queries[directoryName.note]!, refetch };
  await render();
  await click("重新读取笔记目录");
  observeRows([], "other-r1", 40);
  const otherOwner: ReferenceOwner = { kind: "budget", id: "239e2c92-afc2-4c52-b341-0b4d5b219051" };
  await render(otherOwner);
  await act(() => finish({ isSuccess: true, data: directory("note"), dataUpdatedAt: 50 }));
  expect(harness.queries["ledger.references.list"]!.refetch).not.toHaveBeenCalled();
  expect(text()).not.toContain("笔记目录暂不可用");
  expect(button("确认关联")).toBeUndefined();
  await click("关联已有资源");
  expect(text()).toContain("候选笔记");
  expect(text()).toContain("候选档案");
  expect(harness.calls).toEqual([]);
});
