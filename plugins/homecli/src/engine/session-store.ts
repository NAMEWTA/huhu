import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { launchHash, type LaunchReceipt } from "./launch-binding.js";
import { unknownSessionLaunch, type SessionRecord, type SessionsDeps } from "./session-record.js";

type LaunchIndexIdentity = Pick<LaunchReceipt, "vaultId" | "machineId" | "intentHash" | "literalIntentHash"> & {
  requestId: string;
};
export type LaunchIndex = LaunchIndexIdentity & { executionHash: string; sessionId: string };

/** The sole durable session / launch-request index owner. No Core side effects. */
export class SessionStore {
  constructor(private readonly d: SessionsDeps) {}

  private file(id: string): string {
    return path.join(this.d.dir, `${id}.json`);
  }
  save(s: SessionRecord): void {
    this.d.signal?.throwIfAborted();
    mkdirSync(this.d.dir, { recursive: true });
    const tmp = `${this.file(s.id)}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(s, null, 2), { flush: true });
    renameSync(tmp, this.file(s.id)); // 原子替换：崩溃时不会留下写到一半的记录（“发送中”标记依赖它）
    if (s.spaceId.startsWith("space-task") && (s.state === "exited" || s.state === "failed"))
      this.d.onTaskDirectoryExit?.();
  }

  private requestFile(requestId: string): string {
    return path.join(path.dirname(this.d.dir), "launch-requests", launchHash(requestId) + ".json");
  }

  private readSessionFile(name: string): SessionRecord {
    const session = JSON.parse(readFileSync(path.join(this.d.dir, name), "utf8")) as SessionRecord | null;
    if (
      !session ||
      typeof session.id !== "string" ||
      name !== session.id + ".json" ||
      typeof session.requestId !== "string" ||
      typeof session.createdAt !== "string"
    ) {
      throw new Error("Session file has no verifiable identity");
    }
    return session;
  }

  recordLaunchRequest(
    session: SessionRecord,
    { vaultId, machineId, intentHash, executionHash, literalIntentHash }: LaunchReceipt,
  ): void {
    const file = this.requestFile(session.requestId);
    if (existsSync(file)) {
      if (this.recordedLaunch(session.requestId)?.id !== session.id)
        throw unknownSessionLaunch(session, "launch_receipt_unavailable");
      return;
    }
    mkdirSync(path.dirname(file), { recursive: true });
    const index: LaunchIndex = {
      vaultId,
      machineId,
      intentHash,
      executionHash,
      ...(literalIntentHash ? { literalIntentHash } : {}),
      requestId: session.requestId,
      sessionId: session.id,
    };
    // The request remains recognizable even if its session file is later interrupted, damaged or removed.
    try {
      writeFileSync(file, JSON.stringify(index), { flag: "wx", flush: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST")
        throw unknownSessionLaunch(session, "launch_receipt_unavailable");
      throw error;
    }
  }

  readRequestIndex(requestId: string): LaunchIndex | undefined {
    let contents: string;
    try {
      contents = readFileSync(this.requestFile(requestId), "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw unknownSessionLaunch({ requestId }, "launch_receipt_unavailable");
    }
    try {
      const index = JSON.parse(contents) as LaunchIndex;
      if (
        index.requestId !== requestId ||
        index.vaultId !== this.d.vaultId ||
        index.machineId !== this.d.spaces.machineId ||
        !/^sess-[a-z0-9-]+$/i.test(index.sessionId)
      )
        throw new Error("Launch index has no verifiable identity");
      return index;
    } catch {
      throw unknownSessionLaunch({ requestId }, "launch_receipt_unavailable");
    }
  }

  recordedLaunch(requestId: string, index = this.readRequestIndex(requestId)): SessionRecord | undefined {
    const unavailable = (id?: string) =>
      unknownSessionLaunch({ requestId, ...(id ? { id } : {}) }, "launch_receipt_unavailable");
    if (index) {
      const id = index.sessionId;
      try {
        const session = this.readSessionFile(id + ".json");
        const receipt = session.launchReceipt;
        if (
          session.requestId !== requestId ||
          !receipt ||
          receipt.vaultId !== index.vaultId ||
          receipt.machineId !== index.machineId ||
          receipt.intentHash !== index.intentHash ||
          receipt.executionHash !== index.executionHash ||
          (index.literalIntentHash !== undefined && receipt.literalIntentHash !== index.literalIntentHash)
        )
          throw unavailable(id);
        return session;
      } catch {
        throw unavailable(id);
      }
    }

    // Before the index existed, a damaged file could contain the very request being retried.
    const files = this.sessionFiles();
    let match: SessionRecord | undefined;
    let unreadable = false;
    for (const file of files) {
      let session: SessionRecord;
      try {
        session = this.readSessionFile(file);
      } catch {
        unreadable = true;
        continue;
      }
      if (session.requestId !== requestId) continue;
      if (match || (session.launchReceipt && !this.localReceipt(session.launchReceipt))) throw unavailable();
      match = session;
    }
    if (unreadable && !match?.launchReceipt?.attempt) throw unavailable(match?.id);
    return match;
  }

  private sessionFiles(): string[] {
    try {
      return readdirSync(this.d.dir).filter((name) => name.endsWith(".json"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }

  private localReceipt(receipt: LaunchReceipt): boolean {
    return receipt.vaultId === this.d.vaultId && receipt.machineId === this.d.spaces.machineId;
  }

  private localSessionFile(name: string): SessionRecord | undefined {
    let session: SessionRecord;
    try {
      session = this.readSessionFile(name);
    } catch {
      return undefined;
    }
    if (!session.launchReceipt || this.localReceipt(session.launchReceipt)) return session;
  }

  list(spaceId?: string): SessionRecord[] {
    const sessions: SessionRecord[] = [];
    for (const name of this.sessionFiles()) {
      const session = this.localSessionFile(name);
      if (session && (!spaceId || session.spaceId === spaceId)) sessions.push(session);
    }
    return sessions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  find(id: string): SessionRecord | undefined {
    const name = `${id}.json`;
    if (this.sessionFiles().includes(name)) return this.localSessionFile(name);
  }

  get(id: string): SessionRecord {
    const s = this.find(id);
    if (!s) throw errors.notFound("会话不存在");
    return s;
  }

  resumeOwner(sessionId: string): string | undefined {
    try {
      const session = this.readSessionFile(sessionId + ".json");
      if (session.launchReceipt && this.localReceipt(session.launchReceipt)) return session.historyLaunch?.dispatch?.id;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}
