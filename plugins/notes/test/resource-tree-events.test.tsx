// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useResourceTree, type ResourceTreeProps } from "../src/ui/explorer/useResourceTree.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};
let emit: (event: { type: string; payload: unknown }) => void;
let canSetRules = true;
const rules = { kind: "displayRules", displayIgnore: "", version: "v1" };
vi.mock("@huhu/workbench", () => ({
  host: () => null,
  useDiscoveredCapabilities: () => ({
    data: ["notes.hidden.get", "vault.list", ...(canSetRules ? ["notes.hidden.set"] : [])].map((name) => ({ name })),
  }),
  useWorkbenchTimeZone: () => ({ lastKnownZone: "UTC" }),
  useQueryClient: () => ({}),
  useEngineEvents: (handler: typeof emit) => {
    emit = handler;
  },
  useCapability: (name: string) => ({ data: name === "notes.hidden.get" ? rules : { root: "vault", readOnly: false } }),
}));
vi.mock("../src/ui/useKnowledgeLocale.js", () => ({ useKnowledgeEditorLocale: () => "zh-Hans" }));

const engine = { vaultId: "notes-test", call: vi.fn() };
const openSkill = vi.fn();
const props: ResourceTreeProps = {
  visibleFilePaths: null,
  indexEntries: undefined,
  selected: null,
  onOpenFile: vi.fn(),
  onOpenAgentsFile: openSkill,
  onOpenFolder: vi.fn(),
  beforeMutate: async () => true,
  holdOpenPaths: (_from, move) => move(),
  onMoved: vi.fn(),
  onDelete: vi.fn(),
  onMenuAction: vi.fn(),
  isFavorite: () => false,
};
let tree: ReturnType<typeof useResourceTree>;
function Harness() {
  tree = useResourceTree(props, engine as unknown as Parameters<typeof useResourceTree>[1], vi.fn());
  return null;
}
let root: ReturnType<typeof createRoot>;
const skill = { name: "SKILL.md", kind: "file", path: ".agents/SKILL.md", protected: "agents", agentsAccess: "text" };
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(document.createElement("div"));
  engine.call.mockReset().mockImplementation(async (_name: string, { dir }: { dir: string }) => ({
    entries: dir === ".agents" ? [skill] : [],
  }));
  openSkill.mockClear();
  canSetRules = true;
  await act(() => root.render(<Harness />));
  await act(async () => {
    for (const dir of ["", "left", "right", "left/nested", ".agents"]) await tree.deps.list(dir);
  });
});
afterEach(async () => {
  await act(() => root.unmount());
  vi.unstubAllGlobals();
});
const send = (type: string, payload: unknown) => act(() => emit({ type, payload }));

test("任务、批注、无关插件与带索引回执的自动保存不触发文件树重列", async () => {
  const { loaded, explorer } = tree;
  await send("entity.changed", { kind: "task", id: "a", op: "updated" });
  await send("entity.changed", { kind: "comment", id: "b", op: "created" });
  await send("plugin.stateChanged", { id: "ssh", state: "disabled" });
  await send("vault.fileChanged", {
    path: "left/a.md",
    change: "modified",
    noteIndex: {
      before: 1,
      revision: 2,
      tagsChanged: false,
      entry: { path: "left/a.md", type: "file", size: 100, mtimeMs: 5 },
    },
  });
  await send("vault.fileChanged", { path: "left/a.md", change: "modified", writeId: "local-write", version: "v2" });
  expect(tree.explorer.refreshToken).toBe(explorer.refreshToken);
  expect(tree.loaded).toBe(loaded);
});
test("跨目录移动仅失效两个父目录和失去归属的子树，目录删除不残留后代", async () => {
  const first = tree.explorer.refreshToken;
  const invalidated: string[] = [];
  const unsubscribe = tree.explorer.watchDirectories((affected) =>
    invalidated.push(...["", "left", "right", "other"].filter(affected)),
  );
  await send("vault.fileChanged", { path: "right/a.md", from: "left/a.md", change: "renamed" });
  expect(tree.explorer.refreshToken).toBe(first);
  expect(invalidated).toEqual(["left", "right"]);
  unsubscribe();
  expect([...tree.loaded.keys()].sort()).toEqual(["", ".agents", "left/nested"]);
  await send("vault.dirChanged", { path: "left" });
  expect([...tree.loaded.keys()]).toEqual([".agents"]);
});
test.each([
  ["knowledge.policyChanged", {}],
  ["plugin.stateChanged", { id: "notes", state: "disabled" }],
  ["entity.changed", { kind: "tool-access", id: "notes", op: "updated" }],
  ["engine.closing", {}],
] as const)("%s 撤权立即使选区失效，旧分页迟到不能续读或回填", async (type, payload) => {
  const pending = Promise.withResolvers<unknown>();
  engine.call.mockClear().mockReturnValueOnce(pending.promise);
  expect(tree.explorer.hostPathActions.canCopyRestrictedPath(skill.path)).toBe(true);
  const listing = tree.deps.list(".agents");
  await send(type, payload);
  expect(tree.loaded.size).toBe(0);
  expect(tree.explorer.hostPathActions.canCopyRestrictedPath(skill.path)).toBe(false);
  await act(async () => {
    pending.resolve({ entries: [skill], nextCursor: "stale-page" });
    await expect(listing).rejects.toThrow();
  });
  expect(engine.call).toHaveBeenCalledTimes(1);
  expect(tree.loaded.size).toBe(0);
});
test("打开受限文件必须重新列举，撤权前的授权回执迟到不能打开", async () => {
  const pending = Promise.withResolvers<unknown>();
  engine.call.mockClear().mockReturnValueOnce(pending.promise);
  tree.explorer.onOpen({ kind: "file", path: skill.path, restricted: true });
  expect(engine.call).toHaveBeenCalledTimes(1);
  await send("knowledge.policyChanged", {});
  await act(async () => {
    pending.resolve({ entries: [skill] });
    await pending.promise;
  });
  expect(openSkill).not.toHaveBeenCalled();
  expect(tree.loaded.size).toBe(0);
});

test("撤权之前挂起的草稿保存完成后，不继续复制，旧入口也不能在重新启用后写入", async () => {
  const pending = Promise.withResolvers<boolean>();
  const flush = vi.spyOn(props, "beforeMutate").mockReturnValueOnce(pending.promise);
  const previous = tree.deps;
  engine.call.mockClear();
  try {
    const operation = previous.duplicate({ kind: "file", path: "left/a.md" });
    expect(flush).toHaveBeenCalledOnce();
    await send("plugin.stateChanged", { id: "notes", state: "disabled" });
    await send("plugin.stateChanged", { id: "notes", state: "active" });
    pending.resolve(true);
    await expect(operation).rejects.toThrow();
    await expect(previous.createFolder({ path: "new" })).rejects.toThrow();
    expect(engine.call).not.toHaveBeenCalled();
    await act(async () => {
      await tree.deps.list("left");
    });
    expect(engine.call).toHaveBeenCalledOnce();
  } finally {
    flush.mockRestore();
  }
});

test("旧目录分页被同目录事件超越时不能续页或回填，并行目录仍能读完", async () => {
  const stale = Promise.withResolvers<unknown>();
  const sibling = Promise.withResolvers<unknown>();
  const fresh = { path: "left/new.md", kind: "file", name: "new.md" };
  engine.call
    .mockClear()
    .mockReturnValueOnce(stale.promise)
    .mockReturnValueOnce(sibling.promise)
    .mockResolvedValue({ entries: [fresh] });
  const previous = tree.deps.list("left");
  const unaffected = tree.deps.list("right");
  await send("vault.fileChanged", { path: "left/old.md", change: "deleted" });
  await act(async () => {
    await tree.deps.list("left");
    stale.resolve({ entries: [{ ...fresh, path: "left/old.md" }], nextCursor: "stale" });
    sibling.resolve({ entries: [] });
    await unaffected;
    await expect(previous).rejects.toThrow();
  });
  expect(engine.call.mock.calls.map(([name, input]) => [name, input.dir])).toEqual([
    ["vault.list", "left"],
    ["vault.list", "right"],
    ["vault.list", "left"],
  ]);
  expect(tree.loaded.get("left")?.entries.map((e) => e.path)).toEqual(["left/new.md"]);
  expect(tree.loaded.has("right")).toBe(true);
});

test("无事件时较新同目录回执也能阻止旧页覆盖", async () => {
  const stale = Promise.withResolvers<unknown>();
  engine.call.mockClear().mockReturnValueOnce(stale.promise).mockResolvedValue({ entries: [] });
  const initial = tree.deps.list(".agents");
  await act(async () => {
    await tree.deps.list(".agents");
    stale.resolve({ entries: [skill], nextCursor: "older" });
    await expect(initial).rejects.toThrow();
  });
  expect(engine.call).toHaveBeenCalledTimes(2);
  expect(tree.loaded.get(".agents")?.entries).toEqual([]);
  expect(tree.explorer.hostPathActions.canCopyRestrictedPath(skill.path)).toBe(false);
});

test("打开技能时的授权检查不会取消正在展开的目录或取代树的回执", async () => {
  const delayed = Promise.withResolvers<unknown>();
  const before = tree.loaded.get(".agents");
  engine.call
    .mockClear()
    .mockReturnValueOnce(delayed.promise)
    .mockResolvedValueOnce({ entries: [skill] });
  const listing = tree.deps.list(".agents");
  try {
    await act(async () => {
      tree.explorer.onOpen({ kind: "file", path: skill.path, restricted: true });
    });
    expect(openSkill).toHaveBeenCalledOnce();
    expect(tree.loaded.get(".agents")).toBe(before);
  } finally {
    await act(async () => {
      delayed.resolve({ entries: [] });
      await expect(listing).resolves.toMatchObject({ entries: [] });
    });
  }
  expect(tree.loaded.get(".agents")?.entries).toEqual([]);
  expect(tree.explorer.hostPathActions.canCopyRestrictedPath(skill.path)).toBe(false);
});

test("B06 原菜单标签丢失后不可把受保护目标移交通用打开入口", async () => {
  const ordinary = vi.spyOn(props, "onOpenFile");
  try {
    await send("vault.dirChanged", { path: ".agents" });
    expect(tree.loaded.has(".agents")).toBe(false);
    tree.explorer.onOpen({ kind: "file", path: skill.path, restricted: true });
    expect(ordinary).not.toHaveBeenCalled();
    expect(openSkill).not.toHaveBeenCalled();
    tree.explorer.onOpen({ kind: "file", path: "普通.md" });
    expect(ordinary).toHaveBeenCalledWith("普通.md", undefined);
  } finally {
    ordinary.mockRestore();
  }
});

test("B07 规则写能力独立撤权时，旧菜单的隐藏动作不能继续发送", async () => {
  const old = tree.explorer.onHide;
  engine.call.mockClear();
  canSetRules = false;
  await act(() => root.render(<Harness />));
  await act(async () => old("普通.md", "file"));
  expect(engine.call).not.toHaveBeenCalled();
  expect(tree.loaded.get(".agents")?.entries).toHaveLength(1);
});
