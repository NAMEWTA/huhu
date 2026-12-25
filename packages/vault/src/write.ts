import { createHash, randomUUID } from "node:crypto";
import fs, {
  type BigIntStats,
  closeSync,
  existsSync,
  fstatSync,
  fsyncSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { open, rm, type FileHandle } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { errors, HuhuError } from "@huhu/contracts";
import { guardSynchronousCommit, queueCommit } from "./commit-queue.js";
import { filesystemIdentity, type ReadOnlyRoot } from "./identity.js";
import { CREATION_STAGE_PREFIX, normalizeRelPath, resolveInVault, resolveReadableAsset } from "./paths.js";
import { publishByMove, renameNoReplace } from "./rename.js";
import { readAsset } from "./read-asset.js";
import { ReceiptLog } from "./receipts.js";

// Preserve the spelling of the published name when the caller used a case alias.
const replacementPath = process.platform === "win32" ? realpathSync.native : realpathSync;
const sha256Of = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");
const versionFromDigest = (sha256: string): string => sha256.slice(0, 16);

/** 文件版本：字节 SHA-256 前 16 位。 */
export function versionOf(bytes: Uint8Array): string {
  return versionFromDigest(sha256Of(bytes));
}

export interface WriteOptions {
  /** string：必须等于当前版本；null：目标必须不存在；undefined：不检查。 */
  expectedVersion?: string | null;
  /** Check a live authorization or equivalent invariant at publication. */
  beforeCommit?: () => void;
  /** An already-confirmed existing parent for an exclusive new file.
   * This opt-in must never create or re-create directories. */
  expectedParentIdentity?: string;
  /** Internal transaction creation: use the existing native no-replace move or fail closed. */
  exclusiveCreateMove?: true;
}

/** File birth time also guards against reuse of a previously released inode. */
export function publicationIdentity(
  info: Parameters<typeof filesystemIdentity>[0] & { birthtimeNs: bigint },
): string | null {
  const file = filesystemIdentity(info);
  return file && info.birthtimeNs > 0n ? `${file}:${info.birthtimeNs}` : null;
}

interface TransactionWrite {
  stage: string;
  prepare(relative: string, parentIdentity: string): void;
  identify(identity: string): void;
  accept(target: string): void;
  replace(target: string, stage: string): void;
}

export interface OperationScope {
  forward(): void;
  compensate(): void;
  checkLost(): void;
  write(
    rel: string,
    bytes: Uint8Array,
    options: WriteOptions,
    transaction: TransactionWrite,
  ): Promise<{ version: string }>;
}

interface OperationWork<T> {
  lost(id: string, cause: unknown): Error;
  run(scope: OperationScope): T;
}

interface Stage {
  path: string;
  parent: string;
  identity: string;
}

export function directoryIdentity(directory: string): string {
  const info = lstatSync(directory, { bigint: true });
  const identity = info.isDirectory() && publicationIdentity(info);
  if (!identity) throw errors.invalidInput("无法核验暂存父目录身份");
  return identity;
}

/** No allocation or new check for ordinary writes. Only the opt-in caller
 * chooses this no-mkdir path and supplies its earlier parent identity. */
function confirmedExistingParent(requested: string, expected: string) {
  try {
    if (directoryIdentity(requested) === expected) {
      const directory = replacementPath(requested);
      const identity = directoryIdentity(directory);
      if (identity === expected) return { directory, identity };
    }
  } catch {
    // Missing parents and parents whose identity cannot be established both
    // require the user to check the intended folder again.
  }
  throw new HuhuError("VERSION_CONFLICT", "已确认的父目录发生变化，请重新核对");
}

function matchesStage(stage: Stage, target?: string): boolean {
  if (directoryIdentity(path.dirname(stage.path)) !== stage.parent) return false;
  const info = lstatSync(stage.path, { bigint: true, throwIfNoEntry: false });
  if (!info?.isFile() || publicationIdentity(info) !== stage.identity) return false;
  if (info.nlink === 1n) return true;
  const other = target && lstatSync(target, { bigint: true, throwIfNoEntry: false });
  return info.nlink === 2n && !!other && publicationIdentity(other) === stage.identity;
}

/** Vault 内文件读写：路径守卫 + 版本校验 + 原子写 + 自写回执。 */
export class VaultFiles {
  constructor(
    readonly root: string,
    readonly receipts: ReceiptLog = new ReceiptLog(),
    readonly readOnly = false,
    readonly readOnlyRoot?: ReadOnlyRoot,
  ) {}

  private loss?: { cause: unknown };
  private readonly retries = new Map<NodeJS.Timeout, { stage: Stage; target: string; release: () => void }>();
  protected readonly pending = new Set<Promise<unknown>>();

  protected get draining(): boolean {
    return false;
  }

  protected verifyHeld(): void {
    this.assertWritable();
  }

  protected invalidate(cause: unknown): void {
    this.loss ??= { cause };
    for (const cleanup of this.takeRetries()) cleanup.release();
  }

  private takeRetries() {
    const waiting = [...this.retries.values()];
    for (const timer of this.retries.keys()) clearTimeout(timer);
    this.retries.clear();
    return waiting;
  }

  protected async drainWrites(): Promise<void> {
    const waiting = this.takeRetries();
    if (this.pending.size) await Promise.allSettled(this.pending);
    for (const { stage, target, release } of waiting) {
      try {
        await this.finishStageCleanup(stage, target);
      } finally {
        release();
      }
    }
  }

  assertWritable(): void {
    this.admitOperation();
  }

  abs(rel: string): string {
    this.readOnlyRoot?.assertCurrent();
    return resolveInVault(this.readOnlyRoot?.physical ?? this.root, rel);
  }

  exists(rel: string): boolean {
    return existsSync(this.abs(rel));
  }

  read(rel: string, result: "sha256"): { bytes: Buffer; version: string; sha256: string } | null;
  read(rel: string): { bytes: Buffer; version: string } | null;
  read(rel: string, result?: "sha256"): { bytes: Buffer; version: string; sha256?: string } | null {
    const p = this.abs(rel);
    if (!existsSync(p) || !statSync(p).isFile()) return null;
    this.readOnlyRoot?.assertCurrent();
    const bytes = readFileSync(p);
    this.readOnlyRoot?.assertCurrent();
    const sha256 = sha256Of(bytes);
    const version = versionFromDigest(sha256);
    return result === "sha256" ? { bytes, version, sha256 } : { bytes, version };
  }

  currentVersion(rel: string): string | null {
    return this.read(rel)?.version ?? null;
  }

  /**
   * Retain the inspected bytes and the original directory entry before publishing.
   * A writer with an open handle can still update the detached original.
   */
  replaceRecoverably(rel: string, inspected: Buffer, converted: Buffer, limit: number, stateDir: string): string {
    this.guardSynchronousCommit([rel]);
    const target = resolveReadableAsset(this.root, rel);
    if (!lstatSync(this.abs(rel)).isFile()) throw errors.invalidInput(`请打开符号链接的实际文件再转换编码：${rel}`);
    const recoveryRoot = path.join(stateDir, "operations", "encoding-recovery");
    this.checkWrite();
    mkdirSync(recoveryRoot, { recursive: true, mode: 0o700 });
    this.checkWrite();
    const recovery = mkdtempSync(path.join(recoveryRoot, "conversion-"));
    const original = path.join(recovery, "original");
    const staged = path.join(recovery, "converted");
    let detached = false;
    const version = versionOf(converted);
    try {
      this.checkWrite();
      writeFileSync(path.join(recovery, "path.txt"), rel + "\n", { flag: "wx", flush: true });
      this.checkWrite();
      writeFileSync(path.join(recovery, "inspected"), inspected, { flag: "wx", flush: true });
      const mode = statSync(target).mode & 0o777;
      this.checkWrite();
      writeFileSync(staged, converted, { flag: "wx", mode, flush: true });
      this.checkWrite();
      renameNoReplace(target, original, rel);
      detached = true;
      if (!lstatSync(original).isFile()) throw errors.invalidInput("原文件已被其他条目替换");
      const current = readAsset(recovery, "original", 0, limit, undefined, limit).bytes;
      if (!current.equals(inspected)) throw errors.versionConflict(versionOf(current));
      this.receipts.record(rel, version);
      this.checkWrite();
      renameNoReplace(staged, target, rel);
      return version;
    } catch (error) {
      this.receipts.forget(rel, version);
      if (!detached && !lstatSync(original, { throwIfNoEntry: false })) {
        this.checkWrite();
        rmSync(recovery, { recursive: true, force: true });
        throw error;
      }
      try {
        this.checkWrite();
        renameNoReplace(original, target, rel);
      } catch {
        // The destination was reclaimed or became unavailable. Keep the detached entry.
      }
      throw new HuhuError("VERSION_CONFLICT", `转换已停止：${rel}。可在 ${recovery} 找到转换前的字节及恢复说明。`, {
        details: { path: rel, recoveryPath: recovery, cause: error instanceof Error ? error.message : String(error) },
      });
    }
  }

  private async reserve<T>(paths: string[], work: () => T | Promise<T>): Promise<T> {
    const commit = queueCommit(paths, work);
    this.pending.add(commit);
    try {
      return await commit;
    } finally {
      this.pending.delete(commit);
    }
  }

  /** @internal Reject new work without mistaking shutdown for lost ownership. */
  admitOperation(): void {
    if (this.loss || this.readOnly || this.draining) throw errors.readOnlyVault();
  }

  private checkWrite(): void {
    this.admitOperation();
    try {
      this.assertWritable();
    } catch (cause) {
      this.invalidate(cause);
      throw cause;
    }
  }

  private scope<T>(id: string, members: Set<string>, work: OperationWork<T>) {
    this.admitOperation();
    let active = true;
    const checkLost = () => {
      if (!active) throw errors.readOnlyVault();
      if (this.loss) throw work.lost(id, this.loss.cause);
    };
    const probe = (compensating: boolean) => {
      checkLost();
      if (!compensating && this.draining) throw errors.readOnlyVault();
      try {
        if (compensating) this.verifyHeld();
        else this.assertWritable();
      } catch (cause) {
        this.invalidate(cause);
        checkLost();
      }
    };
    const forward = () => probe(false);
    const scope: OperationScope = {
      checkLost,
      forward,
      compensate: () => probe(true),
      write: (rel, bytes, options, transaction) => {
        forward();
        if (!members.has(this.abs(rel))) throw new Error("Write path is outside the reserved operation");
        return this.writeChecked(rel, Buffer.from(bytes), options, forward, transaction);
      },
    };
    return {
      run: () => {
        forward();
        return work.run(scope);
      },
      revoke: () => {
        active = false;
      },
    };
  }

  /** @internal Reserve the official log and all business paths together. */
  async withOperation<T>(
    opId: string,
    logPath: string,
    paths: readonly string[],
    work: OperationWork<Promise<T>>,
  ): Promise<T> {
    const members = new Set(paths.map((rel) => this.abs(rel)));
    const operation = this.scope(opId, members, work);
    return this.reserve([path.resolve(logPath), ...members], async () => {
      try {
        return await operation.run();
      } finally {
        operation.revoke();
      }
    });
  }

  /** @internal Synchronous recovery must not race an outstanding open or rename. */
  synchronousOperation<T>(opId: string, logPath: string, paths: readonly string[], work: OperationWork<T>): T {
    const root = realpathSync(this.root);
    const members = new Set(paths.map((rel) => path.resolve(root, normalizeRelPath(rel))));
    const operation = this.scope(opId, members, work);
    try {
      guardSynchronousCommit([path.resolve(logPath), ...members]);
      return operation.run();
    } finally {
      operation.revoke();
    }
  }

  async write(rel: string, bytes: Uint8Array, opts: WriteOptions = {}): Promise<{ version: string }> {
    this.checkWrite();
    const target = this.abs(rel);
    const content = Buffer.from(bytes);
    const options = { ...opts };
    return this.reserve([target], () => {
      this.checkWrite();
      return this.writeChecked(rel, content, options, () => this.checkWrite());
    });
  }

  withCommit<T>(paths: readonly string[], work: (write: VaultFiles["write"]) => T | Promise<T>): Promise<T> {
    this.checkWrite();
    const members = new Set(paths.map((rel) => this.abs(rel)));
    return this.reserve([...members], async () => {
      this.checkWrite();
      let active = true;
      const check = () => {
        if (!active) throw errors.readOnlyVault();
        this.checkWrite();
      };
      try {
        return await work((rel, bytes, opts = {}) => {
          check();
          if (!members.has(this.abs(rel))) throw new Error("Write path is outside the reserved commit");
          return this.writeChecked(rel, Buffer.from(bytes), opts, check);
        });
      } finally {
        active = false;
      }
    });
  }

  guardSynchronousCommit(paths: readonly string[]): void {
    this.checkWrite();
    const root = realpathSync(this.root);
    guardSynchronousCommit(paths.map((rel) => path.resolve(root, normalizeRelPath(rel))));
  }

  private checkVersion(rel: string, expectedVersion: string | null | undefined): void {
    if (expectedVersion === null) {
      if (this.exists(rel)) throw errors.nameConflict(rel);
    } else if (expectedVersion !== undefined) {
      const current = this.currentVersion(rel);
      if (current !== expectedVersion)
        throw current === null ? errors.notFound(`文件不存在：${rel}`) : errors.versionConflict(current);
    }
  }

  private async writeChecked(
    rel: string,
    bytes: Buffer,
    options: WriteOptions,
    check: () => void,
    transaction?: TransactionWrite,
  ): Promise<{ version: string }> {
    check();
    const steps = this.stageWrite(rel, bytes, options, check, transaction);
    let result = steps.next();
    while (!result.done) {
      let value: unknown;
      try {
        value = await result.value;
      } catch (error) {
        result = steps.throw(error);
        continue;
      }
      result = steps.next(value);
    }
    return result.value;
  }

  // A fenced create runs from authorization through publication in one turn.
  // The asynchronous driver sends failures back into this same close/finally.
  private *stageWrite(
    rel: string,
    bytes: Buffer,
    { expectedVersion, beforeCommit, exclusiveCreateMove, expectedParentIdentity }: WriteOptions,
    check: () => void,
    transaction?: TransactionWrite,
  ): Generator<Promise<unknown>, { version: string }, unknown> {
    const create = expectedVersion === null;
    const sync = create && !!beforeCommit;
    if (expectedParentIdentity !== undefined && (!sync || !expectedParentIdentity))
      throw errors.invalidInput("必须使用有当前许可的独占创建来核对已有父目录");
    const authorize = () => {
      check();
      try {
        beforeCommit?.();
      } finally {
        check();
      }
    };
    const absolute = this.abs(rel);
    this.checkVersion(rel, expectedVersion);
    check();
    if (expectedParentIdentity === undefined) mkdirSync(path.dirname(absolute), { recursive: true });
    else confirmedExistingParent(path.dirname(absolute), expectedParentIdentity);
    if (sync) authorize();
    const previous = create ? undefined : statSync(absolute, { throwIfNoEntry: false });
    const target = previous ? replacementPath(absolute) : absolute;
    const confirmed =
      expectedParentIdentity === undefined
        ? undefined
        : confirmedExistingParent(path.dirname(target), expectedParentIdentity);
    const directory = confirmed?.directory ?? replacementPath(path.dirname(target));
    const name = transaction ? path.posix.basename(transaction.stage) : CREATION_STAGE_PREFIX + randomUUID();
    const stage = path.join(directory, name);
    const relative = normalizeRelPath(path.relative(realpathSync(this.root), stage).split(path.sep).join("/"));
    const parent = confirmed?.identity ?? directoryIdentity(directory);
    const version = versionOf(bytes);
    check();
    transaction?.prepare(relative, parent);
    const release = transaction ? undefined : this.receipts.trackTemporaryFile(relative);
    let evidence: Stage | undefined;
    let published = false;
    try {
      check();
      const file = sync ? openSync(stage, "wx") : ((yield open(stage, "wx", previous?.mode)) as FileHandle);
      try {
        check();
        const stat =
          typeof file === "number"
            ? fstatSync(file, { bigint: true })
            : ((yield file.stat({ bigint: true })) as BigIntStats);
        check();
        const identity = publicationIdentity(stat);
        if (!identity || !stat.isFile() || stat.nlink !== 1n) throw errors.invalidInput("无法核验暂存文件身份");
        const opened = { path: stage, parent, identity };
        if (!matchesStage(opened)) throw errors.versionConflict(expectedVersion ?? "");
        evidence = opened;
        check();
        transaction?.identify(identity);
        check();
        if (typeof file === "number") writeFileSync(file, bytes);
        else yield file.writeFile(bytes);
        check();
        if (typeof file !== "number" && previous) {
          if (process.getuid && (previous.uid !== process.getuid() || previous.gid !== process.getgid?.())) {
            check();
            try {
              yield file.chown(previous.uid, previous.gid);
            } catch (error) {
              check();
              const code = (error as NodeJS.ErrnoException).code;
              if (code !== "EPERM" && code !== "EINVAL") throw error;
            }
            check();
          }
          yield file.chmod(previous.mode);
          check();
        }
        if (typeof file === "number") fsyncSync(file);
        else yield file.sync();
        check();
      } catch (error) {
        check();
        throw error;
      } finally {
        // Even a lost writer must close the handle. Never let a close failure
        // replace the first failed lease probe.
        try {
          if (typeof file === "number") closeSync(file);
          else yield file.close();
        } finally {
          check();
        }
      }

      const validate = () => {
        this.checkVersion(rel, expectedVersion);
        const current = this.abs(rel);
        if (
          (!create && existsSync(current) ? replacementPath(current) : current) !== target ||
          replacementPath(path.dirname(target)) !== directory ||
          !matchesStage(evidence!) ||
          !readFileSync(stage).equals(bytes)
        )
          throw errors.versionConflict(expectedVersion ?? "");
        check();
      };
      for (let attempt = 0; ; attempt++) {
        if (!create) authorize();
        validate();
        if (transaction) {
          transaction.accept(target);
          validate();
        }
        this.receipts.record(rel, version);
        try {
          check();
          if (create) {
            if (exclusiveCreateMove) renameNoReplace(stage, target, rel);
            else if (!publishByMove(stage, target, rel)) {
              validate();
              try {
                linkSync(stage, target);
              } catch (error) {
                check();
                if (!linkUnsupported(error)) throw error;
                validate();
                renameNoReplace(stage, target, rel);
              }
            }
          } else if (transaction) transaction.replace(target, stage);
          else if (expectedVersion === undefined && !beforeCommit) {
            // Keep the lease and path reservation until the callback settles.
            yield promisify(fs.rename)(stage, target);
          } else renameSync(stage, target);
          published = true;
          return { version };
        } catch (error) {
          this.receipts.forget(rel, version);
          check();
          const code = (error as NodeJS.ErrnoException).code;
          if (create && code === "EEXIST") throw errors.nameConflict(rel);
          if (create || transaction || process.platform !== "win32" || code !== "EPERM" || attempt >= 7) throw error;
          yield delay(10 * 2 ** attempt);
          check();
        }
      }
    } catch (error) {
      check();
      throw error;
    } finally {
      // Transaction stages belong exclusively to the log, even before fstat.
      if (release) {
        let deferred = false;
        try {
          if (evidence && !this.loss) {
            if (this.draining) yield this.finishStageCleanup(evidence, published ? target : undefined);
            else {
              check();
              if (matchesStage(evidence, published ? target : undefined)) {
                check();
                if (sync) rmSync(stage);
                else yield rm(stage);
              }
            }
          }
        } catch {
          // Shutdown can begin while the first unlink is in flight.
          if (evidence && this.draining) yield this.finishStageCleanup(evidence, published ? target : undefined);
          else if (published && evidence && !this.loss) {
            this.retryStageCleanup(evidence, target, release, 1);
            deferred = true;
          }
        } finally {
          if (!deferred) release();
        }
      }
    }
  }

  // Only a previously accepted write may finish after sealing. This probe
  // checks the actual lease without admitting any new publication.
  private async finishStageCleanup(stage: Stage, target?: string): Promise<void> {
    if (this.loss) return;
    try {
      if (!matchesStage(stage, target)) return;
      try {
        this.verifyHeld();
      } catch (cause) {
        this.invalidate(cause);
        return;
      }
      await rm(stage.path);
    } catch (error) {
      console.warn("[huhu] stage cleanup failed before writer release", path.relative(this.root, stage.path), error);
    }
  }

  private retryStageCleanup(stage: Stage, target: string, release: () => void, attempt: number): void {
    // A failed unlink can itself span a takeover. Probe before scheduling
    // and again immediately before the next unlink.
    try {
      this.checkWrite();
    } catch {
      release();
      return;
    }
    const timer = setTimeout(() => {
      this.retries.delete(timer);
      try {
        if (this.loss || this.draining || !matchesStage(stage, target)) return release();
        this.checkWrite();
      } catch {
        release();
        return;
      }
      const removal = rm(stage.path).then(release, async (error) => {
        if (this.draining) await this.finishStageCleanup(stage, target);
        else if (!this.loss) {
          if (attempt < 5) return this.retryStageCleanup(stage, target, release, attempt + 1);
          console.warn("[huhu] stage cleanup retries exhausted", path.relative(this.root, stage.path), error);
        }
        release();
      });
      this.pending.add(removal);
      void removal.finally(() => this.pending.delete(removal));
    }, 200 * attempt);
    timer.unref();
    this.retries.set(timer, { stage, target, release });
  }
}

function linkUnsupported(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === "EPERM" || code === "EXDEV" || code === "ENOTSUP" || code === "EOPNOTSUPP";
}
