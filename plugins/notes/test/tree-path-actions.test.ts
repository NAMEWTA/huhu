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
