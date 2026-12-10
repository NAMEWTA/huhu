import { ContentButton } from "@huhu/ui/controls";
import { SystemDeleteDialog } from "@huhu/workbench";
import { replaceBody, splitDocument } from "@huhu/vault/markdown";
import type { RichEditorPort } from "@huhu/editor/rich";
import type { ArchiveDetailDto, ArchiveDto, ArchiveFieldDef, ArchiveTypeDto } from "@huhu/contracts";
import { ActionMenu, Badge, Banner, Button, Dialog, EmptyState, Field, IconButton, SearchBox, Select, SwipeActionRow, useRetainedValue } from "@huhu/ui";
import { useCapability, useEngine, useQueryClient, useReferenceIndex } from "@huhu/workbench";
import { ArrowUpRight, FilePlus2, FileText, Folder, MoreHorizontal, Paperclip, Pencil, Plus, Trash2 } from "lucide-react";
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import type { DocumentSession, SessionSnapshot } from "../documents/DocumentSession.js";
import { n, t } from "../i18n.js";
import { EncodingConversion } from "../viewers/EncodingConversion.js";
import { archiveIcon } from "./icons.js";
import { a } from "./i18n.js";
import { folderName } from "./route.js";
import { TypeEditorDialog } from "./TypeEditorDialog.js";

/** 档案写操作的公共外壳：调用能力、刷新所有查询、把错误交给调用方显示。 */
function useArchiveCall() {
  const engine = useEngine();
  const qc = useQueryClient();
  return async <T,>(capability: string, input: unknown, signal?: AbortSignal): Promise<T> => {
    const r = await engine.call<T>(capability, input, { write: true, ...(signal && { signal }) });
    await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
    return r;
  };
}
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** 打开窗口或重新聚焦时重新读取（空文件夹不进索引，命令行新建的目录靠这里发现）。 */
function useRefetchOnFocus(refetch: () => unknown): void {
  useEffect(() => {
    const on = () => void refetch();
    window.addEventListener("focus", on);
    return () => window.removeEventListener("focus", on);
  }, [refetch]);
}

// 档案正文用紧凑 OK 编辑器，按需加载：档案首屏不带编辑器闭包
const CompactInput = lazy(() => import("@huhu/editor/rich").then((m) => ({ default: m.CompactMarkdownInput })));
const deletionUnavailable = "无法安全地将此档案移到回收站";

type ArchiveDeletion = { path: string; expectedVersion: string };
type RowDeletion = { row: ArchiveDto; index: number; input: ArchiveDeletion };

// ---------------------------------------------------------------- 首页
export function ArchivesHome({ onOpenType }: { onOpenType(path: string): void }) {
  const call = useArchiveCall();
  const types = useCapability<ArchiveTypeDto[]>("archives.types.list", {});
  useRefetchOnFocus(types.refetch);
  const [dialog, setDialog] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = types.data ?? [];
  return (
    <section className="notes-document-area notes-archive-view" data-testid="archives-home">
      <header className="notes-archive-head">
        <div>
          <h2>{a.homeTitle}</h2>
          <p className="small muted">{a.homeHint}</p>
        </div>
        <div className="row">
          <Button variant="primary" icon={Plus} onClick={() => setDialog(true)} data-testid="archive-category-new">
            {a.newType}
          </Button>
        </div>
      </header>
      {list.length === 0 && !types.isLoading ? (
        <EmptyState
          icon={Folder}
          title={a.noTypes}
          hint={a.noTypesHint}
          action={
            <Button variant="primary" icon={Plus} onClick={() => setDialog(true)}>
              {a.newFirstType}
            </Button>
          }
        />
      ) : (
        <div className="notes-archive-cards">
          {list.map((t) => {
            const Icon = archiveIcon(t.icon);
            return (
              <ContentButton key={t.path} variant="card" data-testid="archive-category-card" onClick={() => onOpenType(t.path)}>
                <span className="notes-archive-card">
                  <Icon size={22} aria-hidden />
                  <strong>{t.name}</strong>
                  <small>{a.archiveCount(t.count)}</small>
                  {t.encodingIssue ? <small>{t.encodingIssue.message}</small> : null}
                </span>
              </ContentButton>
            );
          })}
        </div>
      )}
      {dialog ? (
        <TypeEditorDialog
          type={null}
          error={error}
          onClose={() => (setDialog(false), setError(null))}
          onSave={async (v) => {
            try {
              const created = await call<ArchiveTypeDto>("archives.types.save", { name: v.name, icon: v.icon, fields: v.fields });
              setDialog(false);
              setError(null);
              onOpenType(created.path);
            } catch (e) {
              setError(message(e));
            }
          }}
        />
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------- 类型视图
export function ArchiveTypeView({
  path,
  activePath = null,
  onOpenArchive,
  onOpenHome,
  onArchiveRemoved,
}: {
  path: string;
  /** The record currently open beside (or over) this list; its row is marked. */
  activePath?: string | null;
  onOpenArchive(path: string): void;
  onOpenHome(): void;
  /** A record was moved to the system trash from its row. */
  onArchiveRemoved?(path: string): void;
}) {
  const call = useArchiveCall();
  const types = useCapability<ArchiveTypeDto[]>("archives.types.list", {});
  const [query, setQuery] = useState("");
  const rows = useCapability<ArchiveDto[]>("archives.list", { type: path, ...(query.trim() ? { query: query.trim() } : {}) });
  useRefetchOnFocus(() => (void types.refetch(), void rows.refetch()));
  const type = (types.data ?? []).find((t) => t.path === path) ?? null;
  const [dialog, setDialog] = useState<null | "new" | "fields" | "rename" | "delete">(null);
  const shownDialog = useRetainedValue(dialog);
  const [menu, setMenu] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLButtonElement | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const close = () => setDialog(null);
  const resetDialog = () => {
    setError(null);
    setName("");
  };
  const [deleting, setDeleting] = useState<RowDeletion | null>(null);
  // The event-driven refresh can drop the row before the deletion receipt arrives.
  const [snapshot, setSnapshot] = useState<(RowDeletion & { collapsing: boolean }) | null>(null);
  const [removed, setRemoved] = useState<ReadonlyMap<string, string>>(new Map());
  const listRef = useRef<HTMLDivElement>(null);
  const focusIndex = useRef<number | null>(null);
  useEffect(() => {
    if (removed.size === 0 || !rows.data) return;
    const present = new Map(rows.data.map((row) => [row.path, row.deletionRevision]));
    const still = [...removed].filter(([path, revision]) => present.get(path) === revision);
    if (still.length !== removed.size) setRemoved(new Map(still));
  }, [rows.data, removed]);
  const visible = (rows.data ?? []).filter((row) => row.path !== snapshot?.row.path && removed.get(row.path) !== row.deletionRevision);
  if (snapshot) visible.splice(snapshot.index, 0, snapshot.row);
  useEffect(() => {
    // The native modal can still own focus when the row finishes collapsing.
    if (deleting || snapshot || focusIndex.current === null) return;
    const faces = listRef.current?.querySelectorAll<HTMLElement>('[data-testid="archive-row"]');
    const neighbour = faces?.[Math.min(focusIndex.current, faces.length - 1)];
    (neighbour ?? listRef.current?.closest("section")?.querySelector<HTMLElement>("input[type=search], input"))?.focus({ preventScroll: true });
    focusIndex.current = null;
  }, [deleting, snapshot]);
  if (types.data && !type)
    return (
      <section className="notes-document-area notes-archive-view">
        <EmptyState icon={Folder} title={a.noTypes} action={<Button onClick={onOpenHome}>{a.homeTitle}</Button>} />
      </section>
    );
  const defs: ArchiveFieldDef[] = type?.fields ?? [];
  const Icon = archiveIcon(type?.icon ?? "folder");
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      close();
    } catch (e) {
      setError(message(e));
    }
  };
  return (
    <section className="notes-document-area notes-archive-view" data-testid="archive-category-view">
      <header className="notes-archive-head">
        <div className="row">
          <Icon size={22} aria-hidden />
          <div>
            <h2>{type?.name ?? folderName(path)}</h2>
            <p className="small muted">{a.archiveCount(type?.count ?? 0)}</p>
          </div>
        </div>
        <div className="row">
          <SearchBox value={query} onChange={setQuery} placeholder={a.search} />
          <Button icon={Pencil} disabled={Boolean(type?.encodingIssue)} onClick={() => setDialog("fields")} data-testid="archive-edit-fields">
            {a.editFields}
          </Button>
          <Button variant="primary" icon={Plus} disabled={Boolean(type?.encodingIssue)} onClick={() => setDialog("new")} data-testid="archive-new">
            {a.newArchive}
          </Button>
          <IconButton ref={setMenuAnchor} icon={MoreHorizontal} label={a.more} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)} />
          <ActionMenu
            anchor={menuAnchor}
            align="end"
            open={menu}
            onOpenChange={setMenu}
            label={a.more}
            items={[
              {
                id: "rename",
                label: a.renameType,
                run: () => {
                  setName(type?.name ?? "");
                  setDialog("rename");
                },
              },
              { id: "delete", label: a.deleteType, tone: "danger", run: () => setDialog("delete") },
            ]}
          />
        </div>
      </header>
      {type?.encodingIssue ? (
        <div>
          <p>{type.encodingIssue.path}</p>
          <EncodingConversion
            path={type.encodingIssue.path}
            onConverted={() => {
              void types.refetch();
              void rows.refetch();
            }}
          />
        </div>
      ) : null}
      <div ref={listRef} className="notes-archive-rows" role="list" aria-label={a.homeTitle}>
        {visible.map((r, index) => (
          <SwipeActionRow
            key={r.path}
            role="listitem"
            className="notes-archive-swipe"
            label={r.name}
            inert={snapshot?.row === r}
            disabled={!r.deletionRevision || snapshot !== null}
            {...(!r.deletionRevision && { disabledReason: deletionUnavailable })}
            collapsing={snapshot?.row === r && snapshot.collapsing}
            onCollapsed={() => {
              focusIndex.current = index;
              setSnapshot(null);
            }}
            onDelete={() => {
              if (r.deletionRevision) setDeleting({ row: r, index, input: { path: r.path, expectedVersion: r.deletionRevision } });
            }}
          >
            <ContentButton variant="row" data-testid="archive-row" aria-current={r.path === activePath ? "true" : undefined} onClick={() => onOpenArchive(r.path)}>
              <span className="notes-archive-row">
                <span className="notes-archive-row-name">
                  <strong>{r.name}</strong>
                  {r.encodingIssue ? <small className="hu-field-error"> {r.encodingIssue.message}</small> : null}
                </span>
                <span className="notes-archive-row-fields">
                  {defs.map((f) => (
                    <FieldCell key={f.name} row={r} field={f} />
                  ))}
                </span>
                <time className="muted" dateTime={r.updatedAt}>
                  {r.updatedAt.replace("T", " ").replace("Z", "")}
                </time>
              </span>
            </ContentButton>
          </SwipeActionRow>
        ))}
        {visible.length === 0 && !rows.isLoading ? <EmptyState icon={Folder} title={a.noArchives} /> : null}
      </div>
      {deleting ? (
        <SystemDeleteDialog
          capability="archives.delete"
          entries={[{ path: deleting.row.path, input: deleting.input }]}
          onClose={() => setDeleting(null)}
          beforeDelete={async () => {
            setSnapshot({ ...deleting, collapsing: false });
            return true;
          }}
          onSettled={() => setSnapshot((current) => (current?.collapsing ? current : null))}
          onRemoved={() => {
            const gone = deleting.row.path;
            setRemoved((current) => new Map(current).set(gone, deleting.input.expectedVersion));
            setSnapshot({ ...deleting, collapsing: true });
            onArchiveRemoved?.(gone);
          }}
          confirmTestId="archive-row-delete-confirm"
        />
      ) : null}
      {shownDialog === "new" ? (
        <Dialog
          open={dialog === "new"}
          title={a.newArchiveTitle(type?.name ?? "")}
          error={error}
          onClose={close}
          onClosed={resetDialog}
          testId="archive-dialog"
          actions={
            <>
              <Button onClick={close}>{a.cancel}</Button>
              <Button variant="primary" disabled={!name.trim()} data-testid="archive-save" onClick={() => void run(async () => onOpenArchive((await call<ArchiveDto>("archives.create", { type: path, name: name.trim() })).path))}>
                {a.create}
              </Button>
            </>
          }
        >
          <Field label={a.archiveName}>
            <input autoFocus aria-label={a.archiveName} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </Dialog>
      ) : null}
      {dialog === "fields" && type ? (
        <TypeEditorDialog
          type={type}
          error={error}
          onClose={() => {
            close();
            resetDialog();
          }}
          onSave={(v) => run(() => call("archives.types.save", { path, name: type.name, icon: v.icon, fields: v.fields, renames: v.renames }))}
        />
      ) : null}
      {shownDialog === "rename" ? (
        <Dialog
          open={dialog === "rename"}
          title={a.renameType}
          error={error}
          onClose={close}
          onClosed={resetDialog}
          actions={
            <>
              <Button onClick={close}>{a.cancel}</Button>
              <Button
                variant="primary"
                disabled={!name.trim()}
                onClick={() =>
                  void run(async () => {
                    const t = await call<ArchiveTypeDto>("archives.types.save", { path, name: name.trim(), icon: type?.icon, fields: defs });
                    if (t.path !== path) onOpenArchive(t.path);
                  })
                }
              >
                {a.save}
              </Button>
            </>
          }
        >
          <Field label={a.typeName}>
            <input autoFocus aria-label={a.typeName} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </Dialog>
      ) : null}
      {dialog === "delete" ? (
        <SystemDeleteDialog
          capability="archives.types.delete"
          entries={[{ path: path, input: { path: path } }]}
          onClose={() => {
            close();
            resetDialog();
          }}
          onRemoved={onOpenHome}
          confirmTestId="archive-delete-confirm"
        />
      ) : null}
    </section>
  );
}

function FieldCell({ row, field }: { row: ArchiveDto; field: ArchiveFieldDef }) {
  const v = row.fields[field.name];
  const bad = row.invalidFields.find((x) => x.name === field.name);
  if (v === undefined || v === "") return null;
  return (
    <span className={bad ? "notes-archive-invalid" : undefined} title={bad?.reason}>
      <span className="muted">{field.name}</span> {String(v)}
    </span>
  );
}

// ---------------------------------------------------------------- 档案视图
export function ArchiveView({
  path,
  onOpenType,
  onOpenFile,
  onOpenFolder,
  onGone,
  session,
  snapshot,
  autosave,
}: {
  path: string;
  onOpenType(path: string): void;
  onOpenFile(path: string): void;
  onOpenFolder(path: string): void;
  onGone(): void;
  session: DocumentSession;
  snapshot: SessionSnapshot;
  autosave: boolean;
}) {
  const engine = useEngine();
  const rawCall = useArchiveCall();
  const call = async <T,>(capability: string, input: unknown): Promise<T> => {
    if (!(await session.flush({ untilClean: true }))) throw new Error(a.flushFailed);
    return rawCall<T>(capability, input);
  };
  const detail = useCapability<ArchiveDetailDto>("archives.read", { path });
  const types = useCapability<ArchiveTypeDto[]>("archives.types.list", {});
  useRefetchOnFocus(detail.refetch);
  const d = detail.data ?? null;
  const type = d ? ((types.data ?? []).find((t) => t.path === d.type) ?? null) : null;
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "rename" | "move" | "note">(null);
  const [deleting, setDeleting] = useState<ArchiveDeletion | null>(null);
  const [confirmReload, setConfirmReload] = useState(false);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const shownDialog = useRetainedValue(dialog);
  const [menu, setMenu] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLButtonElement | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const close = () => setDialog(null);
  const resetDialog = () => {
    setError(null);
    setName("");
  };
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      close();
    } catch (e) {
      setError(message(e));
    }
  };
  if (detail.isError && !d)
    return (
      <section className="notes-document-area notes-archive-view">
        <EmptyState icon={Folder} title={a.notFound} />
      </section>
    );
  if (!d) return <p>{a.loading}</p>;
  if (d.encodingIssue)
    return (
      <section className="notes-document-area notes-archive-view" data-testid="archive-view" tabIndex={-1} data-detail-focus>
        <ContentButton variant="link" onClick={() => onOpenType(d.type)}>
          {folderName(d.type)}
        </ContentButton>
        <h2>{d.name}</h2>
        <p>{d.encodingIssue.path}</p>
        <EncodingConversion
          path={d.encodingIssue.path}
          onConverted={() => {
            session.notifyExternalChange();
            void detail.refetch();
          }}
        />
      </section>
    );

  const save = async (patch: { fields?: Record<string, unknown>; removeKeys?: string[] }) => {
    try {
      setError(null);
      return await session.writeFields(async (version, submit, signal) => {
        const expectedVersion = version || d.version;
        if (d.version && expectedVersion !== d.version) {
          // 正文保存可以推进版本。若正在编辑的字段也被改动，仍交给用户处理冲突。
          const current = await engine.call<ArchiveDetailDto>("archives.read", { path: d.path }, { signal });
          if (current.version !== expectedVersion || patch.removeKeys?.length || Object.keys(patch.fields ?? {}).some((key) => !Object.is(current.fields[key], d.fields[key]))) {
            throw new Error("档案字段已被修改，请重新确认后保存");
          }
        }
        await submit((signal) => rawCall("archives.update", { path: d.path, ...(expectedVersion ? { expectedVersion } : {}), ...patch }, signal));
      });
    } catch (e) {
      setError(message(e));
      await detail.refetch();
      return false;
    }
  };
  const resolveBodyConflict = async (action: "reload" | "discard" | "keepMine") => {
    setError(null);
    setConfirmReload(false);
    try {
      if (action === "keepMine") await session.keepMine();
      else if (!(await (action === "discard" ? session.discardEditsAndReload() : session.load()))) return;
      await detail.refetch();
    } catch (e) {
      session.setError(message(e));
    }
  };
  const defs = type?.fields ?? [];
  const draft = snapshot.draft;
  return (
    <section className="notes-document-area notes-archive-view" data-testid="archive-view" tabIndex={-1} data-detail-focus>
      <header className="notes-archive-head">
        <div>
          <ContentButton variant="link" onClick={() => onOpenType(d.type)} data-testid="archive-category-link">
            {folderName(d.type)}
          </ContentButton>
          <h2>{d.name}</h2>
        </div>
        <IconButton ref={setMenuAnchor} icon={MoreHorizontal} label={a.more} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)} />
        <ActionMenu
          anchor={menuAnchor}
          align="end"
          open={menu}
          onOpenChange={setMenu}
          label={a.more}
          items={[
            {
              id: "rename",
              label: a.rename,
              run: () => {
                setName(d.name);
                setDialog("rename");
              },
            },
            {
              id: "move",
              label: a.moveToType,
              run: () => {
                setTarget((types.data ?? []).find((t) => t.path !== d.type)?.path ?? "");
                setDialog("move");
              },
            },
            {
              id: "delete",
              label: a.deleteArchive,
              tone: "danger",
              disabled: !d.deletionRevision,
              run: () => {
                if (d.deletionRevision) setDeleting({ path: d.path, expectedVersion: d.deletionRevision });
              },
            },
          ]}
        />
      </header>
      {snapshot.state === "conflict" ? (
        <Banner
          tone="danger"
          action={
            confirmReload ? (
              <>
                <Button variant="danger" onClick={() => void resolveBodyConflict("discard")}>
                  {n.discardReload}
                </Button>
                <Button onClick={() => setConfirmReload(false)}>{n.keepEditing}</Button>
              </>
            ) : (
              <>
                <Button onClick={() => void resolveBodyConflict("keepMine")}>{n.keepMine}</Button>
                <Button onClick={() => (snapshot.hasUnsaved ? setConfirmReload(true) : void resolveBodyConflict("reload"))}>{t.reload}</Button>
              </>
            )
          }
        >
          {confirmReload ? n.discardReloadHint : t.conflict}
        </Banner>
      ) : null}
      {draft ? (
        <Banner
          tone="blue"
          action={
            <>
              <Button variant="primary" data-testid="note-draft-restore" onClick={() => session.restoreDraft()}>
                {n.restoreDraft}
              </Button>
              <Button onClick={() => session.discardDraft()}>{n.discardDraft}</Button>
            </>
          }
        >
          {n.draftFound(draft.savedAt.replace("T", " ").slice(0, 16))}
        </Banner>
      ) : null}
      {error || snapshot.flushError ? (
        <div role="alert" className="hu-field-error">
          {error ?? snapshot.flushError}
        </div>
      ) : null}
      <h3>{a.fields}</h3>
      {defs.length === 0 ? <p className="small muted">{a.noFields}</p> : null}
      <div className="notes-archive-fields" data-testid="archive-fields">
        {defs.map((f) => (
          <FieldInput key={`${d.path}:${f.name}:${String(d.fields[f.name] ?? "")}`} def={f} value={d.fields[f.name]} problem={d.invalidFields.find((x) => x.name === f.name)?.reason} onCommit={(v) => save({ fields: { [f.name]: v } })} />
        ))}
      </div>
      {d.undefinedFields.length > 0 ? (
        <>
          <h3>{a.undefinedFields}</h3>
          <p className="small muted">{a.undefinedHint}</p>
          <div className="archive-undefined" data-testid="archive-undefined">
            {d.undefinedFields.map((k) => (
              <div key={k} className="row">
                <code>{k}</code>
                <IconButton icon={Trash2} label={a.removeKey(k)} onClick={() => void save({ removeKeys: [k] })} />
              </div>
            ))}
          </div>
        </>
      ) : null}
      <h3>{a.body}</h3>
      {snapshot.loaded ? <BodyEditor key={d.path} path={d.path} session={session} text={snapshot.text} /> : null}
      {!autosave ? (
        <Button disabled={!snapshot.loaded} data-testid="archive-save" onClick={() => void session.flush()}>
          {t.save}
        </Button>
      ) : null}
      <h3>
        {a.files}
        <span className="notes-archive-actions">
          <Button icon={FilePlus2} onClick={() => setDialog("note")} data-testid="archive-new-note">
            {a.newNote}
          </Button>
          <Button icon={Paperclip} onClick={() => fileInput.current?.click()} data-testid="archive-add-file">
            {a.addFile}
          </Button>
          <input
            ref={fileInput}
            type="file"
            hidden
            data-testid="archive-file-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              void f.arrayBuffer().then((buf) => {
                let bin = "";
                for (const b of new Uint8Array(buf)) bin += String.fromCharCode(b);
                return run(() => call("archives.addFile", { path: d.path, name: f.name, dataBase64: btoa(bin) }));
              });
            }}
          />
        </span>
      </h3>
      {d.files.length === 0 ? <p className="small muted">{a.noFiles}</p> : null}
      <div className="archive-files" data-testid="archive-files">
        {d.files.map((f) => (
          <ContentButton key={f.path} variant="row" data-testid="archive-file" onClick={() => (f.kind === "folder" ? onOpenFolder(f.path) : onOpenFile(f.path))}>
            <span className="notes-link-row">
              {f.kind === "folder" ? <Folder size={15} aria-hidden /> : <FileText size={15} aria-hidden />}
              <span>{f.name}</span>
              <Badge>{f.kind === "note" ? "笔记" : f.kind === "folder" ? "文件夹" : "附件"}</Badge>
            </span>
          </ContentButton>
        ))}
      </div>
      <h3>{a.outgoing}</h3>
      {d.outgoing.length === 0 ? <p className="small muted">{a.noOutgoing}</p> : null}
      {d.outgoing.map((l, i) => (
        <ContentButton key={`${l.target}:${i}`} variant="row" data-testid="archive-outgoing" disabled={!l.exists} onClick={() => onOpenFile(l.target)}>
          <span className="notes-link-row">
            <ArrowUpRight size={15} aria-hidden />
            <span>{l.target}</span>
            {l.exists ? null : <Badge tone="warning">不存在</Badge>}
          </span>
        </ContentButton>
      ))}
      <h3>{a.backlinks}</h3>
      {d.backlinks.length === 0 ? <p className="small muted">{a.noBacklinks}</p> : null}
      {d.backlinks.map((b) => (
        <ContentButton key={b.path} variant="row" data-testid="archive-backlink" onClick={() => onOpenFile(b.path)}>
          <span className="notes-link-row">
            <FileText size={15} aria-hidden />
            <span>{b.title}</span>
            <small className="muted">{b.path}</small>
          </span>
        </ContentButton>
      ))}

      {shownDialog === "rename" ? (
        <Dialog
          open={dialog === "rename"}
          title={a.rename}
          error={error}
          onClose={close}
          onClosed={resetDialog}
          actions={
            <>
              <Button onClick={close}>{a.cancel}</Button>
              <Button variant="primary" disabled={!name.trim()} data-testid="archive-rename-save" onClick={() => void run(async () => onOpenFolder((await call<ArchiveDto>("archives.update", { path: d.path, name: name.trim() })).path))}>
                {a.save}
              </Button>
            </>
          }
        >
          <Field label={a.newName}>
            <input autoFocus aria-label={a.newName} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </Dialog>
      ) : null}
      {shownDialog === "move" ? (
        <Dialog
          open={dialog === "move"}
          title={a.moveToType}
          error={error}
          onClose={close}
          onClosed={resetDialog}
          actions={
            <>
              <Button onClick={close}>{a.cancel}</Button>
              <Button variant="primary" disabled={!target} data-testid="archive-move-save" onClick={() => void run(async () => onOpenFolder((await call<ArchiveDto>("archives.move", { path: d.path, type: target })).path))}>
                {a.save}
              </Button>
            </>
          }
        >
          <Field label={a.targetType}>
            <Select aria-label={a.targetType} value={target} onChange={(e) => setTarget(e.target.value)}>
              {(types.data ?? [])
                .filter((t) => t.path !== d.type)
                .map((t) => (
                  <option key={t.path} value={t.path}>
                    {t.name}
                  </option>
                ))}
            </Select>
          </Field>
        </Dialog>
      ) : null}
      {deleting ? <SystemDeleteDialog capability="archives.delete" entries={[{ path: deleting.path, input: deleting }]} onClose={() => setDeleting(null)} onRemoved={onGone} confirmTestId="archive-delete-confirm" /> : null}
      {shownDialog === "note" ? (
        <Dialog
          open={dialog === "note"}
          title={a.newNote}
          error={error}
          onClose={close}
          onClosed={resetDialog}
          actions={
            <>
              <Button onClick={close}>{a.cancel}</Button>
              <Button
                variant="primary"
                disabled={!name.trim()}
                data-testid="archive-note-save"
                onClick={() => void run(async () => onOpenFile((await call<{ path: string }>("notes.create", { name: name.trim(), folder: d.path.replace(/\/$/, "") })).path))}
              >
                {a.create}
              </Button>
            </>
          }
        >
          <Field label={a.noteName}>
            <input autoFocus aria-label={a.noteName} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </Dialog>
      ) : null}
    </section>
  );
}

/** 字段输入：就地编辑，失焦后保存；不合法的值标红并显示原因。 */
function FieldInput({ def, value, problem, onCommit }: { def: ArchiveFieldDef; value: unknown; problem?: string | undefined; onCommit(v: string): Promise<unknown> }) {
  const [v, setV] = useState(value === undefined || value === null ? "" : String(value));
  return (
    <Field label={def.name} error={problem ?? null}>
      <input
        aria-label={def.name}
        data-testid="archive-field"
        aria-invalid={problem ? true : undefined}
        type={def.type === "date" ? "text" : def.type === "number" ? "text" : "text"}
        placeholder={def.type === "date" ? "YYYY-MM-DD" : def.type === "url" ? "https://" : ""}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          if (v !== (value === undefined || value === null ? "" : String(value))) void onCommit(v);
        }}
      />
    </Field>
  );
}

/** 只编辑正文，整个文件仍由共享会话负责版本、草稿和串行保存。 */
function BodyEditor({ path, session, text }: { path: string; session: DocumentSession; text: string }) {
  const refs = useReferenceIndex();
  const port = useRef<RichEditorPort | null>(null);
  const detach = useRef<(() => void) | undefined>(undefined);
  const onPort = useCallback(
    (editor: RichEditorPort | null) => {
      detach.current?.();
      port.current = editor;
      detach.current = editor ? session.attachDrainer(() => editor.flush()) : undefined;
    },
    [session],
  );
  return (
    <div
      className="notes-archive-body"
      data-testid="archive-body"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          void port.current?.flush().catch((error: unknown) => session.setError(message(error)));
        }
      }}
    >
      <Suspense fallback={null}>
        <CompactInput
          id={`archive:${path}`}
          value={splitDocument(text).body.replace(/^\r?\n/, "")}
          pages={refs.pages}
          referenceSearch={refs.search}
          placeholder={a.body}
          onPort={onPort}
          onChange={(body) => {
            const current = session.currentText();
            const leading = /^\r?\n/.exec(splitDocument(current).body)?.[0] ?? "";
            session.setText(replaceBody(current, leading + body));
          }}
        />
      </Suspense>
    </div>
  );
}
