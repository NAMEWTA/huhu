// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { CrossfadeSwitch } from "@huhu/ui";
import { act, startTransition, Suspense, useEffect, useLayoutEffect, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ResourceTree, type ResourceTreeProps } from "../src/ui/explorer/ResourceTree.js";
import { useResourceTree } from "../src/ui/explorer/useResourceTree.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};
let emit: (event: { type: string; payload: unknown }) => void;
let canSetRules = true;
let withheld: string | undefined;
let desktop: ReturnType<typeof syntheticHost> | undefined;
function syntheticHost(copyText = vi.fn()) {
  return {
    copyText,
    openVaultFile: vi.fn().mockResolvedValue("revealed"),
    appInfo: async () => ({ platform: "linux" }),
    vault: { state: async () => ({ path: "/fixture" }) },
  };
}
const feedback = vi.fn();
const initialRules = { kind: "displayRules", displayIgnore: "", version: "v1" };
let rules = initialRules;
let rulesPending = false;
let readOnly = false;
const lookup = vi.fn();
const queries = {
  getQueryCache: () => ({ find: lookup }),
  getQueryData: () => rules,
  cancelQueries: vi.fn(async () => {}),
  setQueryData: vi.fn(),
  invalidateQueries: vi.fn(),
};
vi.mock("@huhu/workbench", () => ({
  host: () => desktop ?? null,
  useEngine: () => engine,
  useDiscoveredCapabilities: () => ({
    data: ["notes.hidden.get", "vault.list", "vault.location", ...(canSetRules ? ["notes.hidden.set"] : [])]
      .filter((name) => name !== withheld)
      .map((name) => ({ name })),
  }),
  useWorkbenchTimeZone: () => ({ lastKnownZone: "UTC" }),
  queryKey: (...parts: unknown[]) => parts,
  useQueryClient: () => queries,
  useEngineEvents: (handler: typeof emit) => {
    emit = handler;
  },
  useCapability: (name: string) => ({
    data: name === "notes.hidden.get" ? (rulesPending ? undefined : rules) : { root: "vault", readOnly },
  }),
}));
vi.mock("../src/ui/useKnowledgeLocale.js", () => ({ useKnowledgeEditorLocale: () => "zh-Hans" }));

let engine = { vaultId: "notes-test", call: vi.fn() };
// Mirror the two independent triggers in the editor host: the listing mounts
// with a root read, and a positive refresh token broadcasts another refresh.
const explorerReads: string[] = [];
type ExplorerInput = ReturnType<typeof useResourceTree>["explorer"] & {
  deps: typeof tree.deps;
  activePath: string | null;
  activeFolderPath?: string | null;
  visibleFilePaths: ResourceTreeProps["visibleFilePaths"];
  treeCommand: ResourceTreeProps["treeCommand"];
};
const commits: ExplorerInput[] = [];
function menuFor({ menuItems }: ExplorerInput) {
  return menuItems.items("a.md", "file", menuItems.capture());
}
const menus: ReturnType<typeof menuFor>[] = [];
vi.mock("@huhu/editor/ok-explorer", () => ({
  OkExplorer(input: ExplorerInput) {
    const { deps, refreshToken } = input;
    const menu = menuFor(input);
    useLayoutEffect(() => {
      commits.push(input);
      menus.push(menu);
    });
    useEffect(() => {
      explorerReads.push("mount");
      void deps.list("");
      return deps.watchDirectories(
        (affected) => {
          if (affected("")) {
            explorerReads.push("structure");
            void deps.list("");
          }
        },
        () => [],
      );
    }, [deps]);
    useEffect(() => {
      if (refreshToken > 0) {
        explorerReads.push("broadcast");
        void deps.list("");
      }
    }, [deps, refreshToken]);
    return null;
  },
}));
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
function Tree() {
  tree = useResourceTree(props, engine as unknown as Parameters<typeof useResourceTree>[1], feedback);
  return null;
}
function Harness({ hidden = false, explorer = false }: { hidden?: boolean; explorer?: boolean }) {
  return (
    <CrossfadeSwitch
      mode="instant"
      activeKey={hidden ? "settings" : "notes"}
      panes={[
        { key: "notes", node: explorer ? <ResourceTree {...props} /> : <Tree /> },
        { key: "settings", node: null },
      ]}
    />
  );
}
let root: ReturnType<typeof createRoot>;
const skill = { name: "SKILL.md", kind: "file", path: ".agents/SKILL.md", protected: "agents", agentsAccess: "text" };
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(document.createElement("div"));
  commits.length = 0;
  menus.length = 0;
  feedback.mockClear();
  withheld = undefined;
  readOnly = false;
  desktop = undefined;
  engine = { vaultId: "notes-test", call: vi.fn() };
  lookup.mockReset();
  queries.cancelQueries.mockReset();
  queries.setQueryData.mockReset();
  queries.invalidateQueries.mockReset();
  engine.call.mockReset().mockImplementation(async (_name: string, { dir }: { dir: string }) => ({
    entries: dir === ".agents" ? [skill] : [],
  }));
  openSkill.mockClear();
  canSetRules = true;
  rules = initialRules;
  rulesPending = false;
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

test.each(["vault.list", "notes.hidden.get"])("B09 复核目录时 %s 撤销再授予，旧复制不写，新选区可写", async (name) => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  const pending = Promise.withResolvers<unknown>();
  engine.call.mockClear().mockReturnValueOnce(pending.promise);
  const copy = tree.explorer.hostPathActions.copy([skill.path], "relative");
  expect(engine.call).toHaveBeenCalledOnce();
  withheld = name;
  await act(() => root.render(<Harness />));
  const allowedDuringRevocation = tree.explorer.hostPathActions.canCopyRestrictedPath(skill.path);
  withheld = undefined;
  await act(() => root.render(<Harness />));
  pending.resolve({ entries: [skill] });
  await copy;
  expect(writeText).not.toHaveBeenCalled();
  expect(allowedDuringRevocation).toBe(false);
  expect(feedback).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("路径未复制"), "error");
  await tree.explorer.hostPathActions.copy([skill.path], "relative");
  expect(writeText).toHaveBeenCalledExactlyOnceWith(skill.path);
  expect(feedback).toHaveBeenLastCalledWith("已复制 1 项相对路径", "success");
});

test("B09 定位菜单在选区内标明只显示锚点，在选区外显示当前名称", async () => {
  desktop = syntheticHost();
  await act(() => root.render(<Harness />));
  const { revealLabel } = tree.explorer.hostPathActions;
  expect(revealLabel("子目录", true)).toBe("在系统文件管理器中显示（仅「子目录」）");
  expect(revealLabel("当前文件.md", false)).toBe("在系统文件管理器中显示「当前文件.md」");
  expect(desktop.openVaultFile).not.toHaveBeenCalled();
});

test("B09 定位原件等待父目录时撤销并重授 vault.list，旧请求不得进入宿主，新请求重新核验", async () => {
  desktop = syntheticHost();
  await act(() => root.render(<Harness />));
  const file = { path: "left/note.md", name: "note.md", kind: "file" };
  const pending = Promise.withResolvers<unknown>();
  engine.call
    .mockClear()
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValue({ entries: [file] });
  const stale = tree.explorer.hostPathActions.reveal!(file.path);
  expect(engine.call).toHaveBeenCalledOnce();
  withheld = "vault.list";
  await act(() => root.render(<Harness />));
  withheld = undefined;
  await act(() => root.render(<Harness />));
  pending.resolve({ entries: [file] });
  await stale;
  expect(desktop.openVaultFile).not.toHaveBeenCalled();
  expect(feedback).toHaveBeenCalledExactlyOnceWith("无法在系统文件管理器中显示当前项。", "error");
  feedback.mockClear();
  await tree.explorer.hostPathActions.reveal!(file.path);
  const parent = ["vault.list", expect.objectContaining({ dir: "left", purpose: "workbench-files" })];
  expect(engine.call.mock.calls.map(([name, input]) => [name, input])).toEqual([parent, parent]);
  expect(desktop.openVaultFile).toHaveBeenCalledExactlyOnceWith(file.path, true, "notes-test");
  expect(feedback).not.toHaveBeenCalled();
});

test("B09 等待目录回读时切库，不把旧结果写到剪贴板或交给新引擎", async () => {
  const pending = Promise.withResolvers<unknown>();
  desktop = syntheticHost();
  await act(() => root.render(<Harness />));
  engine.call.mockClear().mockReturnValueOnce(pending.promise);
  const copy = tree.explorer.hostPathActions.copy([skill.path], "relative");
  expect(engine.call).toHaveBeenCalledOnce();
  engine = { vaultId: "other", call: vi.fn() };
  await act(() => root.render(<Harness key="other" />));
  pending.resolve({ entries: [skill] });
  await copy;
  expect(engine.call).not.toHaveBeenCalled();
  expect(desktop.copyText).not.toHaveBeenCalled();
  expect(feedback).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("路径未复制"), "error");
});

test("B09 读取完整根路径期间丢失位置权限，仅相对路径仍可用", async () => {
  const pending = Promise.withResolvers<unknown>();
  desktop = syntheticHost();
  await act(() => root.render(<Harness />));
  engine.call.mockClear().mockReturnValueOnce(pending.promise);
  const copy = tree.explorer.hostPathActions.copy([skill.path], "full");
  expect(engine.call).toHaveBeenCalledExactlyOnceWith("vault.location", {});
  withheld = "vault.location";
  await act(() => root.render(<Harness />));
  pending.resolve({ root: "/fixture" });
  await copy;
  expect(engine.call).toHaveBeenCalledOnce();
  expect(desktop.copyText).not.toHaveBeenCalled();
  expect(feedback).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("路径未复制"), "error");
  await tree.explorer.hostPathActions.copy([skill.path], "relative");
  expect(desktop.copyText).toHaveBeenCalledExactlyOnceWith(skill.path, { vaultId: "notes-test" });
  expect(feedback).toHaveBeenLastCalledWith("已复制 1 项相对路径", "success");
});

test.each(["切库", "权限事件", "目录失权", "剪贴板拒绝"])("B09 写入在途时%s，只反馈真实结果", async (change) => {
  const writing = Promise.withResolvers<void>();
  const result = Promise.withResolvers<void>();
  const copyText = vi.fn(async () => {
    writing.resolve();
    await result.promise;
  });
  desktop = syntheticHost(copyText);
  await act(() => root.render(<Harness />));
  const copy = tree.explorer.hostPathActions.copy([skill.path], "relative");
  await Promise.race([writing.promise, copy]);
  expect(copyText).toHaveBeenCalledExactlyOnceWith(skill.path, { vaultId: "notes-test" });
  expect(feedback).not.toHaveBeenCalled();
  if (change === "切库") {
    engine = { vaultId: "other", call: vi.fn() };
    await act(() => root.render(<Harness key="other" />));
  } else if (change === "目录失权") {
    withheld = "vault.list";
    await act(() => root.render(<Harness />));
  } else await send("knowledge.policyChanged", {});
  if (change === "剪贴板拒绝") result.reject(new Error("denied"));
  else result.resolve();
  await copy;
  expect(copyText).toHaveBeenCalledOnce();
  if (change === "剪贴板拒绝") {
    expect(feedback).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("路径未复制"), "error");
  } else {
    expect(feedback).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("已写入剪贴板"), "warning");
  }
});

function activeCatalog() {
  return {
    isActive: () => true,
    state: {
      status: "success",
      fetchStatus: "idle",
      isInvalidated: false,
      data: [{ path: "visible.md" }, { path: ".agents/private.md" }],
    },
  };
}

test("同页首个文档目录沿用活动的全部笔记，过滤点目录，后续显式刷新重新核验", async () => {
  rulesPending = true;
  await act(() => root.render(<Harness key="cold" />));
  lookup.mockReturnValue(activeCatalog());
  rulesPending = false;
  await act(() => root.render(<Harness key="cold" />));
  engine.call.mockReset().mockResolvedValue([{ path: "new.md" }]);
  const read = tree.deps.listDocumentPaths;
  expect(await read()).toEqual([{ path: "visible.md", name: "visible.md", kind: "file" }]);
  expect(lookup).toHaveBeenCalledWith({ queryKey: ["notes-test", "notes.list", { filter: "all" }], exact: true });
  expect(engine.call).not.toHaveBeenCalled();
  expect(await read()).toEqual([{ path: "new.md", name: "new.md", kind: "file" }]);
  expect(engine.call).toHaveBeenCalledTimes(1);
});

test.each(["revoked", "structure", "failed", "invalid", "inactive", "paused"])(
  "文档目录拒用旧快照 %s",
  async (mode) => {
    const query = activeCatalog();
    if (mode === "failed") query.state.status = "error";
    if (mode === "invalid") query.state.isInvalidated = true;
    if (mode === "inactive") query.isActive = () => false;
    if (mode === "paused") query.state.fetchStatus = "paused";
    lookup.mockReturnValue(query);
    if (mode === "revoked") await send("knowledge.policyChanged", {});
    if (mode === "structure") await send("vault.dirChanged", { path: "" });
    engine.call.mockReset().mockResolvedValue([]);
    expect(await tree.deps.listDocumentPaths()).toEqual([]);
    expect(engine.call).toHaveBeenCalledTimes(1);
  },
);

test("初始目录等候同页全量笔记期间撤权，拒绝迟到的内容", async () => {
  const query = activeCatalog();
  const request = Promise.withResolvers<typeof query.state.data>();
  query.state.fetchStatus = "fetching";
  lookup.mockReturnValue({ ...query, promise: request.promise });
  engine.call.mockReset().mockReturnValue(request.promise);
  const result = tree.deps.listDocumentPaths();
  await send("knowledge.policyChanged", {});
  query.state.fetchStatus = "idle";
  request.resolve(query.state.data);
  await expect(result).rejects.toThrow("目录读取已失效");
  expect(engine.call).not.toHaveBeenCalled();
});

test("初始目录等候期间切换显示规则，必须重读而不交付旧请求", async () => {
  const query = activeCatalog();
  const request = Promise.withResolvers<typeof query.state.data>();
  query.state.fetchStatus = "fetching";
  lookup.mockReturnValue({ ...query, promise: request.promise });
  engine.call.mockReset().mockResolvedValue([]);
  const result = tree.deps.listDocumentPaths();
  rules = { ...rules, version: "v2", displayIgnore: "visible.md" };
  await act(() => root.render(<Harness />));
  query.state.fetchStatus = "idle";
  request.resolve(query.state.data);
  expect(await result).toEqual([]);
  expect(engine.call).toHaveBeenCalledTimes(1);
});

test("暂显末页失败保留原树计数，重试按目录替换，失效与撤权不保留权限", async () => {
  rules = { ...rules, version: "v2", displayIgnore: "*.tmp" };
  await act(() => root.render(<Harness />));
  const files = (dir: string) => ["ok.md", "extra.tmp"].map((name) => ({ name, path: dir + "/" + name, kind: "file" }));
  engine.call.mockImplementation(async (_name: string, { dir }: { dir: string }) => ({ entries: files(dir) }));
  await act(async () => {
    for (const name of ["left", "right", "extra"]) await tree.deps.list(name);
  });
  const count = (dir: string) => tree.explorer.folderCount(dir)?.text;
  const stop = tree.explorer.watchDirectories(vi.fn(), () => ["left", "right"]);
  expect(count("left")).toBe("1");
  await act(() => tree.setShowHidden(true));
  expect(tree.loaded.size).toBe(0);
  engine.call.mockResolvedValueOnce({ entries: [files("left")[0]], nextCursor: "end" });
  engine.call.mockRejectedValueOnce(new Error("末页请求失败"));
  await act(async () => {
    await expect(tree.deps.list("left")).rejects.toThrow("末页请求失败");
    await tree.deps.list("right");
  });
  expect(tree.loaded.has("left")).toBe(false);
  expect(count("left")).toBe("1");
  expect(count("right")).toBe("2");
  await act(async () => {
    await tree.deps.list("left");
  });
  expect(count("left")).toBe("2");
  // 未重列的折叠目录不复用旧徽标。
  expect(count("extra")).toBeUndefined();
  await act(() => tree.setShowHidden(false));
  await act(async () => {
    await tree.deps.inspectDirectory("right");
  });
  expect(count("right")).toBe("2");
  await act(async () => {
    for (const dir of ["left", "right"]) {
      engine.call.mockRejectedValueOnce(new Error("请求失败"));
      await expect(tree.deps.list(dir)).rejects.toThrow("请求失败");
    }
  });
  expect(count("left")).toBe("2");
  await send("vault.fileChanged", { path: "left/new.md", change: "created" });
  expect(count("left")).toBeUndefined();
  expect(count("right")).toBe("2");
  await send("plugin.stateChanged", { id: "notes", state: "disabled" });
  expect(count("right")).toBeUndefined();
  stop();
});

test("暂显后根读取失败或子树仍排队时不抢跑，父目录汇总采用失败子树的上次可见计数", async () => {
  rules = { ...rules, version: "v2", displayIgnore: "*.tmp" };
  await act(() => root.render(<Harness />));
  const stop = tree.explorer.watchDirectories(vi.fn(), () => ["P", "P/D"]);
  const children = [
    { name: "x.md", path: "P/D/x.md", kind: "file" },
    { name: "y.tmp", path: "P/D/y.tmp", kind: "file" },
  ];
  const parent = [{ name: "D", path: "P/D", kind: "dir" }];
  engine.call.mockImplementation(async (_name: string, { dir }: { dir: string }) => ({
    entries: dir === "P" ? parent : children,
  }));
  const both = () => ["P", "P/D"].map((dir) => tree.explorer.folderCount(dir)?.text);
  await act(async () => {
    await tree.deps.list("P");
    await tree.deps.list("P/D");
  });
  expect(both()).toEqual(["1", "1"]);
  await act(() => tree.setShowHidden(true));
  engine.call.mockRejectedValueOnce(new Error("根失败"));
  await expect(tree.deps.list("")).rejects.toThrow("根失败");
  expect(both()).toEqual(["1", "1"]);
  await act(async () => {
    await tree.deps.list("P");
  });
  expect(both()).toEqual(["1", "1"]);
  engine.call.mockRejectedValueOnce(new Error("子树失败"));
  await expect(tree.deps.list("P/D")).rejects.toThrow("子树失败");
  expect(both()).toEqual(["1", "1"]);
  await act(async () => {
    await tree.deps.list("P/D");
  });
  expect(both()).toEqual(["2", "2"]);
  await act(() => tree.setShowHidden(false));
  engine.call.mockRejectedValueOnce(new Error("父级失败"));
  await expect(tree.deps.list("P")).rejects.toThrow("父级失败");
  await act(async () => {
    await tree.deps.list("P/D");
  });
  expect(both()).toEqual(["1", "1"]);
  stop();
});

test("隐藏后重新授权的新树只在可见时首次列举，保留树才接收合并广播", async () => {
  explorerReads.length = 0;
  await act(() => root.render(<Harness explorer />));
  rules = { ...rules, version: "v2", displayIgnore: "*.log" };
  await act(() => root.render(<Harness explorer />));
  expect(explorerReads).toEqual(["mount", "broadcast"]);
  engine.call.mockClear();
  explorerReads.length = 0;
  await act(() => root.render(<Harness explorer hidden />));
  rules = { ...rules, version: "v3", displayIgnore: "*.txt" };
  await act(() => root.render(<Harness explorer hidden />));
  await send("plugin.stateChanged", { id: "notes", state: "disabled" });
  await send("plugin.stateChanged", { id: "notes", state: "active" });
  await send("vault.fileChanged", { path: "new.md", change: "created" });
  expect(engine.call).not.toHaveBeenCalled();
  await act(() => root.render(<Harness explorer />));
  expect(explorerReads).toEqual(["mount"]);
  expect(engine.call).toHaveBeenCalledOnce();
  await act(() => root.render(<Harness explorer hidden />));
  await send("entity.changed", { kind: "note", id: "unknown", op: "updated" });
  rules = { ...rules, version: "v4", displayIgnore: "*.tmp" };
  await act(() => root.render(<Harness explorer hidden />));
  await act(() => root.render(<Harness explorer />));
  expect(explorerReads).toEqual(["mount", "broadcast"]);
  expect(engine.call).toHaveBeenCalledTimes(2);
  await send("knowledge.policyChanged", {});
  expect(explorerReads).toEqual(["mount", "broadcast", "mount"]);
  expect(engine.call).toHaveBeenCalledTimes(3);
});

test("隐藏期间未命中或目录已清空时沿用原计数快照，精确并集按路径边界覆盖子树", async () => {
  const { loaded, explorer } = tree;
  const observed: string[][] = [];
  const stop = explorer.watchDirectories(
    (affected) => observed.push(["", "else", "else/a", "else/a/sub", "else/ab", "else/z", "other"].filter(affected)),
    () => [],
  );
  await act(() => root.render(<Harness hidden />));
  await act(() => {
    for (let i = 0; i < 300; i++) emit({ type: "vault.dirChanged", payload: { path: "else/a" } });
    emit({ type: "vault.fileChanged", payload: { path: "other/x.md", change: "created" } });
  });
  expect(tree.loaded).toBe(loaded);
  await act(() => root.render(<Harness />));
  expect(observed).toEqual([["else", "else/a", "else/a/sub", "other"]]);
  await send("vault.dirChanged", { path: "" });
  const empty = tree.loaded;
  expect(empty.size).toBe(0);
  await send("vault.dirChanged", { path: "left" });
  expect(tree.loaded).toBe(empty);
  stop();
});

test("隐藏时大量不同路径合并为一次全树校准，溢出后仍即时废止命中的在途页", async () => {
  const invalidated: string[][] = [];
  const stop = tree.explorer.watchDirectories(
    (affected) => invalidated.push(["", "left", "right", "other/nested"].filter(affected)),
    () => [],
  );
  await act(() => root.render(<Harness hidden />));
  await act(() => {
    for (let i = 0; i < 512; i++)
      emit({ type: "vault.fileChanged", payload: { path: `left/${i}.md`, change: "created" } });
  });
  const stale = Promise.withResolvers<unknown>();
  engine.call.mockClear().mockReturnValueOnce(stale.promise);
  const listing = tree.deps.list("right");
  await send("vault.fileChanged", { path: "right/old.md", change: "deleted" });
  stale.resolve({ entries: [], nextCursor: "stale" });
  await expect(listing).rejects.toThrow();
  expect(engine.call).toHaveBeenCalledOnce();
  expect(invalidated).toEqual([]);
  await act(() => root.render(<Harness />));
  expect(invalidated).toEqual([["", "left", "right", "other/nested"]]);
  await act(() => root.render(<Harness hidden />));
  await send("vault.fileChanged", { path: "left/only.md", change: "created" });
  await act(() => root.render(<Harness />));
  expect(invalidated.at(-1)).toEqual(["left"]);
  stop();
});

test.each(["note", "notes-display-rules"])(
  "B07 先收到不带路径的 %s 变更，再收到规则，返回已展开树只校准一次",
  async (kind) => {
    const { deps, explorer } = tree;
    const changed = vi.fn();
    const stop = explorer.watchDirectories(changed, () => []);
    await act(() => root.render(<Harness hidden />));
    await send("entity.changed", { kind, id: "", op: "updated" });
    expect(tree.loaded.size).toBe(0);
    expect(tree.explorer.hostPathActions.canCopyRestrictedPath(skill.path)).toBe(false);
    expect(changed).not.toHaveBeenCalled();
    rules = { ...rules, displayIgnore: "*.txt", version: "v2" };
    await act(() => root.render(<Harness hidden />));
    expect(tree.explorer.refreshToken).toBe(explorer.refreshToken);
    await act(() => root.render(<Harness />));
    expect(tree.deps).toBe(deps);
    expect(tree.deps.isDisplayHidden("left/secret.txt", "file")).toBe(true);
    expect(tree.explorer.refreshToken).toBe(explorer.refreshToken + 1);
    expect(changed).not.toHaveBeenCalled();
    await act(() => root.render(<Harness hidden />));
    await act(() => root.render(<Harness />));
    expect(tree.explorer.refreshToken).toBe(explorer.refreshToken + 1);
    expect(changed).not.toHaveBeenCalled();
    stop();
  },
);

test("隐藏时立即拦截旧分页，回来只重列受影响的目录，未知路径仍覆盖全树", async () => {
  const { explorer } = tree;
  const invalidated: string[][] = [];
  const stop = explorer.watchDirectories(
    (affected) => invalidated.push(["", "left", "left/nested", "right", ".agents"].filter(affected)),
    () => [],
  );
  const stale = Promise.withResolvers<unknown>();
  engine.call.mockClear().mockReturnValueOnce(stale.promise);
  const listing = tree.deps.list("left");
  await act(() => root.render(<Harness hidden />));
  await send("vault.fileChanged", { path: "left/a.md", change: "deleted" });
  await send("vault.fileChanged", { path: "left/b.md", change: "created" });
  expect(tree.loaded.has("left")).toBe(false);
  expect(tree.loaded.has("right")).toBe(true);
  stale.resolve({ entries: [], nextCursor: "stale" });
  await expect(listing).rejects.toThrow();
  expect(engine.call).toHaveBeenCalledOnce();
  expect(invalidated).toEqual([]);
  await act(() => root.render(<Harness />));
  expect(invalidated).toEqual([["left"]]);
  await act(() => root.render(<Harness hidden />));
  await send("entity.changed", { kind: "note", op: "updated", id: "opaque" });
  expect(invalidated).toHaveLength(1);
  await act(() => root.render(<Harness />));
  expect(invalidated).toEqual([["left"], ["", "left", "left/nested", "right", ".agents"]]);
  expect(tree.explorer.refreshToken).toBe(explorer.refreshToken);
  stop();
});

test("隐藏期间撤权再授权，旧目录回执和延后重列不能跨代复用", async () => {
  const { explorer, deps, generation } = tree;
  const changed = vi.fn();
  const stop = explorer.watchDirectories(changed, () => []);
  await act(() => root.render(<Harness hidden />));
  await send("vault.dirChanged", { path: "left" });
  await send("plugin.stateChanged", { id: "notes", state: "disabled" });
  expect(tree.loaded.size).toBe(0);
  await send("plugin.stateChanged", { id: "notes", state: "active" });
  const current = vi.fn();
  const stopCurrent = tree.explorer.watchDirectories(current, () => []);
  await act(() => root.render(<Harness />));
  expect(tree.generation).toBeGreaterThan(generation);
  expect(changed).not.toHaveBeenCalled();
  expect(current).not.toHaveBeenCalled();
  await expect(deps.list(".agents")).rejects.toThrow();
  expect(tree.explorer.hostPathActions.canCopyRestrictedPath(skill.path)).toBe(false);
  await act(async () => {
    await tree.deps.list(".agents");
  });
  expect(tree.explorer.hostPathActions.canCopyRestrictedPath(skill.path)).toBe(true);
  stopCurrent();
  stop();
});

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
  const unsubscribe = tree.explorer.watchDirectories(
    (affected) => invalidated.push(...["", "left", "right", "other"].filter(affected)),
    () => [],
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

test("B06 普通文件直接打开并废止较早发起的技能文件复核", async () => {
  const pending = Promise.withResolvers<unknown>();
  engine.call.mockClear().mockReturnValueOnce(pending.promise);
  tree.explorer.onOpen({ kind: "file", path: skill.path, restricted: true });
  expect(engine.call).toHaveBeenCalledOnce();
  const scan = vi.spyOn(tree.loaded.get("")!.entries, "find");
  const ordinary = vi.spyOn(props, "onOpenFile");
  try {
    tree.explorer.onOpen({ kind: "file", path: "普通.md" });
    await act(async () => pending.resolve({ entries: [skill] }));
    expect(ordinary).toHaveBeenCalledExactlyOnceWith("普通.md", undefined);
    expect(openSkill).not.toHaveBeenCalled();
    expect(scan).not.toHaveBeenCalled();
  } finally {
    scan.mockRestore();
    ordinary.mockRestore();
  }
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

test.each(["write", "cancel"] as const)("B07 等待 %s 时撤权再授予，旧隐藏回执不回填或提示成功", async (stage) => {
  const done = Promise.withResolvers<void>();
  const result = { ...initialRules, displayIgnore: "/普通.md", version: "v2" };
  const entered = Promise.withResolvers<void>();
  engine.call.mockReset().mockImplementation(async () => {
    if (stage === "write") {
      entered.resolve();
      await done.promise;
    }
    return result;
  });
  if (stage === "cancel")
    queries.cancelQueries.mockImplementationOnce(() => {
      entered.resolve();
      return done.promise;
    });
  const save = tree.writeHidden(result.displayIgnore, initialRules.version);
  await entered.promise;
  canSetRules = false;
  await act(() => root.render(<Harness />));
  canSetRules = true;
  await act(() => root.render(<Harness />));
  done.resolve();
  expect(await save).toBe(false);
  expect(engine.call).toHaveBeenCalledTimes(1);
  expect(queries.setQueryData).not.toHaveBeenCalled();
  expect(queries.invalidateQueries).not.toHaveBeenCalled();
  expect(feedback).not.toHaveBeenCalledWith(expect.any(String), "success");
  // The same version is still valid for a new user action after regrant.
  expect(await tree.writeHidden(result.displayIgnore, initialRules.version)).toBe(true);
  expect(engine.call).toHaveBeenCalledTimes(2);
  expect(queries.setQueryData).toHaveBeenCalledExactlyOnceWith(["notes-test", "notes.hidden.get", {}], result);
  expect(queries.invalidateQueries).toHaveBeenCalledOnce();
});

test("B07 取消读取期间另一份更新已到达，已写回执不能替换新缓存", async () => {
  const result = { ...initialRules, displayIgnore: "/普通.md", version: "v2" };
  engine.call.mockReset().mockResolvedValueOnce(result);
  queries.cancelQueries.mockImplementationOnce(async () => {
    rules = { ...result, displayIgnore: "/其他.md", version: "v3" };
  });
  expect(await tree.writeHidden(result.displayIgnore, initialRules.version)).toBe(true);
  expect(engine.call).toHaveBeenCalledTimes(1);
  expect(queries.setQueryData).not.toHaveBeenCalled();
  expect(queries.invalidateQueries).toHaveBeenCalledExactlyOnceWith({
    queryKey: ["notes-test", "notes.hidden.get", {}],
    exact: true,
  });
});

test.each(["read", "write", "readOnly", "pending"])("B07 显示规则不可写时新菜单禁用隐藏 %s", async (reason) => {
  const old = tree.explorer.onHide!;
  if (reason === "read") withheld = "notes.hidden.get";
  if (reason === "write") canSetRules = false;
  readOnly = reason === "readOnly";
  rulesPending = reason === "pending";
  await act(() => root.render(<Harness />));
  engine.call.mockClear();
  expect(tree.writeAllowed).toBe(false);
  await act(async () => old("普通.md", "file"));
  expect(engine.call).not.toHaveBeenCalled();
  expect(tree.explorer.onHide).toBeUndefined();
});

test("B07 已打开的右键菜单不能借用重新授予的隐藏权限", async () => {
  const old = tree.explorer.onHide!;
  engine.call.mockClear();
  canSetRules = false;
  await act(() => root.render(<Harness />));
  canSetRules = true;
  await act(() => root.render(<Harness />));
  await act(async () => old("普通.md", "file"));
  expect(engine.call).not.toHaveBeenCalled();
});

test("B07 规则写能力独立撤权时，旧菜单的隐藏动作不能继续发送", async () => {
  const old = tree.explorer.onHide!;
  engine.call.mockClear();
  canSetRules = false;
  await act(() => root.render(<Harness />));
  await act(async () => old("普通.md", "file"));
  expect(engine.call).not.toHaveBeenCalled();
  expect(tree.loaded.get(".agents")?.entries).toHaveLength(1);
});

test.each(["vault.list", "notes.hidden.get", "vault.location"])(
  "技能打开复核期间单独撤回 %s，只有位置权限与本次操作无关",
  async (name) => {
    const pending = Promise.withResolvers<unknown>();
    engine.call.mockClear().mockReturnValueOnce(pending.promise);
    tree.explorer.onOpen({ kind: "file", path: skill.path, restricted: true });
    expect(engine.call).toHaveBeenCalledOnce();
    withheld = name;
    await act(() => root.render(<Harness />));
    withheld = undefined;
    await act(() => root.render(<Harness />));
    await act(async () => pending.resolve({ entries: [skill] }));
    if (name === "vault.location") expect(openSkill).toHaveBeenCalledExactlyOnceWith(skill.path);
    else expect(openSkill).not.toHaveBeenCalled();
  },
);

test("文档、菜单只换动作时不再提交文件树，选中、收藏、定位和显示范围仍实时更新", async () => {
  const current = () => commits.at(-1)!;
  const open = vi.fn();
  const remove = vi.fn();
  const action = vi.fn();
  const next = { ...props, onOpenFile: open, onDelete: remove, onMenuAction: action };
  await act(() => root.render(<ResourceTree {...props} />));
  const before = commits.length;
  expect(before).toBeGreaterThan(0);
  const original = current();
  await act(() => root.render(<ResourceTree {...next} />));
  expect(commits).toHaveLength(before);
  original.onOpen({ kind: "file", path: "a.md" });
  original.onDelete(["a.md"]);
  menuFor(original)[0]!.onSelect();
  expect(open).toHaveBeenCalledExactlyOnceWith("a.md", undefined);
  expect(remove).toHaveBeenCalledExactlyOnceWith(["a.md"]);
  expect(action).toHaveBeenCalledExactlyOnceWith("move", "a.md", "file");

  const selected = { ...next, selected: "a.md" };
  await act(() => root.render(<ResourceTree {...selected} />));
  expect(current().activePath).toBe("a.md");
  const previousLabel = menuFor(current())[1]!.label;
  const favorite = { ...selected, isFavorite: () => true };
  const chosen = current();
  await act(() => root.render(<ResourceTree {...favorite} />));
  expect(current()).not.toBe(chosen);
  expect(menuFor(current())[1]!.label).not.toBe(previousLabel);
  const command = { kind: "locate" as const, path: "a.md" };
  await act(() => root.render(<ResourceTree {...favorite} treeCommand={command} />));
  expect(current().treeCommand).toBe(command);
  const visible = new Set(["a.md"]);
  await act(() => root.render(<ResourceTree {...favorite} treeCommand={command} visibleFilePaths={visible} />));
  expect(current().visibleFilePaths).toBe(visible);
  await act(() => root.render(<ResourceTree {...favorite} selectedFolder="目录" />));
  expect(current().activeFolderPath).toBe("目录");
});

function suspendedTree() {
  const pending = Promise.withResolvers<void>();
  let waiting = false;
  let suspended = false;
  function Block() {
    if (waiting) {
      suspended = true;
      throw pending.promise;
    }
    return null;
  }
  const render = (input: Partial<ResourceTreeProps>) =>
    root.render(
      <Suspense fallback={null}>
        <ResourceTree {...props} {...input} />
        <Block />
      </Suspense>,
    );
  return {
    render: (input: Partial<ResourceTreeProps>) => act(() => render(input)),
    async hold(input: Partial<ResourceTreeProps>) {
      waiting = true;
      await act(() => startTransition(() => render(input)));
      expect(suspended).toBe(true);
    },
    async commit() {
      waiting = false;
      await act(async () => pending.resolve());
    },
  };
}

test("挂起的菜单动作只在提交后交付，换引擎、切库、撤权再授予后旧树不能触发新动作", async () => {
  const view = suspendedTree();
  const previous = vi.fn();
  const latest = vi.fn();
  const actions = (fn: () => void) => ({ onOpenFile: fn, onDelete: fn, onMenuAction: fn });
  const invoke = (input: ExplorerInput) => {
    input.onOpen({ kind: "file", path: "a.md" });
    input.onDelete(["a.md"]);
    menuFor(input)[0]!.onSelect();
  };
  await view.render(actions(previous));
  const original = commits.at(-1)!;
  await view.hold(actions(latest));
  invoke(original);
  expect(previous).toHaveBeenCalledTimes(3);
  expect(latest).not.toHaveBeenCalled();
  await view.commit();
  invoke(original);
  expect(latest).toHaveBeenCalledTimes(3);
  for (const vaultId of ["notes-test", "other"]) {
    const old = commits.at(-1)!;
    engine = { ...engine, vaultId };
    await view.render(actions(latest));
    latest.mockClear();
    invoke(old);
    expect(latest).not.toHaveBeenCalled();
    invoke(commits.at(-1)!);
    expect(latest).toHaveBeenCalledTimes(3);
  }
  const revoked = commits.at(-1)!;
  withheld = "vault.list";
  await view.render(actions(latest));
  latest.mockClear();
  invoke(revoked);
  invoke(commits.at(-1)!);
  expect(latest).not.toHaveBeenCalled();
  withheld = undefined;
  await view.render(actions(latest));
  latest.mockClear();
  invoke(revoked);
  expect(latest).not.toHaveBeenCalled();
  const old = commits.at(-1)!;
  await send("plugin.stateChanged", { id: "notes", state: "disabled" });
  await send("plugin.stateChanged", { id: "notes", state: "active" });
  latest.mockClear();
  invoke(old);
  expect(latest).not.toHaveBeenCalled();
  invoke(commits.at(-1)!);
  expect(latest).toHaveBeenCalledTimes(3);
});

test.each([false, true])("挂起的收藏与过滤变更不会污染当前菜单，改变过滤集 %s", async (filter) => {
  const view = suspendedTree();
  const previous = vi.fn();
  const latest = vi.fn();
  const visible = new Set(["a.md"]);
  await view.render({ onMenuAction: previous });
  const original = commits.at(-1)!;
  const item = menus.at(-1)![1]!;
  await view.hold({ isFavorite: () => true, visibleFilePaths: filter ? visible : null, onMenuAction: latest });
  expect(menuFor(original)[1]!.label).toBe(item.label);
  item.onSelect();
  expect(previous).toHaveBeenCalledExactlyOnceWith("favorite", "a.md", "file");
  expect(latest).not.toHaveBeenCalled();

  await view.commit();
  const updated = menus.at(-1)![1]!;
  expect(updated.label).not.toBe(item.label);
  if (filter) {
    item.onSelect();
    expect(latest).not.toHaveBeenCalled();
  }
  updated.onSelect();
  expect(latest).toHaveBeenCalledExactlyOnceWith("favorite", "a.md", "file");
  await send("vault.dirChanged", { path: "" });
  updated.onSelect();
  expect(latest).toHaveBeenCalledOnce();
});

test("过滤集只在提交时废止在途路径复核，挂起期间仍可完成原选区复制", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  const view = suspendedTree();
  await view.render({});
  const first = Promise.withResolvers<unknown>();
  const second = Promise.withResolvers<unknown>();
  engine.call.mockClear().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const { copy } = commits.at(-1)!.hostPathActions;
  const before = copy(["a.md"], "relative");
  const after = copy(["a.md"], "relative");
  expect(engine.call).toHaveBeenCalledTimes(2);
  await view.hold({ visibleFilePaths: new Set(["a.md"]) });
  const entries = [{ path: "a.md", name: "a.md", kind: "file" }];
  first.resolve({ entries });
  await before;
  expect(writeText).toHaveBeenCalledExactlyOnceWith("a.md");
  await view.commit();
  second.resolve({ entries });
  await after;
  expect(writeText).toHaveBeenCalledOnce();
});

test("未展开兄弟目录事件不重绘文件树，仍显示的旧菜单不能投递", async () => {
  const onMenuAction = vi.fn();
  await act(() => root.render(<ResourceTree {...props} onMenuAction={onMenuAction} />));
  const before = commits.length;
  const item = menus.at(-1)![0]!;
  await send("vault.fileChanged", { path: "else/new.md", change: "created" });
  expect(commits).toHaveLength(before);
  item.onSelect();
  expect(onMenuAction).not.toHaveBeenCalled();
  menuFor(commits.at(-1)!)[0]!.onSelect();
  expect(onMenuAction).toHaveBeenCalledExactlyOnceWith("move", "a.md", "file");
});

test.each(["未展开目录", "同名重建"])("%s 变更后原菜单点击给出重开提示，只有重新打开才可提交", async (change) => {
  const row = { path: "left/a.md", name: "a.md", kind: "file", mtimeMs: 1, size: 5 };
  engine.call.mockResolvedValueOnce({ entries: [row] });
  await act(async () => {
    await tree.deps.list("left");
  });
  const host = tree.explorer.menuItems;
  const opening = host.capture();
  const [move] = host.items("left/a.md", "file", opening);
  const action = vi.mocked(props.onMenuAction);
  action.mockClear();
  engine.call.mockClear();
  if (change === "未展开目录") {
    await send("vault.fileChanged", { path: "else/new.md", change: "created" });
    expect(engine.call).not.toHaveBeenCalled();
  } else {
    await send("vault.fileChanged", { path: "left/a.md", change: "deleted" });
    await send("vault.fileChanged", { path: "left/a.md", change: "created" });
    engine.call.mockResolvedValueOnce({ entries: [{ ...row, mtimeMs: 2 }] });
    await act(async () => {
      await tree.deps.list("left");
    });
  }
  const latest = tree.explorer.menuItems;
  expect(feedback).not.toHaveBeenCalled();
  const target = change === "未展开目录" ? move! : latest.items("left/a.md", "file", opening)[0]!;
  target.onSelect();
  expect(action).not.toHaveBeenCalled();
  expect(feedback).toHaveBeenCalledExactlyOnceWith("文件列表已变化，请重新打开菜单。", "warning");
  latest.items("left/a.md", "file", latest.capture())[0]!.onSelect();
  expect(action).toHaveBeenCalledExactlyOnceWith("move", "left/a.md", "file");
});

test("权限撤销再授予后旧菜单不得向当前会话投递或发出提示", async () => {
  const host = tree.explorer.menuItems;
  const favorite = host.items("left/a.md", "file", host.capture())[1]!;
  const action = vi.mocked(props.onMenuAction);
  action.mockClear();
  withheld = "vault.list";
  await act(() => root.render(<Harness />));
  favorite.onSelect();
  withheld = undefined;
  await act(() => root.render(<Harness />));
  favorite.onSelect();
  await send("knowledge.policyChanged", {});
  favorite.onSelect();
  expect(action).not.toHaveBeenCalled();
  expect(feedback).not.toHaveBeenCalled();
});
