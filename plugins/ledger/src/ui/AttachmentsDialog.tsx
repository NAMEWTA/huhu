import { Field, FileInput, type DialogPresentation, Button, Dialog } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { useId, useState, type FormEvent } from "react";
import type { Book } from "../shared/books.js";
import { maxAttachmentBytes, type AttachmentRead, type RecordView } from "../shared/entries.js";
import { bookVersion, downloadFile, fileBase64, useLedgerAction } from "./primitives.js";
export function AttachmentsDialog({
  presentation,
  book,
  recordId,
  readOnly,
  onClose,
}: { book: Book; recordId: string; readOnly: boolean; onClose(): void } & { presentation?: DialogPresentation }) {
  const query = useCapability<RecordView>("ledger.records.get", { bookId: book.id, recordId });
  const action = useLedgerAction();
  const [file, setFile] = useState<File>();
  const [preparing, setPreparing] = useState(false);
  const formId = useId();
  const busy = preparing || action.working;
  const view = query.data;
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !view) return;
    const form = event.currentTarget;
    if (!file.size || file.size > maxAttachmentBytes) {
      action.setError("请选择不超过 2 MiB 的文件");
      return;
    }
    setPreparing(true);
    try {
      const base64 = await fileBase64(file);
      if (
        await action.run("ledger.attachments.upload", {
          ...bookVersion(book),
          recordId,
          recordRevision: view.record.revision,
          fileName: file.name,
          mediaType: file.type || "application/octet-stream",
          base64,
        })
      ) {
        form.reset();
        setFile(undefined);
      }
    } catch (error) {
      action.setError(error instanceof Error ? error.message : "无法读取凭证");
    } finally {
      setPreparing(false);
    }
  }

  async function download(attachmentId: string) {
    const result = await action.run<import("zod").infer<typeof AttachmentRead>>(
      "ledger.attachments.read",
      { bookId: book.id, attachmentId },
      false,
    );
    if (!result) return;
    if (result.status === "missing") {
      action.setError("凭证文件缺失或内容已变化");
      return;
    }
    const bytes = Uint8Array.from(atob(result.base64), (value) => value.charCodeAt(0));
    downloadFile(result.attachment.fileName, new Blob([bytes], { type: "application/octet-stream" }));
  }

  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title="流水凭证"
      error={action.error ?? query.error?.message}
      onClose={() => {
        if (!busy) onClose();
      }}
      actions={
        <>
          <Button disabled={busy} onClick={onClose}>
            完成
          </Button>
          {!readOnly && (
            <Button form={formId} type="submit" variant="primary" disabled={busy || !file || !view}>
              上传凭证
            </Button>
          )}
        </>
      }
    >
      {query.isPending ? (
        <p role="status">正在读取凭证…</p>
      ) : (
        view && (
          <>
            <p>{view.title}</p>
            {view.attachments.length === 0 ? (
              <p>尚无凭证。</p>
            ) : (
              <ul className="hu-stack">
                {view.attachments.map((attachment) => (
                  <li key={attachment.id}>
                    {attachment.fileName}{" "}
                    {attachment.missing ? (
                      <span>· 文件缺失</span>
                    ) : (
                      <Button
                        disabled={busy}
                        onClick={() => void download(attachment.id)}
                        aria-label={`下载 ${attachment.fileName}`}
                      >
                        下载
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!readOnly && (
              <form id={formId} onSubmit={upload}>
                <Field htmlFor={formId + "-attachment"} label="选择凭证文件">
                  <FileInput
                    id={formId + "-attachment"}
                    disabled={busy}
                    name="attachment"
                    onChange={(event) => setFile(event.currentTarget.files?.[0])}
                  />
                </Field>
              </form>
            )}
          </>
        )
      )}
    </Dialog>
  );
}
