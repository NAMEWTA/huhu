import { randomUUID } from "node:crypto";
import { errors } from "@huhu/contracts";
import type { WebSessionPrincipal } from "./web-sessions.js";

type TransferOwner = {
  session: WebSessionPrincipal;
  /** The original resource can close independently of the browser session. */
  resourceSignal?: AbortSignal;
};

export type AuthorizedDownload = TransferOwner & {
  direction: "download";
  filename: string;
  contentType?: string;
  size?: number;
  read(signal: AbortSignal): AsyncIterable<Uint8Array>;
};

export type StagedUpload = { path: string; size: number };
export type AuthorizedUpload = TransferOwner & {
  direction: "upload";
  maxBytes: number;
  expectedSize?: number;
  /** Consume the complete private file before returning. The handler owns its cleanup. */
  complete(file: StagedUpload, signal: AbortSignal): Promise<unknown>;
};

type AuthorizedTransfer = AuthorizedDownload | AuthorizedUpload;
type Claim = { transfer: AuthorizedTransfer; signal: AbortSignal; expiresAt: number; retire(): void };
const defaultTtlMs = 10 * 60_000;

/** One physical Vault owns these single-use authorizations. Modules issue them after domain checks. */
export class TransferHandles {
  private readonly pending = new Map<string, Claim>();

  constructor(
    private readonly vaultInstance: string,
    private readonly ttlMs = defaultTtlMs,
  ) {
    if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0 || ttlMs > 2 ** 31 - 1) throw new RangeError("Invalid transfer handle lifetime");
  }

  issue(transfer: AuthorizedTransfer): string {
    const { session, resourceSignal } = transfer;
    if (session.vaultInstance !== this.vaultInstance) throw errors.permissionDenied("传输句柄不属于当前 Vault");
    const signal = resourceSignal ? AbortSignal.any([session.signal, resourceSignal]) : session.signal;
    signal.throwIfAborted();
    if (transfer.direction === "download") {
      if (transfer.size !== undefined && !validSize(transfer.size)) throw errors.invalidInput("下载大小无效");
    } else if (!validSize(transfer.maxBytes) || (transfer.expectedSize !== undefined && (!validSize(transfer.expectedSize) || transfer.expectedSize > transfer.maxBytes))) {
      throw errors.invalidInput("上传大小无效");
    }

    const handle = randomUUID();
    const retire = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", retire);
      this.pending.delete(handle);
    };
    const timer = setTimeout(retire, this.ttlMs).unref();
    signal.addEventListener("abort", retire, { once: true });
    this.pending.set(handle, { transfer: { ...transfer }, signal, expiresAt: Date.now() + this.ttlMs, retire });
    return handle;
  }

  claim(handle: string, direction: AuthorizedTransfer["direction"], session: WebSessionPrincipal): Pick<Claim, "transfer" | "signal"> | undefined {
    const entry = this.pending.get(handle);
    if (!entry || entry.transfer.direction !== direction || entry.transfer.session !== session) return;
    entry.retire();
    if (entry.signal.aborted || Date.now() >= entry.expiresAt) return;
    return { transfer: entry.transfer, signal: entry.signal };
  }
}

function validSize(bytes: number): boolean {
  return Number.isSafeInteger(bytes) && bytes >= 0;
}
