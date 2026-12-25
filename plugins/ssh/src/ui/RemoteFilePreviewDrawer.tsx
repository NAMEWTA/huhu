import { Dialog, type DialogPresentation } from "@huhu/ui";
import { type EngineClient } from "@huhu/workbench";
import { useLayoutEffect, useRef, useState } from "react";
import { t } from "./i18n.js";

type ReadResult = { kind: "text"; text: string } | { kind: "error"; message: string };

/** An explicitly opened, read-only detail. Its file request and bytes never belong to the directory list. */
export function RemoteFilePreviewDrawer({
  engine,
  fileSessionId,
  path,
  name,
  presentation,
  onClose,
}: {
  engine: EngineClient;
  fileSessionId: string;
  path: string;
  name: string;
  presentation: DialogPresentation;
  onClose(): void;
}) {
  const [result, setResult] = useState<ReadResult | null>(null);
  const reading = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    if (!presentation.open) return;
    const request = new AbortController();
    reading.current = request;
    void engine
      .call<{ text: string }>("ssh.sftp.read", { fileSessionId, path }, { write: true, signal: request.signal })
      .then(
        ({ text }) => {
          if (!request.signal.aborted) setResult({ kind: "text", text });
        },
        (cause: unknown) => {
          if (!request.signal.aborted)
            setResult({ kind: "error", message: cause instanceof Error ? cause.message : String(cause) });
        },
      );
    return () => {
      request.abort();
      if (reading.current === request) reading.current = null;
    };
  }, [engine, fileSessionId, path, presentation.open]);
  return (
    <Dialog
      {...presentation}
      layout="detail-drawer"
      title={`${t.files.preview}：${name}`}
      testId="files-preview-drawer"
      error={result?.kind === "error" ? result.message : undefined}
      onClose={() => {
        // Native focus and the reading may finish in either order. Retire the read at the actual close intent.
        reading.current?.abort();
        onClose();
      }}
    >
      {result?.kind === "text" ? (
        <pre data-testid="files-preview" className="ssh-remote-preview-text" tabIndex={0}>
          {result.text}
        </pre>
      ) : !result ? (
        <p role="status">正在读取远端文件…</p>
      ) : null}
    </Dialog>
  );
}
