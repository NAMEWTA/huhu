import { expect, test } from "vitest";
import { IndexProjection } from "../src/index/index-projection.js";

test("逐文件与逐笔记统计以单路径调用权限谓词，不传入序号或子树", () => {
  const projection = taggedNotes();
  for (const path of [...projection.notes.keys(), "asset.png"]) {
    projection.tree.set(path, { path, type: "file", size: 1, mtimeMs: 0 });
  }
  let granted = false;
  const visible = (path: string, purpose = "recall", subtree = false) =>
    purpose === "recall" && !subtree && (path !== "hidden.md" || granted);
  const count = () => projection.counts(() => false, visible);
  expect(count()).toEqual({ files: 4, notes: 3 });
  granted = true;
  expect(count()).toEqual({ files: 5, notes: 4 });
  granted = false;
  expect(count()).toEqual({ files: 4, notes: 3 });
});

function taggedNotes() {
  const projection = new IndexProjection();
  for (const [path, tags] of [
    ["empty.md", []],
    ["visible.md", ["A", "B", "A"]],
    ["hidden.md", ["A", "private"]],
    ["also-visible.md", ["B"]],
  ] as [string, string[]][]) {
    projection.notes.set(path, { path, tags, title: path, links: [] });
  }
  return projection;
}

test("标签统计只核验能贡献标签的行，逐次复核并在每篇内去重", () => {
  const projection = taggedNotes();
  const observed: string[] = [];
  let revoked = false;
  const visible = (path: string) => {
    observed.push(path);
    return path !== "hidden.md" && !(revoked && path === "visible.md");
  };
  expect(projection.allTags(() => false, visible)).toEqual([
    { tag: "B", count: 2 },
    { tag: "A", count: 1 },
  ]);
  revoked = true;
  expect(projection.allTags(() => false, visible)).toEqual([{ tag: "B", count: 1 }]);
  const tagged = ["visible.md", "hidden.md", "also-visible.md"];
  expect(observed).toEqual([...tagged, ...tagged]);
});

test("标签统计开始前或返回前失根时清空整份结果", () => {
  const projection = taggedNotes();
  let unavailable = false;
  const tags = () =>
    projection.allTags(
      () => unavailable,
      () => {
        unavailable = true;
        return true;
      },
    );
  expect(tags()).toEqual([]);
  expect(unavailable).toBe(true);
  expect(tags()).toEqual([]);
});
