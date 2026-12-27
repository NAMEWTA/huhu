import { httpFailure, uploadFailure } from "./capability-http.js";
import { once } from "node:events";
import { mkdtemp, open, rm } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { HuhuError } from "@huhu/contracts";
import type { PublicIngressMatch } from "./public-ingress.js";
import type { PublicWebSessionHttp } from "./public-web-session-http.js";
import type { AuthorizedDownload, AuthorizedUpload, TransferHandles } from "./transfer-handles.js";

export interface TransferHttpOptions {
  handles: TransferHandles;
  webSessions: Pick<PublicWebSessionHttp, "authenticate">;
  stagingRoot: string;
}

const transferPath = /^\/api\/v1\/transfers\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/;
const octetStream = "application/octet-stream";

class TransferError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function reply(res: ServerResponse, status: number, body: unknown): void {
  if (!res.req.complete) res.setHeader("connection", "close");
  res.removeHeader("content-length");
  res.removeHeader("content-disposition");
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function disposition(input: string): string {
  // The filename never supplies a directory or raw bytes in either header parameter.
  const leaf = Buffer.from(input, "utf8")
    .toString("utf8")
    .split(/[\\/]/)
    .at(-1)!
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim();
  const filename = !leaf || leaf === "." || leaf === ".." ? "download" : leaf;
  const ascii = filename.replace(/[^a-zA-Z0-9._ -]/g, "_");
  const utf8 = encodeURIComponent(filename).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

function downloadContentType(value: string | undefined): string {
  if (!value || !/^[\w!#$&^.+-]+\/[\w!#$&^.+-]+$/u.test(value) || /(?:html|xml|javascript|ecmascript)/i.test(value))
    return octetStream;
  return value;
}

async function sendDownload(res: ServerResponse, download: AuthorizedDownload, signal: AbortSignal): Promise<void> {
  res.setHeader("content-type", downloadContentType(download.contentType));
  res.setHeader("content-disposition", disposition(download.filename));
  if (download.size !== undefined) res.setHeader("content-length", download.size);

  let received = 0;
  let pending: Uint8Array | undefined;
  for await (const chunk of download.read(signal)) {
    signal.throwIfAborted();
    if (chunk.length === 0) continue;
    received += chunk.length;
    if (download.size !== undefined && received > download.size) throw new TransferError(409, "下载大小已变化");
    // Keep the last chunk until the module's EOF checks have succeeded. A
    // Content-Length client can finish as soon as it receives that byte count.
    if (pending && !res.write(pending)) await once(res, "drain", { signal });
    pending = chunk;
  }
  signal.throwIfAborted();
  if (download.size !== undefined && received !== download.size) throw new TransferError(409, "下载大小已变化");
  res.end(pending);
}

async function receiveUpload(
  req: IncomingMessage,
  upload: AuthorizedUpload,
  stagingRoot: string,
  signal: AbortSignal,
  beginCommit: () => void,
): Promise<unknown> {
  const header = req.headers["content-length"];
  const declared = header === undefined ? undefined : Number(header);
  const maxBytes = upload.expectedSize ?? upload.maxBytes;
  if (declared !== undefined) {
    if (!Number.isSafeInteger(declared) || declared < 0 || declared > maxBytes)
      throw new TransferError(413, "上传超过授权大小");
    if (upload.expectedSize !== undefined && declared !== upload.expectedSize)
      throw new TransferError(400, "上传大小与登记时不符");
  }
  signal.throwIfAborted();
  const directory = await mkdtemp(path.join(stagingRoot, "transfer-"));
  try {
    const stagedPath = path.join(directory, "body");
    const file = await open(stagedPath, "wx", 0o600);
    let size = 0;
    try {
      // Leave the socket available for the protocol error if a chunk exceeds
      // the limit. The error response closes the remaining request body.
      for await (const chunk of req.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
        signal.throwIfAborted();
        size += chunk.length;
        if (size > maxBytes) throw new TransferError(413, "上传超过授权大小");
        await file.writeFile(chunk);
      }
      signal.throwIfAborted();
      if (!req.complete || (upload.expectedSize ?? declared ?? size) !== size)
        throw new TransferError(400, "上传内容未完整收到");
      await file.sync();
    } finally {
      await file.close();
    }
    signal.throwIfAborted();
    beginCommit();
    return await upload.complete({ path: stagedPath, size }, signal);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function transferFailure(error: unknown): TransferError {
  if (error instanceof TransferError) return error;
  if (error instanceof HuhuError) {
    if (error.code === "NOT_FOUND") return new TransferError(404, "传输资源不可用");
    if (error.code === "PERMISSION_DENIED") return new TransferError(403, "传输资源未授权");
    if (error.code === "VERSION_CONFLICT") return new TransferError(409, "传输资源版本已变化");
    if (error.code === "INVALID_INPUT") return new TransferError(400, "传输输入不符合要求");
  }
  if ((error as NodeJS.ErrnoException | null)?.code === "ENOSPC") return new TransferError(507, "服务器暂存空间不足");
  return new TransferError(500, "传输未完成");
}

/** Mount as handlers.transfer on the public router after its Host and Origin checks. */
export function createTransferHttpHandler({ handles, webSessions, stagingRoot }: TransferHttpOptions) {
  if (!path.isAbsolute(stagingRoot)) throw new Error("传输暂存目录必须是绝对路径");
  return async (req: IncomingMessage, res: ServerResponse, ingress: PublicIngressMatch): Promise<void> => {
    res.setHeader("cache-control", "no-store");
    res.setHeader("x-content-type-options", "nosniff");
    const handle = transferPath.exec(req.url?.split("?", 1)[0] ?? "")?.[1];
    if (!handle) return reply(res, 404, httpFailure(404, "传输句柄不可用"));
    const session = webSessions.authenticate(req.headers.cookie, ingress);
    if (!session) return reply(res, 401, httpFailure(401, "会话不可用"));
    if (req.method !== "GET" && req.method !== "PUT") {
      res.setHeader("allow", "GET, PUT");
      return reply(res, 405, httpFailure(405, "方法不受支持"));
    }
    const upload = req.method === "PUT";
    if (upload && req.headers["content-type"] !== octetStream)
      return reply(res, 415, httpFailure(415, "需要二进制上传内容"));
    const claim = handles.claim(handle, upload ? "upload" : "download", session);
    if (!claim) return reply(res, 404, httpFailure(404, "传输句柄不可用"));

    const connection = new AbortController();
    const abortOnClose = () => {
      if (!res.writableFinished) connection.abort();
    };
    const signal = AbortSignal.any([claim.signal, connection.signal]);
    const cancelStream = () => {
      if (upload && !req.complete) req.destroy();
      else if (res.headersSent && !res.writableFinished) res.destroy();
    };
    res.once("close", abortOnClose);
    signal.addEventListener("abort", cancelStream, { once: true });
    let committing = false;
    try {
      if (claim.transfer.direction === "download") await sendDownload(res, claim.transfer, signal);
      else {
        const data = await receiveUpload(req, claim.transfer, stagingRoot, signal, () => {
          committing = true;
        });
        signal.throwIfAborted();
        reply(res, 200, { ok: true, data });
      }
    } catch (error) {
      if (!committing && claim.transfer.direction === "upload") {
        try {
          await claim.transfer.incomplete?.();
        } catch {
          // Receipt failure cannot change the rejected upload into a committed write.
        }
      }
      if (res.destroyed) return;
      if (res.headersSent) return void res.destroy();
      const failure = signal.aborted ? new TransferError(403, "传输授权已结束") : transferFailure(error);
      const uncertain =
        committing &&
        (signal.aborted ||
          failure.status >= 500 ||
          (error instanceof HuhuError && error.details?.["outcome"] === "unknown"));
      reply(
        res,
        failure.status,
        upload
          ? uploadFailure(failure.status, failure.message, handle, uncertain ? "unknown" : "rejected")
          : httpFailure(failure.status, failure.message),
      );
    } finally {
      claim.retire();
      signal.removeEventListener("abort", cancelStream);
      res.removeListener("close", abortOnClose);
    }
  };
}
