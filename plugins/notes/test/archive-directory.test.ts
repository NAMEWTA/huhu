import { expect, test } from "vitest";
import { archiveSaveMessage, archiveTrail, childName, directoryEntries } from "../src/ui/archives/directory.js";

const record = ".huhu/notes/archives/通讯录/张三/";
const dir = record + "校样";

test("U04 逐层路径只允许当前记录内的目录", () => {
  expect(archiveTrail(record, "")).toEqual([".huhu/notes/archives/通讯录/张三"]);
  expect(archiveTrail(record, dir + "/修订")).toEqual([".huhu/notes/archives/通讯录/张三", dir, dir + "/修订"]);
  for (const invalid of [
    ".huhu/notes/archives/通讯录/张三二/校样",
    ".huhu/notes/archives/通讯录/李四",
    dir + "/../李四",
    dir + "\\..",
    dir + "/.git",
    dir + "//子目录",
    "D:/校样",
  ]) {
    expect(archiveTrail(record, invalid)).toEqual([]);
  }
});

test("U04 目录区拒绝链接、受保护条目和跨层条目，保留本层真实相对路径", () => {
  const entries = directoryEntries(dir, [
    { name: "正文.md", kind: "file", path: dir + "/正文.md" },
    { name: "修订", kind: "dir", path: dir + "/修订" },
    { name: "样例.txt", kind: "file", path: dir + "/样例.txt" },
    { name: "链接", kind: "symlink", path: dir + "/链接", linkTarget: { inside: false } },
    { name: "库内链接", kind: "dir", path: dir + "/库内链接", linkTarget: { inside: true } },
    { name: "node_modules", kind: "dir", path: dir + "/node_modules" },
    { name: "其他.md", kind: "file", path: record + "其他.md" },
  ]);
  expect(entries).toEqual([
    { name: "正文.md", kind: "note", path: dir + "/正文.md" },
    { name: "修订", kind: "folder", path: dir + "/修订" },
    { name: "样例.txt", kind: "file", path: dir + "/样例.txt" },
  ]);
  expect(childName("note", "反馈.MD", entries)).toBe("反馈.md");
  expect(() => childName("note", "正文", entries)).toThrow("同名");
  expect(() => childName("attachment", "样例.TXT", entries)).toThrow("同名");
  expect(childName("file", "笔记.md", entries)).toBe("笔记.md");
  expect(() => childName("attachment", "笔记.md", entries)).toThrow("新建笔记");
  expect(() => childName("folder", "../其他", entries)).toThrow("路径分隔符");
});

test("U04 当前页看不到同名项时按真实回执区分新增、复用和另存", () => {
  const requested = dir + "/" + childName("file", "example.txt", []);
  expect(archiveSaveMessage(requested, { path: requested, deduped: false })).toBe("已保存到 " + requested);
  const existing = dir + "/Example.txt";
  expect(archiveSaveMessage(requested, { path: existing, deduped: true })).toBe("同名文件内容相同，已复用 " + existing);
  const renamed = dir + "/example-2.txt";
  expect(archiveSaveMessage(requested, { path: renamed, deduped: false })).toBe("文件名已调整，已另存为 " + renamed);
});
