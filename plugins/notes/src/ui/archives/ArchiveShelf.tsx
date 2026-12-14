import type { ArchiveDetailDto, VaultListOutput } from "@huhu/contracts";
import { Badge, Button, Dialog, Field, IconButton, useRetainedValue } from "@huhu/ui";
import { useCapability, useDiscoveredCapabilities, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { ChevronRight, FilePlus2, FileText, Folder, FolderPlus, Paperclip, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { attachFile, bytesToBase64 } from "../attach.js";
import type { DocumentSession } from "../documents/DocumentSession.js";
import { LIST_PAGE_LIMIT } from "../explorer/filesDeps.js";
import { archiveSaveMessage, archiveTrail, childName, directoryEntries, validChild, type ArchiveEntry } from "./directory.js";
import { a } from "./i18n.js";
import { folderName } from "./route.js";

export interface ArchiveDirectory {
  path: string;
  navigate(directory: string): void;
  open(path: string): void;
  rename(entry: ArchiveEntry): void;
  remove(path: string): void;
}

const titles = { note: a.newNote, folder: "新建文件夹", file: "新建文件" };
type Kind = keyof typeof titles;

export function ArchiveShelf({ record, directory, session }: { record: ArchiveDetailDto; directory: ArchiveDirectory; session: DocumentSession }) {
  const engine = useEngine();
  const cache = useQueryClient();
  const permissions = useDiscoveredCapabilities();
  const vault = useCapability<{ readOnly: boolean }>("vault.info", {});
  const trail = archiveTrail(record.path, directory.path);
  const dir = trail.at(-1) ?? "";
  const nested = trail.length > 1;
  const [cursor, setCursor] = useState<string>();
  const listing = useCapability<VaultListOutput>("vault.list", { dir, limit: LIST_PAGE_LIMIT, ...(cursor && { cursor }) }, { enabled: nested });
  const [dialog, setDialog] = useState<Kind | null>(null);
  const shown = useRetainedValue(dialog);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const current = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const shelf = useRef<HTMLElement>(null);
  useEffect(() => {
    current.current = true;
    return () => {
      current.current = false;
    };
  }, []);
  useEngineEvents((event) => {
    // The shared event handler already refreshes vault.list and handles file changes.
    if (nested || event.type !== "vault.dirChanged") return;
    const path = (event.payload as { path?: string }).path;
    if (path === dir || path?.slice(0, path.lastIndexOf("/")) === dir) {
      void cache.invalidateQueries({ queryKey: [engine.vaultId, "archives.read", { path: record.path }] });
    }
  });
  const entries = nested ? directoryEntries(dir, listing.error ? [] : (listing.data?.entries ?? [])) : record.files.filter((entry) => validChild(entry.name) && entry.path === dir + "/" + entry.name);
  const can = (capability: string) => !!dir && !busy && (!nested || (!!listing.data && !listing.error)) && !vault.error && vault.data?.readOnly === false && !permissions.error && !!permissions.data?.some(({ name }) => name === capability);

  const create = async (kind: Kind | "attachment", file?: File) => {
    if (pending.current || !dir) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const leaf = childName(kind, file?.name ?? name.trim(), entries);
      if (!nested && leaf.toLowerCase() === "index.md") throw new Error("index.md 是档案正文，请以 Markdown 打开。");
      if (kind === "file" && !/\.(txt|csv|tsv|json|xml|ya?ml)$/i.test(leaf)) throw new Error("请使用 txt、csv、tsv、json、xml、yaml 或 yml 扩展名。");
      if (!(await session.flush({ untilClean: true }))) throw new Error(a.flushFailed);
      if (!current.current) return;
      const requested = dir + "/" + leaf;
      let saved: { path: string; deduped?: boolean };
      if (kind === "note") {
        saved = await engine.call<{ path: string }>("notes.create", { name: leaf, folder: dir, ...(text && { body: text }) }, { write: true });
      } else if (kind === "folder") {
        saved = { path: requested };
        await engine.call("folders.create", saved, { write: true });
      } else if (file && !nested) {
        // Root attachments retain the archive service's formats and limit, including HTML previews.
        if (file.size > 50 * 1024 * 1024) throw new Error("附件不能超过 50 MB");
        const dataBase64 = bytesToBase64(new Uint8Array(await file.arrayBuffer()));
        if (!current.current) return;
        saved = await engine.call<{ path: string }>("archives.addFile", { path: record.path, name: leaf, dataBase64 }, { write: true });
      } else {
        saved = await attachFile(engine, { dir, file: file ?? new File([text], leaf, { type: "text/plain" }) });
      }
      await cache.invalidateQueries({
        predicate: ({ queryKey: [id, capability] }) => id === engine.vaultId && ["vault.list", "vault.indexSnapshot", "archives.read", "archives.list", "notes.folders", "notes.list"].includes(String(capability)),
      });
      if (!current.current) return;
      setDialog(null);
      setCursor(undefined);
      setStatus(archiveSaveMessage(requested, saved));
      if (kind === "note") directory.open(saved.path);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const start = (kind: Kind) => {
    setName("");
    setText("");
    setError("");
    setStatus("");
    setDialog(kind);
  };
  const enter = (path: string) => {
    if (busy || !archiveTrail(record.path, path).length) return;
    directory.navigate(path);
  };
  useEffect(() => {
    if (nested) shelf.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus();
  }, [nested, dir]);
  return (
    <section ref={shelf} className="notes-archive-shelf" aria-label={a.files}>
      <h3>{a.files}</h3>
      <div className="notes-archive-actions">
        <Button controlSize="compact" icon={FilePlus2} disabled={!can("notes.create")} onClick={() => start("note")} data-testid="archive-new-note">
          {a.newNote}
        </Button>
        <Button controlSize="compact" icon={FileText} disabled={!can("notes.attach")} onClick={() => start("file")} data-testid="archive-new-file">
          {titles.file}
        </Button>
        <Button controlSize="compact" icon={FolderPlus} disabled={!can("folders.create")} onClick={() => start("folder")} data-testid="archive-new-folder">
          {titles.folder}
        </Button>
        <Button controlSize="compact" icon={Paperclip} disabled={!can(nested ? "notes.attach" : "archives.addFile")} onClick={() => input.current?.click()} data-testid="archive-add-file">
          {a.addFile}
        </Button>
        <input
          ref={input}
          type="file"
          hidden
          data-testid="archive-file-input"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void create("attachment", file);
          }}
        />
      </div>
      <nav aria-label="当前目录">
        <ol>
          {trail.map((path, index) => (
            <li key={path}>
              {index > 0 && <ChevronRight size={13} aria-hidden />}
              <Button variant="ghost" controlSize="compact" title={path} aria-current={dir === path ? "page" : undefined} onClick={() => enter(path)}>
                {dir === path ? <strong>{folderName(path)}</strong> : folderName(path)}
              </Button>
            </li>
          ))}
        </ol>
      </nav>
      {!dir && (
        <p role="alert">
          目录超出当前档案或不可访问。<Button onClick={() => directory.navigate("")}>返回档案根目录</Button>
        </p>
      )}
      {nested && listing.error && (
        <p role="alert">
          {listing.error.message} <Button onClick={() => void listing.refetch()}>重试</Button>
        </p>
      )}
      {error && !dialog && (
        <p role="alert" className="hu-field-error">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="small" data-testid="archive-save-result">
          {status}
        </p>
      )}
      {nested && listing.isLoading ? <p role="status">{a.loading}</p> : null}
      {dir && (!nested || (listing.data && !listing.error)) && !entries.length ? <p className="small muted">{a.noFiles}</p> : null}
      <div className="archive-files" data-testid="archive-files">
        {entries.map((entry) => (
          <div key={entry.path} className="notes-archive-entry" data-row-actions="">
            <Button
              variant="ghost"
              layout="item"
              icon={entry.kind === "folder" ? Folder : FileText}
              title={entry.path}
              data-testid="archive-file"
              disabled={busy}
              onClick={() => (entry.kind === "folder" ? enter(entry.path) : directory.open(entry.path))}
            >
              <span className="hu-flex-fill">{entry.name}</span>
              <Badge>{entry.kind === "note" ? "笔记" : entry.kind === "folder" ? "文件夹" : "文件"}</Badge>
            </Button>
            <IconButton controlSize="compact" icon={Pencil} label={"重命名 " + entry.name} disabled={!can("notes.rename")} onClick={() => directory.rename(entry)} />
            <IconButton controlSize="compact" icon={Trash2} label={"移除 " + entry.name} disabled={!can("notes.delete")} onClick={() => directory.remove(entry.path)} />
          </div>
        ))}
      </div>
      {nested && cursor && <Button onClick={() => setCursor(undefined)}>返回第一页</Button>}
      {nested && listing.data?.nextCursor && <Button onClick={() => setCursor(listing.data?.nextCursor)}>下一页</Button>}
      {shown && (
        <Dialog
          open={dialog !== null}
          busy={busy}
          title={titles[shown]}
          description={"保存到 " + dir + "/"}
          error={error || null}
          onClose={() => {
            setDialog(null);
            setError("");
          }}
          actions={
            <>
              <Button
                disabled={busy}
                onClick={() => {
                  setDialog(null);
                  setError("");
                }}
              >
                {a.cancel}
              </Button>
              <Button variant="primary" loading={busy} disabled={!name.trim() || (shown === "file" && !text)} data-testid={"archive-" + shown + "-save"} onClick={() => void create(shown)}>
                {a.create}
              </Button>
            </>
          }
        >
          <form
            className="hu-form-body"
            onSubmit={(event) => {
              event.preventDefault();
              if (dialog && name.trim() && (dialog !== "file" || text)) void create(dialog);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || event.repeat)) event.preventDefault();
            }}
          >
            <Field label={shown === "note" ? a.noteName : "名称"}>
              <input autoFocus required readOnly={busy} aria-label={shown === "note" ? a.noteName : "名称"} value={name} placeholder={shown === "file" ? "例如 校样.txt" : ""} onChange={(event) => setName(event.target.value)} />
            </Field>
            {shown !== "folder" && (
              <Field label="文件内容">
                <textarea aria-label="文件内容" readOnly={busy} required={shown === "file"} value={text} rows={5} onChange={(event) => setText(event.target.value)} />
              </Field>
            )}
          </form>
        </Dialog>
      )}
    </section>
  );
}
