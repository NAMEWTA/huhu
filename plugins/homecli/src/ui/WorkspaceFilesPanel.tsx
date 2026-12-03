import { Button, IconButton } from "@huhu/ui";
import type { VaultListOutput } from "@huhu/contracts";
import { host, useCapability } from "@huhu/workbench";
import { ArrowLeft, FileText, FolderOpen, RefreshCw } from "lucide-react";
import { useState } from "react";
import type { Space } from "../shared/space.js";

type FileView = {
  relativeToVault?: string | null;
} & ({ kind: "text"; text: string } | { kind: "unsupported"; reason: "size" | "encoding" });
type FolderView = { entries: { name: string; path: string; directory: boolean }[]; truncated: boolean };

export function WorkspaceFilesPanel({ space, remote, initialPath, checkoutRoot, suspended = false }: { space: Space; remote: boolean; initialPath?: { path: string; line?: number }; checkoutRoot?: string | undefined; suspended?: boolean }) {
  const [directory, setDirectory] = useState(() => initialPath?.path.split("/").slice(0, -1).join("/") ?? "");
  const [pages, setPages] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(initialPath?.path ?? null);
  const [message, setMessage] = useState<string>();
  const scope = { spaceId: space.id, spaceRevision: space.revision, ...(checkoutRoot && { checkoutRoot }) };
  const local = useCapability<VaultListOutput>("homecli.workspaces.local.files.list", { ...scope, directory, ...(pages.length && { cursor: pages.at(-1) }) }, { enabled: !remote && !suspended });
  const target = useCapability<FolderView>("homecli.workspaces.files", { ...scope, directory }, { enabled: remote && !suspended });
  const list = remote ? target : local;
  const entries = (remote ? target.data?.entries.map(({ directory, ...entry }) => ({ ...entry, kind: directory ? "dir" : "file" })) : local.data?.entries)
    ?.slice()
    .sort((a, b) => Number(b.kind === "dir") - Number(a.kind === "dir") || a.name.localeCompare(b.name));
  const preview = useCapability<FileView>(remote ? "homecli.workspaces.file" : "homecli.workspaces.local.files.open", { ...scope, path: selected }, { enabled: !!selected && !suspended });
  const native = host()?.openVaultFile;
  function browse(path: string) {
    setSelected(null);
    setMessage(undefined);
    setDirectory(path);
    setPages([]);
  }

  return (
    <section className="homecli-tools-panel-section" aria-label="文档与目录">
      <div className="homecli-tools-section-head">
        {directory ? <IconButton icon={ArrowLeft} label="上一级" onClick={() => browse(directory.split("/").slice(0, -1).join("/"))} /> : null}
        <code title={checkoutRoot ?? space.root}>{directory || checkoutRoot || space.root}</code>
        <IconButton icon={RefreshCw} label="刷新目录" disabled={list.isFetching} onClick={() => void list.refetch()} />
      </div>
      {list.isError ? <p role="alert">{list.error.message}</p> : null}
      {list.isFetching && !list.data ? <p role="status">正在读取目录…</p> : null}
      {entries?.length === 0 ? <p>此目录没有文件。</p> : null}
      {target.data?.truncated ? <p role="status">此目录只显示前 500 项。</p> : null}
      <ul className="homecli-tools-tree" aria-label="目录内容">
        {entries?.map(({ path, name, kind }) => (
          <li key={path}>
            {kind === "dir" ? (
              <button type="button" className="homecli-tools-item" onClick={() => browse(path)}>
                <FolderOpen size={14} aria-hidden /> <span>{name}</span>
              </button>
            ) : kind === "file" ? (
              <button
                type="button"
                className="homecli-tools-item"
                aria-pressed={selected === path}
                onClick={() => {
                  setSelected(path);
                  setMessage(undefined);
                }}
              >
                <FileText size={14} aria-hidden /> <span>{name}</span>
              </button>
            ) : (
              <small>{name} · 链接目标不可用</small>
            )}
          </li>
        ))}
      </ul>
      {pages.length || local.data?.nextCursor ? (
        <div className="row">
          <Button disabled={!pages.length} onClick={() => setPages((current) => current.slice(0, -1))}>
            上一页
          </Button>
          <Button disabled={!local.data?.nextCursor} onClick={() => setPages((current) => [...current, local.data!.nextCursor!])}>
            下一页
          </Button>
        </div>
      ) : null}
      {selected ? (
        <section aria-label="所选文件">
          <h3 title={selected}>{selected}</h3>
          {preview.isError ? <p role="alert">{preview.error.message}</p> : null}
          {preview.isFetching && !preview.data ? <p role="status">正在打开文件…</p> : null}
          {preview.data?.kind === "text" ? <FileTextPreview text={preview.data.text} start={selected === initialPath?.path ? initialPath?.line : undefined} /> : null}
          {preview.data?.kind === "unsupported" ? <p>{preview.data.reason === "size" ? "文件超过 256 KiB 预览上限。" : "二进制或非 UTF-8 文件无法预览。"}</p> : null}
          {preview.data?.relativeToVault && native ? (
            <Button
              onClick={() =>
                void native(preview.data!.relativeToVault!).then(
                  (result) => setMessage(result === "opened" ? "已通过系统打开。" : result === "revealed" ? "已定位到文件夹。" : "系统无法打开此文件。"),
                  () => setMessage("系统无法打开此文件。"),
                )
              }
            >
              用系统应用打开
            </Button>
          ) : null}
          {message ? <p role="status">{message}</p> : null}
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
