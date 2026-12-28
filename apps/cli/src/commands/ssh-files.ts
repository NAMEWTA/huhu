import { createHash, randomUUID } from "node:crypto";
import { constants, linkSync, renameSync, rmSync } from "node:fs";
import { mkdtemp, open, type FileHandle } from "node:fs/promises";
import path from "node:path";
import { CapabilityIntentKeySchema, errors, HuhuError, type CapabilityResult } from "@huhu/contracts/client";
import type { CapabilityConnection } from "../connect.js";
import { callCapability } from "./call.js";

const block = 256 * 1024;
const maxFileBytes = 4 * 1024 ** 3;
const hash = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const validDigest = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/u.test(value);

type Upload = { transferId: string; offset: number; chunkBytes: number; maxBytes: number };
type DownloadPage = { dataBase64: string; size: number; nextOffset: number; revision: string; sha256: string } & (
  | { eof: false }
  | { eof: true; fileSha256: string }
);
type UploadReceipt = { transferId: string; size: number; sha256: string };

async function call<T>(
  connection: CapabilityConnection,
  capability: string,
  input: object,
  signal?: AbortSignal,
): Promise<T> {
  const result = await callCapability(connection, capability, input, undefined, signal);
  if (!result.ok) {
    const { code, message, retryable, details, recovery } = result.error;
    throw new HuhuError(code, message, { retryable, ...(details && { details }), ...(recovery && { recovery }) });
  }
  return result.data as T;
}

async function readAt(file: FileHandle, length: number, start: number): Promise<Buffer> {
  const buffer = Buffer.allocUnsafe(length);
  let filled = 0;
  while (filled < length) {
    const { bytesRead } = await file.read(buffer, filled, length - filled, start + filled);
    if (bytesRead === 0) throw new HuhuError("VERSION_CONFLICT", "客户端源文件在读取时缩短");
    filled += bytesRead;
  }
  return buffer;
}

export async function uploadSshFile(
  connection: CapabilityConnection,
  options: {
    fileSessionId: string;
    localPath: string;
    remotePath: string;
    intentKey: string;
    expectedRevision?: string;
  },
): Promise<CapabilityResult<unknown>> {
  const { intentKey, fileSessionId, remotePath, expectedRevision } = options;
  if (!CapabilityIntentKeySchema.safeParse(intentKey).success)
    return { ok: false, error: errors.invalidInput("上传意图键不符合要求").toJSON() };
  if (expectedRevision !== undefined && !validDigest(expectedRevision))
    return { ok: false, error: errors.invalidInput("覆盖需要目标的原始修订").toJSON() };

  let file: FileHandle | undefined;
  let transferId: string | undefined;
  try {
    file = await open(options.localPath, constants.O_RDONLY | constants.O_NONBLOCK);
    const original = await file.stat();
    const { size } = original;
    if (!original.isFile() || size > maxFileBytes) throw errors.invalidInput("客户端源须为不超过 4 GiB 的普通文件");
    const sourceDigest = createHash("sha256");
    for (let offset = 0; offset < size; offset += block)
      sourceDigest.update(await readAt(file, Math.min(block, size - offset), offset));
    const sha256 = sourceDigest.digest("hex");
    const assertSource = async () => {
      const current = await file!.stat();
      if (current.size !== size || current.mtimeMs !== original.mtimeMs || current.ctimeMs !== original.ctimeMs)
        throw new HuhuError("VERSION_CONFLICT", "客户端源文件已改动，未提交目标");
    };
    await assertSource();

    const upload = await call<Upload>(connection, "ssh.transfers.upload.start", {
      fileSessionId,
      remotePath,
      size,
      intentKey,
      sourceSha256: sha256,
      ...(expectedRevision && { overwrite: true, expectedRevision }),
    });
    transferId = upload.transferId;
    if (
      !Number.isInteger(upload.chunkBytes) ||
      upload.chunkBytes < 1 ||
      upload.chunkBytes > block ||
      upload.maxBytes < size ||
      !Number.isInteger(upload.offset) ||
      upload.offset < 0 ||
      upload.offset > size ||
      (upload.offset !== size && upload.offset % upload.chunkBytes !== 0)
    ) {
      throw new HuhuError("INTERNAL", "Engine 返回了无效的分块上限或位置");
    }

    for (let offset = upload.offset; offset < size; offset += upload.chunkBytes) {
      const bytes = await readAt(file, Math.min(upload.chunkBytes, size - offset), offset);
      const result = await call<Upload>(connection, "ssh.transfers.upload.chunk", {
        transferId,
        offset,
        dataBase64: bytes.toString("base64"),
        sha256: hash(bytes),
      });
      if (result.offset !== offset + bytes.length)
        throw new HuhuError("INTERNAL", "Engine 返回的上传位置与原文件不一致");
    }
    await assertSource();
    const receipt = await call<UploadReceipt>(connection, "ssh.transfers.upload.complete", {
      transferId,
      size,
      sha256,
    });
    if (receipt.transferId !== transferId || receipt.size !== size || receipt.sha256 !== sha256)
      throw new HuhuError("INTERNAL", "发布回执的文件大小或摘要不符");
    return { ok: true, data: receipt };
  } catch (failure) {
    const error =
      failure instanceof HuhuError
        ? failure.toJSON()
        : new HuhuError("INTERNAL", file ? "客户端上传中断，可沿用原意图键核对" : "客户端无法打开源文件").toJSON();
    return { ok: false, error: { ...error, ...(transferId && { details: { ...error.details, transferId } }) } };
  } finally {
    await file?.close().catch(() => undefined);
  }
}

export async function downloadSshFile(
  connection: CapabilityConnection,
  options: { fileSessionId: string; remotePath: string; localPath: string; overwrite?: boolean; signal: AbortSignal },
): Promise<CapabilityResult<unknown>> {
  const { signal } = options;
  const destination = path.resolve(options.localPath);
  let pending: string | undefined;
  let file: FileHandle | undefined;
  try {
    signal.throwIfAborted();
    pending = await mkdtemp(path.join(path.dirname(destination), ".huhu-download-"));
    const staged = path.join(pending, "download");
    file = await open(staged, "wx", 0o600);
    const digest = createHash("sha256");
    let offset = 0;
    let expectedRevision: string | undefined;
    while (true) {
      const page = await call<DownloadPage>(
        connection,
        "ssh.sftp.download",
        {
          fileSessionId: options.fileSessionId,
          remotePath: options.remotePath,
          transferId: randomUUID(),
          offset,
          limit: block,
          ...(expectedRevision && { expectedRevision }),
        },
        signal,
      );
      signal.throwIfAborted();
      const bytes = Buffer.from(page.dataBase64, "base64");
      if (
        !validDigest(page.revision) ||
        (expectedRevision && expectedRevision !== page.revision) ||
        bytes.length > block ||
        bytes.length !== page.size ||
        offset + bytes.length !== page.nextOffset ||
        (!page.eof && bytes.length === 0) ||
        hash(bytes) !== page.sha256
      ) {
        throw new HuhuError("VERSION_CONFLICT", "下载块的位置、版本、大小或摘要不符");
      }
      await file.writeFile(bytes);
      digest.update(bytes);
      offset = page.nextOffset;
      expectedRevision = page.revision;
      if (!page.eof) continue;
      if (digest.digest("hex") !== page.fileSha256)
        throw new HuhuError("VERSION_CONFLICT", "远端文件整文件摘要不符，未保存下载");
      await file.sync();
      await file.close();
      file = undefined;
      signal.throwIfAborted();
      if (options.overwrite) renameSync(staged, destination);
      else linkSync(staged, destination);
      return {
        ok: true,
        data: { path: destination, size: offset, sha256: page.fileSha256, revision: expectedRevision },
      };
    }
  } catch (failure) {
    const error = signal.aborted
      ? errors.invalidInput("下载已取消")
      : failure instanceof HuhuError
        ? failure
        : (failure as NodeJS.ErrnoException).code === "EEXIST"
          ? errors.nameConflict(destination)
          : new HuhuError("INTERNAL", "无法保存下载，客户端原目标保留");
    return { ok: false, error: error.toJSON() };
  } finally {
    await file?.close().catch(() => undefined);
    if (pending) rmSync(pending, { recursive: true, force: true });
  }
}
