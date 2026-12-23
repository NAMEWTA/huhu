import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { FileInput, DialogPresence, Button, Dialog, Field } from "@huhu/ui";
import { CapabilityError, createRequestId, useEngine } from "@huhu/workbench";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { FileProperties, FileSession } from "../shared/files.js";

type Choice = "skip" | "replace" | "keep-both";
type Decision = { action: Choice; remaining: boolean };
type Upload = { transferId: string; offset: number; chunkBytes: number; maxBytes: number };
type Publication = { transferId: string; size: number; sha256: string };

function base64(bytes: Uint8Array): string {
  let text = "";
  for (let index = 0; index < bytes.length; index += 8192)
    text += String.fromCharCode(...bytes.subarray(index, index + 8192));
  return btoa(text);
}

export function ClientFileUpload({
  session,
  directory,
  onUploaded,
}: {
  session: FileSession;
  directory: string;
  onUploaded(): void | Promise<void>;
}) {
  const engine = useEngine();
  const inputId = useId();
  const selection = useRef<HTMLInputElement>(null);
  const choice = useRef<(decision: Decision) => void>(undefined);
  const [picked, setPicked] = useState(false);
  const [conflict, setConflict] = useState<{ name: string; following: boolean }>();
  const [applyToRemaining, setApplyToRemaining] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState<{ name: string; size: number; offset: number }>();
  const running = useRef(false);
  const request = useRef<AbortController>(undefined);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      choice.current?.({ action: "skip", remaining: false });
    };
  }, []);

  function answer(action: Choice, remaining = false) {
    choice.current?.({ action, remaining });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const items = Array.from(selection.current?.files ?? []);
    if (!items.length || running.current) return;
    running.current = true;
    const controller = new AbortController();
    request.current = controller;
    const write = { write: true, signal: controller.signal };
    setError("");
    setStatus("");
    setProgress({ name: items[0]!.name, size: items[0]!.size, offset: 0 });
    let fileSessionId: string | undefined;
    let completed = 0;
    let remainingChoice: Choice | undefined;
    try {
      // This copy keeps the exact connection available while the source panel or tab changes.
      ({ fileSessionId } = await engine.call<FileSession>(
        "ssh.fileSessions.open",
        { fromFileSessionId: session.fileSessionId },
        write,
      ));
      for (const [index, file] of items.entries()) {
        controller.signal.throwIfAborted();
        if (mounted.current) setProgress({ name: file.name, size: file.size, offset: 0 });
        const start = (name: string, revision?: string) =>
          engine.call<Upload>(
            "ssh.transfers.upload.start",
            {
              fileSessionId,
              remotePath: join(directory, name),
              size: file.size,
              intentKey: createRequestId(),
              overwrite: revision !== undefined,
              ...(revision && { expectedRevision: revision }),
            },
            write,
          );
        let upload: Upload;
        let name = file.name;
        try {
          upload = await start(name);
        } catch (reason) {
          if (!(reason instanceof CapabilityError) || reason.code !== "NAME_CONFLICT") throw reason;
          if (remainingChoice === "skip" || (!remainingChoice && !mounted.current)) continue;
          const original = await engine.call<FileProperties>("ssh.fileSessions.properties", {
            fileSessionId,
            path: join(directory, name),
          });
          let action: Choice;
          if (remainingChoice) action = remainingChoice;
          else {
            if (!mounted.current) continue;
            const decision = await new Promise<Decision>((resolve) => {
              choice.current = (value) => {
                choice.current = undefined;
                if (mounted.current) setConflict(undefined);
                resolve(value);
              };
              setApplyToRemaining(false);
              setConflict({ name, following: index < items.length - 1 });
            });
            action = decision.action;
            if (decision.remaining) remainingChoice = action;
          }
          if (action === "skip") continue;
          if (action === "replace") upload = await start(name, original.revision);
          else {
            ({ upload, name } = await keepBoth(name, start));
          }
        }

        const hash = sha256.create();
        try {
          for (let offset = 0; offset < file.size; offset += upload.chunkBytes) {
            const bytes = new Uint8Array(await file.slice(offset, offset + upload.chunkBytes).arrayBuffer());
            hash.update(bytes);
            const result = await engine.call<Upload>(
              "ssh.transfers.upload.chunk",
              { transferId: upload.transferId, offset, dataBase64: base64(bytes), sha256: bytesToHex(sha256(bytes)) },
              write,
            );
            if (result.offset !== offset + bytes.length) throw new Error("上传端返回了不一致的偏移。");
            setProgress({ name, size: file.size, offset: result.offset });
          }
          const expectedHash = bytesToHex(hash.digest());
          const receipt = await engine.call<Publication>(
            "ssh.transfers.upload.complete",
            { transferId: upload.transferId, size: file.size, sha256: expectedHash },
            write,
          );
          if (receipt.size !== file.size || receipt.sha256 !== expectedHash)
            throw new Error("上传回执的大小或摘要不一致。");
          completed++;
          if (mounted.current) await onUploaded();
        } catch (reason) {
          await engine
            .call("ssh.transfers.upload.cancel", { transferId: upload.transferId }, { write: true })
            .catch(() => undefined);
          throw reason;
        }
      }
      setStatus(`已发布 ${completed} 个文件。`);
    } catch (reason) {
      if (controller.signal.aborted) setStatus("已取消等待，已发布的文件会保留。");
      else setError(reason instanceof Error ? reason.message : "浏览器上传失败。");
    } finally {
      if (fileSessionId)
        await engine.call("ssh.fileSessions.close", { fileSessionId }, { write: true }).catch(() => undefined);
      setProgress(undefined);
      setPicked(false);
      selection.current?.form?.reset();
      running.current = false;
      request.current = undefined;
    }
  }

  return (
    <>
      <form className="hu-form" onSubmit={(event) => void submit(event)}>
        <Field label="浏览器客户端文件" htmlFor={inputId}>
          <FileInput
            id={inputId}
            ref={selection}
            multiple
            disabled={Boolean(progress)}
            onChange={(event) => setPicked(Boolean(event.currentTarget.files?.length))}
          />
        </Field>
        <Button type="submit" disabled={!picked || Boolean(progress)}>
          从浏览器上传
        </Button>
      </form>
      {progress && (
        <progress aria-label={`${progress.name} 的上传进度`} max={Math.max(1, progress.size)} value={progress.offset} />
      )}
      {progress && (
        <Button
          type="button"
          onClick={() => {
            answer("skip");
            request.current?.abort();
          }}
        >
          取消浏览器上传
        </Button>
      )}
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      <DialogPresence>
        {(presentation) =>
          conflict && (
            <Dialog
              {...presentation}
              title="远端已有同名文件"
              onClose={() => answer("skip")}
              actions={
                <>
                  <Button autoFocus onClick={() => answer("skip", applyToRemaining)}>
                    跳过
                  </Button>
                  <Button onClick={() => answer("keep-both", applyToRemaining)}>保留两者</Button>
                  <Button variant="danger" onClick={() => answer("replace", applyToRemaining)}>
                    确认覆盖
                  </Button>
                </>
              }
            >
              <p>
                远端目标 <code>{join(directory, conflict.name)}</code> 已存在。
              </p>
              {conflict.following && (
                <label className="row">
                  <input
                    type="checkbox"
                    checked={applyToRemaining}
                    onChange={(event) => setApplyToRemaining(event.currentTarget.checked)}
                  />
                  将此操作用于本批次后续的同名文件
                </label>
              )}
            </Dialog>
          )
        }
      </DialogPresence>
    </>
  );
}

function join(directory: string, name: string) {
  return directory.endsWith("/") ? directory + name : directory + "/" + name;
}

async function keepBoth(name: string, start: (name: string) => Promise<Upload>) {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : "";
  for (let attempt = 1; attempt <= 50; attempt++) {
    const candidate = `${stem} (${attempt})${extension}`;
    try {
      return { name: candidate, upload: await start(candidate) };
    } catch (reason) {
      if (!(reason instanceof CapabilityError) || reason.code !== "NAME_CONFLICT") throw reason;
    }
  }
  throw new Error("找不到可用的新文件名。");
}
