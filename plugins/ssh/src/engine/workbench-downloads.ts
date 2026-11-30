import { createHash, type Hash } from "node:crypto";
import type { SFTPWrapper } from "ssh2";
import { HuhuError, errors } from "@huhu/contracts";
import type { z } from "zod";
import type { FileSessions } from "./file-sessions.js";
import type { SshManager } from "./manager.js";
import type { DownloadBytes, TransferHandle } from "./public-files.js";
import { downloadChunk } from "./sftp.js";

type Request = z.output<typeof DownloadBytes>;
type Page = Awaited<ReturnType<typeof downloadChunk>>;
type Session = {
  fileSessionId: string;
  remotePath: string;
  controller: AbortController;
  nextOffset: number;
  hash: Hash;
  revision?: string;
  busy: boolean;
  ready: Promise<{ channel: SFTPWrapper; signal: AbortSignal }>;
  done: Promise<void>;
  idle?: ReturnType<typeof setTimeout>;
  finish(): void;
};

/** Each Workbench download keeps its original SFTP channel through EOF, cancellation or expiry. */
export class WorkbenchDownloads {
  private readonly sessions = new Map<string, Session>();

  constructor(
    private readonly manager: SshManager,
    private readonly files: FileSessions,
  ) {}

  private open(caller: string, input: Request, key: string): Session {
    if (input.offset !== 0 || input.expectedRevision !== undefined) throw errors.invalidInput("下载需要从首块开始");
    if (this.sessions.size >= 16 || [...this.sessions.keys()].filter((id) => id.startsWith(caller + "\0")).length >= 4) throw errors.invalidInput("同时下载的文件过多");
    const controller = new AbortController();
    let opened!: (value: { channel: SFTPWrapper; signal: AbortSignal }) => void;
    let failed!: (error: unknown) => void;
    const ready = new Promise<{ channel: SFTPWrapper; signal: AbortSignal }>((resolve, reject) => {
      opened = resolve;
      failed = reject;
    });
    let finish!: () => void;
    const held = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const source = this.files.source(input);
    const done = this.manager
      .withSftp(
        source,
        "client-download",
        input.remotePath,
        async (channel, signal) => {
          opened({ channel, signal });
          await held;
        },
        { signal: controller.signal, timeoutMs: 30 * 60_000 },
      )
      .catch(failed)
      .finally(() => {
        const record = this.sessions.get(key);
        if (record?.controller === controller) {
          clearTimeout(record.idle);
          finish();
          this.sessions.delete(key);
        }
      });
    const session: Session = { fileSessionId: input.fileSessionId, remotePath: input.remotePath, controller, nextOffset: 0, hash: createHash("sha256"), ready, busy: false, done, finish };
    this.sessions.set(key, session);
    return session;
  }

  async read(caller: string, input: Request, signal: AbortSignal): Promise<Page> {
    signal.throwIfAborted();
    const key = caller + "\0" + input.transferId;
    const session = this.sessions.get(key) ?? this.open(caller, input, key);
    if (session.fileSessionId !== input.fileSessionId || session.remotePath !== input.remotePath) throw errors.notFound("原浏览器下载");
    if (session.busy || input.offset !== session.nextOffset || input.expectedRevision !== session.revision) throw errors.invalidInput("浏览器下载的位置或修订已变化");
    clearTimeout(session.idle);
    session.busy = true;
    const abort = () => session.controller.abort(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    try {
      const current = await session.ready;
      const active = AbortSignal.any([signal, current.signal]);
      const page = await downloadChunk(current.channel, input.remotePath, input.offset, input.limit, active, input.expectedRevision);
      active.throwIfAborted();
      session.hash.update(Buffer.from(page.dataBase64, "base64"));
      session.nextOffset = page.nextOffset;
      session.revision = page.revision;
      if (page.eof) {
        if (session.hash.digest("hex") !== page.fileSha256) throw new HuhuError("VERSION_CONFLICT", "远端文件整文件摘要不符，未保存下载");
        session.finish();
        await session.done;
      } else {
        session.idle = setTimeout(() => session.controller.abort(), 30_000);
        session.idle.unref();
      }
      return page;
    } catch (error) {
      session.controller.abort();
      await session.done;
      throw error;
    } finally {
      signal.removeEventListener("abort", abort);
      session.busy = false;
    }
  }

  async cancel(caller: string, { fileSessionId, transferId }: z.output<typeof TransferHandle>) {
    const session = this.sessions.get(caller + "\0" + transferId);
    if (!session || session.fileSessionId !== fileSessionId) return { cancelled: false };
    session.controller.abort();
    await session.done;
    return { cancelled: true };
  }

  dispose() {
    for (const session of this.sessions.values()) session.controller.abort();
  }
}
