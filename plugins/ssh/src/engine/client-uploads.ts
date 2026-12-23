import { createHash, randomUUID, type Hash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdtemp, open, rm, type FileHandle } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { CapabilityIntentKeySchema, errors, HuhuError, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { FileSessionId, RemoteFilePath } from "../shared/files.js";
import type { FileSessions } from "./file-sessions.js";
import type { SshManager } from "./manager.js";
import type { PublicFileSessions } from "./public-files.js";
import { externalSshOwner } from "./public-resources.js";
import { uploadTargetRevision, writeAtomic } from "./sftp.js";
import { digest, remoteTransferFile } from "./transfer-io.js";

const chunkBytes = 256 * 1024;
const maxBytes = 4 * 1024 ** 3;
const idleMs = 10 * 60_000;
const sha256 = z.string().regex(/^[a-f0-9]{64}$/u);
const Transfer = z.strictObject({ transferId: z.uuid() });
const Start = FileSessionId.extend({
  remotePath: RemoteFilePath,
  size: z.int().min(0).max(maxBytes),
  intentKey: CapabilityIntentKeySchema,
  sourceSha256: sha256.optional(),
  overwrite: z.boolean().default(false),
  expectedRevision: sha256.optional(),
});
const Chunk = Transfer.extend({
  offset: z.int().min(0).max(maxBytes),
  dataBase64: z
    .base64()
    .min(4)
    .max(Math.ceil(chunkBytes / 3) * 4),
  sha256,
});
const Complete = Transfer.extend({ size: Start.shape.size, sha256 });
const Progress = Transfer.extend({
  maxBytes: z.literal(maxBytes),
  chunkBytes: z.literal(chunkBytes),
  offset: z.int().min(0).max(maxBytes),
});
const Published = Transfer.extend({ size: Start.shape.size, sha256 });

const descriptor = {
  plugin: "ssh",
  scope: "write",
  risk: "normal",
  exposable: true,
  defaultExposed: false,
  resourceGuarded: "ssh.hosts",
  idempotency: "handler",
} as const;
export const sshClientUploadDescriptors = {
  uploadStart: defineCapabilityDescriptor({
    ...descriptor,
    name: "ssh.transfers.upload.start",
    title: "准备客户端 SSH 上传",
    description: "绑定原文件会话和目标修订，返回分块上限和续传位置。",
    input: Start,
    output: Progress,
  }),
  uploadChunk: defineCapabilityDescriptor({
    ...descriptor,
    name: "ssh.transfers.upload.chunk",
    title: "提交 SSH 上传块",
    description: "按偏移和 SHA-256 核对客户端文件块。",
    input: Chunk,
    output: Progress,
  }),
  uploadComplete: defineCapabilityDescriptor({
    ...descriptor,
    name: "ssh.transfers.upload.complete",
    title: "发布客户端 SSH 上传",
    description: "逐字节核对完整文件和远端暂存后提交。",
    input: Complete,
    output: Published,
  }),
  uploadCancel: defineCapabilityDescriptor({
    ...descriptor,
    name: "ssh.transfers.upload.cancel",
    title: "取消客户端 SSH 上传",
    description: "清理归当前主体和文件会话的未发布内容。",
    input: Transfer,
    output: z.strictObject({ cancelled: z.boolean() }),
  }),
};

type UploadTarget = {
  identity: string;
  signal: AbortSignal;
  source: ReturnType<FileSessions["source"]>;
  assert(): void;
  connected(): boolean;
};
type Upload = {
  id: string;
  owner: string;
  key: string;
  target: UploadTarget;
  input: z.output<typeof Start>;
  dir: string;
  fd: FileHandle;
  offset: number;
  hash: Hash;
  chunks: Map<number, { size: number; sha256: string }>;
  lifetime: AbortController;
  tail: Promise<unknown>;
  timer?: ReturnType<typeof setTimeout>;
  detach(): void;
  committing?: true;
  uncertain?: true;
  result?: z.output<typeof Published>;
};

class ClientUploads {
  private readonly uploads = new Map<string, Upload>();
  private readonly starting = new Map<string, Promise<Upload>>();
  private disposed = false;

  constructor(private readonly manager: SshManager) {}

  start(owner: string, input: z.output<typeof Start>, target: UploadTarget) {
    const key = JSON.stringify([owner, input.intentKey]);
    const progress = async (upload: Upload) => {
      if (JSON.stringify(upload.input) !== JSON.stringify(input) || upload.target.identity !== target.identity)
        throw errors.idempotencyMismatch();
      target.assert();
      return this.progress(upload);
    };
    const existing = [...this.uploads.values()].find((upload) => upload.key === key);
    if (existing) return progress(existing);
    const pending = this.starting.get(key);
    if (pending) return pending.then(progress);
    const live = [...this.uploads.values()].filter(({ result }) => !result);
    if (
      this.uploads.size + this.starting.size >= 32 ||
      live.length + this.starting.size >= 8 ||
      live.filter((upload) => upload.owner === owner).length >= 2
    ) {
      throw errors.invalidInput("客户端上传数量已达上限");
    }
    const creation = this.create(owner, key, input, target).finally(() => this.starting.delete(key));
    this.starting.set(key, creation);
    return creation.then(progress);
  }

  chunk(owner: string, input: z.output<typeof Chunk>, authorize: (id: string) => UploadTarget, signal: AbortSignal) {
    const upload = this.require(owner, input.transferId);
    return this.queue(upload, authorize, signal, async () => {
      if (upload.result) throw errors.invalidInput("该上传已发布");
      const bytes = Buffer.from(input.dataBase64, "base64");
      const actual = createHash("sha256").update(bytes).digest("hex");
      if (bytes.length === 0 || bytes.length > chunkBytes || actual !== input.sha256)
        throw errors.invalidInput("上传块的长度或 SHA-256 不符");
      const previous = upload.chunks.get(input.offset);
      if (previous) {
        if (previous.size !== bytes.length || previous.sha256 !== actual) throw errors.idempotencyMismatch();
        return this.progress(upload);
      }
      if (
        input.offset !== upload.offset ||
        upload.offset + bytes.length > upload.input.size ||
        upload.chunks.size >= Math.ceil(maxBytes / chunkBytes)
      ) {
        throw errors.invalidInput("上传块未对齐到当前偏移或超过文件上限");
      }
      const { fd, offset } = upload;
      try {
        let written = 0;
        while (written < bytes.length) {
          signal.throwIfAborted();
          const part = await fd.write(bytes, written, bytes.length - written, offset + written);
          if (!part.bytesWritten) throw new Error("upload write made no progress");
          written += part.bytesWritten;
        }
      } catch (cause) {
        await fd.truncate(offset).catch(() => undefined);
        signal.throwIfAborted();
        if ((cause as NodeJS.ErrnoException).code === "ENOSPC")
          throw new HuhuError("INTERNAL", "Engine 暂存空间不足，远端目标未改动");
        if ((cause as NodeJS.ErrnoException).code === "EACCES")
          throw new HuhuError("PERMISSION_DENIED", "Engine 无法写入上传暂存，远端目标未改动");
        throw new HuhuError("INTERNAL", "写入上传暂存失败，远端目标未改动");
      }
      upload.chunks.set(offset, { size: bytes.length, sha256: actual });
      upload.hash.update(bytes);
      upload.offset += bytes.length;
      return this.progress(upload);
    });
  }

  complete(
    owner: string,
    input: z.output<typeof Complete>,
    authorize: (id: string) => UploadTarget,
    signal: AbortSignal,
  ) {
    const upload = this.require(owner, input.transferId);
    return this.queue(upload, authorize, signal, async (target) => {
      const { size, sha256 } = input;
      if (upload.result) {
        if (size !== upload.result.size || sha256 !== upload.result.sha256) throw errors.idempotencyMismatch();
        return upload.result;
      }
      if (upload.uncertain)
        throw new HuhuError("INTERNAL", "上次发布结果待核实，请检查远端目标", {
          retryable: false,
          details: { outcome: "unknown" },
        });
      if (upload.input.sourceSha256 !== undefined && sha256 !== upload.input.sourceSha256)
        throw new HuhuError("VERSION_CONFLICT", "整文件摘要与上传开始时的源文件不符");
      if (size !== upload.input.size || size !== upload.offset || upload.hash.copy().digest("hex") !== sha256)
        throw errors.invalidInput("上传内容未收齐或整文件摘要不符");
      const lifetime = AbortSignal.any([signal, upload.lifetime.signal, target.signal]);
      const remotePath = upload.input.remotePath;
      try {
        await this.manager.withSftp(
          target.source,
          "client-upload",
          remotePath,
          async (channel, active) => {
            let readyToPublish = false;
            const verifyTarget = async () => {
              target.assert();
              active.throwIfAborted();
              const revision = await uploadTargetRevision(channel, remotePath);
              if (revision !== (upload.input.expectedRevision ?? null)) throw errors.versionConflict(revision ?? "");
              target.assert();
              active.throwIfAborted();
              if (readyToPublish) upload.committing = true;
            };
            const reader = createReadStream(path.join(upload.dir, "payload"));
            try {
              await writeAtomic(channel, remotePath, reader, {
                signal: active,
                overwrite: upload.input.overwrite,
                maxBytes,
                verifyTarget,
                checkedReplace: {
                  async prepare(staging) {
                    const result = await digest(remoteTransferFile(channel, staging).read(), size, active);
                    if (result.hash !== sha256 || result.length !== size)
                      throw errors.invalidInput("远端暂存与上传摘要不符");
                    readyToPublish = true;
                  },
                },
              });
            } finally {
              reader.destroy();
            }
          },
          { signal: lifetime, timeoutMs: idleMs },
        );
        upload.result = { transferId: upload.id, size, sha256 };
        await this.cleanSpool(upload);
        upload.chunks.clear();
        return upload.result;
      } catch (error) {
        if (!upload.committing) throw error;
        upload.uncertain = true;
        await this.cleanSpool(upload);
        throw new HuhuError("INTERNAL", "发布回执丢失，请检查远端目标和临时文件", {
          retryable: false,
          details: { outcome: "unknown" },
        });
      } finally {
        delete upload.committing;
      }
    });
  }

  async cancel(owner: string, id: string, authorize: (id: string) => UploadTarget) {
    const upload = this.require(owner, id);
    this.checkTarget(upload, authorize);
    if (upload.committing || upload.result) return { cancelled: false };
    await this.remove(upload);
    return { cancelled: true };
  }

  dispose() {
    this.disposed = true;
    for (const upload of this.uploads.values()) void this.remove(upload);
  }

  reconcileLostConnections() {
    for (const upload of this.uploads.values()) if (!upload.target.connected()) void this.remove(upload);
  }

  private async create(owner: string, key: string, input: z.output<typeof Start>, target: UploadTarget) {
    if (input.overwrite !== Boolean(input.expectedRevision)) throw errors.invalidInput("覆盖远端目标需要它的原修订");
    await this.manager.withSftp(
      target.source,
      "client-upload",
      input.remotePath,
      async (channel) => {
        const current = await uploadTargetRevision(channel, input.remotePath);
        if (current && !input.overwrite) throw errors.nameConflict(input.remotePath);
        if (current !== (input.expectedRevision ?? null)) throw errors.versionConflict(current ?? "");
      },
      { signal: target.signal, timeoutMs: 30_000 },
    );
    target.assert();
    const dir = await mkdtemp(path.join(tmpdir(), "huhu-ssh-upload-"));
    let fd: FileHandle | undefined;
    try {
      fd = await open(path.join(dir, "payload"), "wx+", 0o600);
      if (this.disposed) throw new HuhuError("ENGINE_CLOSING", "SSH 上传所属 Vault 已关闭");
      target.assert();
      const disconnected = () => void this.remove(upload);
      const upload: Upload = {
        id: randomUUID(),
        owner,
        key,
        target,
        input,
        dir,
        fd,
        offset: 0,
        hash: createHash("sha256"),
        chunks: new Map(),
        lifetime: new AbortController(),
        tail: Promise.resolve(),
        detach: () => target.signal.removeEventListener("abort", disconnected),
      };
      this.uploads.set(upload.id, upload);
      target.signal.addEventListener("abort", disconnected, { once: true });
      if (target.signal.aborted) {
        await this.remove(upload);
        target.signal.throwIfAborted();
      }
      this.refresh(upload);
      return upload;
    } catch (error) {
      await fd?.close().catch(() => undefined);
      await rm(dir, { recursive: true, force: true });
      throw error;
    }
  }

  private progress(upload: Upload) {
    return { transferId: upload.id, offset: upload.offset, maxBytes, chunkBytes };
  }

  private require(owner: string, id: string) {
    const upload = this.uploads.get(id);
    if (!upload || upload.owner !== owner || upload.lifetime.signal.aborted) throw errors.notFound("SSH 客户端上传");
    return upload;
  }

  private checkTarget(upload: Upload, authorize: (id: string) => UploadTarget) {
    const target = authorize(upload.input.fileSessionId);
    if (target.identity !== upload.target.identity) throw errors.notFound("上传的原文件连接");
    target.assert();
    return target;
  }

  private queue<T>(
    upload: Upload,
    authorize: (id: string) => UploadTarget,
    signal: AbortSignal,
    run: (target: UploadTarget) => Promise<T>,
  ) {
    this.checkTarget(upload, authorize);
    const next = upload.tail.then(async () => {
      signal.throwIfAborted();
      upload.lifetime.signal.throwIfAborted();
      const target = this.checkTarget(upload, authorize);
      try {
        return await run(target);
      } finally {
        if (!upload.lifetime.signal.aborted) this.refresh(upload);
      }
    });
    upload.tail = next.catch(() => undefined);
    return next;
  }

  private refresh(upload: Upload) {
    clearTimeout(upload.timer);
    upload.timer = setTimeout(() => void this.remove(upload), idleMs);
    upload.timer.unref();
  }

  private async cleanSpool(upload: Upload) {
    await upload.fd.close().catch(() => undefined);
    await rm(upload.dir, { recursive: true, force: true }).catch(() => undefined);
  }

  private async remove(upload: Upload) {
    if (upload.lifetime.signal.aborted) return;
    upload.lifetime.abort();
    clearTimeout(upload.timer);
    upload.detach();
    await upload.tail;
    this.uploads.delete(upload.id);
    await this.cleanSpool(upload);
  }
}

export function registerClientUploads(
  api: HuhuApi,
  manager: SshManager,
  files: FileSessions,
  publicFiles: PublicFileSessions,
) {
  const uploads = new ClientUploads(manager);
  const owner = (context: CapabilityContext) =>
    isWorkbenchCaller(context.caller) ? context.caller : externalSshOwner(context);
  const authorize =
    (context: CapabilityContext) =>
    (id: string): UploadTarget => {
      const workbench = isWorkbenchCaller(context.caller);
      const sessions = workbench ? files : publicFiles.files;
      const read = () => {
        if (!workbench) publicFiles.authorize(context, id);
        const session = sessions.get(id);
        if (session.state !== "ready") throw new HuhuError("SSH_DISCONNECTED", "上传的原文件连接已关闭");
        return session;
      };
      const { connectionId } = read();
      const source = sessions.source({ fileSessionId: id });
      if (typeof source === "string") throw errors.notFound("原文件会话");
      return {
        identity: connectionId,
        signal: source.signal,
        source,
        connected: () => {
          try {
            return read().connectionId === connectionId;
          } catch {
            return false;
          }
        },
        assert() {
          context.signal.throwIfAborted();
          context.assertCapabilityCurrent?.();
          if (read().connectionId !== connectionId) throw errors.notFound("上传的原文件连接");
        },
      };
    };
  const methods = sshClientUploadDescriptors;
  api.defineCapability(
    bindCapability(methods.uploadStart, (context, input) =>
      uploads.start(owner(context), input, authorize(context)(input.fileSessionId)),
    ),
  );
  api.defineCapability(
    bindCapability(methods.uploadChunk, (context, input) =>
      uploads.chunk(owner(context), input, authorize(context), context.signal),
    ),
  );
  api.defineCapability(
    bindCapability(methods.uploadComplete, (context, input) =>
      uploads.complete(owner(context), input, authorize(context), context.signal),
    ),
  );
  api.defineCapability(
    bindCapability(methods.uploadCancel, (context, input) =>
      uploads.cancel(owner(context), input.transferId, authorize(context)),
    ),
  );
  return uploads;
}
