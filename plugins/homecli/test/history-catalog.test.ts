// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import type { Space } from "../src/shared/space.js";
import {
  collect,
  defaults,
  owns,
  readTranscript,
  rootsFor,
  verifyLocal,
  type Context,
} from "../src/ui/history/catalog.js";
import { detachPane } from "../src/ui/pane-tools.js";

const space: Space = {
  machineId: "local",
  id: "project",
  name: "沿海步道",
  root: "/demo/coast",
  revision: 3,
  colorSlot: 0,
  hidden: false,
  createdAt: "2026-12-01",
};
const tree = {
  root: "/demo/coast/linked",
  branch: "map",
  head: null,
  primary: false,
  availability: "available" as const,
};
const sibling = { ...space, root: "/demo/coast-map", id: "other" };
const offline = {
  ...space,
  root: "/demo/coast/private",
  id: "private",
  binding: { status: "needs-binding" as const, reason: "missing" as const },
};
const remote = { ...space, machineId: "box", id: "remote" };
const context: Context = { space, spaces: [space, sibling, remote, offline], worktrees: [tree] };
const signal = () => new AbortController().signal;
const local = (cwd: string) => ({
  cwd,
  provider: "pi",
  nativeSessionId: cwd,
  historyId: cwd,
  title: cwd,
  revision: "one",
  updatedAt: "2026-12-01",
});
const rows = [
  space.root,
  space.root + "/manual",
  tree.root + "/src",
  sibling.root,
  offline.root,
  "/demo/coastal",
  "/demo/coast/../other",
].map(local);

test.each([
  ["directory", [space.root, space.root + "/manual"]],
  ["project", [space.root, space.root + "/manual", tree.root + "/src"]],
  ["machine", [space.root, space.root + "/manual", tree.root + "/src", sibling.root]],
] as const)("历史 %s 先核对机器，再按目录片段和最具体绑定去重", async (range, expected) => {
  const requests: unknown[] = [];
  const call = vi.fn().mockImplementation(async (_name: string, input: unknown) => {
    requests.push(input);
    return { entries: rows, nextOffset: null, limitedProviders: [], skipped: 0 };
  });
  const page = await collect({ call, vaultId: "fixture" }, context, { ...defaults, range }, signal());
  expect(page.rows.map((row) => row.cwd)).toEqual(expected);
  expect(requests).toHaveLength(expected.length - 1);
  for (const request of requests)
    expect(request).toMatchObject({ allSpaces: false, spaceId: expect.stringMatching(/^(project|other)$/u) });
  if (range !== "directory") expect(page.rows[2]?.owner.checkoutRoot).toBe(tree.root);
});

test.each(["summary", "listing", "empty", "success"])(
  "整机历史只把次级项目的嵌套检出归给已核实的工作树（%s）",
  async (state) => {
    const child = { ...space, id: "nested", name: "次级项目", root: space.root + "/nested" };
    const linked = { ...tree, root: child.root + "/linked" };
    const nested = linked.root + "/src";
    const call = vi.fn().mockImplementation(async (name: string, input: { spaceId: string }) => {
      if (name.endsWith(".gitSummary")) {
        if (input.spaceId === sibling.id) return null;
        if (state === "summary") throw new Error("无法读取");
        return { branch: "main" };
      }
      if (name.endsWith(".worktree.list")) {
        if (state === "listing") throw new Error("撤权");
        return { worktrees: state === "empty" ? [] : [linked] };
      }
      // A parent scan can also see the nested project and its linked checkout.
      return {
        entries: [space.root, child.root, nested, sibling.root].map(local),
        nextOffset: null,
        limitedProviders: [],
        skipped: 0,
      };
    });
    const result = await collect(
      { call, vaultId: "fixture" },
      { space, desktop: true, spaces: [space, child, sibling] },
      { ...defaults, range: "machine" },
      signal(),
    );
    if (state === "success") {
      expect(result.errors).toEqual([]);
      expect(result.rows.map(({ cwd }) => cwd)).toEqual([space.root, child.root, nested, sibling.root]);
      expect(result.rows[2]?.owner).toMatchObject({ space: child, checkoutRoot: linked.root });
    } else {
      expect(result.errors).toEqual(["「次级项目」的工作树无法核对，已跳过该项目。"]);
      expect(result.rows.map(({ cwd }) => cwd)).toEqual([space.root, sibling.root]);
      expect(
        call.mock.calls.some(([name, input]) => name === "homecli.history.local.list" && input.spaceId === child.id),
      ).toBe(false);
    }
  },
);

test("对话搜索按列表修订读取，来源变化后丢弃该条结果", async () => {
  const entry = local(space.root);
  const call = vi
    .fn()
    .mockResolvedValueOnce({ entries: [entry], nextOffset: null, limitedProviders: [], skipped: 0 })
    .mockRejectedValueOnce(new Error("版本冲突"));
  const result = await collect(
    { call, vaultId: "fixture" },
    context,
    { ...defaults, dialogue: true, query: "追加消息" },
    signal(),
  );
  expect(call.mock.calls[1]).toMatchObject([
    "homecli.history.local.read",
    { historyId: entry.historyId, historyRevision: entry.revision, spaceId: space.id },
    { signal: expect.any(AbortSignal) },
  ]);
  expect(result).toMatchObject({ rows: [], skipped: 1 });
});

test("Windows 路径按完整片段核对，拒绝同路径重复绑定", () => {
  const win = { ...space, root: "C:\\Work\\Project" };
  const roots = rootsFor({ space: win }, new Map());
  expect(owns(roots, roots[0]!, "c:/work/project/notes")).toBe(true);
  expect(owns(roots, roots[0]!, "c:/work/project-old")).toBe(false);
  expect(owns([...roots, { ...roots[0]!, space: { ...win, id: "duplicate" } }], roots[0]!, win.root)).toBe(false);
});

test("第二页被撤权时丢弃首屏，拒绝从旧结果启动", async () => {
  const call = vi
    .fn()
    .mockResolvedValueOnce({ entries: rows, nextOffset: 35, limitedProviders: [], skipped: 0 })
    .mockRejectedValueOnce(new Error("撤权"));
  const result = await collect({ call, vaultId: "fixture" }, context, defaults, signal());
  expect(result.rows).toEqual([]);
  expect(result.errors.join("")).toContain("撤权");
  expect(call.mock.calls.map(([name]) => name)).toEqual(["homecli.history.local.list", "homecli.history.local.list"]);
});

test("确认恢复前重新核对身份、修订和活动状态，拒绝来源消失或已被占用的记录", async () => {
  const entry = { ...local(space.root), active: false, possiblyActive: false, canResume: true };
  const page = { entries: [entry], nextOffset: null, limitedProviders: [], skipped: 0 };
  const call = vi.fn().mockResolvedValueOnce(page);
  const engine = { call, vaultId: "fixture" };
  const [row] = (await collect(engine, context, defaults, signal())).rows;
  for (const entries of [
    [],
    [{ ...entry, revision: "new" }],
    [{ ...entry, active: true }],
    [{ ...entry, canResume: false }],
  ]) {
    call.mockResolvedValueOnce({ ...page, entries });
    await expect(verifyLocal(engine, row!, signal(), "resume")).rejects.toThrow();
  }
  expect(call.mock.calls.every(([name]) => name === "homecli.history.local.list")).toBe(true);
});

test("目标机离线时不查同路径的本机记录", async () => {
  const call = vi.fn().mockRejectedValue(new Error("离线"));
  const page = await collect(
    { call, vaultId: "fixture" },
    { space: remote, remote: true, spaces: [space] },
    { ...defaults, provider: "pi", range: "machine" },
    signal(),
  );
  expect(page.rows).toEqual([]);
  expect(page.errors.join("")).toContain("离线");
  expect(call.mock.calls.map(([name]) => name)).toEqual(["homecli.history.list"]);
});

test("目标机同路径只接受当前机器、Core、修订，详情跨页保序，来源消失不拼接旧原句", async () => {
  const source = {
    vaultId: "fixture",
    machineId: "box",
    coreId: "core",
    spaceId: remote.id,
    spaceRevision: remote.revision,
    profileId: "profile",
    provider: "pi",
    nativeSessionId: "pi",
    sourceId: "record",
    sourceRevision: "r1",
  };
  const row = { ...source, title: "目标", pinned: false, cwd: remote.root, updatedAt: "2026-12-01" };
  const call = vi.fn().mockResolvedValueOnce({
    entries: [{ ...row, machineId: "local" }, { ...row, coreId: "gone" }, { ...row, spaceRevision: 1 }, row],
    limited: true,
  });
  const engine = { call, vaultId: "fixture" };
  const page = await collect(
    engine,
    { space: remote, remote: true, coreId: "core" },
    { ...defaults, provider: "pi" },
    signal(),
  );
  expect(page.limited).toBe(true);
  expect(page.rows.map((row) => row.source)).toEqual([source]);
  const first = { source, state: "exact", fragments: [{ role: "user", quote: "开头", eventId: "a" }], cursor: "next" };
  call.mockResolvedValueOnce(first).mockResolvedValueOnce({
    source,
    state: "partial",
    fragments: [...first.fragments, { role: "assistant", quote: "末尾", eventId: "b" }],
    cursor: null,
  });
  const transcript = await readTranscript(engine, page.rows[0]!, signal());
  expect(transcript.truncated).toBe(true);
  expect(transcript.messages.map(({ text }) => text)).toEqual(["开头", "末尾"]);
  expect(call.mock.calls.at(-1)?.[1]).toMatchObject({ source, cursor: "next" });
  call.mockResolvedValueOnce(first).mockResolvedValueOnce({ source, state: "missing", fragments: [], cursor: null });
  expect(await readTranscript(engine, page.rows[0]!, signal())).toMatchObject({ unavailable: "missing", messages: [] });
});

test("移至新标签只移动匹配的叶节点，保留会话身份并拒绝过期拖动", () => {
  const first = { kind: "leaf" as const, id: "first", sessionId: "one" };
  const second = { ...first, id: "second", sessionId: "two" };
  const pane = { kind: "split" as const, id: "split", axis: "columns" as const, ratio: 0.6, first, second };
  const original = { tabs: [{ id: "tab", pane }] };
  expect(detachPane(original, "tab", first, "next")?.tabs).toEqual([
    { id: "tab", pane: second },
    { id: "next", pane: first },
  ]);
  expect(detachPane(original, "tab", { ...first, sessionId: "stale" }, "next")).toBeNull();
  expect(original.tabs[0]?.pane.ratio).toBe(0.6);
});
