import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ignore from "ignore";
import { expect, test, vi } from "vitest";
import {
  compileDisplayIgnore,
  DisplayIgnoreError,
  literalDisplayIgnoreRule,
  normalizeDisplayIgnore,
  type DisplayEntryKind,
} from "../src/shared/display-ignore.js";

vi.mock("ignore", async (importOriginal) => {
  const actual = await importOriginal<{ default: typeof ignore }>();
  return { ...actual, default: vi.fn(actual.default) };
});

type Entry = { path: string; kind: "file" | "dir" };

/** Actual Git oracle confined to a fresh synthetic repository, with no inherited excludes. */
function gitHidden(text: string, entries: readonly Entry[]): Set<string> {
  const base = mkdtempSync(path.join(tmpdir(), "huhu-display-ignore-"));
  try {
    const root = path.join(base, "repo");
    const empty = path.join(base, "empty");
    mkdirSync(root);
    writeFileSync(empty, "");
    const env = {
      ...process.env,
      GIT_CONFIG_GLOBAL: empty,
      GIT_CONFIG_SYSTEM: empty,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_COUNT: undefined,
      GIT_CONFIG_PARAMETERS: undefined,
      GIT_DIR: undefined,
      GIT_WORK_TREE: undefined,
      GIT_COMMON_DIR: undefined,
      GIT_INDEX_FILE: undefined,
    };
    const git = (...args: string[]) =>
      spawnSync("git", ["-C", root, "-c", "core.ignorecase=false", "-c", "core.excludesfile=" + empty, ...args], {
        env,
        encoding: "utf8",
      });
    const init = git("init", "--quiet", "--template=");
    expect(init.status, init.stderr).toBe(0);
    writeFileSync(path.join(root, ".gitignore"), text);
    for (const entry of entries) {
      const resolved = path.join(root, ...entry.path.split("/"));
      if (entry.kind === "dir") mkdirSync(resolved, { recursive: true });
      else {
        mkdirSync(path.dirname(resolved), { recursive: true });
        writeFileSync(resolved, "synthetic");
      }
    }
    const result = spawnSync(
      "git",
      [
        "-C",
        root,
        "-c",
        "core.ignorecase=false",
        "-c",
        "core.excludesfile=" + empty,
        "check-ignore",
        "--no-index",
        "-z",
        "--stdin",
      ],
      { env, input: entries.map((entry) => entry.path).join("\0") + "\0", encoding: "utf8" },
    );
    expect([0, 1], result.stderr).toContain(result.status);
    // Directory entries are actual directories on disk. Pass their ordinary
    // canonical names, not a diagnostic trailing slash for 'out/*'.
    return new Set(result.stdout.split("\0").filter(Boolean));
  } finally {
    rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

test("S07 按真实 Git 单根规则匹配，目录和同名普通文件区分，注释和行号不被重排", () => {
  const lines = [
    "# 保留这条注释",
    "",
    "*.tmp",
    "/build/",
    "**/cache/*.log",
    "out/*",
    "!out/keep.md",
    "blocked/",
    "!blocked/keep.md",
    "\\#draft.md",
    "\\!a.md",
    "report[0-9].txt",
    "space\\ name.md",
    "trimmed.md   ",
    "/.agents/skills/",
    "literal-trailing\\ ",
  ];
  const text = lines.join("\n") + "\n";
  const input = lines.join("\r\n") + "\r\n";
  const compiled = compileDisplayIgnore(input);
  expect(compiled.text).toBe(text);
  const entries: Entry[] = [
    { path: "x.tmp", kind: "file" },
    { path: "a/x.tmp", kind: "file" },
    { path: "a/x.TMP.upper", kind: "file" },
    { path: "b/x.TMP", kind: "file" },
    { path: "build", kind: "dir" },
    { path: "build/a.md", kind: "file" },
    { path: "src/build/a.md", kind: "file" },
    { path: "x/cache/a.log", kind: "file" },
    { path: "x/cache/sub/a.log", kind: "file" },
    { path: "out", kind: "dir" },
    { path: "out/z.md", kind: "file" },
    { path: "out/keep.md", kind: "file" },
    { path: "blocked", kind: "dir" },
    { path: "blocked/keep.md", kind: "file" },
    { path: "#draft.md", kind: "file" },
    { path: "!a.md", kind: "file" },
    { path: "a.md", kind: "file" },
    { path: "report7.txt", kind: "file" },
    { path: "reportA.txt", kind: "file" },
    { path: "space name.md", kind: "file" },
    { path: "trimmed.md", kind: "file" },
    { path: ".agents/skills/example/SKILL.md", kind: "file" },
    { path: ".agents/AGENTS.md", kind: "file" },
    { path: "a/empty", kind: "dir" },
  ];
  const expected = gitHidden(text, entries);
  expect(expected).toEqual(
    new Set([
      "x.tmp",
      "a/x.tmp",
      "build",
      "build/a.md",
      "x/cache/a.log",
      "out/z.md",
      "blocked",
      "blocked/keep.md",
      "#draft.md",
      "!a.md",
      "report7.txt",
      "space name.md",
      "trimmed.md",
      ".agents/skills/example/SKILL.md",
    ]),
  );
  for (const entry of entries)
    expect(compiled.isHidden(entry.path, entry.kind), entry.path).toBe(expected.has(entry.path));
  expect(compiled.isHidden("x.TMP", "file")).toBe(false);
  expect(compiled.match("blocked/keep.md", "file")).toEqual({ hidden: true, line: 8, pattern: "blocked/" });
  expect(compiled.match("out/keep.md", "file")).toEqual({ hidden: false });

  // The same spelling can be a file in another Vault. Directory syntax does
  // not hide this file or silently follow a link to a directory.
  const ordinary = [{ path: "build", kind: "file" as const }];
  expect(gitHidden(text, ordinary)).toEqual(new Set());
  expect(compiled.isHidden("build", "file")).toBe(false);
  expect(compiled.isHidden("build", "symlink")).toBe(false);
});

test("Git 文件头 BOM 与后续规则中的字面 BOM 语义不混淆", () => {
  const text = "\uFEFF# 文件头\n\uFEFFordinary.md\n";
  const entries: Entry[] = [
    { path: "\uFEFFordinary.md", kind: "file" },
    { path: "ordinary.md", kind: "file" },
  ];
  const expected = gitHidden(text, entries);
  expect(expected).toEqual(new Set(["\uFEFFordinary.md"]));
  const compiled = compileDisplayIgnore(text);
  expect(compiled.text).toBe(text);
  for (const entry of entries)
    expect(compiled.isHidden(entry.path, entry.kind), entry.path).toBe(expected.has(entry.path));
});

test("字面菜单规则精确锚定允许路径，不能把方括号、注释符或空格变成通配", () => {
  const path = "资料/账册[1] #!.md";
  const rule = literalDisplayIgnoreRule(path, "file");
  expect(rule).toBe("/资料/账册\\[1\\]\\ \\#\\!.md");
  const entries: Entry[] = [
    { path, kind: "file" },
    { path: "资料/账册1 #!.md", kind: "file" },
    { path: "子库/" + path, kind: "file" },
  ];
  const matcher = compileDisplayIgnore(rule);
  expect(gitHidden(rule + "\n", entries)).toEqual(new Set([path]));
  for (const entry of entries) expect(matcher.isHidden(entry.path, entry.kind)).toBe(entry.path === path);
  expect(literalDisplayIgnoreRule("资料", "dir")).toBe("/资料/");
});

test("逐行规范与UTF-8限制有精确行号，拒绝非法路径而不清空已有规则", () => {
  const raw = "# 注释\r\n\r\n\\#字面.md\r\n\\!字面.md\r\nword\\ \r\n";
  expect(normalizeDisplayIgnore(raw)).toBe("# 注释\n\n\\#字面.md\n\\!字面.md\nword\\ \n");
  const invalid = [
    { text: "# ok\n" + "x".repeat(1025), line: 2 },
    { text: "ok\nbad\0name", line: 2 },
    { text: "ok\n/../outside", line: 2 },
    { text: "ok\n!folder/../outside", line: 2 },
    { text: "ok\nC:/outside", line: 2 },
    { text: "ok\nbad\rlone", line: 2 },
  ];
  for (const { text, line } of invalid) {
    try {
      compileDisplayIgnore(text);
      throw new Error("expected validation error");
    } catch (error) {
      expect(error).toBeInstanceOf(DisplayIgnoreError);
      expect(error).toMatchObject({ line });
    }
  }
  const limit = Array.from({ length: 64 }, () => "#" + "a".repeat(1022)).join("\n") + "\n";
  expect(normalizeDisplayIgnore(limit)).toBe(limit);
  expect(() => normalizeDisplayIgnore(limit + "#")).toThrow("第 65 行");
  const multibyte = Array.from({ length: 64 }, () => "#" + "字".repeat(341)).join("\n");
  expect(() => normalizeDisplayIgnore(multibyte)).toThrow(DisplayIgnoreError);
  const matcher = compileDisplayIgnore("*.tmp");
  for (const invalid of [
    "",
    "/root.md",
    "C:/root.md",
    "folder/../outside",
    "folder//note.md",
    "a\\b.md",
    "a\0b.md",
    "line\nbreak.md",
    "line\rbreak.md",
  ]) {
    expect(() => matcher.isHidden(invalid, "file")).toThrow(RangeError);
    expect(() => literalDisplayIgnoreRule(invalid, "file")).toThrow(RangeError);
  }
});

test("200 行规则对10000项实际匹配只生成一个实例，清空规则只改变已有投影", () => {
  const factory = vi.mocked(ignore);
  factory.mockClear();
  const text = Array.from({ length: 200 }, (_, i) => "/area-" + i + "/*.tmp").join("\n");
  const matcher = compileDisplayIgnore(text);
  expect(factory).toHaveBeenCalledExactlyOnceWith({ ignorecase: false });
  const result = factory.mock.results[0];
  if (result?.type !== "return") throw new Error("no real matcher instance");
  const add = vi.spyOn(result.value, "add");
  const kinds: readonly DisplayEntryKind[] = ["file", "dir", "symlink"];
  // The input set is the caller's already authorized projection, never a filesystem scan.
  const authorized = Array.from({ length: 10000 }, (_, i) => ({
    path: "area-" + (i % 200) + "/file-" + i + (i % 2 ? ".md" : ".tmp"),
    kind: "file" as const,
  }));
  const shown = authorized.filter(({ path, kind }) => !matcher.isHidden(path, kind));
  expect(shown).toHaveLength(5000);
  expect(shown.map(({ path }) => path)).toEqual(
    authorized.filter((_, index) => index % 2 === 1).map(({ path }) => path),
  );
  expect(add).not.toHaveBeenCalled();
  expect(factory).toHaveBeenCalledTimes(1);
  add.mockRestore();
  const clear = compileDisplayIgnore("");
  const paths = [...authorized.slice(0, 1), ...kinds.map((kind) => ({ path: "existing", kind }))];
  expect(paths.filter(({ path, kind }) => !clear.isHidden(path, kind))).toEqual(paths);
  expect(shown.every((entry) => authorized.includes(entry))).toBe(true);
});
