import { describe, expect, test } from "vitest";
import {
  composeMoves,
  createFilesDeps,
  folderFileCounts,
  indexedFolderCounts,
  LIST_MAX_PAGES,
  type EngineLike,
  type FilesDepsOptions,
  type ListedDirState,
} from "../src/ui/explorer/filesDeps.js";
import {
  appendDisplayLiteral,
  displayHidden,
  removeDisplayLine,
  showAllDisplayEntries,
} from "../src/ui/explorer/displayRules.js";
import { compileDisplayIgnore } from "../src/shared/display-ignore.js";

function fakeEngine(
  handlers: Record<
    string,
    (input: { path: string; targetDir: string; newName: string; folder: string; name: string }) => unknown
  >,
) {
  const calls: { cap: string; input: unknown }[] = [];
  const engine: EngineLike = {
    async call<T>(cap: string, input?: unknown) {
      calls.push({ cap, input });
      const h = handlers[cap];
      if (!h) throw new Error(`未模拟 ${cap}`);
      return h(input as never) as T;
    },
  };
  return { engine, calls };
}
const opts = (engine: EngineLike, extra: Partial<FilesDepsOptions> = {}): FilesDepsOptions => ({
  engine,
  isDisplayHidden: showAllDisplayEntries,
  getShowHidden: () => false,
  beforeMutate: async () => true,
  onMoved: () => {},
  getRoot: () => "/vault",
  ...extra,
});

describe("B07：显示规则管理保留行与顺序", () => {
  test("目录规则作用于子树；不误伤同前缀兄弟", () => {
    const match = displayHidden(compileDisplayIgnore("/a/"));
    expect(match("a/b/c.md", "file")).toBe(true);
    expect(match("ab/c.md", "file")).toBe(false);
  });
  test("隐藏菜单追加根锚定字面规则，保留原行与反选，不吞掉后代", () => {
    const old = "# 原注释\n*.tmp\n!a/b.tmp";
    expect(appendDisplayLiteral(old, "a", "dir")).toBe(old + "\n/a/");
    expect(appendDisplayLiteral(old, "a/[x].md", "file")).toBe(old + "\n/a/\\[x\\].md");
  });
  test("恢复只按选中行删除；其余规则仍可命中、不重排", () => {
    const next = removeDisplayLine("# x\n/a/\n*.tmp\n/a/", 2);
    expect(next).toBe("# x\n*.tmp\n/a/");
    expect(displayHidden(compileDisplayIgnore(next))("a/b", "file")).toBe(true);
    expect(() => removeDisplayLine(next, 9)).toThrow();
  });
});

test("目录数字累计各层可见文件，列举父层后不重复计数，截断标记向上传递", () => {
  const hidden = displayHidden(compileDisplayIgnore("/会议/草稿.md"));
  const counts = indexedFolderCounts(
    [
      { path: "会议/原稿.md", type: "file" },
      { path: "会议/草稿.md", type: "file" },
      { path: "会议", type: "dir" },
      { path: "会议/往期/纪要.md", type: "file" },
      { path: "会议/往期/附件/.说明", type: "file" },
      { path: "会议/往期/.cache/索引", type: "file" },
      { path: "会议二/其他.md", type: "file" },
      { path: "会议/空", type: "dir" },
    ],
    hidden,
  );
  expect(counts.get("会议")).toBe(3);
  expect(counts.get("会议/往期")).toBe(2);
  expect(counts.get("会议/空")).toBe(0);
  expect(counts.has("未索引")).toBe(false);
  const entries = [
    { path: "会议/往期", kind: "dir" },
    { path: "会议/草稿.md", kind: "file" },
    { path: "会议/新建.txt", kind: "file" },
  ] as const;
  const loaded = new Map<string, ListedDirState>([["会议", { entries: [...entries], truncated: false }]]);
  expect(folderFileCounts(counts, loaded, hidden, null)("会议")).toBe("3");
  expect(folderFileCounts(undefined, loaded, hidden, null)("会议")).toBe("1+");
  expect(folderFileCounts(undefined, loaded, hidden, null)("会议/未知")).toBeUndefined();
  loaded.set("会议/往期", { entries: [{ path: "会议/往期/变更.pdf", kind: "file" }], truncated: true });
  const partial = folderFileCounts(counts, loaded, hidden, null);
  expect(partial("会议/往期")).toBe("1+");
  expect(partial("会议")).toBe("2+");
  expect(folderFileCounts(counts, loaded, displayHidden(compileDisplayIgnore("/会议/往期/")), null)("会议")).toBe("2");
});

describe("A07：重命名 / 移动走同一业务能力", () => {
  test("同目录改名 → notes.rename；跨目录 → notes.move；两者都变 → 先移动后改名并合成映射", async () => {
    const moved: Record<string, string>[] = [];
    const { engine, calls } = fakeEngine({
      "notes.move": (i) => ({ moved: { [i.path]: `${i.targetDir}/${i.path.split("/").at(-1)}` } }),
      "notes.rename": (i) => ({ moved: { [i.path]: `${i.path.slice(0, i.path.lastIndexOf("/") + 1)}${i.newName}` } }),
    });
    const deps = createFilesDeps(opts(engine, { onMoved: (m) => void moved.push(m) }));
    await deps.rename({ kind: "file", fromPath: "a/x.md", toPath: "a/y.md" });
    await deps.rename({ kind: "file", fromPath: "a/x.md", toPath: "b/x.md" });
    const both = await deps.rename({ kind: "asset", fromPath: "a/p.pdf", toPath: "b/q.pdf" });
    expect(calls.map((c) => c.cap)).toEqual(["notes.rename", "notes.move", "notes.move", "notes.rename"]);
    expect(both.moved).toEqual({ "a/p.pdf": "b/q.pdf" });
    expect(moved).toHaveLength(3);
  });
  test("composeMoves 合成两步映射", () => {
    expect(composeMoves({ "a/x": "b/x" }, { "b/x": "b/y" })).toEqual({ "a/x": "b/y" });
  });
  test("复制调用 notes.duplicate 并回报路径", async () => {
    const { engine, calls } = fakeEngine({ "notes.duplicate": () => ({ path: "x · 副本.md" }) });
    expect((await createFilesDeps(opts(engine)).duplicate({ kind: "file", path: "x.md" })).paths).toEqual([
      "x · 副本.md",
    ]);
    expect(calls.map((c) => c.cap)).toEqual(["notes.duplicate"]);
  });
  test("创建页面只接受 Markdown；文件夹走 folders.create", async () => {
    const { engine, calls } = fakeEngine({
      "notes.create": (i) => ({ path: `${i.folder ? `${i.folder}/` : ""}${i.name}.md` }),
      "folders.create": () => ({ ok: true }),
    });
    const deps = createFilesDeps(opts(engine));
    expect(await deps.createPage({ path: "n/new.md", template: "meeting" })).toEqual({ path: "n/new.md" });
    expect(calls[0]?.input).toMatchObject({ name: "new", folder: "n", template: "meeting" });
    await expect(deps.createPage({ path: "n/a.txt" })).rejects.toThrow(/Markdown/);
    await deps.createFolder({ path: "n/dir" });
    expect(calls.at(-1)?.cap).toBe("folders.create");
  });
});

describe("A08：脏文档先 flush，失败不丢草稿也不操作", () => {
  test("beforeMutate 返回 false → 重命名与复制都不调用引擎", async () => {
    const { engine, calls } = fakeEngine({});
    const deps = createFilesDeps(opts(engine, { beforeMutate: async () => false }));
    await expect(deps.rename({ kind: "file", fromPath: "a.md", toPath: "b.md" })).rejects.toThrow(/未保存/);
    await expect(deps.duplicate({ kind: "folder", path: "d" })).rejects.toThrow(/未保存/);
    expect(calls).toEqual([]);
  });
});

describe("A04 / A09：分页与计数输入", () => {
  test("多页目录逐页读完；超过页数上限标 truncated，不冒充完整", async () => {
    let page = 0;
    const listed: { dir: string; truncated: boolean }[] = [];
    const { engine, calls } = fakeEngine({
      "vault.list": () => {
        page++;
        return { entries: [{ name: `f${page}.md`, path: `f${page}.md`, kind: "file" }], nextCursor: `c${page}` };
      },
    });
    const deps = createFilesDeps(
      opts(engine, { onListed: (dir, s) => void listed.push({ dir, truncated: s.truncated }) }),
    );
    const r = await deps.list("");
    expect(calls).toHaveLength(LIST_MAX_PAGES);
    expect(r.truncated).toBe(true);
    expect(r.entries).toHaveLength(LIST_MAX_PAGES);
    expect(listed).toEqual([{ dir: "", truncated: true }]);
  });
  test("隐藏点目录和系统目录，保留用户文件与链接（A10）", async () => {
    const { engine } = fakeEngine({
      "vault.list": () => ({
        entries: [
          { name: ".huhu", path: ".huhu", kind: "dir", protected: "internal" },
          { name: ".config", path: ".config", kind: "dir" },
          { name: ".env", path: ".env", kind: "file" },
          { name: "out", path: "out", kind: "symlink", linkTarget: { inside: false } },
        ],
      }),
    });
    const r = await createFilesDeps(opts(engine)).list("");
    expect(r.entries.map((e) => e.name)).toEqual([".env", "out"]);
    expect(r.entries[1]).toMatchObject({ kind: "symlink", linkOutside: true });
    expect(r.truncated).toBe(false);
  });
});

test("A08：编辑在结算前暂停，路径重新定位后恢复", async () => {
  const timeline: string[] = [];
  const entered = Promise.withResolvers<void>();
  const reply = Promise.withResolvers<{ moved: Record<string, string> }>();
  const { engine } = fakeEngine({
    "notes.move": () => {
      timeline.push("move");
      entered.resolve();
      return reply.promise;
    },
  });
  const files = createFilesDeps(
    opts(engine, {
      beforeMutate: async () => (timeline.push("flush"), true),
      holdOpenPaths: async (_path, move) => {
        timeline.push("pause");
        try {
          return await move();
        } finally {
          timeline.push("resume");
        }
      },
      onMoved: () => void timeline.push("remap"),
    }),
  );
  const moving = files.rename({ kind: "file", fromPath: "a/x.md", toPath: "b/x.md" });
  await entered.promise;
  reply.resolve({ moved: { "a/x.md": "b/x.md" } });
  await moving;
  expect(timeline).toEqual(["pause", "flush", "move", "remap", "resume"]);
});

test("第一页全部为系统目录时，显示已隐藏项目仍只计入后续普通目录", async () => {
  let page = 0;
  const { engine } = fakeEngine({
    "vault.list": () =>
      ++page === 1
        ? { entries: [{ name: ".custom", path: "外层/.custom", kind: "dir" }], nextCursor: "next" }
        : { entries: [{ name: "Archives", path: "外层/Archives", kind: "dir" }] },
  });
  const counted: string[] = [];
  const deps = createFilesDeps(
    opts(engine, {
      getShowHidden: () => true,
      onListed: (_, state) => counted.push(...state.entries.map((item) => item.path)),
    }),
  );
  expect((await deps.list("外层")).entries.map((item) => item.path)).toEqual(["外层/Archives"]);
  expect(counted).toEqual(["外层/Archives"]);
});

test("标签只筛选文件，目录保持原样，隐藏规则和截断下限照常生效", () => {
  const matching = new Set(["A/a.md", "A/hidden.md", "A/B/note.md"]);
  const hidden = displayHidden(compileDisplayIgnore("/A/hidden.md"));
  const entries = [
    { path: "A", type: "dir" },
    { path: "A/B", type: "dir" },
    { path: "C", type: "dir" },
    { path: "A/a.md", type: "file" },
    { path: "A/hidden.md", type: "file" },
    { path: "A/document.pdf", type: "file" },
    { path: "A/B/note.md", type: "file" },
  ] as const;
  const indexed = indexedFolderCounts(entries, hidden, matching);
  expect([...indexed]).toEqual([
    ["A", 2],
    ["A/B", 1],
    ["C", 0],
  ]);
  const listing = {
    entries: [entries[1], ...entries.slice(3, 6)].map(({ path, type }) => ({ path, kind: type })),
    truncated: true,
  };
  const loaded = new Map([["A", listing]]);
  expect(folderFileCounts(indexed, loaded, hidden, matching)("A")).toBe("2+");
  expect(
    folderFileCounts(
      indexedFolderCounts(entries, showAllDisplayEntries, matching),
      loaded,
      showAllDisplayEntries,
      matching,
    )("A"),
  ).toBe("3+");
});

test("B07 固定200行规则一份编译结果用于10000授权条目树计数，反选与目录类型不漂移", () => {
  const rules = ["out/*", "!out/keep.md", ...Array.from({ length: 198 }, (_, i) => "other" + i + "/*.tmp")].join("\n");
  const predicate = displayHidden(compileDisplayIgnore(rules));
  const entries = [
    { path: "out", type: "dir" as const },
    { path: "out/keep.md", type: "file" as const },
    ...Array.from({ length: 9998 }, (_, i) => ({ path: "out/f" + i + ".md", type: "file" as const })),
  ];
  const count = indexedFolderCounts(entries, predicate);
  expect(count.get("out")).toBe(1);
  const loaded = new Map<string, ListedDirState>([
    ["out", { entries: entries.slice(1).map(({ path, type }) => ({ path, kind: type })), truncated: false }],
  ]);
  expect(folderFileCounts(count, loaded, predicate, null)("out")).toBe("1");
});

test("受控根技能目录只接受当前树标记，未列子树显示下限而非全库计数", async () => {
  const { engine, calls } = fakeEngine({
    "vault.list": () => ({
      entries: [
        { name: ".agents", path: ".agents", kind: "dir", protected: "agents", agentsAccess: "directory" },
        { name: ".git", path: ".git", kind: "dir", protected: "git" },
        { name: ".config", path: ".config", kind: "dir" },
      ],
    }),
    "notes.list": () => [{ path: "ordinary.md" }],
  });
  const deps = createFilesDeps(opts(engine));
  expect((await deps.list("")).entries).toEqual([
    { name: ".agents", path: ".agents", kind: "dir", protected: "agents", agentsAccess: "directory" },
  ]);
  expect(calls[0]).toMatchObject({ cap: "vault.list", input: { purpose: "workbench-files", includeProtected: false } });
  expect(await deps.listDocumentPaths()).toEqual([{ name: "ordinary.md", path: "ordinary.md", kind: "file" }]);
  const loaded: Map<string, ListedDirState> = new Map([
    [
      ".agents",
      {
        entries: [
          { path: ".agents/custom", kind: "dir", agentsAccess: "directory" },
          { path: ".agents/README.md", kind: "file", agentsAccess: "text" },
        ],
        truncated: false,
      },
    ],
  ]);
  const counts = folderFileCounts(new Map(), loaded, showAllDisplayEntries, null);
  expect(counts(".agents")).toBe("1+");
  expect(counts(".agents/custom")).toBe("0+");
});

test("B07 删除第一条规则不把第二条的字面 BOM 误认作文件头", () => {
  const text = "/旧目录/\n\uFEFF保留.md\n# 注释\n";
  const updated = removeDisplayLine(text, 1);
  const match = displayHidden(compileDisplayIgnore(updated));
  expect(match("保留.md", "file")).toBe(false);
  expect(match("\uFEFF保留.md", "file")).toBe(true);
  expect(updated.endsWith("# 注释\n")).toBe(true);
});

test("B06 文件树只发布当前根技能投影中类型与标记匹配的行", async () => {
  const { engine } = fakeEngine({
    "vault.list": () => ({
      entries: [
        { name: "普通.md", path: ".agents/普通.md", kind: "file" },
        { name: "错位", path: ".agents/错位", kind: "dir", protected: "agents", agentsAccess: "text" },
        { name: "标记", path: ".agents/标记", kind: "file", protected: "agents", agentsAccess: "directory" },
        { name: "链接", path: ".agents/链接", kind: "symlink", protected: "agents", agentsAccess: "text" },
        { name: "通过.md", path: ".agents/通过.md", kind: "file", protected: "agents", agentsAccess: "text" },
      ],
    }),
  });
  const listing = await createFilesDeps(opts(engine)).list(".agents");
  expect(listing.entries.map((row) => row.path)).toEqual([".agents/通过.md"]);
});
