import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { parseDocument } from "yaml";
import { IndexSourceReader } from "../src/index/index-file-source.js";
import { IndexBuildRows } from "../src/index/initial-index-readers.js";
import { SearchIndex } from "../src/index/search.js";

vi.mock("yaml", async (original) => {
  const yaml = await original<typeof import("yaml")>();
  return { ...yaml, parseDocument: vi.fn(yaml.parseDocument) };
});

function withRows(
  check: (root: string, rows: IndexBuildRows, search: SearchIndex, next: () => IndexBuildRows) => void,
) {
  using folder = mkdtempDisposableSync(path.join(tmpdir(), "huhu-tag-build-"));
  const source = new IndexSourceReader(folder.path, undefined);
  const search = new SearchIndex();
  const next = () => new IndexBuildRows(source, search, new Set());
  try {
    vi.mocked(parseDocument).mockClear();
    check(folder.path, next(), search, next);
  } finally {
    search.close();
  }
}

test("同次重建复用完全相同的标签头，逐篇重读正文、标题和链接，结果之间不共享可变标签", () => {
  withRows((root, rows, search, next) => {
    const yaml = "tags: [sample, 007, sample, '  写作 ']";
    for (const [file, prefix, eol] of [
      ["a", "", "\n"],
      ["b", "\uFEFF", "\n"],
      ["c", "", "\r\n"],
    ] as const) {
      const source = [prefix + "---", yaml, "---", "# " + file, "[[link-" + file + "]]", "needle" + file].join(eol);
      writeFileSync(path.join(root, file + ".md"), source);
      rows.local(file + ".md");
      const note = rows.notes.get(file + ".md")!;
      expect(note.title).toBe(file);
      expect(note.tags).toEqual(["sample", "007", "写作"]);
      expect(note.links).toHaveLength(1);
      expect(search.query("needle" + file).map((hit) => hit.path)).toEqual([file + ".md"]);
      note.tags.push("独立修改");
    }
    expect(rows.failures.size).toBe(0);
    expect(rows.notes.get("a.md")!.links).not.toEqual(rows.notes.get("b.md")!.links);
    // The trailing line ending is part of the raw YAML header.
    expect(parseDocument).toHaveBeenCalledTimes(2);
    const fresh = next();
    fresh.local("a.md");
    expect(parseDocument).toHaveBeenCalledTimes(3);
    expect(fresh.notes.get("a.md")!.tags).toEqual(["sample", "007", "写作"]);
    writeFileSync(path.join(root, "a.md"), "---\ntags: [other]\n---\n# changed");
    fresh.local("a.md");
    expect(fresh.notes.get("a.md")).toMatchObject({ title: "changed", tags: ["other"] });
    expect(search.query("needlea")).toEqual([]);
  });
});

test("标题、结构化数据、无效头和超长标签行均保留逐篇解码", () => {
  withRows((root, rows) => {
    const inputs = [
      "tags: [s]\ntitle: 独立标题",
      "tags: [s]\nhuhu: {kind: task, id: test}",
      "tags: [a\n",
      "tags: [s, { k: v }]",
      "tags: [" + "x".repeat(1024) + "]",
    ];
    for (const [i, yaml] of inputs.entries()) {
      const file = i + ".md";
      writeFileSync(path.join(root, file), "---\n" + yaml + "\n---\n# body");
      rows.local(file);
      rows.local(file);
    }
    expect(rows.notes.get("0.md")!.title).toBe("独立标题");
    expect(rows.notes.has("1.md")).toBe(false);
    expect(rows.notes.get("2.md")!.tags).toEqual([]);
    expect(rows.notes.get("3.md")!.tags).toEqual(["s"]);
    expect(parseDocument).toHaveBeenCalledTimes(2 * inputs.length);
  });
});

test("只保留有限的短标签头，超出容量仍保留后续正文和标签", () => {
  withRows((root, rows) => {
    for (let i = 0; i < 65; i++) {
      const name = i + ".md";
      writeFileSync(path.join(root, name), "---\ntags: [tag" + i + "]\n---\n# note" + i);
      rows.local(name);
    }
    rows.local("0.md");
    rows.local("64.md");
    expect(parseDocument).toHaveBeenCalledTimes(66);
    expect(rows.notes.get("64.md")).toMatchObject({ title: "note64", tags: ["tag64"] });
    const large = path.join(root, "large.md");
    writeFileSync(large, "---\ntags: [tag0]\n---\n# large\n" + "a".repeat(8192));
    rows.local("large.md");
    expect(parseDocument).toHaveBeenCalledTimes(67);
    expect(rows.notes.get("large.md")).toMatchObject({ title: "large", tags: ["tag0"] });
  });
});
