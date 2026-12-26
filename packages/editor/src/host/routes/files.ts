// hostFetch 的 files 路由（S5）：OK 文件树（FileTree / use-file-tree-listing）发出的 /api 请求 → Huhu 资源能力。
// 数据与写操作由宿主（plugins/notes）通过 FilesRouteDeps 注入；本包不依赖业务模块。
// 显示忽略规则只在 `showAll=true` 的树列举里叠加：`@` / 双链 / 搜索 / 已打开标签走别的数据源，不经过这里（design §5.2）。
import type { HostRoutes } from "../host-fetch";
import { handleUploadForm, type UploadProvider } from "./upload";

/** 宿主返回的目录条目（与 contracts 的 VaultListEntry 同形，但不引入该依赖）。 */
export interface HostFsEntry {
  name: string;
  path: string;
  kind: "file" | "dir" | "symlink";
  size?: number;
  mtimeMs?: number;
  protected?: string;
  agentsAccess?: "directory" | "text" | "metadata" | undefined;
  /** symlink 且目标越界 / 失效 */
  linkOutside?: boolean;
  linkCycle?: boolean;
}

export interface HostListResult {
  entries: HostFsEntry[];
  /** 本目录是否还有未列出的条目 */
  truncated?: boolean;
}

export interface FilesRouteDeps {
  /** 列一层（vault.list）。 */
  list(dir: string, signal?: AbortSignal): Promise<HostListResult>;
  /** 全部可作页面的 Markdown 文件（不受隐藏影响）；用于 PageList / 非 showAll 的 /api/documents。 */
  listDocumentPaths?(): Promise<HostFsEntry[]>;
  /** 当前隐藏规则；仅叠加在树视图。 */
  isDisplayHidden(path: string, kind: HostFsEntry["kind"]): boolean;
  /** “显示已隐藏项目”开关。 */
  showHidden(): boolean;
  rename(input: {
    kind: "file" | "folder" | "asset";
    fromPath: string;
    toPath: string;
  }): Promise<{ moved: Record<string, string> }>;
  duplicate(input: { kind: "file" | "folder" | "asset"; path: string }): Promise<{ path: string; paths: string[] }>;
  createPage(input: { path: string; template?: string }): Promise<{ path: string }>;
  listTemplates?(): Promise<string[]>;
  importTemplate?(sourcePath: string): Promise<{ path: string }>;
  createFolder(input: { path: string }): Promise<{ path: string }>;
  /** 上传：写入 parentDir 下。 */
  upload?: UploadProvider;
  workspace(): { root: string; separator: "/" | "\\" };
}

const MD_EXT = /\.(md|mdx)$/i;

export const docNameOf = (path: string): string => path.replace(MD_EXT, "");
const dirOf = (path: string): string => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const extOf = (name: string): string => {
  const i = name.lastIndexOf(".");
  return i > 0 ? name.slice(i) : "";
};
const iso = (ms: number | undefined): string => new Date(ms ?? 0).toISOString();

function templatesForFolder(folder: string, templates: readonly string[]) {
  const byFolder = new Map<string, string[]>();
  for (let sourceFolder = folder; ; sourceFolder = dirOf(sourceFolder)) {
    byFolder.set(sourceFolder, []);
    if (sourceFolder === "") break;
  }
  for (const path of templates) byFolder.get(dirOf(dirOf(path)))?.push(path);

  const available: { name: string; path: string; source_folder: string; scope: "local" | "inherited" }[] = [];
  const seen = new Set<string>();
  for (const [sourceFolder, paths] of byFolder) {
    for (const path of paths) {
      const basename = docNameOf(path.slice(path.lastIndexOf("/") + 1));
      if (seen.has(basename)) continue;
      seen.add(basename);
      // 树菜单用 name 选中模板，创建时把它作为 Vault 路径传回宿主。
      available.push({
        name: path,
        path,
        source_folder: sourceFolder,
        scope: sourceFolder === folder ? "local" : "inherited",
      });
    }
  }
  return available;
}

/** vault.list 条目 → OK 的 DocumentListEntry（见上游 DocumentListEntrySchema 的 refine 约束）。 */
export function toDocumentEntry(e: HostFsEntry): Record<string, unknown> {
  const isSymlink = e.kind === "symlink";
  const metadata = {
    ...(e.protected ? { protected: e.protected } : {}),
    ...(e.linkOutside ? { linkOutside: true } : {}),
    ...(e.linkCycle ? { linkCycle: true } : {}),
  };
  if (e.kind === "dir") {
    return {
      kind: "folder",
      path: e.path,
      size: e.size ?? 0,
      modified: iso(e.mtimeMs),
      hasChildren: true,
      isSymlink,
      ...metadata,
    };
  }
  // Workbench skill files stay asset rows even for Markdown: they must
  // never register as OK pages or enter the non-tree document catalog.
  if (!isSymlink && MD_EXT.test(e.name) && !e.agentsAccess) {
    return {
      kind: "document",
      docName: docNameOf(e.path),
      docExt: extOf(e.name),
      size: e.size ?? 0,
      modified: iso(e.mtimeMs),
      isSymlink,
      ...metadata,
    };
  }
  return {
    kind: "file",
    path: e.path,
    assetExt: extOf(e.name) || ".bin",
    size: e.size ?? 0,
    modified: iso(e.mtimeMs),
    isSymlink,
    ...metadata,
  };
}

function pathFromBody(body: unknown, key: string): string {
  const v = (body as Record<string, unknown> | undefined)?.[key];
  if (typeof v !== "string" || v === "") throw new Error(`缺少 ${key}`);
  return v;
}

export function filesRoutes(deps: FilesRouteDeps): HostRoutes {
  // 上游文件请求里 kind:'file' 的路径是 docName（不含扩展名）；按列举过的真实扩展名还原，没见过则按 .md
  const docExt = new Map<string, string>();
  const remember = (entries: readonly HostFsEntry[]): void => {
    for (const e of entries) if (e.kind !== "dir" && MD_EXT.test(e.name)) docExt.set(docNameOf(e.path), extOf(e.name));
  };
  const realFile = (kind: string, p: string): string => {
    if (kind !== "file") return p;
    const known = docExt.get(p);
    if (known !== undefined) return `${p}${known}`;
    return /\.[^/.]+$/.test(p.split("/").at(-1) ?? "") ? p : `${p}.md`;
  };
  const sameExt = (from: string, to: string): string =>
    MD_EXT.test(to) || /\.[^/.]+$/.test(to.split("/").at(-1) ?? "") ? to : `${to}${extOf(from)}`;
  let listing: Promise<HostFsEntry[]> | undefined;
  function listMarkdownPaths(): Promise<HostFsEntry[]> {
    // OK refreshes the page and document catalogs together.
    return (listing ??= (async () =>
      ((await deps.listDocumentPaths?.()) ?? []).filter((entry) => MD_EXT.test(entry.name)))().finally(() => {
      listing = undefined;
    }));
  }
  return {
    ...(deps.listDocumentPaths && {
      "GET /api/pages": async () => ({
        pages: (await listMarkdownPaths())
          .filter((entry) => entry.kind === "file")
          .map((entry) => ({
            docName: docNameOf(entry.path),
            title: docNameOf(entry.name),
            docExt: extOf(entry.name),
            size: entry.size ?? 0,
            modified: iso(entry.mtimeMs),
          })),
      }),
    }),
    "GET /api/documents": async ({ url, signal }) => {
      const showAll = url.searchParams.get("showAll") === "true";
      if (!showAll) {
        const all = await listMarkdownPaths();
        remember(all);
        return { documents: all.map(toDocumentEntry) };
      }
      const dir = url.searchParams.get("dir") ?? "";
      const { entries, truncated } = await deps.list(dir, signal);
      signal?.throwIfAborted();
      remember(entries);
      const showHidden = deps.showHidden();
      return {
        documents: entries.filter((e) => showHidden || !deps.isDisplayHidden(e.path, e.kind)).map(toDocumentEntry),
        truncated: truncated === true,
      };
    },
    "GET /api/workspace": () => {
      const w = deps.workspace();
      return { contentDir: w.root, pathSeparator: w.separator, symlinkResolved: false };
    },
    "POST /api/rename-path": async ({ body }) => {
      const kind = ((body as { kind?: "file" | "folder" | "asset" }).kind ?? "file") as "file" | "folder" | "asset";
      const fromPath = realFile(kind, pathFromBody(body, "fromPath"));
      const toPath = kind === "file" ? sameExt(fromPath, pathFromBody(body, "toPath")) : pathFromBody(body, "toPath");
      const { moved } = await deps.rename({ kind, fromPath, toPath });
      const renamed: { fromDocName: string; toDocName: string }[] = [];
      const renamedAssets: { fromPath: string; toPath: string }[] = [];
      for (const [from, to] of Object.entries(moved)) {
        if (MD_EXT.test(from)) renamed.push({ fromDocName: docNameOf(from), toDocName: docNameOf(to) });
        else renamedAssets.push({ fromPath: from, toPath: to });
      }
      return { renamed, renamedAssets };
    },
    "POST /api/duplicate-path": async ({ body }) => {
      const kind = (body as { kind?: "file" | "folder" | "asset" }).kind ?? "file";
      const r = await deps.duplicate({ kind, path: realFile(kind, pathFromBody(body, "path")) });
      return {
        kind: kind === "asset" ? "file" : kind,
        path: r.path,
        duplicatedDocNames: r.paths.filter((p) => MD_EXT.test(p)).map(docNameOf),
      };
    },
    ...(deps.listTemplates
      ? {
          "GET /api/folder-config": async ({ url }: Parameters<HostRoutes[string]>[0]) => {
            const folder = (url.searchParams.get("path") ?? "")
              .split("/")
              .filter((segment) => segment !== "" && segment !== ".")
              .join("/");
            const templates = (await deps.listTemplates?.()) ?? [];
            return {
              folder: {
                path: folder,
                type: "directory",
                templates_available: templatesForFolder(folder, templates),
              },
            };
          },
        }
      : {}),
    ...(deps.importTemplate
      ? {
          "POST /api/template/import": async ({ body }: Parameters<HostRoutes[string]>[0]) => {
            const input = body as { deleteSource?: boolean; targetFolder?: string };
            const sourcePath = realFile("file", pathFromBody(body, "sourcePath"));
            if (input.deleteSource || input.targetFolder !== dirOf(sourcePath) || !MD_EXT.test(sourcePath)) {
              throw new Error("只能从笔记所在文件夹导入 Markdown 模板，并保留原文件");
            }
            const imported = await deps.importTemplate?.(sourcePath);
            return { path: imported?.path, created: true, warnings: [] };
          },
        }
      : {}),
    "POST /api/create-page": async ({ body }) => {
      const path = pathFromBody(body, "path");
      const template = (body as { template?: string }).template;
      const r = await deps.createPage({ path, ...(template ? { template } : {}) });
      return { docName: docNameOf(r.path) };
    },
    "POST /api/upload": ({ body }) => handleUpload(deps, body as FormData),
    "POST /api/create-folder": async ({ body }) => {
      const r = await deps.createFolder({ path: pathFromBody(body, "path") });
      return { path: r.path };
    },
  };
}

/** 树里的“上传”走 FormData，hostFetch 的 JSON 路由收不到文件：单独导出，由宿主在需要时包装 fetch。 */
export function handleUpload(
  deps: FilesRouteDeps,
  form: FormData,
): Promise<{ src: string; path: string; deduped?: boolean }> {
  return handleUploadForm(deps.upload, form);
}
