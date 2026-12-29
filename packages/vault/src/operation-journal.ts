import { randomUUID } from "node:crypto";
import {
  closeSync,
  fstatSync,
  fsyncSync,
  openSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  type BigIntStats,
} from "node:fs";
import path from "node:path";
import { errors, HuhuError } from "@huhu/contracts";
import { renameNoReplace } from "./rename.js";
import { confirmedExistingParent, identifyEmptyStage, replacementPath, type TransactionWrite } from "./write-stage.js";
import { normalizeRelPath } from "./paths.js";
import { type OperationScope, directoryIdentity, publicationIdentity, VaultFiles, versionOf } from "./write.js";

/** Narrow, engine-owned publication of a new directory whose only initial
 * member is the preceding transaction-created SKILL.md. Never used for
 * ordinary directory moves. Identities are captured from the exclusive local
 * staging directory and both real parents, then durably recorded. */
interface OwnedFreshDirectory {
  directoryIdentity: string;
  sourceParentIdentity: string;
  targetParentIdentity: string;
}

export type OpStep = { entityId?: string } & (
  | { action: "write"; path: string; bytes: Uint8Array; expectedVersion?: string | null }
  | {
      action: "rename";
      from: string;
      path: string;
      caseOnly?: true;
      expectedVersion?: string;
      ownedFreshDirectory?: OwnedFreshDirectory;
    }
  | { action: "delete"; path: string; expectedVersion?: string }
);

export interface StepRecord {
  action: "write" | "rename" | "delete";
  path: string;
  entityId?: string;
  from?: string;
  creationStage?: string;
  creationStageIdentity?: string;
  stageParentIdentity?: string;
  undone?: boolean;
  renameStage?: string;
  renameStageDirectoryIdentity?: string;
  renameParentIdentity?: string;
  renameIdentity?: string | null;
  ownedFreshDirectory?: OwnedFreshDirectory & { initialSize: number };
  beforeVersion: string | null;
  afterVersion: string | null;
  done: boolean;
  phase?: "prepared" | "accepted" | "confirmed";
  retained?: RetainedEntry;
}

export interface RetainedEntry {
  target: string;
  dir: string;
  dirIdentity?: string;
  parentIdentity: string;
  originalIdentity: string;
}

/** A temporary two-name creation publication proved by its exact, live
 * operation hook. It expires when that hook returns and never grants writes. */
export type CreationPeerProof = (relative: string, info: BigIntStats, version: string) => boolean;

export interface OperationHooks {
  /** Authorize preparing an absent subtree under the same lease, before
   * opening any file. Every publication still needs beforePublish. */
  newTree?: string;
  /** Authorize each empty stage before opening it, including index 0 with
   * the new tree's parents. Writing bytes still requires beforePublish. */
  beforeReserve?: (index: number) => void;
  beforeCommit?: () => void;
  afterPrepare?: () => void;
  beforePublish?: (index: number) => void;
  beforeOwnedDirectoryPublish?: (index: number) => void;
  beforeFinalize?: (creationPeer: CreationPeerProof) => void;
  afterPublish?: (index: number, creationPeer: CreationPeerProof) => void;
  afterStep?: (index: number) => void;
  retainCommitProof?: true;
  exclusiveCreateMove?: true;
}

export type OpState = "prepared" | "committed" | "rolled_back" | "needs_attention";

export interface OpRecord {
  opId: string;
  kind: string;
  state: OpState;
  steps: StepRecord[];
  createdAt: string;
  attention?: string[];
  diagnostics?: Diagnostic[];
  retainCommitProof?: true;
  /** 全量清理完成后，该操作不再拥有任何暂存名字。 */
  stagingCleared?: true;
}

type RecordChange = (next: OpRecord) => void;

// A lease failure must escape the best-effort handlers for conflicting
// entries and deferred cleanup. The next writer must see the last durable log.
class OperationLeaseLost extends HuhuError {
  constructor(opId: string, cause: unknown) {
    super("WRITE_PARTIAL", "无法确认资料库写锁，操作已停止，请由持锁实例核对恢复记录", {
      details: { opId },
      recovery: [{ action: "open-health", label: "查看恢复详情" }],
    });
    this.cause = cause;
  }
}

export function stepPaths(steps: readonly { path: string; from?: string }[]): string[] {
  return steps.flatMap(({ path, from }) => (from ? [from, path] : [path]));
}

export function atOrBelow(relative: string, parent: string): boolean {
  return relative === parent || relative.startsWith(`${parent}/`);
}

export function folded(relative: string): string {
  return relative.normalize("NFC").toLowerCase();
}

export function entryIdentity(absolute: string): string | null {
  const info = lstatSync(absolute, { bigint: true, throwIfNoEntry: false });
  return info ? publicationIdentity(info) : null;
}

export interface Diagnostic {
  step: number;
  path: string;
  reason: string;
}

export function lost(id: string, cause: unknown) {
  return new OperationLeaseLost(id, cause);
}

export function present(file: string) {
  return !!lstatSync(file, { throwIfNoEntry: false });
}

export function requireEvidence(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error(reason);
}

export function evidence(file: string) {
  const identity = entryIdentity(file);
  if (!identity) throw errors.invalidInput("卷无法提供稳定条目身份");
  return identity;
}

export function created(step: StepRecord): boolean {
  return step.action === "write" && step.beforeVersion === null;
}

export function matchesNewIdentity(step: StepRecord, id: string | null): boolean {
  if (!id || !step.creationStageIdentity) return false;
  if (id === step.creationStageIdentity) return true;
  // NTFS can tunnel the old name's birth time into the incoming file.
  if (process.platform !== "win32" || !step.retained) return false;
  const [dev, ino, birth] = step.creationStageIdentity.split(":");
  const previousBirth = step.retained.originalIdentity.split(":")[2];
  return !!birth && !!previousBirth && id === [dev, ino, previousBirth].join(":");
}

export function matchesEntry(file: string, identity: string | undefined | null, version: string | null): boolean {
  if (!identity || entryIdentity(file) !== identity) return false;
  const info = lstatSync(file);
  return (
    info.isSymbolicLink() ||
    (info.isDirectory() ? version === null : info.isFile() && versionOf(readFileSync(file)) === version)
  );
}

function sameDraft(file: string, id: string, bytes: string) {
  const info = lstatSync(file, { bigint: true, throwIfNoEntry: false });
  return (
    info?.isFile() && info.nlink === 1n && publicationIdentity(info) === id && readFileSync(file, "utf8") === bytes
  );
}

export class UncertainLog extends HuhuError {
  constructor(opId: string) {
    super("WRITE_PARTIAL", "无法确定操作日志是否已发布，请核对恢复记录", { details: { opId } });
  }
}

// Only a published candidate can advance the state used for compensation.
// The random draft is never a recovery input, even if its bytes are complete.
export class Journal {
  compensating = false;
  private readonly creationBatch: boolean;
  private publishedCreation?: number;
  private reserve?: (index: number) => void;
  private reserved?: { index: number; path: string; fd: number; identity: string };
  private readonly tracked = new Map<string, () => void>();
  constructor(
    readonly scope: OperationScope,
    private readonly file: string,
    public record: OpRecord,
  ) {
    this.creationBatch = record.steps.length > 1 && record.steps.every(created);
  }

  check() {
    if (this.compensating) this.scope.compensate();
    else this.scope.forward();
  }

  hook(fn?: () => void) {
    this.check();
    if (!fn) return;
    try {
      fn();
    } finally {
      this.check();
    }
  }

  track(files: VaultFiles, ...names: string[]) {
    for (const name of names)
      if (!this.tracked.has(name)) this.tracked.set(name, files.receipts.trackTemporaryFile(name));
  }
  private discardReservation(fd: number) {
    // A failed close must not prevent rollback or replace the original lease failure.
    try {
      closeSync(fd);
    } catch (error) {
      console.error("[huhu] failed to close reserved stage", this.record.opId, error);
    }
  }
  closeReserved() {
    const file = this.reserved;
    delete this.reserved;
    if (file) this.discardReservation(file.fd);
  }
  release() {
    try {
      this.closeReserved();
    } finally {
      for (const release of this.tracked.values()) release();
    }
  }
  move(from: string, to: string, label: string) {
    if (present(to)) throw errors.nameConflict(label);
    this.check();
    try {
      renameNoReplace(from, to, label);
    } finally {
      this.check();
    }
  }

  // Only an explicitly new, entirely created tree may provision all its
  // parents before the first file. No user directory is adopted below root.
  prepareTree(files: VaultFiles, hooks: OperationHooks) {
    const root = hooks.newTree;
    if (root === undefined) return;
    const steps = this.record.steps;
    if (
      !this.canGroupCreates(hooks) ||
      !hooks.beforePublish ||
      normalizeRelPath(root) !== root ||
      !steps.every((s) => s.path.startsWith(root + "/") && s.creationStage)
    )
      throw errors.invalidInput("新目录必须只包含逐项核准的新建文件");

    // An alias needs the actual spelling reported by stageWrite. Plan all
    // prefixes first, so mixed spellings take the per-file path before mkdir.
    if (present(files.abs(root))) throw errors.nameConflict(root);
    const planned = new Map<string, string>();
    for (const step of steps) {
      let rel = "";
      for (const name of step.path.split("/").slice(0, -1)) {
        rel = rel ? rel + "/" + name : name;
        const key = folded(rel);
        const spelling = planned.get(key);
        if (spelling && spelling !== rel) return;
        planned.set(key, rel);
      }
    }

    const directories = new Map<string, string>();
    for (const rel of planned.values()) {
      this.check();
      const dir = files.abs(rel);
      const parent = path.posix.dirname(rel);
      if (parent !== ".")
        requireEvidence(directoryIdentity(path.dirname(dir)) === directories.get(parent), "新建目录的父目录已变化");
      if (!present(dir)) this.hook(() => mkdirSync(dir));
      else if (atOrBelow(rel, root)) throw errors.nameConflict(rel);
      else if (replacementPath(dir) !== dir) return;
      directories.set(rel, directoryIdentity(dir));
    }
    // Bind the parents and, if authorized, the first empty stage in one
    // prepared record. stageWrite still rechecks the parents around authorization.
    if (process.platform === "win32" && hooks.beforeReserve) this.reserve = hooks.beforeReserve;
    const firstParent = directories.get(path.posix.dirname(steps[0]!.path));
    this.saveWithReservation(files, 0, firstParent, (next) => {
      for (const step of next.steps) {
        const parent = path.posix.dirname(step.path);
        const identity = directories.get(parent);
        requireEvidence(identity && directoryIdentity(files.abs(parent)) === identity, "新建目录身份发生变化");
        step.stageParentIdentity = identity;
      }
    });
  }

  writeStage(files: VaultFiles, index: number, hooks: OperationHooks): Omit<TransactionWrite, "accept" | "replace"> {
    const step = this.record.steps[index]!;
    return {
      stage: step.creationStage!,
      prepare: (name, parent) => {
        this.prepareWrite(index, name, parent, hooks);
        this.track(files, name, name + "-rollback");
      },
      takeReserved: (name) => {
        const file = this.reserved;
        if (!file) return;
        requireEvidence(
          file.index === index && file.path === name && file.identity === step.creationStageIdentity,
          "预留的暂存文件与日志不符",
        );
        delete this.reserved;
        return file;
      },
      identify: (creationStageIdentity) => this.step(index, { creationStageIdentity }),
    };
  }

  // The current file is already flushed and checked. Carry one empty stage's
  // handle proof in this acceptance, before any bytes or public name for it.
  acceptCreation(files: VaultFiles, index: number) {
    const next = index + 1;
    this.saveWithReservation(files, next, this.record.steps[next]?.stageParentIdentity, (record) => {
      record.steps[index]!.phase = "accepted";
    });
  }

  private saveWithReservation(files: VaultFiles, index: number, parent: string | undefined, change: RecordChange) {
    const step = this.record.steps[index];
    const authorize = this.reserve;
    if (!authorize || !step) return this.save(change);
    const stage = step.creationStage;
    requireEvidence(!this.reserved && stage && parent && !step.creationStageIdentity, "缺少新建目录的预留依据");
    this.hook(() => authorize(index));
    const target = files.abs(step.path);
    if (present(target)) throw errors.nameConflict(step.path);
    const { directory } = confirmedExistingParent(path.dirname(target), parent);
    const name = path.join(directory, path.posix.basename(stage));
    this.track(files, stage, stage + "-rollback");
    this.check();
    const fd = openSync(name, "wx");
    try {
      this.check();
      const identity = identifyEmptyStage(fd, name, parent);
      this.save((record) => {
        change(record);
        requireEvidence(record.steps[index]!.stageParentIdentity === parent, "暂存文件的父目录与预留依据不符");
        record.steps[index]!.creationStageIdentity = identity;
      });
      this.reserved = { index, fd, identity, path: name };
    } finally {
      if (!this.reserved) this.discardReservation(fd);
    }
  }

  private canGroupCreates(hooks: OperationHooks) {
    return (
      this.creationBatch && !hooks.afterStep && !hooks.afterPublish && !hooks.beforeFinalize && !hooks.retainCommitProof
    );
  }

  prepareWrite(index: number, creationStage: string, stageParentIdentity: string, hooks: OperationHooks) {
    const planned = this.record.steps[index]!;
    if (planned.stageParentIdentity !== undefined) {
      requireEvidence(
        planned.creationStage === creationStage && planned.stageParentIdentity === stageParentIdentity,
        "新建文件的暂存位置已变化",
      );
      return;
    }
    this.save((next) => {
      Object.assign(next.steps[index]!, { creationStage, stageParentIdentity });
      // Bind only exact siblings. Each subsequent write still authorizes and
      // reopens that directory, and journals its own handle before writing.
      if (!hooks.beforePublish || !this.canGroupCreates(hooks) || planned.creationStage !== creationStage) return;
      const parent = path.posix.dirname(creationStage);
      for (let i = index + 1; i < next.steps.length; i++) {
        const sibling = next.steps[i]!;
        if (sibling.creationStage && path.posix.dirname(sibling.creationStage) === parent)
          sibling.stageParentIdentity ??= stageParentIdentity;
      }
    });
  }

  confirm(index: number, hooks: OperationHooks) {
    const accepted = this.record.steps[index]!.phase === "accepted";
    // For independent creates, the durable accepted record already proves how
    // to undo publication. Fold the acknowledgement into the next stage's
    // registration or the final commit. Observers still see a durable step.
    if (accepted && this.canGroupCreates(hooks)) {
      requireEvidence(this.publishedCreation === undefined, "前一项创建确认尚未登记");
      this.publishedCreation = index;
    } else this.step(index, { done: true, ...(accepted && { phase: "confirmed" }) });
  }

  step(index: number, patch: Partial<StepRecord>) {
    this.save((next) => Object.assign(next.steps[index]!, patch));
  }

  save(change?: RecordChange) {
    const next = structuredClone(this.record);
    if (this.publishedCreation !== undefined) {
      const published = next.steps[this.publishedCreation]!;
      published.done = true;
      published.phase = "confirmed";
    }
    change?.(next);
    const bytes = JSON.stringify(next, null, 2);
    const draft = this.file + "." + randomUUID() + ".tmp";
    this.check();
    mkdirSync(path.dirname(this.file), { recursive: true });
    const prior = entryIdentity(this.file);
    let id: string | null = null;
    let published = false;
    try {
      this.check();
      const fd = openSync(draft, "wx", 0o600);
      try {
        this.check();
        id = publicationIdentity(fstatSync(fd, { bigint: true }));
        requireEvidence(id, "无法核验日志临时稿身份");
        this.check();
        writeFileSync(fd, bytes);
        this.check();
        fsyncSync(fd);
        this.check();
      } finally {
        try {
          closeSync(fd);
        } finally {
          this.check();
        }
      }
      requireEvidence(sameDraft(draft, id, bytes), "日志临时稿已被替换");
      this.check();
      try {
        renameSync(draft, this.file);
      } catch (error) {
        this.scope.checkLost();
        // A rename may have taken effect even if its caller saw an error.
        let installed = false;
        let unchanged = false;
        try {
          installed = !!sameDraft(this.file, id, bytes);
          unchanged = entryIdentity(this.file) === prior && !!sameDraft(draft, id, bytes);
        } catch {
          this.scope.checkLost();
        }
        if (!installed) {
          if (unchanged) throw error;
          throw new UncertainLog(next.opId);
        }
      }
      published = true;
      this.record = next;
      delete this.publishedCreation;
      this.check();
    } catch (error) {
      this.scope.checkLost();
      if (!published && id && !(error instanceof UncertainLog)) {
        this.check();
        const stat = lstatSync(draft, { bigint: true, throwIfNoEntry: false });
        if (stat?.isFile() && stat.nlink === 1n && publicationIdentity(stat) === id) {
          this.check();
          rmSync(draft);
          this.check();
        }
      }
      throw error;
    }
  }
}
