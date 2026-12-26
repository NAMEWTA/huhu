import { Button, Dialog, DialogPresence } from "@huhu/ui";
import type { TransferRequest } from "../shared/transfers.js";
import { bridge, join, type Pending } from "./file-panel-contract.js";
import { t } from "./i18n.js";

export interface PendingFileDialogsProps {
  fileSessionId: string;
  cwd: string;
  ready: boolean;
  queuedTransfers: boolean;
  busy: boolean;
  error: string | null;
  pending: Pending | null;
  setPending(value: Pending | null): void;
  field: string;
  setField(value: string): void;
  downloadForm: string;
  renameForm: string;
  call<T>(capability: string, input: Record<string, unknown>): Promise<T>;
  attempt(what: string, run: (overwrite: boolean) => Promise<unknown>, after?: () => void): Promise<void>;
  enqueue(input: TransferRequest, after?: () => void): Promise<boolean>;
}

export function PendingFileDialogs({
  fileSessionId,
  cwd,
  ready,
  queuedTransfers,
  busy,
  error,
  pending,
  setPending,
  field,
  setField,
  downloadForm,
  renameForm,
  call,
  attempt,
  enqueue,
}: PendingFileDialogsProps) {
  const closePending = () => {
    if (!busy) setPending(null);
  };

  return (
    <>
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
    </>
  );
}
