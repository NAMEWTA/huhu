import { noteTemplateInput, type ArchiveDetailDto, type VaultListOutput } from "@huhu/contracts";
import { ActionMenu, Button, IconButton, useRetainedValue } from "@huhu/ui";
import { useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { ChevronRight, FilePlus2, FileText, FolderPlus, Paperclip, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { NameDialog, NewNoteDialog } from "../NoteDialogs.js";
import { ArchiveTree } from "./ArchiveTree.js";
import { useArchiveWrite } from "./useArchiveWrite.js";
import { attachFile, bytesToBase64 } from "../attach.js";
import type { DocumentSession } from "../documents/DocumentSession.js";
import { LIST_PAGE_LIMIT } from "../explorer/filesDeps.js";
import {
  archiveSaveMessage,
  archiveTrail,
  childName,
  directoryEntries,
  validChild,
  type ArchiveEntry,
} from "./directory.js";
import { a } from "./i18n.js";
import { folderName } from "./route.js";

export interface ArchiveDirectory {
  path: string;
  expanded: readonly string[];
  navigate(directory: string, expanded: readonly string[]): void;
  open(path: string): void;
  rename(entry: ArchiveEntry): void;
  remove(path: string): void;
}

const titles = { note: a.newNote, folder: "新建文件夹", file: "新建文件" };
type Kind = keyof typeof titles;

export function ArchiveShelf({
  record,
  directory,
  session,
}: {
  record: ArchiveDetailDto;
  directory: ArchiveDirectory;
  session: DocumentSession;
}) {
  const engine = useEngine();
  const cache = useQueryClient();
  const canWrite = useArchiveWrite();
  const trail = archiveTrail(record.path, directory.path);
  const dir = trail.at(-1) ?? "";
  const nested = trail.length > 1;
  const expanded = new Set([...directory.expanded, ...trail.slice(1)]);
  const [menu, setMenu] = useState<{ entry: ArchiveEntry; anchor: HTMLButtonElement; open: boolean } | null>(null);
  const root = record.path.replace(/\/+$/, "");
  const listing = useCapability<VaultListOutput>("vault.list", { dir, limit: LIST_PAGE_LIMIT }, { enabled: nested });
  const [dialog, setDialog] = useState<Kind | null>(null);
  const shown = useRetainedValue(dialog);
  const [dialogKey, setDialogKey] = useState(0);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const current = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    current.current = true;
    return () => {
      current.current = false;
    };
  }, []);
  useEngineEvents((event) => {
    // The shared event handler already refreshes vault.list and handles file changes.
    if (event.type !== "vault.dirChanged") return;
    const path = (event.payload as { path?: string }).path;
    if (path === root || path?.slice(0, path.lastIndexOf("/")) === root) {
      void cache.invalidateQueries({ queryKey: [engine.vaultId, "archives.read", { path: record.path }] });
    }
  });
  const files = record.files.filter((entry) => validChild(entry.name) && entry.path === root + "/" + entry.name);
  const entries = nested ? directoryEntries(dir, listing.data?.entries ?? []) : files;
  const can = (capability: string) =>
    !!dir && !busy && (!nested || (!!listing.data && !listing.error)) && canWrite(capability);

  const create = async (kind: Kind | "attachment", name: string, template = "blank", file?: File) => {
    if (pending.current || !dir) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const leaf = childName(kind, name.trim(), entries);
      if (!nested && leaf.toLowerCase() === "index.md") throw new Error("index.md 是档案正文，请以 Markdown 打开。");
      if (!(await session.flush({ untilClean: true }))) throw new Error(a.flushFailed);
      if (!current.current) return;
      const requested = dir + "/" + leaf;
      let saved: { path: string; deduped?: boolean };
      if (kind === "note") {
        saved = await engine.call<{ path: string }>(
          "notes.create",
          { name: leaf, folder: dir, ...noteTemplateInput(template) },
          { write: true },
        );
      } else if (kind === "folder") {
        saved = { path: requested };
        await engine.call("folders.create", saved, { write: true });
      } else if (kind === "file") {
        saved = await engine.call<{ path: string }>(
          "archives.createFile",
          { path: record.path, dir, name: leaf },
          { write: true },
        );
      } else if (file && !nested) {
        // Root attachments retain the archive service's formats and limit, including HTML previews.
        if (file.size > 50 * 1024 * 1024) throw new Error("附件不能超过 50 MB");
        const dataBase64 = bytesToBase64(new Uint8Array(await file.arrayBuffer()));
        if (!current.current) return;
        saved = await engine.call<{ path: string }>(
          "archives.addFile",
          { path: record.path, name: leaf, dataBase64 },
          { write: true },
        );
      } else {
        if (!file) return;
        saved = await attachFile(engine, { dir, file });
      }
      await cache.invalidateQueries({
        predicate: ({ queryKey: [id, capability] }) =>
          id === engine.vaultId &&
          [
            "vault.list",
            "vault.indexSnapshot",
            "archives.read",
            "archives.list",
            "notes.folders",
            "notes.list",
          ].includes(String(capability)),
      });
      if (!current.current) return;
      setDialog(null);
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
    setError("");
    setStatus("");
    setDialogKey((key) => key + 1);
    setDialog(kind);
  };
  const enter = (path: string) => {
    const next = archiveTrail(record.path, path);
    if (busy || !next.length) return;
    directory.navigate(path, [...expanded]);
  };
  const toggle = (path: string, expand: boolean) => {
    if (expand) return enter(path);
    expanded.delete(path);
    directory.navigate(trail.includes(path) ? path.slice(0, path.lastIndexOf("/")) : dir, [...expanded]);
  };
  const close = () => {
    setDialog(null);
    setError("");
  };
  return (
    <section className="notes-archive-shelf" aria-label={a.files}>
      <div className="notes-archive-actions">
        <h3>{a.files}</h3>
        <IconButton
          controlSize="compact"
          icon={FilePlus2}
          disabled={!can("notes.create")}
          onClick={() => start("note")}
          data-testid="archive-new-note"
          label={a.newNote}
        />
        <IconButton
          controlSize="compact"
          icon={FileText}
          disabled={!can("archives.createFile")}
          onClick={() => start("file")}
          data-testid="archive-new-file"
          label={titles.file}
        />
        <IconButton
          controlSize="compact"
          icon={FolderPlus}
          disabled={!can("folders.create")}
          onClick={() => start("folder")}
          data-testid="archive-new-folder"
          label={titles.folder}
        />
        <IconButton
          controlSize="compact"
          icon={Paperclip}
          disabled={!can(nested ? "notes.attach" : "archives.addFile")}
          onClick={() => input.current?.click()}
          data-testid="archive-add-file"
          label={a.addFile}
        />
        <input
          ref={input}
          type="file"
          hidden
          data-testid="archive-file-input"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void create("attachment", file.name, "blank", file);
          }}
        />
      </div>
      <nav aria-label="当前目录">
        <ol>
          {trail.map((path, index) => (
            <li key={path}>
              {index > 0 && <ChevronRight size={13} aria-hidden />}
              <Button
                variant="ghost"
                controlSize="compact"
                title={path}
                aria-current={dir === path ? "page" : undefined}
                onClick={() => enter(path)}
              >
                {dir === path ? <strong>{folderName(path)}</strong> : folderName(path)}
              </Button>
            </li>
          ))}
        </ol>
      </nav>
      {!dir && (
        <p role="alert">
          目录超出当前档案或不可访问。<Button onClick={() => directory.navigate("", [])}>返回档案根目录</Button>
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
      <div className="archive-files" data-testid="archive-files">
        <ArchiveTree
          entries={files}
          tree={{
            current: dir,
            expanded,
            busy,
            open: directory.open,
            toggle,
            actions: (entry, anchor) => setMenu({ entry, anchor, open: true }),
          }}
        />
      </div>
      {menu && (
        <ActionMenu
          anchor={menu.anchor}
          open={menu.open}
          onClosed={() => setMenu(null)}
          label={"更多操作 " + menu.entry.name}
          align="end"
          onOpenChange={(open) => {
            setMenu({ ...menu, open });
          }}
          items={[
            {
              id: "rename",
              label: "重命名 " + menu.entry.name,
              icon: Pencil,
              disabled: !canWrite("notes.rename"),
              run: () => directory.rename(menu.entry),
            },
            {
              id: "remove",
              label: "移除 " + menu.entry.name,
              icon: Trash2,
              tone: "danger",
              disabled: !canWrite("notes.delete"),
              run: () => directory.remove(menu.entry.path),
            },
          ]}
        />
      )}
      {shown === "note" ? (
        <NewNoteDialog
          key={dialogKey}
          open={dialog === "note"}
          quick
          folder={dir}
          disabled={!can("notes.create")}
          error={error || null}
          onClose={close}
          onCreate={({ name, template }) => create("note", name, template)}
        />
      ) : (
        shown && (
          <NameDialog
            key={dialogKey}
            open={dialog === shown}
            busy={busy}
            title={titles[shown]}
            description={"保存到 " + dir + "/"}
            label="名称"
            submit={a.create}
            submitTestId={"archive-" + shown + "-save"}
            error={error || null}
            onClose={close}
            onSubmit={(name) => create(shown, name)}
          />
        )
      )}
    </section>
  );
}
