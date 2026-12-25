import { expect, test, vi } from "vitest";
import { checkedTreePaths, treePathText } from "../src/ui/explorer/tree-path-actions.js";
import type { HostFsEntry } from "../src/ui/explorer/filesDeps.js";

const entry = (path: string, kind: HostFsEntry["kind"] = "file"): HostFsEntry => ({
  path,
  kind,
  name: path.split("/").at(-1)!,
});
const files = [entry("资料", "dir"), entry("资料/甲.md"), entry("选-00.md"), entry("选-20.md"), entry("选-44.md")];
const listOf = (dir: string) =>
  files.filter(({ path }) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "") === dir);

test("五项逻辑路径保留精确次序、父子各一项、仅查询真实父目录且无尾换行", async () => {
  const list = vi.fn(async (dir: string) => ({ entries: listOf(dir) }));
  const captured = files.map(({ path }) => path);
  expect(
    await checkedTreePaths([...captured, captured[1]!], { list, allowed: () => true, current: () => true }),
  ).toEqual(captured);
  expect(list.mock.calls).toEqual([[""], ["资料"]]);
  expect(treePathText(captured, "relative")).toBe(captured.join("\n"));
  expect(treePathText(captured, "full", { root: "C:\\fixture archive", platform: "win32" })).toBe(
    captured.map((p) => "C:\\fixture archive\\" + p.replaceAll("/", "\\")).join("\n"),
  );
  expect(treePathText(captured, "full", { root: "/fixture archive/", platform: "linux" })).toBe(
    captured.map((p) => "/fixture archive/" + p).join("\n"),
  );
  expect(() => treePathText(captured, "full")).toThrow();
  expect(() => treePathText(captured, "full", { root: "relative", platform: "linux" })).toThrow();
});

test("任一项失效、未获准、受限、含换行或后续换库时整个选区拒绝，不部分成功", async () => {
  const base = { list: async (dir: string) => ({ entries: listOf(dir) }), allowed: () => true, current: () => true };
  await expect(checkedTreePaths(["选-00.md", "不存在.md"], base)).rejects.toThrow();
  await expect(
    checkedTreePaths(["选-00.md", "资料/甲.md"], { ...base, allowed: (e) => e.path !== "资料/甲.md" }),
  ).rejects.toThrow();
  for (const flags of [{ protected: "fixture" }, { linkOutside: true }, { linkCycle: true }])
    await expect(
      checkedTreePaths(["选-00.md"], {
        ...base,
        list: async () => ({ entries: [{ ...entry("选-00.md"), ...flags }] }),
      }),
    ).rejects.toThrow();
  await expect(checkedTreePaths(["选-00.md", "坏\n路径"], base)).rejects.toThrow();
  await expect(checkedTreePaths(["选-00.md", "../外部"], base)).rejects.toThrow();
  let active = true;
  await expect(
    checkedTreePaths(["选-00.md", "资料/甲.md"], {
      ...base,
      current: () => active,
      list: async (dir) => {
        if (dir) active = false;
        return { entries: listOf(dir) };
      },
    }),
  ).rejects.toThrow();
  expect(() => treePathText(["x".repeat(100_001)], "relative")).toThrow();
  expect(() => treePathText(["甲\nb.md"], "relative")).toThrow();
});

test("B06 只有真实工作台许可的根技能条目可在当次选区复制，默认其他操作仍受保护", async () => {
  const folder = { ...entry(".agents/sample", "dir"), protected: "agents", agentsAccess: "directory" as const };
  const child = { ...entry(".agents/sample/SKILL.md"), protected: "agents", agentsAccess: "text" as const };
  const nontext = { ...entry(".agents/sample/asset.bin"), protected: "agents", agentsAccess: "metadata" as const };
  const paths = [folder.path, child.path, nontext.path];
  const list = vi.fn(async (dir: string) => ({
    entries: [folder, child, nontext].filter((e) => e.path.slice(0, e.path.lastIndexOf("/")) === dir),
  }));
  const options = { list, allowed: () => true, current: () => true };
  await expect(checkedTreePaths(paths, options)).rejects.toThrow();
  list.mockClear();
  await expect(checkedTreePaths(paths, { ...options, allowAgentsCopy: true })).resolves.toEqual(paths);
  expect(list.mock.calls).toEqual([[".agents"], [".agents/sample"]]);
  expect(treePathText(paths, "relative")).toBe(paths.join("\n"));
  // A protected marker must be the exact admitted projection, not a generic protected result.
  const rejectedEntries: HostFsEntry[] = [
    { ...entry(child.path), protected: child.protected },
    { ...child, protected: "internal" },
    { ...entry(child.path), agentsAccess: child.agentsAccess },
    { ...child, linkOutside: true },
    { ...child, kind: "symlink" },
  ];
  for (const replacement of rejectedEntries) {
    await expect(
      checkedTreePaths(paths, {
        ...options,
        allowAgentsCopy: true,
        list: async (dir) => ({ entries: dir === ".agents" ? [folder] : [replacement, nontext] }),
      }),
    ).rejects.toThrow();
  }
  await expect(
    checkedTreePaths(paths, { ...options, allowAgentsCopy: true, allowed: (e) => e.path !== child.path }),
  ).rejects.toThrow();
  let current = true;
  await expect(
    checkedTreePaths(paths, {
      ...options,
      allowAgentsCopy: true,
      current: () => current,
      list: async (dir) => {
        if (dir === ".agents/sample") current = false;
        return list(dir);
      },
    }),
  ).rejects.toThrow();
});
