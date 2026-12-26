import { expect, test, vi } from "vitest";
import {
  formatStorageSize,
  matchingManagedFiles,
  selectedManagedFile,
  type ManagedFile,
} from "../src/settings/storage-file-projection.js";

const file = (path: string, domain = "notes", size = 0): ManagedFile => ({ path, domain, size, mtimeMs: 0 });

test("受管文件按领域与去两端空白后的路径匹配，保留原始顺序和记录身份", () => {
  const list = [file("Notes/ÉCHO.md"), file("Tasks/écho.json", "tasks"), file("Notes/Other.md")];
  const both = matchingManagedFiles(list, "all", "  ÉchO  ");
  expect(both).toHaveLength(2);
  expect(both[0]).toBe(list[0]);
  expect(both[1]).toBe(list[1]);
  expect(matchingManagedFiles(list, "tasks", " ÉCHO ")).toEqual([list[1]]);
  expect(matchingManagedFiles(list, "notes", "   ")).toEqual([list[0], list[2]]);
  expect(matchingManagedFiles(list, "all", "no match")).toEqual([]);
});

test("没有选中路径时不逐条读取，重名路径保留原先首项且不受列表筛选影响", () => {
  let reads = 0;
  const first = file("placeholder");
  const duplicate = file("folder/same.md", "tasks");
  Object.defineProperty(first, "path", {
    get: () => {
      reads++;
      return "folder/same.md";
    },
  });
  const list = [first, duplicate];
  expect(selectedManagedFile(list, null)).toBeNull();
  expect(reads).toBe(0);
  expect(selectedManagedFile(list, "folder/same.md")).toBe(first);
  expect(reads).toBe(1);
  expect(matchingManagedFiles(list, "tasks", "")).toEqual([duplicate]);
  expect(selectedManagedFile(list, "missing")).toBeNull();
});

test("同一个非空查询在完整一万项展示筛选中只规范化一次", () => {
  const query = "  MATCH PATH  ";
  const list = Array.from({ length: 10_000 }, (_, i) => file(i % 100 === 0 ? "match path/" + i + ".md" : i + ".md"));
  const original = String.prototype.trim;
  let trims = 0;
  const spy = vi.spyOn(String.prototype, "trim").mockImplementation(function (this: string) {
    if (String(this) === query) trims++;
    return original.call(this);
  });
  let matches: ManagedFile[];
  try {
    matches = matchingManagedFiles(list, "all", query);
  } finally {
    spy.mockRestore();
  }
  expect(matches).toHaveLength(100);
  expect(matches[99]).toBe(list[9900]);
  expect(trims).toBe(1);
});

test("受管文件预览和导出摘要沿用相同大小单位与舍入", () => {
  expect([0, 1023, 1024, 1536, 1048575, 1048576].map(formatStorageSize)).toEqual([
    "0 B",
    "1023 B",
    "1.0 KB",
    "1.5 KB",
    "1024.0 KB",
    "1.0 MB",
  ]);
});
