import { Button, Dialog, DialogPresence } from "@huhu/ui";
import type { EngineClient } from "@huhu/workbench";
import type { Dispatch, SetStateAction } from "react";
import type { FileDocument, FileEntry, FileSession } from "../shared/files.js";
import type { TransferRequest } from "../shared/transfers.js";
import { ArchiveTools } from "./ArchiveTools.js";
import { ClientFileUpload } from "./ClientFileUpload.js";
import { CreateFileEntryDialog } from "./CreateFileEntryDialog.js";
import { FileBackendDialog } from "./FileBackendDialog.js";
import { FilePropertiesDialog } from "./FilePropertiesDialog.js";
import { RemoteCopyDialog } from "./RemoteCopyDialog.js";
import { RemoteFilePreviewDrawer } from "./RemoteFilePreviewDrawer.js";
import { RemoteTextEditor, type TextDraft } from "./RemoteTextEditor.js";
import { bridge, join, type Pending } from "./file-panel-contract.js";
import { t } from "./i18n.js";

type StateSetter<T> = Dispatch<SetStateAction<T>>;
interface FilePanelDialogsProps<Intent extends { names: string[] }> {
  session: FileSession;
  fileSessionId: string;
  cwd: string;
  directoryKey: string;
  previewKey: string;
  engine: EngineClient;
  ready: boolean;
  connected: boolean;
  desktop: boolean;
  queuedTransfers: boolean;
  busy: boolean;
  error: string | null;
  folderDialog: boolean;
  folder: string;
  setFolder(value: string): void;
  showFolderDialog(value: boolean): void;
  uploadDialog: boolean;
  upFrom: string;
  setUpFrom(value: string): void;
  showUploadDialog(value: boolean): void;
  pending: Pending | null;
  setPending(value: Pending | null): void;
  field: string;
  setField(value: string): void;
  downloadForm: string;
  renameForm: string;
  preview: { serial: number; path: string; name: string } | null;
  setPreview(value: null): void;
  propertyPath: string | undefined;
  setPropertyPath(value: string | undefined): void;
  creating: { kind: "file" | "link"; directory: string } | undefined;
  setCreating(value: undefined): void;
  document: FileDocument | undefined;
  setDocument(value: undefined): void;
  drafts: ReadonlyMap<string, TextDraft>;
  setDrafts: StateSetter<ReadonlyMap<string, TextDraft>>;
  copyEntry: { name: string; path: string } | undefined;
  setCopyEntry(value: undefined): void;
  archiveOpen: { name?: string } | undefined;
  setArchiveOpen(value: undefined): void;
  entries: FileEntry[] | null;
  backendOpen: boolean;
  setBackendOpen(value: boolean): void;
  removeSelected: Intent | undefined;
  setRemoveSelected: StateSetter<Intent | undefined>;
  deleteSelected(intent: Intent): Promise<void>;
  call<T>(capability: string, input: Record<string, unknown>): Promise<T>;
  load(dir: string): Promise<string | undefined>;
  attempt(what: string, run: (overwrite: boolean) => Promise<unknown>, after?: () => void): Promise<void>;
  enqueue(input: TransferRequest, after?: () => void): Promise<boolean>;
}

/** Controlled mutation, preview and editor presentations; original presence keys and operation callbacks. */
export function FilePanelDialogs<Intent extends { names: string[] }>({
  session,
  fileSessionId,
  cwd,
  directoryKey,
  previewKey,
  engine,
  ready,
  connected,
  desktop,
  queuedTransfers,
  busy,
  error,
  folderDialog,
  folder,
  setFolder,
  showFolderDialog,
  uploadDialog,
  upFrom,
  setUpFrom,
  showUploadDialog,
  pending,
  setPending,
  field,
  setField,
  downloadForm,
  renameForm,
  preview,
  setPreview,
  propertyPath,
  setPropertyPath,
  creating,
  setCreating,
  document,
  setDocument,
  drafts,
  setDrafts,
  copyEntry,
  setCopyEntry,
  archiveOpen,
  setArchiveOpen,
  entries,
  backendOpen,
  setBackendOpen,
  removeSelected,
  setRemoveSelected,
  deleteSelected,
  call,
  load,
  attempt,
  enqueue,
}: FilePanelDialogsProps<Intent>) {
  const folderControls = (
    <form
      className="ssh-files-form"
      onSubmit={(ev) => {
        ev.preventDefault();
        void attempt(
          folder.trim(),
          () => call("ssh.sftp.mkdir", { path: join(cwd, folder.trim()) }),
          () => {
            setFolder("");
            showFolderDialog(false);
          },
        );
      }}
    >
      <input
        className="hu-input"
        aria-label={t.files.folderName}
        data-testid="files-folder"
        placeholder={t.files.folderName}
        value={folder}
        autoFocus
        onChange={(ev) => setFolder(ev.target.value)}
      />
      <Button type="submit" variant="primary" disabled={!ready || !folder.trim() || folder.includes("/") || busy}>
        {t.files.newFolder}
      </Button>
    </form>
  );
  const uploadControls = desktop ? (
    <form
      className="ssh-files-form"
      onSubmit={(ev) => {
        ev.preventDefault();
        const name = upFrom.split(/[\\/]/).pop() ?? "";
        if (queuedTransfers) {
          void enqueue(
            {
              source: { kind: "local", path: upFrom.trim() },
              target: { kind: "remote", path: join(cwd, name), fileSessionId },
            },
            () => {
              setUpFrom("");
              showUploadDialog(false);
            },
          );
          return;
        }
        void attempt(
          name,
          (o) => call("ssh.sftp.upload", { localPath: upFrom.trim(), remotePath: join(cwd, name), overwrite: o }),
          () => setUpFrom(""),
        );
      }}
    >
      <input
        className="hu-input"
        aria-label={t.files.uploadFrom}
        data-testid="files-upload-from"
        placeholder={t.files.uploadFrom}
        value={upFrom}
        onChange={(ev) => setUpFrom(ev.target.value)}
      />
      {bridge().pickOpenPath ? (
        <Button
          type="button"
          onClick={() =>
            void bridge()
              .pickOpenPath?.("file")
              .then((p) => {
                if (p) setUpFrom(p);
              })
          }
        >
          {t.files.choose}
        </Button>
      ) : null}
      <Button type="submit" variant="primary" disabled={!ready || !upFrom.trim() || busy} data-testid="files-upload-go">
        {t.files.uploadTo}
      </Button>
    </form>
  ) : ready && cwd.startsWith("/") ? (
    <ClientFileUpload
      session={session}
      directory={cwd}
      onUploaded={async () => {
        await load(cwd);
      }}
    />
  ) : null;

  const closePending = () => {
    if (!busy) setPending(null);
  };

  return (
    <>
      <DialogPresence key={previewKey}>
        {(presentation) =>
          preview && (
            <RemoteFilePreviewDrawer
              key={preview.serial}
              engine={engine}
              fileSessionId={fileSessionId}
              path={preview.path}
              name={preview.name}
              presentation={presentation}
              onClose={() => setPreview(null)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          propertyPath && (
            <FilePropertiesDialog
              presentation={presentation}
              session={session}
              path={propertyPath}
              onClose={() => setPropertyPath(undefined)}
              onSaved={() => void load(cwd)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          creating && (
            <CreateFileEntryDialog
              presentation={presentation}
              session={session}
              {...creating}
              onClose={() => setCreating(undefined)}
              onSaved={() => {
                setCreating(undefined);
                void load(cwd);
              }}
            />
          )
        }
      </DialogPresence>
      <DialogPresence key={JSON.stringify(["overwrite", fileSessionId, ready])}>
        {(presentation) =>
          ready && pending?.kind === "overwrite" ? (
            <Dialog
              {...presentation}
              title={t.files.overwrite(pending.what)}
              testId="files-overwrite"
              error={error}
              onClose={closePending}
              actions={
                <>
                  <Button onClick={closePending} data-testid="files-overwrite-no">
                    {t.files.cancel}
                  </Button>
                  <Button variant="danger" onClick={() => void pending.retry()} data-testid="files-overwrite-yes">
                    {t.files.overwriteYes}
                  </Button>
                </>
              }
            >
              <p>{t.files.overwrite(pending.what)}</p>
            </Dialog>
          ) : null
        }
      </DialogPresence>
      <DialogPresence key={JSON.stringify(["delete", fileSessionId, ready])}>
        {(presentation) =>
          ready && pending?.kind === "delete" ? (
            <Dialog
              {...presentation}
              title={t.files.confirmDelete(pending.name)}
              testId="files-delete-dialog"
              error={error}
              onClose={closePending}
              actions={
                <>
                  <Button onClick={closePending}>{t.files.cancel}</Button>
                  <Button
                    variant="danger"
                    onClick={() => void attempt(pending.name, () => call("ssh.sftp.delete", { path: pending.path }))}
                    data-testid="files-delete-yes"
                  >
                    {t.files.delete}
                  </Button>
                </>
              }
            >
              <p>{pending.name}</p>
            </Dialog>
          ) : null
        }
      </DialogPresence>
      <DialogPresence key={JSON.stringify(["download", fileSessionId, ready])}>
        {(presentation) =>
          ready && pending?.kind === "download" ? (
            <Dialog
              {...presentation}
              title={`${t.files.download} ${pending.name}`}
              error={error}
              onClose={closePending}
              actions={
                <>
                  <Button type="button" onClick={closePending}>
                    {t.files.cancel}
                  </Button>
                  <Button
                    type="submit"
                    form={downloadForm}
                    variant="primary"
                    disabled={!field.trim() || busy}
                    data-testid="files-download-go"
                  >
                    {t.files.download}
                  </Button>
                </>
              }
            >
              <form
                id={downloadForm}
                className="ssh-files-form"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  const p = pending;
                  if (queuedTransfers) {
                    void enqueue(
                      {
                        source: { kind: "remote", path: p.remote, fileSessionId },
                        target: { kind: "local", path: field.trim() },
                      },
                      () => setPending(null),
                    );
                    return;
                  }
                  void attempt(
                    p.name,
                    (o) => call("ssh.sftp.download", { remotePath: p.remote, localPath: field.trim(), overwrite: o }),
                    () => setPending(null),
                  );
                }}
              >
                <input
                  className="hu-input"
                  aria-label={t.files.saveTo}
                  data-testid="files-save-to"
                  value={field}
                  onChange={(ev) => setField(ev.target.value)}
                  placeholder="/…/"
                />
                {bridge().pickSavePath ? (
                  <Button
                    type="button"
                    onClick={() =>
                      void bridge()
                        .pickSavePath?.(pending.name)
                        .then((p) => {
                          if (p) setField(p);
                        })
                    }
                  >
                    {t.files.choose}
                  </Button>
                ) : null}
              </form>
            </Dialog>
          ) : null
        }
      </DialogPresence>
      <DialogPresence key={JSON.stringify(["rename", fileSessionId, ready])}>
        {(presentation) =>
          ready && pending?.kind === "rename" ? (
            <Dialog
              {...presentation}
              title={`${t.files.rename} ${pending.name}`}
              error={error}
              onClose={closePending}
              actions={
                <>
                  <Button type="button" onClick={closePending}>
                    {t.files.cancel}
                  </Button>
                  <Button
                    type="submit"
                    form={renameForm}
                    variant="primary"
                    disabled={!field.trim() || field.includes("/") || busy}
                    data-testid="files-rename-go"
                  >
                    {t.files.rename}
                  </Button>
                </>
              }
            >
              <form
                id={renameForm}
                className="ssh-files-form"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  const p = pending;
                  void attempt(
                    field.trim(),
                    (o) => call("ssh.sftp.rename", { from: p.from, to: join(cwd, field.trim()), overwrite: o }),
                    () => setPending(null),
                  );
                }}
              >
                <input
                  className="hu-input"
                  aria-label={t.files.newName}
                  data-testid="files-rename-to"
                  value={field}
                  autoFocus
                  onChange={(ev) => setField(ev.target.value)}
                />
              </form>
            </Dialog>
          ) : null
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          document && (
            <RemoteTextEditor
              presentation={presentation}
              key={document.path}
              initial={document}
              session={session}
              restored={drafts.get(document.path)}
              onClose={() => setDocument(undefined)}
              onDraft={(draft) => setDrafts((current) => new Map(current).set(document.path, draft))}
              onSaved={() => {
                setDrafts((current) => {
                  const next = new Map(current);
                  next.delete(document.path);
                  return next;
                });
                void load(cwd);
              }}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          copyEntry && (
            <RemoteCopyDialog
              presentation={presentation}
              source={session}
              name={copyEntry.name}
              error={error}
              onClose={() => setCopyEntry(undefined)}
              onCopy={(to, path) =>
                enqueue({
                  source: { kind: "remote", fileSessionId, path: copyEntry.path },
                  target: { kind: "remote", fileSessionId: to, path },
                })
              }
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          folderDialog && (
            <Dialog {...presentation} title={t.files.newFolder} error={error} onClose={() => showFolderDialog(false)}>
              {folderControls}
            </Dialog>
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          uploadDialog && (
            <Dialog {...presentation} title="上传文件" error={error} onClose={() => showUploadDialog(false)}>
              {uploadControls}
            </Dialog>
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          archiveOpen &&
          queuedTransfers && (
            <ArchiveTools
              presentation={presentation}
              side="remote"
              directory={cwd}
              entries={entries ?? []}
              id={fileSessionId}
              ready={connected}
              refresh={() => void load(cwd)}
              initial={archiveOpen.name}
              onClose={() => setArchiveOpen(undefined)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence key={JSON.stringify(["backend", fileSessionId, connected])}>
        {(presentation) =>
          backendOpen &&
          connected &&
          session.source !== "external" &&
          bridge().pickOpenPath && (
            <FileBackendDialog
              presentation={presentation}
              key={fileSessionId}
              session={session}
              onClose={() => setBackendOpen(false)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence key={JSON.stringify(["selection", directoryKey, cwd, ready])}>
        {(presentation) =>
          ready &&
          removeSelected && (
            <Dialog
              {...presentation}
              title={`删除 ${removeSelected.names.length} 项？`}
              onClose={() => {
                if (!busy) setRemoveSelected((current) => (current === removeSelected ? undefined : current));
              }}
              actions={
                <>
                  <Button
                    disabled={busy}
                    autoFocus
                    onClick={() => setRemoveSelected((current) => (current === removeSelected ? undefined : current))}
                  >
                    取消
                  </Button>
                  <Button variant="danger" loading={busy} onClick={() => void deleteSelected(removeSelected)}>
                    删除所选
                  </Button>
                </>
              }
            >
              <ul>
                {removeSelected.names.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </Dialog>
          )
        }
      </DialogPresence>
    </>
  );
}
