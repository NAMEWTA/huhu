import { HuhuError } from "@huhu/contracts";
import type { Hono } from "hono";
import { httpFailure, uploadFailure, type CapabilityHttpEnv } from "./capability-http.js";

export type MailAttachmentUpload = (
  caller: string,
  handle: string,
  body: ReadableStream<Uint8Array>,
  contentLength: number | undefined,
  signal: AbortSignal,
  beginCommit: () => void,
) => Promise<unknown>;

export function registerMailAttachmentHttp(
  app: Hono<CapabilityHttpEnv>,
  uploadMailAttachment: MailAttachmentUpload,
): void {
  app.post("/api/v1/mail/attachments/:handle", async (c) => {
    c.header("cache-control", "no-store");
    const { caller, signal: session } = c.get("principal");
    if (!caller.startsWith("web:")) return c.json(httpFailure(403, "需要浏览器会话"), 403);
    const handle = c.req.param("handle");
    const { body, signal } = c.req.raw;
    if (!session || session.aborted) return c.json(httpFailure(401, "会话不可用"), 401);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(handle))
      return c.json(httpFailure(400, "上传句柄无效"), 400);
    if (!body || c.req.header("content-type") !== "application/octet-stream")
      return c.json(httpFailure(415, "需要二进制附件内容"), 415);
    const length = c.req.header("content-length");
    if (signal.aborted) return c.json(httpFailure(400, "请求已取消"), 400);
    let committing = false;
    const revoked = () => c.json(uploadFailure(401, "会话不可用", handle, committing ? "unknown" : "rejected"), 401);
    try {
      const data = await uploadMailAttachment(
        caller,
        handle,
        body,
        length === undefined ? undefined : Number(length),
        AbortSignal.any([signal, session]),
        () => {
          session.throwIfAborted();
          signal.throwIfAborted();
          committing = true;
        },
      );
      if (session.aborted) return revoked();
      return c.json({ ok: true, data });
    } catch (cause) {
      if (session.aborted) return revoked();
      const error = cause instanceof HuhuError ? cause : new HuhuError("INTERNAL", "无法上传邮件附件。");
      const status =
        error.code === "NOT_FOUND"
          ? 404
          : error.code === "VERSION_CONFLICT"
            ? 409
            : error.code === "INVALID_INPUT"
              ? 400
              : error.code === "INTERNAL"
                ? 500
                : 403;
      const outcome =
        error.details?.["outcome"] ?? (committing && (status >= 500 || status === 403) ? "unknown" : "rejected");
      return c.json(
        { ok: false, error: { ...error.toJSON(), retryable: false, details: { ...error.details, handle, outcome } } },
        status,
      );
    }
  });
}
