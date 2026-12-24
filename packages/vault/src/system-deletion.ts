import { createHash, randomUUID } from "node:crypto";
import { lstatSync, readdirSync, realpathSync, rmSync } from "node:fs";
import path from "node:path";
import { errors, type PermanentDeletionConfirmation, type SystemDeletionResult } from "@huhu/contracts";
import { normalizeRelPath, protectedKindOf, isModuleDocument, resolveInVault, resolveReadableAsset } from "./paths.js";
import type { VaultFiles } from "./write.js";

export interface SystemTrashRequest {
  path: string;
  revision: string;
}

/** Resolve true only when the operating system accepted the item, false on refusal. */
export type SystemTrashPort = (request: SystemTrashRequest) => Promise<boolean>;

export interface DeletionOptions {
  expectedVersion?: string | undefined;
  confirmation?: PermanentDeletionConfirmation | undefined;
  owner: string;
  beforeCommit?: () => void;
  /** Runtime cancellation identity; never persisted in a deletion receipt. */
  signal?: AbortSignal;
}

interface PendingConfirmation {
  path: string;
  revision: string;
  owner: string;
  expiresAt: number;
}

const confirmationLifetime = 5 * 60_000;
const maximumConfirmations = 256;

export function inspectSystemDeletion(
  root: string,
  requestedPath: string,
): { path: string; absolute: string; revision: string; directory: boolean } {
  const relative = normalizeRelPath(requestedPath);
  const absolute = isModuleDocument(relative)
    ? realpathSync(resolveInVault(root, relative))
    : resolveReadableAsset(root, relative);
  if (absolute !== path.join(realpathSync(root), ...relative.split("/"))) throw errors.permissionDenied(relative);
  const target = lstatSync(absolute, { bigint: true, throwIfNoEntry: false });
  if (!target) throw errors.notFound(relative);
  const hash = createHash("sha256");
  const pending = [{ relative, absolute }];
  while (pending.length) {
    const entry = pending.pop()!;
    if (protectedKindOf(entry.relative) && !isModuleDocument(entry.relative))
      throw errors.permissionDenied(entry.relative);
    const info = lstatSync(entry.absolute, { bigint: true, throwIfNoEntry: false });
    if (!info) throw errors.versionConflict("");
    if (!info.isFile() && !info.isDirectory() && !info.isSymbolicLink())
      throw errors.invalidInput(`无法删除特殊文件：${entry.relative}`);
    hash.update(
      JSON.stringify([
        entry.relative,
        String(info.dev),
        String(info.ino),
        String(info.mode),
        String(info.size),
        String(info.mtimeNs),
        String(info.ctimeNs),
      ]),
    );
    if (info.isDirectory()) {
      for (const child of readdirSync(entry.absolute).sort().reverse()) {
        pending.push({ relative: `${entry.relative}/${child}`, absolute: path.join(entry.absolute, child) });
      }
    }
  }
  return { path: relative, absolute, revision: hash.digest("hex"), directory: target.isDirectory() };
}

/** Delete a reserved Vault item through its Engine host. A refusal authorizes no further mutation. */
export class SystemDeletion {
  private readonly pending = new Map<string, PendingConfirmation>();

  constructor(
    private readonly files: VaultFiles,
    private readonly moveToTrash: SystemTrashPort,
    private readonly now: () => number = Date.now,
  ) {}

  remove(path: string, options: DeletionOptions): Promise<SystemDeletionResult> {
    const relative = normalizeRelPath(path);
    return this.files.withCommit([relative], async () => {
      const item = inspectSystemDeletion(this.files.root, relative);
      if (options.expectedVersion !== undefined) {
        const version = item.directory ? item.revision : this.files.currentVersion(relative);
        if (version !== options.expectedVersion) throw errors.versionConflict(version ?? "");
      }
      options.beforeCommit?.();
      if (options.confirmation) {
        const { token, revision } = options.confirmation;
        const pending = this.pending.get(token);
        if (
          !pending ||
          pending.expiresAt <= this.now() ||
          pending.path !== relative ||
          pending.owner !== options.owner ||
          pending.revision !== revision
        ) {
          throw errors.invalidInput("永久删除确认已失效，请重新发起删除");
        }
        if (item.revision !== revision) throw errors.versionConflict(item.revision);
        rmSync(item.absolute, { recursive: item.directory });
        this.files.receipts.recordRemoval(relative);
        this.pending.delete(token);
        return { status: "removed", path: relative, disposition: "deleted" };
      }

      const moved = await this.moveToTrash({ path: relative, revision: item.revision });
      if (moved) {
        this.files.receipts.recordRemoval(relative);
        return { status: "removed", path: relative, disposition: "trash" };
      }

      const current = inspectSystemDeletion(this.files.root, relative);
      if (current.revision !== item.revision) throw errors.versionConflict(current.revision);
      const now = this.now();
      for (const [token, entry] of this.pending) if (entry.expiresAt <= now) this.pending.delete(token);
      if (this.pending.size >= maximumConfirmations) this.pending.delete(this.pending.keys().next().value!);
      const token = randomUUID();
      this.pending.set(token, {
        path: relative,
        revision: item.revision,
        owner: options.owner,
        expiresAt: now + confirmationLifetime,
      });
      return { status: "confirm-permanent", path: relative, revision: item.revision, token };
    });
  }
}
