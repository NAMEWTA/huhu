import { expect, test } from "vitest";
import { IndexProjection } from "../src/index/index-projection.js";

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
