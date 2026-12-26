import { ContentButton } from "@huhu/ui/controls";
import { useWorkbenchTimeZone, SystemDeleteDialog } from "@huhu/workbench";
import type { ArchiveDto, ArchiveFieldDef, ArchiveTypeDto } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { ActionMenu, Button, Dialog, EmptyState, Field, IconButton, SearchBox, useRetainedValue } from "@huhu/ui";
import { SwipeActionRow } from "@huhu/ui/swipe-row";
import { useCapability } from "@huhu/workbench";
import { Folder, ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EncodingConversion } from "../viewers/EncodingConversion.js";
import { archiveIcon } from "./icons.js";
import { a } from "./i18n.js";
import { folderName } from "./route.js";
import { useArchiveChange } from "./typeChange.js";
import { TypeEditorDialog } from "./TypeEditorDialog.js";
import { type ArchiveDeletion, message, useArchiveCall, useRefetchOnFocus } from "./archive-view-lifecycle.js";

const deletionUnavailable = "无法安全地将此档案移到回收站";

type RowDeletion = { row: ArchiveDto; index: number; input: ArchiveDeletion };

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
  const { zone } = useWorkbenchTimeZone();
  const call = useArchiveCall();
  const changeArchive = useArchiveChange();
  const types = useCapability<ArchiveTypeDto[]>("archives.types.list", {});
  const [query, setQuery] = useState("");
  const rows = useCapability<ArchiveDto[]>("archives.list", {
    type: path,
    ...(query.trim() ? { query: query.trim() } : {}),
  });
  useRefetchOnFocus(() => (void types.refetch(), void rows.refetch()));
  const type = (types.data ?? []).find((t) => t.path === path) ?? null;
  const [dialog, setDialog] = useState<null | "new" | "fields" | "rename" | "delete">(null);
  const [editingType, setEditingType] = useState(false);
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
  const visible = (rows.data ?? []).filter(
    (row) => row.path !== snapshot?.row.path && removed.get(row.path) !== row.deletionRevision,
  );
  if (snapshot) visible.splice(snapshot.index, 0, snapshot.row);
  useEffect(() => {
    // The native modal can still own focus when the row finishes collapsing.
    if (deleting || snapshot || focusIndex.current === null) return;
    const faces = listRef.current?.querySelectorAll<HTMLElement>('[data-testid="archive-row"]');
    const neighbour = faces?.[Math.min(focusIndex.current, faces.length - 1)];
    (neighbour ?? listRef.current?.closest("section")?.querySelector<HTMLElement>("input[type=search], input"))?.focus({
      preventScroll: true,
    });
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
            <h2 title={type?.name ?? folderName(path)}>{type?.name ?? folderName(path)}</h2>
            <p className="small muted">{a.archiveCount(type?.count ?? 0)}</p>
          </div>
        </div>
        <div className="notes-archive-actions" role="group" aria-label="档案类型操作">
          <IconButton
            icon={Plus}
            active
            label={a.newArchive}
            disabled={Boolean(type?.encodingIssue)}
            onClick={() => setDialog("new")}
            data-testid="archive-new"
          />
          <IconButton
            icon={Pencil}
            label={a.editFieldsTitle}
            disabled={Boolean(type?.encodingIssue)}
            onClick={() => setDialog("fields")}
            data-testid="archive-edit-fields"
          />
          <IconButton
            ref={setMenuAnchor}
            icon={ChevronDown}
            label={a.more}
            aria-haspopup="menu"
            aria-expanded={menu}
            active={menu}
            onClick={() => setMenu(!menu)}
          />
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
                icon: Pencil,
                run: () => {
                  setName(type?.name ?? "");
                  setDialog("rename");
                },
              },
              { id: "delete", label: a.deleteType, icon: Trash2, tone: "danger", run: () => setDialog("delete") },
            ]}
          />
        </div>
        <SearchBox value={query} onChange={setQuery} placeholder={a.search} />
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
      {rows.error && (
        <p role="alert" className="hu-field-error">
          {rows.error.message}
        </p>
      )}
      <div ref={listRef} className="notes-archive-rows" role="list" aria-label={a.homeTitle}>
        {visible.map((r, index) => (
          <SwipeActionRow
            key={r.path}
            role="listitem"
            variant="divided"
            moreAction="delete"
            selected={r.path === activePath}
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
              if (r.deletionRevision)
                setDeleting({ row: r, index, input: { path: r.path, expectedVersion: r.deletionRevision } });
            }}
          >
            <ContentButton
              variant="selectable"
              data-testid="archive-row"
              aria-current={r.path === activePath ? "true" : undefined}
              onClick={() => onOpenArchive(r.path)}
            >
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
                  {formatVaultInstant(r.updatedAt, zone)}
                </time>
              </span>
            </ContentButton>
          </SwipeActionRow>
        ))}
        {visible.length === 0 && !rows.isLoading && !rows.error ? (
          <EmptyState icon={Folder} title={query.trim() ? "没有匹配的档案" : a.noArchives} />
        ) : null}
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
              <Button
                variant="primary"
                disabled={!name.trim()}
                data-testid="archive-save"
                onClick={() =>
                  void run(async () =>
                    onOpenArchive((await call<ArchiveDto>("archives.create", { type: path, name: name.trim() })).path),
                  )
                }
              >
                {a.create}
              </Button>
            </>
          }
        >
          <Field label={a.archiveName}>
            <input autoFocus aria-label={a.archiveName} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          {type && (
            <Button icon={Pencil} variant="ghost" onClick={() => setEditingType(true)}>
              {a.editFieldsTitle}
            </Button>
          )}
          {type && editingType && (
            <TypeEditorDialog
              type={type}
              error={error}
              onClose={() => {
                setEditingType(false);
                setError(null);
              }}
              onSave={async (v) => {
                try {
                  await changeArchive(path, () => call<ArchiveTypeDto>("archives.types.save", { path, ...v }));
                  setEditingType(false);
                  setError(null);
                } catch (failure) {
                  setError(message(failure));
                }
              }}
            />
          )}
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
          onSave={(v) =>
            run(() => changeArchive(path, () => call<ArchiveTypeDto>("archives.types.save", { path, ...v })))
          }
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
                  void run(() =>
                    changeArchive(path, () =>
                      call<ArchiveTypeDto>("archives.types.save", {
                        path,
                        name: name.trim(),
                        icon: type?.icon,
                        fields: defs,
                      }),
                    ),
                  )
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
