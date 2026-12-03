import { Button, Dialog, DirectoryFileTree, Field, IconButton, fileTreeAncestors, type LoadFileTreePage } from "@huhu/ui";
import type { VaultListOutput } from "@huhu/contracts";
import { host, useCapability, useEngine } from "@huhu/workbench";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { useCallback, useState } from "react";
import type { Space } from "../shared/space.js";
import { WorkspaceWorktrees } from "./WorkspaceWorktrees.js";

type FileView = {
  relativeToVault?: string | null;
} & ({ kind: "text"; text: string } | { kind: "unsupported"; reason: "size" | "encoding" });
type FolderView = { entries: { name: string; path: string; directory: boolean }[]; truncated: boolean };

export interface WorkspaceFileBrowsing {
  expanded: ReadonlySet<string>;
  selected: string | null;
  preview: boolean;
}

export function WorkspaceFilesPanel({
  space,
  remote,
  writable,
  initialPath,
  initialWorktrees = false,
  browsing,
  onSpace,
}: {
  space: Space;
  remote: boolean;
  writable: boolean;
  initialPath?: { path: string; line?: number };
  initialWorktrees?: boolean;
  browsing: Map<string, WorkspaceFileBrowsing>;
  onSpace(space: Space): void;
}) {
  const engine = useEngine();
  const source = JSON.stringify([engine.vaultId, space.machineId, space.id, space.root]);
  const [worktrees, showWorktrees] = useState(initialWorktrees);
  const [view, setView] = useState<WorkspaceFileBrowsing>(() => {
    const saved = browsing.get(source);
    if (!initialPath && saved) return saved;
    return {
      selected: initialPath?.path ?? null,
      preview: !!initialPath,
      expanded: new Set([...(saved?.expanded ?? []), ...fileTreeAncestors(initialPath?.path ?? "")]),
    };
  });
  const [refresh, setRefresh] = useState(0);
  const [message, setMessage] = useState<{ path: string; text: string }>();
  const { id: spaceId, revision: spaceRevision } = space;
  const selected = view.preview ? view.selected : null;
  const preview = useCapability<FileView>(remote ? "homecli.workspaces.file" : "homecli.workspaces.local.files.open", { spaceId, spaceRevision, path: selected }, { enabled: !!selected && !worktrees });
  const native = host()?.openVaultFile;
  const loadPage = useCallback<LoadFileTreePage>(
    async (directory, cursor, signal) => {
      if (remote) {
        const result = await engine.call<FolderView>("homecli.workspaces.files", { spaceId, spaceRevision, directory }, { signal });
        return {
          entries: result.entries.map((entry) => ({ path: entry.path, kind: entry.directory ? "directory" : "file" })),
          truncated: result.truncated,
        };
      }
      const result = await engine.call<VaultListOutput>("homecli.workspaces.local.files.list", { spaceId, spaceRevision, directory, ...(cursor && { cursor }) }, { signal });
      return {
        entries: result.entries.map(({ path, kind }) => ({
          path,
          kind: kind === "dir" ? "directory" : "file",
          ...(kind === "symlink" && { disabled: true, detail: "链接目标不可用" }),
        })),
        nextCursor: result.nextCursor,
      };
    },
    [engine, remote, spaceId, spaceRevision],
  );
  function browse(next: WorkspaceFileBrowsing) {
    browsing.set(source, next);
    setView(next);
  }

  if (worktrees)
    return (
      <section className="homecli-tools-panel-section">
        <Button icon={ArrowLeft} onClick={() => showWorktrees(false)}>
          返回文件
        </Button>
        {remote ? <RemoteWorktrees space={space} onSpace={onSpace} /> : <WorkspaceWorktrees space={space} onSpace={onSpace} />}
      </section>
    );
  return (
    <section className="homecli-tools-panel-section" aria-label="文档与目录">
      <div className="homecli-tools-section-head">
        <code title={space.root}>{space.root}</code>
        <IconButton icon={RefreshCw} label="刷新目录" onClick={() => setRefresh((value) => value + 1)} />
      </div>
      {writable ? <Button onClick={() => showWorktrees(true)}>Git worktree</Button> : null}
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
        refresh={refresh}
        loadPage={loadPage}
      />
      {selected ? (
        <section aria-label="所选文件">
          <div className="homecli-tools-section-head">
            <h3 title={selected}>{selected}</h3>
            <IconButton icon={ArrowLeft} label="返回文件树" onClick={() => browse({ ...view, preview: false })} />
          </div>
          {preview.isError ? <p role="alert">{preview.error.message}</p> : null}
          {preview.isFetching && !preview.data ? <p role="status">正在打开文件…</p> : null}
          {preview.data?.kind === "text" ? <FileTextPreview text={preview.data.text} start={selected === initialPath?.path ? initialPath?.line : undefined} /> : null}
          {preview.data?.kind === "unsupported" ? <p>{preview.data.reason === "size" ? "文件超过 256 KiB 预览上限。" : "二进制或非 UTF-8 文件无法预览。"}</p> : null}
          {preview.data?.relativeToVault && native ? (
            <Button
              onClick={() =>
                void native(preview.data!.relativeToVault!).then(
                  (result) => setMessage({ path: selected, text: result === "opened" ? "已通过系统打开。" : result === "revealed" ? "已定位到文件夹。" : "系统无法打开此文件。" }),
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

type RemoteWorktree = { root: string; branch: string | null; primary: boolean };
type Removal = { root: string; revision: string; dirty: string[]; unpushed: string[] };

function RemoteWorktrees({ space, onSpace }: { space: Space; onSpace(space: Space): void }) {
  const engine = useEngine();
  const scope = { spaceId: space.id, spaceRevision: space.revision };
  const listing = useCapability<RemoteWorktree[]>("homecli.workspaces.worktrees", scope);
  const [removal, setRemoval] = useState<Removal>();
  const [ack, setAck] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Git worktree">
      {error && !removal ? <p role="alert">{error}</p> : null}
      {listing.isError ? <p role="alert">{listing.error.message}</p> : null}
      {listing.isFetching ? <p role="status">正在读取 Git worktree…</p> : null}
      {listing.data?.map(({ root, branch, primary }) => (
        <div key={root} className="homecli-tools-worktree">
          <strong>{branch || "分离 HEAD"}</strong>
          <code>{root}</code>
          <div className="row">
            <Button disabled={busy} onClick={() => void run(async () => onSpace(await engine.call("homecli.workspaces.worktree.open", { ...scope, root }, { write: true })))}>
              打开工作区
            </Button>
            {!primary ? (
              <Button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    setAck(false);
                    setRemoval(await engine.call("homecli.workspaces.worktree.previewRemove", { ...scope, root }));
                  })
                }
              >
                移除…
              </Button>
            ) : null}
          </div>
        </div>
      ))}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          void run(async () => onSpace(await engine.call("homecli.workspaces.worktree.create", { ...scope, branch: fields.get("branch"), root: fields.get("root") }, { write: true })));
        }}
      >
        <Field label="目标绝对目录">
          <input name="root" required />
        </Field>
        <Field label="新分支">
          <input name="branch" required />
        </Field>
        <Button type="submit" disabled={busy}>
          建立 worktree
        </Button>
      </form>
      {removal ? (
        <Dialog
          open
          title="移除 worktree？"
          error={error}
          onClose={() => {
            if (!busy) setRemoval(undefined);
          }}
          actions={
            <>
              <Button disabled={busy} onClick={() => setRemoval(undefined)}>
                取消
              </Button>
              <Button
                disabled={busy || (!!(removal.dirty.length || removal.unpushed.length) && !ack)}
                variant="danger"
                onClick={() =>
                  void run(async () => {
                    await engine.call("homecli.workspaces.worktree.remove", { ...scope, root: removal.root, revision: removal.revision }, { write: true });
                    setRemoval(undefined);
                    await listing.refetch();
                  })
                }
              >
                移除 worktree
              </Button>
            </>
          }
        >
          <p>{removal.root}</p>
          <p>移除工作目录并保留分支。</p>
          {removal.dirty.length ? (
            <>
              <strong>待删除的未提交文件</strong>
              <ul>
                {removal.dirty.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </>
          ) : null}
          {removal.unpushed.length ? (
            <>
              <strong>未推送提交</strong>
              <ul>
                {removal.unpushed.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </>
          ) : null}
          {removal.dirty.length || removal.unpushed.length ? (
            <label>
              <input type="checkbox" checked={ack} onChange={(event) => setAck(event.target.checked)} />
              确认以上影响
            </label>
          ) : null}
        </Dialog>
      ) : null}
    </section>
  );
}
