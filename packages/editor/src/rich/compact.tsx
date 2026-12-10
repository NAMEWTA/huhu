// 紧凑变体（S2c）：任务描述 / 评论 / 收件箱等“小块 Markdown”的输入与阅读，用同一个 OK 编辑器（RichMarkdownEditor variant=compact）。
// 每个实例 = 一个 LocalDocProvider + 一个 TiptapEditor（成本见 evidence/s2/compact-cost.md）；阅读实例不写盘、不触发任何保存。
import { useMemo, useRef } from "react";
import { OkRoot } from "./OkRoot";
import { RichMarkdownEditor, type RichEditorPort } from "./RichMarkdownEditor";
import type { ReferenceCandidate } from "./at-reference";
import { coreRoutes, type HostDocumentEntry, type HostPageSummary } from "../host/routes/core";
import { buildPageListSnapshot } from "@/components/PageListContext";
import type { HostRoutes } from "../host/host-fetch";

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
const referenceSnapshots = new WeakMap<readonly CompactPage[], ReturnType<typeof buildCompactReferences>>();
const epoch = new Date(0).toISOString();

function buildCompactReferences(pages: readonly CompactPage[]) {
  const summaries: HostPageSummary[] = [];
  const documents: HostDocumentEntry[] = [];
  const files: string[] = [];
  const paths = new Set<string>();
  for (const { path, title } of pages) {
    paths.add(path);
    const docName = docNameOf(path);
    if (MD.test(path)) {
      summaries.push({ docName, title: title ?? docName.split("/").at(-1) ?? path, size: 0, modified: epoch, docExt: (/\.(\w+)$/.exec(path)?.[1] ?? "md").toLowerCase() });
      documents.push({ kind: "document", path, docName });
    } else {
      documents.push({ kind: "file", path, docName });
      if (path) files.push(path);
    }
  }
  return { summaries, documents, paths, snapshot: buildPageListSnapshot(summaries, { assetPaths: [], folderPaths: [], filePaths: files }) };
}

function compactReferences(pages: readonly CompactPage[]) {
  let index = referenceSnapshots.get(pages);
  if (!index) {
    index = buildCompactReferences(pages);
    referenceSnapshots.set(pages, index);
  }
  return index;
}

function useCompactHost(pages: readonly CompactPage[] | undefined, onOpenPath: ((p: string) => void) | undefined) {
  const references = compactReferences(pages ?? emptyPages);
  const referencesRef = useRef(references);
  referencesRef.current = references;
  const openRef = useRef(onOpenPath);
  openRef.current = onOpenPath;
  const routes = useMemo<HostRoutes>(
    () =>
      coreRoutes({
        listPages: () => referencesRef.current.summaries,
        listDocuments: () => referencesRef.current.documents,
      }),
    [],
  );
  const documentHost = useMemo(
    () => ({
      openDocument: (docName: string) => {
        const have = referencesRef.current.paths;
        const direct = MD.test(docName) ? docName : `${docName}.md`;
        const folderNote = `${docName.replace(/\/$/, "")}/index.md`;
        openRef.current?.(have.has(direct) ? direct : have.has(folderNote) ? folderNote : direct);
      },
      openTarget: (t: { kind: string; docName?: string; folderPath?: string; assetPath?: string }) => {
        if ((t.kind === "doc" || t.kind === "folder-index") && t.docName) openRef.current?.(`${t.docName}.md`);
        else if (t.kind === "folder" && t.folderPath) openRef.current?.(`${t.folderPath}/`);
        else if (t.kind === "asset" && t.assetPath) openRef.current?.(t.assetPath);
      },
    }),
    [],
  );
  return { routes, documentHost, pageListSnapshot: references.snapshot };
}

export function CompactMarkdownView(props: CompactBase & { value: string }) {
  const { routes, documentHost, pageListSnapshot } = useCompactHost(props.pages, props.onOpenPath);
  return (
    <OkRoot routes={routes} pageListSnapshot={pageListSnapshot} documentHost={documentHost} {...(props.className ? { className: props.className } : {})}>
      <RichMarkdownEditor docName={`compact-view/${props.id}`} value={props.value} onChange={() => {}} mode="read" readOnly variant="compact" />
    </OkRoot>
  );
}

export function CompactMarkdownInput(
  props: CompactBase & { value: string; onChange(text: string): void; onPort?(port: RichEditorPort | null): void; placeholder?: string; ariaLabel?: string; referenceSearch?: (query: string) => readonly ReferenceCandidate[] },
) {
  const { routes, documentHost, pageListSnapshot } = useCompactHost(props.pages, props.onOpenPath);
  return (
    <OkRoot routes={routes} pageListSnapshot={pageListSnapshot} documentHost={documentHost} {...(props.className ? { className: props.className } : {})}>
      <RichMarkdownEditor
        docName={`compact-input/${props.id}`}
        value={props.value}
        onChange={props.onChange}
        {...(props.onPort ? { onPort: props.onPort } : {})}
        variant="compact"
        {...(props.placeholder ? { placeholder: props.placeholder } : {})}
        {...(props.ariaLabel ? { ariaLabel: props.ariaLabel } : {})}
        {...(props.referenceSearch ? { referenceSearch: props.referenceSearch } : {})}
      />
    </OkRoot>
  );
}
