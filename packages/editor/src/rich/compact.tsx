// 紧凑变体（S2c）：任务描述 / 评论 / 收件箱等“小块 Markdown”的输入与阅读，用同一个 OK 编辑器（RichMarkdownEditor variant=compact）。
// 每个实例 = 一个 LocalDocProvider + 一个 TiptapEditor（成本见 evidence/s2/compact-cost.md）；阅读实例不写盘、不触发任何保存。
import { useLayoutEffect, useMemo, useRef } from "react";
import { OkRoot } from "./OkRoot";
import { RichMarkdownEditor, type RichEditorPort } from "./RichMarkdownEditor";
import type { ReferenceCandidate } from "./at-reference";
import { coreRoutes } from "../host/routes/core";
import type { HostRoutes } from "../host/host-fetch";
import type { DocumentHostCallbacks } from "../host/document-context";

export interface CompactPage {
  /** Vault 相对路径（含扩展名） */
  path: string;
  title?: string;
}

interface CompactBase {
  /** 实例内唯一名（同一页面上不得重复）；也是 editor-cache 的键 */
  id: string;
  /** `[[…]]` 候选与链接解析用的文件清单 */
  pages?: readonly CompactPage[];
  /** 点击 wiki-link / 内部链接：交给宿主（参数是 Vault 相对路径，文件夹以 / 结尾） */
  onOpenPath?(path: string): void;
  className?: string;
}

const MD = /\.(md|mdx)$/i;
const docNameOf = (path: string): string => path.replace(MD, "");

const emptyPages: readonly CompactPage[] = [];

// This is the renderer's existing, already projected list, not a new read or
// an authorization cache. Preserve exact paths and never guess an extension.
function compactCatalog(pages: readonly CompactPage[]) {
  const paths = new Set(pages.map(({ path }) => path));
  const names = new Map<string, string | null>();
  const documents = pages.filter((p) => MD.test(p.path));
  for (const { path } of documents) {
    const name = docNameOf(path);
    const previous = names.get(name);
    names.set(name, previous === undefined || previous === path ? path : null);
  }

  function documentPath(raw: string) {
    const target = raw.startsWith("/") ? raw.slice(1) : raw;
    if (!target) return undefined;
    if (!target.endsWith("/") && paths.has(target)) return target;
    // A precise but missing extension is not permission to open another file.
    if (MD.test(target)) return undefined;
    if (names.has(target)) return names.get(target) ?? undefined;
    const folder = target.replace(/\/$/, "");
    const index = folder + "/index";
    if (names.has(index)) return names.get(index) ?? undefined;
    const leaf = folder.split("/").at(-1);
    const legacy = folder + "/" + leaf;
    if (leaf && names.has(legacy)) return names.get(legacy) ?? undefined;
    return paths.has(folder + "/") ? folder + "/" : undefined;
  }

  return {
    paths,
    documentPath,
    routes: coreRoutes({
      listPages: () =>
        documents.map((p) => ({
          docName: docNameOf(p.path),
          title: p.title ?? docNameOf(p.path).split("/").at(-1) ?? p.path,
          size: 0,
          modified: new Date(0).toISOString(),
          docExt: (/\.(\w+)$/.exec(p.path)?.[1] ?? "md").toLowerCase(),
        })),
      listDocuments: () =>
        pages.map((p) =>
          p.path.endsWith("/")
            ? { kind: "folder" as const, path: p.path.slice(0, -1) }
            : {
                kind: MD.test(p.path) ? ("document" as const) : ("file" as const),
                path: p.path,
                docName: docNameOf(p.path),
              },
        ),
    }),
  };
}

function useCompactHost(pages: readonly CompactPage[] | undefined, onOpenPath: ((p: string) => void) | undefined) {
  // OkRoot replaces only its scoped request when the projected snapshot changes.
  // PageListProvider then refreshes the chip lookup without replacing the editor.
  const catalog = useMemo(() => compactCatalog(pages ?? emptyPages), [pages]);
  const catalogRef = useRef(catalog);
  const openRef = useRef(onOpenPath);
  useLayoutEffect(() => {
    catalogRef.current = catalog;
    openRef.current = onOpenPath;
    return () => {
      openRef.current = undefined;
    };
  }, [catalog, onOpenPath]);
  const documentHost = useMemo<DocumentHostCallbacks>(
    () => ({
      openDocument: (docName) => {
        const path = catalogRef.current.documentPath(docName);
        if (path !== undefined) openRef.current?.(path);
      },
      openTarget: (target) => {
        if (target.kind === "doc" || target.kind === "folder-index") {
          const path = catalogRef.current.documentPath(target.docName);
          if (path !== undefined) openRef.current?.(path);
        } else if (target.kind === "folder") {
          const path = target.folderPath.replace(/\/$/, "") + "/";
          if (catalogRef.current.paths.has(path)) openRef.current?.(path);
        } else if (target.kind === "asset" && catalogRef.current.paths.has(target.assetPath)) {
          openRef.current?.(target.assetPath);
        }
      },
    }),
    [],
  );
  const routes: HostRoutes = catalog.routes;
  return { routes, documentHost };
}

export function CompactMarkdownView(props: CompactBase & { value: string }) {
  const { routes, documentHost } = useCompactHost(props.pages, props.onOpenPath);
  return (
    <OkRoot routes={routes} documentHost={documentHost} {...(props.className ? { className: props.className } : {})}>
      <RichMarkdownEditor
        docName={`compact-view/${props.id}`}
        value={props.value}
        onChange={() => {}}
        mode="read"
        readOnly
        variant="compact"
      />
    </OkRoot>
  );
}

export function CompactMarkdownInput(
  props: CompactBase & {
    value: string;
    onChange(text: string): void;
    onPort?(port: RichEditorPort | null): void;
    placeholder?: string;
    ariaLabel?: string;
    referenceSearch?: (query: string) => readonly ReferenceCandidate[];
  },
) {
  const { routes, documentHost } = useCompactHost(props.pages, props.onOpenPath);
  return (
    <OkRoot routes={routes} documentHost={documentHost} {...(props.className ? { className: props.className } : {})}>
      <RichMarkdownEditor
        docName={`compact-input/${props.id}`}
        value={props.value}
        onChange={props.onChange}
        {...(props.onPort ? { onPort: props.onPort } : {})}
        variant="compact"
        {...(props.placeholder ? { placeholder: props.placeholder } : {})}
        {...(props.ariaLabel ? { ariaLabel: props.ariaLabel } : {})}
        {...(props.referenceSearch ? { referenceSearch: props.referenceSearch } : {})}
        {...(props.pages ? { referencePages: props.pages } : {})}
      />
    </OkRoot>
  );
}
