import { Button, FileIcon } from "@huhu/ui";
import { DirectoryFileTree, fileTreeAncestors, type LoadFileTreePage } from "@huhu/ui/file-tree";
import type { VaultListOutput } from "@huhu/contracts";
import { host, useCapability, useEngine } from "@huhu/workbench";
import { useCallback, useLayoutEffect, useState } from "react";
import type { Space } from "../shared/space.js";

type FileView = {
  relativeToVault?: string | null;
} & ({ kind: "text"; text: string } | { kind: "unsupported"; reason: "size" | "encoding" });
type FolderView = { entries: { name: string; path: string; directory: boolean }[]; truncated: boolean };

export interface WorkspaceFileBrowsing {
  expanded: ReadonlySet<string>;
  selected: string | null;
  preview: boolean;
  linkRequest?: string | undefined;
}

export function WorkspaceFilesPanel({
  space,
  remote,
  checkoutRoot,
  initialPath,
  suspended = false,
  browsing,
  paneKey,
  onEntryCount,
}: {
  space: Space;
  remote: boolean;
  checkoutRoot?: string | undefined;
  initialPath?: { path: string; line?: number; request: string };
  suspended?: boolean;
  browsing: Map<string, WorkspaceFileBrowsing>;
  paneKey?: string | undefined;
  onEntryCount?(count: number | undefined): void;
}) {
  const engine = useEngine();
  const root = checkoutRoot ?? space.root;
  const source = paneKey ?? JSON.stringify([engine.vaultId, space.machineId, space.id, root]);
  const [view, setView] = useState<WorkspaceFileBrowsing>(() => {
    const saved = browsing.get(source);
    if (saved && (!initialPath || saved.linkRequest === initialPath.request)) return saved;
    return {
      selected: initialPath?.path ?? null,
      preview: !!initialPath,
      expanded: new Set([...(saved?.expanded ?? []), ...fileTreeAncestors(initialPath?.path ?? "")]),
      linkRequest: initialPath?.request,
    };
  });
  useLayoutEffect(() => {
    browsing.set(source, view);
  }, [browsing, source, view]);
  const [message, setMessage] = useState<{ path: string; text: string }>();
  const { id: spaceId, revision: spaceRevision } = space;
  const selected = view.preview ? view.selected : null;
  const preview = useCapability<FileView>(
    remote ? "homecli.workspaces.file" : "homecli.workspaces.local.files.open",
    { spaceId, spaceRevision, ...(checkoutRoot && { checkoutRoot }), path: selected },
    { enabled: !!selected && !suspended },
  );
  const native = host()?.openVaultFile;
  const loadPage = useCallback<LoadFileTreePage>(
    async (directory, cursor, signal) => {
      const scope = { spaceId, spaceRevision, ...(checkoutRoot && { checkoutRoot }) };
      if (remote) {
        const result = await engine.call<FolderView>("homecli.workspaces.files", { ...scope, directory }, { signal });
        if (!directory && !signal.aborted) onEntryCount?.(result.truncated ? undefined : result.entries.length);
        return {
          entries: result.entries.map((entry) => ({ path: entry.path, kind: entry.directory ? "directory" : "file" })),
          truncated: result.truncated,
        };
      }
      const result = await engine.call<VaultListOutput>(
        "homecli.workspaces.local.files.list",
        { ...scope, directory, ...(cursor && { cursor }) },
        { signal },
      );
      if (!directory && !cursor && !signal.aborted)
        onEntryCount?.(result.nextCursor ? undefined : result.entries.length);
      return {
        entries: result.entries.map(({ path, kind }) => ({
          path,
          kind: kind === "dir" ? "directory" : "file",
          ...(kind === "symlink" && { disabled: true, detail: "链接目标不可用" }),
        })),
        nextCursor: result.nextCursor,
      };
    },
    [engine, remote, spaceId, spaceRevision, checkoutRoot, onEntryCount],
  );
  function browse(next: WorkspaceFileBrowsing) {
    setView(next);
  }

  return (
    <section
      className="homecli-tools-panel-section"
      aria-label="文档与目录"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !selected || event.defaultPrevented || event.nativeEvent.isComposing) return;
        event.preventDefault();
        const tree = event.currentTarget.querySelector("file-tree-container")?.shadowRoot;
        if (!tree?.activeElement) {
          const row = tree?.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]');
          (row ?? event.currentTarget.closest("aside"))?.focus();
        }
        browse({ ...view, preview: false });
      }}
    >
      <div className="homecli-tools-scope">
        <strong>工作区文件</strong>
        <code title={root}>{root}</code>
      </div>
      <DirectoryFileTree
        key={JSON.stringify([engine.connectionGeneration, source, spaceRevision, remote])}
        label="目录内容"
        expanded={view.expanded}
        selected={view.selected}
        onExpanded={(expanded) => browse({ ...view, expanded })}
        onSelect={(path) => {
          setMessage(undefined);
          browse({ ...view, selected: path, preview: true });
        }}
        loadPage={loadPage}
      />
      {selected ? (
        <section className="homecli-file-preview" aria-label="所选文件">
          <header className="homecli-file-preview-heading">
            <FileIcon name={selected} />
            <h3 title={selected}>{selected}</h3>
          </header>
          {preview.isError ? <p role="alert">{preview.error.message}</p> : null}
          {preview.isFetching && !preview.data ? <p role="status">正在打开文件…</p> : null}
          {preview.data?.kind === "text" ? (
            <FileTextPreview
              text={preview.data.text}
              start={selected === initialPath?.path ? initialPath?.line : undefined}
            />
          ) : null}
          {preview.data?.kind === "unsupported" ? (
            <p>{preview.data.reason === "size" ? "文件超过 256 KiB 预览上限。" : "二进制或非 UTF-8 文件无法预览。"}</p>
          ) : null}
          {preview.data?.relativeToVault && native ? (
            <Button
              onClick={() =>
                void native(preview.data!.relativeToVault!).then(
                  (result) =>
                    setMessage({
                      path: selected,
                      text:
                        result === "opened"
                          ? "已通过系统打开。"
                          : result === "revealed"
                            ? "已定位到文件夹。"
                            : "系统无法打开此文件。",
                    }),
                  () => setMessage({ path: selected, text: "系统无法打开此文件。" }),
                )
              }
            >
              用系统应用打开
            </Button>
          ) : null}
          {message?.path === selected ? <p role="status">{message.text}</p> : null}
        </section>
      ) : null}
    </section>
  );
}

function FileTextPreview({ text, start }: { text: string; start: number | undefined }) {
  if (!start) return <pre>{text}</pre>;
  const lines = text.split("\n");
  const index = Math.min(start - 1, lines.length - 1);
  return (
    <pre>
      {lines.slice(Math.max(0, index - 4), index).join("\n")}
      {index ? "\n" : ""}
      <mark>{lines[index]}</mark>
      {"\n"}
      {lines.slice(index + 1, index + 24).join("\n")}
    </pre>
  );
}
