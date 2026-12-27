import { randomUUID } from "node:crypto";
import { errors, HuhuError } from "@huhu/contracts";
import type { Dispatcher } from "../dispatcher.js";
import type { WebSessionPrincipal } from "../server/web-sessions.js";

type Upload = { file: string | null; target: string; session: WebSessionPrincipal };

/** A claimed PUT supplies a staged file only for the lifetime of its restore.
 * Neither its path nor the single-use staging ID goes to the browser. */
export function createUploadRestores(dispatch: Dispatcher["call"]) {
  const uploads = new Map<string, Upload>();
  return {
    claim(id: string, session: WebSessionPrincipal) {
      const pending = uploads.get(id);
      if (!pending || pending.session !== session) throw errors.notFound("待导入的数据包");
      uploads.delete(id);
      if (pending.file === null) throw errors.invalidInput("上传未完成，未导入资料库");
      return { file: pending.file, target: pending.target };
    },
    async settle(upload: Upload, handle: string, progressId: string | undefined, signal: AbortSignal) {
      const { session } = upload;
      signal.throwIfAborted();
      // Only a claimed PUT gets an outcome. Record it even if the connection was lost before import.
      const uploadId = randomUUID();
      uploads.set(uploadId, upload);
      try {
        const result = await dispatch(
          session.caller,
          {
            capability: "vault.browserPackage.restore",
            requestId: randomUUID(),
            input: { uploadId },
            intentKey: handle,
            idempotencyKey: progressId ?? handle,
          },
          signal,
          session.subject,
        );
        if (!result.ok)
          throw new HuhuError(result.error.code, result.error.message, {
            ...(result.error.details && { details: result.error.details }),
          });
        return result.data;
      } finally {
        uploads.delete(uploadId);
      }
    },
  };
}
