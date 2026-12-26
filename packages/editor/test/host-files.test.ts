import { describe, expect, test } from "vitest";
import { DocumentListSuccessSchema } from "../src/vendor/open-knowledge/core/src/schemas/api/document-read.ts";
import {
  CreateFolderSuccessSchema,
  CreatePageSuccessSchema,
  DuplicatePathSuccessSchema,
  PagesSuccessSchema,
  RenamePathSuccessSchema,
} from "../src/vendor/open-knowledge/core/src/schemas/api/pages.ts";
import { WorkspaceSuccessSchema } from "../src/vendor/open-knowledge/core/src/schemas/api/history.ts";
import { createHostFetch, hostFetch, registerHostRoutes } from "../src/host/host-fetch";
import { filesRoutes, toDocumentEntry, type FilesRouteDeps, type HostFsEntry } from "../src/host/routes/files";

import { documentsToTreePaths } from "../src/vendor/open-knowledge/app/src/components/file-tree-adapter";
import { spliceLazyFolderChildren } from "../src/vendor/open-knowledge/app/src/components/file-tree-merge";
import { filterVisibleEntries, toFileEntries } from "../src/vendor/open-knowledge/app/src/components/file-tree-utils";
import { parseApiError } from "../src/vendor/open-knowledge/app/src/lib/parse-api-error";
import { resolveWikiLinkTarget } from "../src/vendor/open-knowledge/core/src/utils/wiki-link-resolve";

const e = (path: string, kind: HostFsEntry["kind"], extra: Partial<HostFsEntry> = {}): HostFsEntry => ({
  name: path.split("/").at(-1)!,
  path,
  kind,
  size: 3,
  mtimeMs: 1_700_000_000_000,
  ...extra,
});
const tree: Record<string, HostFsEntry[]> = {
  "": [
    e("Notes", "dir"),
    e("Empty", "dir"),
    e("readme.md", "file"),
    e("data.json", "file"),
    e("paper.PDF", "file"),
    e(".huhu", "dir", { protected: "internal" }),
  ],
  Notes: [e("Notes/a.md", "file"), e("Notes/img.png", "file")],
};
let hidden: string[] = [];
let showHidden = false;
const received: unknown[] = [];
const deps: FilesRouteDeps = {
  list: async (dir) => ({ entries: tree[dir] ?? [] }),
  isDisplayHidden: (path) => hidden.some((rule) => path === rule || path.startsWith(rule + "/")),
  showHidden: () => showHidden,
  rename: async (i) => (received.push(["rename", i]), { moved: { [i.fromPath]: i.toPath } }),
  duplicate: async (i) => (received.push(["duplicate", i]), { path: `${i.path} 副本`, paths: [`${i.path} 副本.md`] }),
  createPage: async (i) => ({ path: i.path }),
  createFolder: async (i) => ({ path: i.path }),
  workspace: () => ({ root: "/vault", separator: "/" }),
};
registerHostRoutes(filesRoutes(deps));
const get = async (url: string) => (await hostFetch(url)).json();
const post = async (url: string, body: unknown) =>
  (await hostFetch(url, { method: "POST", body: JSON.stringify(body) })).json();

test("目录模板依次取本地、祖先和根，同名最近优先，排除其他分支", async () => {
  const stop = registerHostRoutes(
    filesRoutes({
      ...deps,
      listTemplates: async () => [
        "模板/同名.md",
        "模板/根模板.md",
        "甲/模板/同名.md",
        "甲/模板/甲模板.md",
        "甲/子/模板/本地.md",
        "甲/其他/模板/其他.md",
        "甲乙/模板/前缀相同.md",
      ],
    }),
  );
  const entry = (file: string, source_folder: string, scope: string) => ({
    name: file,
    path: file,
    source_folder,
    scope,
  });
  const templatesIn = async (folder: string) =>
    (await get(`/api/folder-config?${new URLSearchParams({ path: folder })}`)).folder.templates_available;
  try {
    expect(await templatesIn("甲/子")).toEqual([
      entry("甲/子/模板/本地.md", "甲/子", "local"),
      entry("甲/模板/同名.md", "甲", "inherited"),
      entry("甲/模板/甲模板.md", "甲", "inherited"),
      entry("模板/根模板.md", "", "inherited"),
    ]);
    expect(await templatesIn("乙")).toEqual([
      entry("模板/同名.md", "", "inherited"),
      entry("模板/根模板.md", "", "inherited"),
    ]);
    expect(await templatesIn("")).toEqual([entry("模板/同名.md", "", "local"), entry("模板/根模板.md", "", "local")]);
  } finally {
    stop();
  }
});

describe("S5 files 路由（A01 / A05 / A10：全部真实文件、空目录、受保护元信息）", () => {
  test("列举整层：文件夹 / md / 非 md 都出现，响应通过上游 schema", async () => {
    const body = await get("/api/documents?showAll=true&dir=&depth=1");
    const parsed = DocumentListSuccessSchema.parse(body);
    expect(parsed.documents.map((d) => d.kind)).toEqual(["folder", "folder", "document", "file", "file", "folder"]);
    const paths = parsed.documents.map((d) => d.path ?? d.docName);
    expect(paths).toContain("Empty");
    expect(paths).toContain(".huhu");
    expect(paths).toContain("paper.PDF");
  });
  test("A10：保护类型贯穿 Markdown 与资产，循环链接保留为不可展开条目", async () => {
    const stop = registerHostRoutes(
      filesRoutes({
        ...deps,
        list: async () => ({
          entries: [
            e(".git/local.md", "file", { protected: "git" }),
            e(".git/config", "file", { protected: "git" }),
            e(".git/loop", "symlink", { linkCycle: true }),
          ],
        }),
      }),
    );
    try {
      const { documents } = DocumentListSuccessSchema.parse(await get("/api/documents?showAll=true&dir=.git"));
      expect(documents).toMatchObject([
        { kind: "document", protected: "git" },
        { kind: "file", protected: "git" },
        { kind: "file", linkCycle: true },
      ]);
    } finally {
      stop();
    }
  });
  test("Markdown 条目 docName 去掉扩展名，非 Markdown 条目保留路径", async () => {
    const body = DocumentListSuccessSchema.parse(await get("/api/documents?showAll=true&dir=Notes&depth=1"));
    expect(body.documents[0]).toMatchObject({ kind: "document", docName: "Notes/a" });
    expect(body.documents[1]).toMatchObject({ kind: "file", path: "Notes/img.png", assetExt: ".png" });
  });
});

describe("A02 / A03：隐藏只作用于树视图", () => {
  test("隐藏目录后树里不可见（含子树），规则默认空", async () => {
    expect(hidden).toEqual([]);
    hidden = ["Notes"];
    const root = DocumentListSuccessSchema.parse(await get("/api/documents?showAll=true&dir="));
    expect(root.documents.map((d) => d.path)).not.toContain("Notes");
    const sub = DocumentListSuccessSchema.parse(await get("/api/documents?showAll=true&dir=Notes"));
    expect(sub.documents).toEqual([]);
  });
  test("“显示已隐藏项目”恢复可见；非 showAll 的页面清单不受隐藏影响", async () => {
    showHidden = true;
    expect(
      DocumentListSuccessSchema.parse(await get("/api/documents?showAll=true&dir=")).documents.map((d) => d.path),
    ).toContain("Notes");
    showHidden = false;
    const none = DocumentListSuccessSchema.parse(await get("/api/documents"));
    expect(none.documents).toEqual([]);
    deps.listDocumentPaths = async () => [e("Notes/a.md", "file"), e("x.png", "file")];
    expect(DocumentListSuccessSchema.parse(await get("/api/documents")).documents.map((d) => d.docName)).toEqual([
      "Notes/a",
    ]);
    hidden = [];
  });
  test("A02：Explorer 刷新页面清单后，指向已隐藏目录的双链仍解析为笔记", async () => {
    const target = "隐藏目录/隐蔽目标.md";
    let catalogReads = 0;
    const request = createHostFetch(
      filesRoutes({
        ...deps,
        list: async () => ({ entries: [e("隐藏目录", "dir")] }),
        listDocumentPaths: async () => {
          catalogReads++;
          return [e(target, "file"), e("封面.png", "file")];
        },
        isDisplayHidden: (path) => path === "隐藏目录" || path.startsWith("隐藏目录/"),
        showHidden: () => false,
      }),
    );
    const tree = DocumentListSuccessSchema.parse(await (await request("/api/documents?showAll=true")).json());
    expect(tree.documents).toEqual([]);
    const [pageResponse, documentResponse] = await Promise.all([request("/api/pages"), request("/api/documents")]);
    const { pages } = PagesSuccessSchema.parse(await pageResponse.json());
    expect(
      DocumentListSuccessSchema.parse(await documentResponse.json()).documents.map(({ docName }) => docName),
    ).toEqual(["隐藏目录/隐蔽目标"]);
    expect(catalogReads).toBe(1);
    expect(pages.map(({ docName }) => docName)).toEqual(["隐藏目录/隐蔽目标"]);
    expect(resolveWikiLinkTarget(target, null, new Set(pages.map(({ docName }) => docName)))).toMatchObject({
      kind: "doc",
    });
  });
  test("树路由将真实条目种类交给宿主唯一显示谓词，暂显只绕显示层", async () => {
    const calls: Array<[string, HostFsEntry["kind"]]> = [];
    let temporary = false;
    const request = createHostFetch(
      filesRoutes({
        ...deps,
        list: async () => ({ entries: [e("build", "dir"), e("source/build", "file"), e("source/build.md", "file")] }),
        isDisplayHidden: (path, kind) => {
          calls.push([path, kind]);
          return path === "build" && kind === "dir";
        },
        showHidden: () => temporary,
      }),
    );
    const first = DocumentListSuccessSchema.parse(await (await request("/api/documents?showAll=true")).json());
    expect(first.documents.map((x) => x.path)).not.toContain("build");
    expect(calls).toEqual([
      ["build", "dir"],
      ["source/build", "file"],
      ["source/build.md", "file"],
    ]);
    temporary = true;
    const shown = DocumentListSuccessSchema.parse(await (await request("/api/documents?showAll=true")).json());
    expect(shown.documents.map((x) => x.path)).toContain("build");
    expect(calls).toHaveLength(3);
  });
});

describe("A07：写操作走同一业务能力", () => {
  test("重命名（md / 非 md）按上游响应形状返回", async () => {
    const r = RenamePathSuccessSchema.parse(
      await post("/api/rename-path", { kind: "file", fromPath: "a.md", toPath: "b.md" }),
    );
    expect(r.renamed).toEqual([{ fromDocName: "a", toDocName: "b" }]);
    const f = RenamePathSuccessSchema.parse(
      await post("/api/rename-path", { kind: "asset", fromPath: "x.png", toPath: "y.png" }),
    );
    expect(f.renamedAssets).toEqual([{ fromPath: "x.png", toPath: "y.png" }]);
  });
  test("复制、创建页面与文件夹和读取工作区", async () => {
    expect(
      DuplicatePathSuccessSchema.parse(await post("/api/duplicate-path", { kind: "file", path: "a" }))
        .duplicatedDocNames,
    ).toEqual(["a.md 副本"]);
    expect(CreatePageSuccessSchema.parse(await post("/api/create-page", { path: "n/new.md" })).docName).toBe("n/new");
    expect(CreateFolderSuccessSchema.parse(await post("/api/create-folder", { path: "n/dir" })).path).toBe("n/dir");
    expect(WorkspaceSuccessSchema.parse(await get("/api/workspace")).pathSeparator).toBe("/");
  });
  test("上游文件请求里的 docName（无扩展名）按列举过的真实扩展名还原，rename 目标沿用源扩展名", async () => {
    received.length = 0;
    await get("/api/documents?showAll=true&dir=Notes"); // 记住 Notes/a → .md
    await post("/api/rename-path", { kind: "file", fromPath: "Notes/a", toPath: "Other/a" });
    await post("/api/rename-path", { kind: "file", fromPath: "x.txt", toPath: "y.txt" }); // 已带扩展名（上游把 .txt 当文档）
    expect(received).toEqual([
      ["rename", { kind: "file", fromPath: "Notes/a.md", toPath: "Other/a.md" }],
      ["rename", { kind: "file", fromPath: "x.txt", toPath: "y.txt" }],
    ]);
  });
  test("缺少必填字段 → 500 HOST_ERROR，不静默成功", async () => {
    const res = await hostFetch("/api/rename-path", { method: "POST", body: JSON.stringify({ kind: "file" }) });
    expect(res.status).toBe(500);
  });
});

test.each([
  { method: "GET", path: "/api/documents?showAll=true", shape: { documents: [] } },
  { method: "GET", path: "/api/workspace", shape: { contentDir: "/vault" } },
  { method: "GET", path: "/api/folder-config?path=docs", shape: { folder: { path: "docs" } } },
  {
    method: "POST",
    path: "/api/rename-path",
    payload: { fromPath: "a.md", toPath: "b.md" },
    shape: { renamed: [{ fromDocName: "a", toDocName: "b" }] },
  },
  { method: "POST", path: "/api/duplicate-path", payload: { path: "a.md" }, shape: { duplicatedDocNames: ["a copy"] } },
  { method: "POST", path: "/api/create-page", payload: { path: "new.md" }, shape: { docName: "new" } },
  { method: "POST", path: "/api/create-folder", payload: { path: "docs" }, shape: { path: "docs" } },
  {
    method: "POST",
    path: "/api/template/import",
    payload: { sourcePath: "docs/a.md", targetFolder: "docs" },
    shape: { created: true, path: "docs/模板/a.md" },
  },
])(
  "H04 $method $path returns the client payload or exposes a host failure to the error formatter",
  async ({ method, path, payload, shape }) => {
    let failed = false;
    const result = <T>(value: T): T => {
      if (failed) throw new Error("无法读取或修改 Vault");
      return value;
    };
    const off = registerHostRoutes(
      filesRoutes({
        ...deps,
        list: async () => result({ entries: [] }),
        workspace: () => result({ root: "/vault", separator: "/" }),
        rename: async () => result({ moved: { "a.md": "b.md" } }),
        duplicate: async () => result({ path: "a copy.md", paths: ["a copy.md"] }),
        createPage: async ({ path }) => result({ path }),
        createFolder: async ({ path }) => result({ path }),
        listTemplates: async () => result([]),
        importTemplate: async () => result({ path: "docs/模板/a.md" }),
      }),
    );
    try {
      const init = payload === undefined ? { method } : { method, body: JSON.stringify(payload) };
      const success = await hostFetch(path, init);
      expect(success.status).toBe(200);
      expect(await success.json()).toMatchObject(shape);
      failed = true;
      const failure = await hostFetch(path, init);
      expect(failure.status).toBe(500);
      const body = await failure.json();
      expect(body).toMatchObject({ code: "HOST_ERROR", status: 500 });
      expect(parseApiError(body)).toBe("无法读取或修改 Vault");
    } finally {
      off();
    }
  },
);

test("受控技能 Markdown 只在树列举为受保护文件，不登记为页面或通用文档", async () => {
  const stop = registerHostRoutes(
    filesRoutes({
      ...deps,
      list: async () =>
        ({
          entries: [
            {
              name: "SKILL.md",
              path: ".agents/custom/SKILL.md",
              kind: "file",
              protected: "agents",
              agentsAccess: "text",
            },
          ],
        }) as Awaited<ReturnType<FilesRouteDeps["list"]>>,
      listDocumentPaths: async () => [{ name: "ordinary.md", path: "ordinary.md", kind: "file" }],
    }),
  );
  try {
    const listing = await get("/api/documents?showAll=true&dir=.agents%2Fcustom");
    expect(listing.documents).toEqual([
      expect.objectContaining({
        kind: "file",
        path: ".agents/custom/SKILL.md",
        assetExt: ".md",
        protected: "agents",
      }),
    ]);
    expect((await get("/api/pages")).pages).toMatchObject([{ docName: "ordinary" }]);
    expect((await get("/api/documents")).documents).toMatchObject([{ kind: "document", docName: "ordinary" }]);
  } finally {
    stop();
  }
});

describe("B06 技能包目录展开", () => {
  const visibility = { showHiddenFiles: true, showOkFolders: true };
  const folder = { protected: "agents", agentsAccess: "directory" } as const;
  const text = { protected: "agents", agentsAccess: "text" } as const;

  test.each(["huhu-guide", "自建"])("展开 %s 保留受控文件与子目录，刷新清退消失的行", async (name) => {
    const bundle = `.agents/skills/${name}`;
    const skill = `${bundle}/SKILL.md`;
    const references = `${bundle}/references`;
    const children = [e(references, "dir", folder), e(skill, "file", text)];
    const request = createHostFetch(
      filesRoutes({
        ...deps,
        list: async (dir) => ({
          entries: dir === ".agents/skills" ? [e(bundle, "dir", folder)] : dir === bundle ? children : [],
        }),
        listDocumentPaths: async () => [],
      }),
    );
    const list = async (dir: string) => {
      const response = await request(`/api/documents?showAll=true&depth=1&dir=${encodeURIComponent(dir)}`);
      const { documents } = DocumentListSuccessSchema.parse(await response.json());
      return filterVisibleEntries(toFileEntries(documents), visibility);
    };
    const parent = await list(".agents/skills");
    const expanded = spliceLazyFolderChildren(parent, `${bundle}/`, await list(bundle), new Map());
    expect(documentsToTreePaths(expanded)).toEqual([`${bundle}/`, `${references}/`, skill]);
    expect(expanded).toMatchObject([
      { kind: "folder", protected: "agents" },
      { kind: "folder", protected: "agents" },
      { kind: "asset", protected: "agents", path: skill },
    ]);
    expect(PagesSuccessSchema.parse(await (await request("/api/pages")).json()).pages).toEqual([]);
    expect(DocumentListSuccessSchema.parse(await (await request("/api/documents")).json()).documents).toEqual([]);

    children.length = 0;
    const refreshed = spliceLazyFolderChildren(expanded, `${bundle}/`, await list(bundle), new Map());
    expect(documentsToTreePaths(refreshed)).toEqual([`${bundle}/`]);
  });

  test("只放行受控根目录的普通树行，保留隐藏、Markdown 和 .ok 独立开关", () => {
    const path = ".agents/skills/demo/SKILL.md";
    const entries = (rows: HostFsEntry[]) =>
      toFileEntries(DocumentListSuccessSchema.parse({ documents: rows.map(toDocumentEntry) }).documents);
    const skill = entries([e(path, "file", text)]);
    expect(filterVisibleEntries(skill)).toEqual([]);
    expect(filterVisibleEntries(skill, { ...visibility, showOnlyMarkdownFiles: true })).toEqual([]);
    const rejected = entries([
      e(path, "file", { agentsAccess: "text" }),
      e(path, "file", { ...text, protected: "internal" }),
      e(path, "file", { protected: "agents" }),
      e(".agents-other/skills/demo/SKILL.md", "file", text),
      e(".claude/skills/demo/SKILL.md", "file", text),
      e(".agents/skills/demo/.ok/private.md", "file", text),
      e(".agents/skills/demo/.git", "dir", folder),
      e(path, "symlink", text),
      e(path, "file", { ...text, linkOutside: true }),
      e(".agents/skills/demo/references", "dir", { ...folder, linkCycle: true }),
    ]);
    expect(filterVisibleEntries(rejected, visibility)).toEqual([]);
    const ok = entries([e(".ok/templates", "dir")]);
    expect(filterVisibleEntries(ok, { showHiddenFiles: true })).toEqual([]);
    expect(filterVisibleEntries(ok, visibility)).toEqual(ok);
  });
});
