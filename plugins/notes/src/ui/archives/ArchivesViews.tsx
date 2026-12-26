import { ContentButton } from "@huhu/ui/controls";
import { useWorkbenchTimeZone, SystemDeleteDialog } from "@huhu/workbench";
import type { ArchiveDetailDto, ArchiveDto, ArchiveTypeDto } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  RowActions,
  Badge,
  Banner,
  Button,
  Dialog,
  EmptyState,
  Field,
  IconButton,
  Select,
  useRetainedValue,
} from "@huhu/ui";
import { useCapability, useEngine } from "@huhu/workbench";
import { ArrowUpRight, FileText, Folder, FolderInput, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import type { DocumentSession, SessionSnapshot } from "../documents/DocumentSession.js";
import { useNoteWriteAccess } from "../documents/useDocumentSession.js";
import { n, t } from "../i18n.js";
import { EncodingConversion } from "../viewers/EncodingConversion.js";
import { ArchiveShelf, type ArchiveDirectory } from "./ArchiveShelf.js";
import { ArchiveValuesDialog, type ValuePatch } from "./ArchiveValues.js";
import { useArchiveWrite } from "./useArchiveWrite.js";
import { a } from "./i18n.js";
import { folderName } from "./route.js";
import { useArchiveChange } from "./typeChange.js";
import { TypeEditorDialog } from "./TypeEditorDialog.js";
import { ArchiveBodyEditor } from "./ArchiveBodyEditor.js";
import { ArchiveRecordFields } from "./ArchiveRecordFields.js";
import { type ArchiveDeletion, message, useArchiveCall, useRefetchOnFocus } from "./archive-view-lifecycle.js";

// ---------------------------------------------------------------- 档案视图
export function ArchiveView({
  path,
  onOpenType,
  onOpenFile,
  directory,
  onOpenFolder,
  onGone,
  session,
  snapshot,
  autosave,
}: {
  path: string;
  onOpenType(path: string): void;
  onOpenFile(path: string): void;
  directory: ArchiveDirectory;
  onOpenFolder(path: string): void;
  onGone(): void;
  session: DocumentSession;
  snapshot: SessionSnapshot;
  autosave: boolean;
}) {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const rawCall = useArchiveCall();
  const canWrite = useArchiveWrite();
  const { notice, retry } = useNoteWriteAccess(session);
  const changeArchive = useArchiveChange();
  const relocate = (capability: "archives.update" | "archives.move", input: { name: string } | { type: string }) =>
    changeArchive(path, () => rawCall<ArchiveDto>(capability, { path, ...input }), onOpenFolder);
  const detail = useCapability<ArchiveDetailDto>("archives.read", { path });
  const types = useCapability<ArchiveTypeDto[]>("archives.types.list", {});
  useRefetchOnFocus(detail.refetch);
  const d = detail.data ?? null;
  const type = d ? ((types.data ?? []).find((t) => t.path === d.type) ?? null) : null;
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "rename" | "move" | "fields" | "values">(null);
  const [deleting, setDeleting] = useState<ArchiveDeletion | null>(null);
  const [confirmReload, setConfirmReload] = useState(false);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const shownDialog = useRetainedValue(dialog);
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
      <section
        className="notes-document-area notes-archive-view"
        data-testid="archive-view"
        tabIndex={-1}
        data-detail-focus
      >
        <ContentButton variant="link" onClick={() => onOpenType(d.type)}>
          {folderName(d.type)}
        </ContentButton>
        <h2 title={d.name}>{d.name}</h2>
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

  const save = async (baseline: ArchiveDetailDto, patch: ValuePatch) => {
    try {
      setError(null);
      const saved = await session.writeFields(async (version, submit, signal) => {
        const expectedVersion = version || baseline.version;
        if (expectedVersion !== baseline.version) {
          // 正文保存可以推进版本。若正在编辑的字段也被改动，仍交给用户处理冲突。
          const current = await engine.call<ArchiveDetailDto>("archives.read", { path: d.path }, { signal });
          if (
            current.version !== expectedVersion ||
            patch.removeKeys.length ||
            Object.keys(patch.fields).some((key) => !Object.is(current.fields[key], baseline.fields[key]))
          ) {
            throw new Error("档案字段已被修改，请重新确认后保存");
          }
        }
        await submit((signal) =>
          rawCall(
            "archives.update",
            { path: d.path, ...(expectedVersion ? { expectedVersion } : {}), ...patch },
            signal,
          ),
        );
      });
      if (!saved) setError(session.getSnapshot().flushError ?? a.flushFailed);
      return saved;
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
  const editable = !type?.encodingIssue && canWrite("archives.update");
  const draft = snapshot.draft;
  return (
    <section
      className="notes-document-area notes-archive-view"
      data-testid="archive-view"
      tabIndex={-1}
      data-detail-focus
    >
      <div className="notes-record-layout">
        <article className="notes-record-details">
          <header className="notes-archive-head">
            <div>
              <ContentButton variant="link" onClick={() => onOpenType(d.type)} data-testid="archive-category-link">
                {folderName(d.type)}
              </ContentButton>
              {type && (
                <IconButton
                  controlSize="compact"
                  icon={Pencil}
                  label={a.editFieldsTitle}
                  data-testid="archive-record-type"
                  disabled={!!type.encodingIssue || !canWrite("archives.types.save")}
                  onClick={() => setDialog("fields")}
                />
              )}
              <h2 title={d.name}>{d.name}</h2>
              <small className="muted" title={d.path}>
                {d.path}
              </small>
            </div>
            <RowActions
              label={a.more}
              items={[
                {
                  id: "rename",
                  label: a.rename,
                  icon: Pencil,
                  run: () => {
                    setName(d.name);
                    setDialog("rename");
                  },
                },
                {
                  id: "move",
                  label: a.moveToType,
                  icon: FolderInput,
                  run: () => {
                    setTarget((types.data ?? []).find((t) => t.path !== d.type)?.path ?? "");
                    setDialog("move");
                  },
                },
                {
                  id: "delete",
                  label: a.deleteArchive,
                  icon: Trash2,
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
                    <Button disabled={!!notice} onClick={() => void resolveBodyConflict("keepMine")}>
                      {n.keepMine}
                    </Button>
                    <Button
                      onClick={() =>
                        snapshot.hasUnsaved ? setConfirmReload(true) : void resolveBodyConflict("reload")
                      }
                    >
                      {t.reload}
                    </Button>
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
                  <Button
                    variant="primary"
                    data-testid="note-draft-restore"
                    disabled={!!notice}
                    onClick={() => session.restoreDraft()}
                  >
                    {n.restoreDraft}
                  </Button>
                  <Button onClick={() => session.discardDraft()}>{n.discardDraft}</Button>
                </>
              }
            >
              {n.draftFound(formatVaultInstant(draft.savedAt, zone))}
            </Banner>
          ) : null}
          {error || snapshot.flushError ? (
            <div role="alert" className="hu-field-error">
              {error ?? snapshot.flushError}
            </div>
          ) : null}
          <ArchiveRecordFields record={d} definitions={defs} editable={editable} onEdit={() => setDialog("values")} />
          <h3>{a.body}</h3>
          {notice && (
            <Banner tone="blue" action={retry && <Button onClick={retry}>重试</Button>}>
              {notice}
            </Banner>
          )}
          {snapshot.loaded ? (
            <ArchiveBodyEditor key={d.path} path={d.path} session={session} text={snapshot.text} readOnly={!!notice} />
          ) : null}
          {!autosave ? (
            <Button
              disabled={!snapshot.loaded || !!notice || snapshot.writeUnconfirmed}
              data-testid="archive-save"
              onClick={() => void session.flush()}
            >
              {t.save}
            </Button>
          ) : null}
          <h3>{a.outgoing}</h3>
          {d.outgoing.length === 0 ? <p className="small muted">{a.noOutgoing}</p> : null}
          {d.outgoing.map((l, i) => (
            <Button
              key={`${l.target}:${i}`}
              variant="ghost"
              layout="item"
              icon={ArrowUpRight}
              title={l.target}
              data-testid="archive-outgoing"
              disabled={!l.exists}
              onClick={() => onOpenFile(l.target)}
            >
              <span>{l.target}</span>
              {l.exists ? null : <Badge tone="warning">不存在</Badge>}
            </Button>
          ))}
          <h3>{a.backlinks}</h3>
          {d.backlinks.length === 0 ? <p className="small muted">{a.noBacklinks}</p> : null}
          {d.backlinks.map((b) => (
            <Button
              key={b.path}
              variant="ghost"
              layout="preview"
              icon={FileText}
              data-testid="archive-backlink"
              onClick={() => onOpenFile(b.path)}
            >
              <span>
                <strong>{b.title}</strong>
                <small>{b.path}</small>
              </span>
            </Button>
          ))}
        </article>
        <ArchiveShelf key={d.path} record={d} directory={directory} session={session} />
      </div>
      {dialog === "values" && (
        <ArchiveValuesDialog
          record={d}
          defs={defs}
          disabled={!editable}
          error={error ?? snapshot.flushError}
          onClose={() => {
            close();
            resetDialog();
          }}
          onSave={save}
        />
      )}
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
              <Button
                variant="primary"
                disabled={!name.trim()}
                data-testid="archive-rename-save"
                onClick={() => void run(() => relocate("archives.update", { name: name.trim() }))}
              >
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
              <Button
                variant="primary"
                disabled={!target}
                data-testid="archive-move-save"
                onClick={() => void run(() => relocate("archives.move", { type: target }))}
              >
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
      {deleting ? (
        <SystemDeleteDialog
          capability="archives.delete"
          entries={[{ path: deleting.path, input: deleting }]}
          onClose={() => setDeleting(null)}
          onRemoved={onGone}
          confirmTestId="archive-delete-confirm"
        />
      ) : null}
      {dialog === "fields" && type && (
        <TypeEditorDialog
          type={type}
          error={error}
          onClose={() => {
            close();
            resetDialog();
          }}
          onSave={(v) =>
            run(() =>
              changeArchive(d.type, async () => {
                const updated = await rawCall<ArchiveTypeDto>("archives.types.save", { path: d.type, ...v });
                if (updated.path === d.type) session.notifyExternalChange();
                return updated;
              }),
            )
          }
        />
      )}
    </section>
  );
}
