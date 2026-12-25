import { randomUUID } from "node:crypto";
import {
  closeSync,
  fstatSync,
  fsyncSync,
  openSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
  type BigIntStats,
} from "node:fs";
import path from "node:path";
import { errors, HuhuError } from "@huhu/contracts";
import { CREATION_STAGE_PREFIX, normalizeRelPath } from "./paths.js";
import { renameNoReplace } from "./rename.js";
import { directoryIdentity, type OperationScope, publicationIdentity, VaultFiles, versionOf } from "./write.js";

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

interface StepRecord {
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

interface RetainedEntry {
  target: string;
  dir: string;
  dirIdentity?: string;
  parentIdentity: string;
  originalIdentity: string;
}

/** A temporary two-name creation publication proved by its exact, live
 * operation hook. It expires when that hook returns and never grants writes. */
export type CreationPeerProof = (relative: string, info: BigIntStats, version: string) => boolean;

interface OperationHooks {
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
}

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

const replacementPath = process.platform === "win32" ? realpathSync.native : realpathSync;
const RETENTION_MS = 30 * 24 * 3600 * 1000;

function stepPaths(steps: readonly { path: string; from?: string }[]): string[] {
  return steps.flatMap(({ path, from }) => (from ? [from, path] : [path]));
}

function atOrBelow(relative: string, parent: string): boolean {
  return relative === parent || relative.startsWith(`${parent}/`);
}

function folded(relative: string): string {
  return relative.normalize("NFC").toLowerCase();
}

function entryIdentity(absolute: string): string | null {
  const info = lstatSync(absolute, { bigint: true, throwIfNoEntry: false });
  return info ? publicationIdentity(info) : null;
}

interface Diagnostic {
  step: number;
  path: string;
  reason: string;
}

function lost(id: string, cause: unknown) {
  return new OperationLeaseLost(id, cause);
}

function present(file: string) {
  return !!lstatSync(file, { throwIfNoEntry: false });
}

function requireEvidence(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error(reason);
}

function evidence(file: string) {
  const identity = entryIdentity(file);
  if (!identity) throw errors.invalidInput("卷无法提供稳定条目身份");
  return identity;
}

function created(step: StepRecord): boolean {
  return step.action === "write" && step.beforeVersion === null;
}

function matchesNewIdentity(step: StepRecord, id: string | null): boolean {
  if (!id || !step.creationStageIdentity) return false;
  if (id === step.creationStageIdentity) return true;
  // NTFS can tunnel the old name's birth time into the incoming file.
  if (process.platform !== "win32" || !step.retained) return false;
  const [dev, ino, birth] = step.creationStageIdentity.split(":");
  const previousBirth = step.retained.originalIdentity.split(":")[2];
  return !!birth && !!previousBirth && id === [dev, ino, previousBirth].join(":");
}

function matchesEntry(file: string, identity: string | undefined | null, version: string | null): boolean {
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

class UncertainLog extends HuhuError {
  constructor(opId: string) {
    super("WRITE_PARTIAL", "无法确定操作日志是否已发布，请核对恢复记录", { details: { opId } });
  }
}

// Only a published candidate can advance the state used for compensation.
// The random draft is never a recovery input, even if its bytes are complete.
class Journal {
  compensating = false;
  private readonly tracked = new Map<string, () => void>();
  constructor(
    readonly scope: OperationScope,
    private readonly file: string,
    public record: OpRecord,
  ) {}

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
  release() {
    for (const release of this.tracked.values()) release();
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

  step(index: number, patch: Partial<StepRecord>) {
    this.save((next) => Object.assign(next.steps[index]!, patch));
  }

  save(change?: (next: OpRecord) => void) {
    const next = structuredClone(this.record);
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

/**
 * 多文件操作：先登记路径和身份，再逐步执行；崩溃后 `recover()` 回滚或标记 needs_attention。
 * 不承诺跨文件原子性，承诺可解释、可恢复、不静默覆盖。
 */
export class OperationLog {
  private running = 0;
  private revision = 0;

  /** 事务可能在任一步检查未写入的邻项。直到所有并发事务结束，读集都要重新核盘。 */
  get settledRevision(): number | undefined {
    return this.running ? undefined : this.revision;
  }

  constructor(
    private readonly files: VaultFiles,
    private readonly dir: string,
    private readonly now: () => number = Date.now,
  ) {}

  private logPath(opId: string): string {
    if (!opId || /[\\/]/.test(opId)) throw errors.invalidInput("无效操作标识");
    return path.resolve(this.dir, `${opId}.json`);
  }
  load(opId: string): OpRecord | null {
    return existsSync(this.logPath(opId)) ? (JSON.parse(readFileSync(this.logPath(opId), "utf8")) as OpRecord) : null;
  }

  /** A retained committed write proves this exact current file entity, not
   * merely its path or bytes. Later ordinary in-place edits keep the identity.
   * An optional version binds an engine-owned pointer to its committed bytes. */
  ownsCommittedWrite(opId: string, kind: string, relative: string, version?: string): boolean {
    const op = this.load(opId);
    if (op?.state !== "committed" || op.opId !== opId || !op.retainCommitProof || op.kind !== kind) return false;
    const matching = op.steps.filter((step) => step.path === relative);
    if (matching.length !== 1) return false;
    const step = matching[0]!;
    if (
      step.action !== "write" ||
      !step.done ||
      step.undone ||
      (version !== undefined && step.afterVersion !== version)
    )
      return false;
    const absolute = this.files.abs(relative);
    const info = lstatSync(absolute, { bigint: true, throwIfNoEntry: false });
    return !!info?.isFile() && info.nlink === 1n && matchesNewIdentity(step, publicationIdentity(info));
  }

  private freshChild(op: OpRecord, step: StepRecord): StepRecord {
    const owned = step.ownedFreshDirectory;
    const child = op.steps[0];
    requireEvidence(
      owned &&
        op.steps.length === 3 &&
        op.steps[1]?.path === step.path &&
        op.steps[1]?.from === step.from &&
        step.action === "rename" &&
        step.from &&
        child?.action === "write" &&
        child.path === step.from + "/SKILL.md" &&
        child.beforeVersion === null &&
        child.afterVersion !== null &&
        child.done &&
        !child.undone &&
        child.creationStageIdentity &&
        child.stageParentIdentity === owned.directoryIdentity,
      "个人技能暂存目录来源不完整",
    );
    return child;
  }

  private checkFreshContents(op: OpRecord, step: StepRecord, directory: string): void {
    const child = this.freshChild(op, step);
    const owned = step.ownedFreshDirectory!;
    requireEvidence(directoryIdentity(directory) === owned.directoryIdentity, "个人技能目录身份已改变");
    const entries = readdirSync(directory);
    requireEvidence(entries.length === 1 && entries[0] === "SKILL.md", "个人技能目录含有未登记内容");
    const file = path.join(directory, "SKILL.md");
    const stat = lstatSync(file, { bigint: true });
    requireEvidence(
      stat.isFile() &&
        stat.nlink === 1n &&
        Number(stat.size) === owned.initialSize &&
        matchesNewIdentity(child, publicationIdentity(stat)) &&
        versionOf(readFileSync(file)) === child.afterVersion,
      "个人技能原始文件已改变",
    );
  }

  private checkFreshPublished(op: OpRecord): void {
    const step = op.steps[1];
    const owned = step?.ownedFreshDirectory;
    if (!step || !owned) return;
    const destination = this.entryPath(step.path);
    requireEvidence(
      directoryIdentity(path.dirname(destination)) === owned.targetParentIdentity,
      "个人技能目标父目录已改变",
    );
    this.checkFreshContents(op, step, destination);
  }

  /** An immutable initial-directory proof is retained across later ordinary
   * versioned text writes. Only its initial child may use that initial proof;
   * additional user files never become owned by this operation. Historical
   * proof alone is sufficient only for the local draft record, not a write. */
  ownsCommittedFreshDirectory(
    opId: string,
    kind: string,
    from: string,
    to: string,
    options: { currentDirectory: boolean; originalChild: boolean },
  ): boolean {
    try {
      const op = this.load(opId);
      const step = op?.steps[1];
      const owned = step?.ownedFreshDirectory;
      if (
        op?.state !== "committed" ||
        op.opId !== opId ||
        !op.retainCommitProof ||
        op.kind !== kind ||
        !step ||
        !owned ||
        !step.done ||
        step.undone ||
        step.from !== from ||
        step.path !== to ||
        step.renameIdentity !== owned.directoryIdentity
      )
        return false;
      const child = this.freshChild(op, step);
      if (!options.currentDirectory) return !options.originalChild;
      const directory = this.entryPath(to);
      if (
        directoryIdentity(directory) !== owned.directoryIdentity ||
        directoryIdentity(path.dirname(directory)) !== owned.targetParentIdentity
      )
        return false;
      if (!options.originalChild) return true;
      const info = lstatSync(path.join(directory, "SKILL.md"), { bigint: true, throwIfNoEntry: false });
      return !!info?.isFile() && info.nlink === 1n && matchesNewIdentity(child, publicationIdentity(info));
    } catch {
      return false;
    }
  }

  private inspect<T>(op: OpRecord, run: (journal: Journal) => T): T {
    const file = this.logPath(op.opId);
    return this.files.synchronousOperation(
      op.opId,
      file,
      [...stepPaths(op.steps), ...op.steps.flatMap((s) => (s.retained ? [s.retained.target] : []))],
      {
        lost,
        run: (scope) => run(new Journal(scope, file, op)),
      },
    );
  }

  releaseCommitProof(opId: string): void {
    this.files.admitOperation();
    const op = this.load(opId);
    const file = this.logPath(opId);
    this.files.synchronousOperation(opId, file, op ? stepPaths(op.steps) : [], {
      lost,
      run: (scope) => {
        if (op?.state === "committed" && op.retainCommitProof)
          new Journal(scope, file, op).save((next) => {
            delete next.retainCommitProof;
          });
      },
    });
  }

  list(prefix = ""): OpRecord[] {
    if (!existsSync(this.dir)) return [];
    return readdirSync(this.dir)
      .filter((f) => f.startsWith(prefix) && f.endsWith(".json"))
      .map((f) => JSON.parse(readFileSync(path.join(this.dir, f), "utf8")) as OpRecord);
  }

  /** Read the verified pre-operation bytes while an original entry is still retained. */
  retainedOriginal(step: OpRecord["steps"][number]): Buffer | null {
    if (!step.retained) return null;
    const { dir, dirIdentity, originalIdentity } = step.retained;
    const directory = this.entryPath(dir);
    if (!dirIdentity || !present(directory) || directoryIdentity(directory) !== dirIdentity) return null;
    const original = path.join(directory, "original");
    if (!lstatSync(original, { throwIfNoEntry: false })?.isFile() || entryIdentity(original) !== originalIdentity)
      return null;
    const bytes = readFileSync(original);
    return versionOf(bytes) === step.beforeVersion ? bytes : null;
  }

  /** 执行一个多文件操作。失败时回滚已完成步骤并抛 WRITE_PARTIAL（附 opId）。 */
  async run(opId: string, kind: string, steps: OpStep[], hooks: OperationHooks = {}): Promise<OpRecord> {
    this.running++;
    try {
      return await this.execute(opId, kind, steps, hooks);
    } finally {
      this.running--;
      this.revision++;
    }
  }

  private async execute(opId: string, kind: string, steps: OpStep[], hooks: OperationHooks): Promise<OpRecord> {
    this.files.admitOperation();
    steps = steps.map((step) => {
      const relative = normalizeRelPath(step.path);
      if (step.action === "rename") return { ...step, path: relative, from: normalizeRelPath(step.from) };
      return step.action === "write"
        ? { ...step, path: relative, bytes: Buffer.from(step.bytes) }
        : { ...step, path: relative };
    });
    const versions = new Map<string, string | null>();
    const moves: { from: string; path: string }[] = [];
    const originalPath = (target: string) => {
      for (let i = moves.length - 1; i >= 0; i--) {
        const move = moves[i]!;
        if (atOrBelow(target, move.path)) target = move.from + target.slice(move.path.length);
        else if (atOrBelow(target, move.from)) return null;
      }
      return target;
    };
    const records: StepRecord[] = steps.map((s, index) => {
      if (s.action === "rename" && s.ownedFreshDirectory) {
        const child = steps[0];
        const pointer = steps[2];
        if (
          index !== 1 ||
          steps.length !== 3 ||
          s.caseOnly ||
          child?.action !== "write" ||
          child.expectedVersion !== null ||
          child.bytes.byteLength > 4 * 1024 * 1024 ||
          child.path !== s.from + "/SKILL.md" ||
          pointer?.action !== "write" ||
          pointer.expectedVersion !== null ||
          atOrBelow(pointer.path, s.from) ||
          atOrBelow(pointer.path, s.path) ||
          !s.from.startsWith(".huhu/local/") ||
          !path.posix.basename(s.from).startsWith("fresh-") ||
          !hooks.retainCommitProof ||
          !hooks.exclusiveCreateMove ||
          !hooks.beforeOwnedDirectoryPublish
        )
          throw errors.invalidInput("个人技能目录必须使用限定的完整发布事务");
      }

      const target = s.action === "rename" ? s.from : s.path;
      const initial = originalPath(target);
      const before = versions.has(target)
        ? (versions.get(target) ?? null)
        : initial === null
          ? null
          : this.files.currentVersion(initial);
      let parent = path.posix.dirname(s.path);
      if (s.action === "write" && before !== null && existsSync(this.files.abs(s.path))) {
        parent = path.posix.dirname(this.relative(replacementPath(this.files.abs(s.path))));
      }
      if (s.expectedVersion === null && before !== null) throw errors.nameConflict(target);
      if (typeof s.expectedVersion === "string" && s.expectedVersion !== before) {
        throw new HuhuError("VERSION_CONFLICT", `文件在准备操作期间被修改：${target}`, {
          details: { path: target, currentVersion: before },
        });
      }
      const afterVersion = s.action === "write" ? versionOf(s.bytes) : s.action === "delete" ? null : before;
      if (s.action === "rename") {
        moves.push(s);
        const descendants = [...versions].filter(([name]) => name.startsWith(s.from + "/"));
        for (const [name, version] of descendants) {
          versions.delete(name);
          versions.set(s.path + name.slice(s.from.length), version);
        }
        versions.set(s.from, null);
      }
      versions.set(s.path, afterVersion);
      return {
        action: s.action,
        path: s.path,
        ...(s.entityId !== undefined && { entityId: s.entityId }),
        ...(s.action === "rename" ? { from: s.from, renameIdentity: null } : {}),
        ...(s.action === "rename" &&
          s.ownedFreshDirectory && {
            ownedFreshDirectory: {
              ...s.ownedFreshDirectory,
              initialSize: (steps[0] as Extract<OpStep, { action: "write" }>).bytes.byteLength,
            },
          }),
        ...(s.action === "write"
          ? { creationStage: path.posix.join(parent, `${CREATION_STAGE_PREFIX}${randomUUID()}`) }
          : {}),
        ...(s.action === "rename" && s.caseOnly
          ? { renameStage: path.posix.join(path.posix.dirname(s.from), `.huhu-case-${randomUUID()}`, "entry") }
          : {}),
        beforeVersion: before,
        afterVersion,
        done: false,
        phase: "prepared",
      };
    });
    const op: OpRecord = {
      opId,
      kind,
      state: "prepared",
      steps: records,
      createdAt: new Date(this.now()).toISOString(),
      ...(hooks.retainCommitProof && { retainCommitProof: true }),
    };
    const file = this.logPath(opId);
    return this.files.withOperation(opId, file, stepPaths(records), {
      lost,
      run: async (scope) => {
        const journal = new Journal(scope, file, op);
        try {
          return await this.apply(journal, steps, hooks);
        } finally {
          journal.release();
        }
      },
    });
  }

  private publicationHook(j: Journal, callback?: (creationPeer: CreationPeerProof) => void): void {
    if (!callback) return j.hook();
    let active = true;
    try {
      j.hook(() => callback((relative, info, version) => active && this.proveCreationPeer(j, relative, info, version)));
    } finally {
      active = false;
    }
  }

  private proveCreationPeer(j: Journal, relative: string, info: BigIntStats, version: string): boolean {
    j.check();
    try {
      const step = j.record.steps[0],
        identity = publicationIdentity(info);
      if (
        j.record.state !== "prepared" ||
        j.record.steps.length !== 1 ||
        !step ||
        !created(step) ||
        step.path !== relative ||
        step.afterVersion !== version ||
        !["accepted", "confirmed"].includes(step.phase ?? "") ||
        step.retained ||
        !step.creationStage ||
        !step.stageParentIdentity ||
        !identity ||
        step.creationStageIdentity !== identity ||
        !info.isFile() ||
        info.nlink !== 2n
      )
        return false;
      const target = this.entryPath(relative),
        stage = this.entryPath(step.creationStage);
      const parent = path.dirname(target);
      if (
        target === stage ||
        path.dirname(stage) !== parent ||
        !path.basename(stage).startsWith(CREATION_STAGE_PREFIX) ||
        realpathSync.native(parent) !== parent ||
        directoryIdentity(parent) !== step.stageParentIdentity
      )
        return false;
      // Reuse the journal's established identity/link rule in both directions.
      const targetInfo = this.verifyNewIdentity(step, target, stage);
      const stageInfo = this.verifyNewIdentity(step, stage, target);
      return (
        targetInfo.nlink === 2n &&
        stageInfo.nlink === 2n &&
        publicationIdentity(targetInfo) === identity &&
        publicationIdentity(stageInfo) === identity &&
        directoryIdentity(parent) === step.stageParentIdentity
      );
    } catch {
      return false;
    } finally {
      j.check();
    }
  }

  private async apply(j: Journal, steps: OpStep[], hooks: OperationHooks): Promise<OpRecord> {
    const { opId } = j.record;
    j.hook(hooks.beforeCommit);
    const previous = this.load(opId);
    if (
      previous &&
      (previous.state === "prepared" ||
        previous.state === "needs_attention" ||
        (previous.state === "committed" && previous.retainCommitProof) ||
        this.staging(previous, undefined, undefined, true).problems.length)
    ) {
      throw new HuhuError("WRITE_PARTIAL", "原操作仍待核实，请查看恢复详情", {
        details: { opId, state: previous.state },
        recovery: [{ action: "open-health", label: "查看恢复详情" }],
      });
    }
    if (j.record.steps[0]) this.checkStepVersion(j.record.steps[0]);
    const initial = j.record;
    try {
      j.save();
      j.hook(hooks.afterPrepare);
      for (const [i, s] of steps.entries()) {
        j.check();
        const rec = j.record.steps[i]!;
        this.checkStepVersion(rec);
        if (s.action === "write") {
          try {
            await j.scope.write(
              s.path,
              s.bytes,
              {
                expectedVersion: rec.beforeVersion,
                ...(created(rec) && hooks.exclusiveCreateMove && { exclusiveCreateMove: true as const }),
                ...(hooks.beforePublish && { beforeCommit: () => hooks.beforePublish?.(i) }),
              },
              {
                stage: rec.creationStage!,
                prepare: (creationStage, stageParentIdentity) => {
                  j.step(i, { creationStage, stageParentIdentity });
                  j.track(this.files, creationStage, creationStage + "-rollback");
                },
                identify: (creationStageIdentity) => j.step(i, { creationStageIdentity }),
                accept: (target) => {
                  if (created(rec)) j.step(i, { phase: "accepted" });
                  else this.retain(j, i, target);
                },
                replace: (target, stage) => this.changeExisting(j, j.record.steps[i]!, target, stage),
              },
            );
          } catch (error) {
            j.check();
            // An exclusive create explicitly rejected this name. Never undo
            // the competing entry even when its contents match our intent.
            if (
              created(rec) &&
              j.record.steps[i]!.phase === "accepted" &&
              error instanceof HuhuError &&
              error.code === "NAME_CONFLICT"
            )
              j.step(i, { phase: "prepared" });
            throw error;
          }
          j.check();
        } else if (s.action === "delete") {
          const target = this.entryPath(s.path);
          if (present(target)) {
            this.retain(j, i, target);
            this.changeExisting(j, j.record.steps[i]!, target);
          }
        } else this.rename(j, i, s.from, hooks.beforeOwnedDirectoryPublish);
        this.publicationHook(j, hooks.afterPublish && ((proof) => hooks.afterPublish?.(i, proof)));
        j.step(i, { done: true, ...(j.record.steps[i]!.phase === "accepted" && { phase: "confirmed" }) });
        j.hook(hooks.afterStep && (() => hooks.afterStep?.(i)));
      }
      this.checkFreshPublished(j.record);
      this.publicationHook(j, hooks.beforeFinalize);
      this.checkFreshPublished(j.record);
      j.save((next) => {
        next.state = "committed";
      });
    } catch (error) {
      if (j.record.state === "committed") return j.record;
      j.scope.checkLost();
      if (error instanceof UncertainLog || j.record === initial) throw error;
      const restored = this.rollbackReserved(j);
      if (
        restored.state === "rolled_back" &&
        !restored.steps.some((s) => s.done) &&
        error instanceof HuhuError &&
        (error.code === "NAME_CONFLICT" || error.code === "VERSION_CONFLICT")
      )
        throw error;
      throw new HuhuError(
        "WRITE_PARTIAL",
        error instanceof HuhuError ? error.message : "多文件操作未能完成，已尝试回滚",
        {
          details: { ...(error instanceof HuhuError && error.details), opId, state: restored.state },
          recovery: [{ action: "open-health", label: "查看恢复详情" }],
        },
      );
    }
    // The formal commit is final, including when a subsequent probe fails.
    try {
      this.clean(j);
    } catch (error) {
      console.error("[huhu] operation cleanup deferred", opId, error);
    }
    return j.record;
  }

  private relative(absolute: string): string {
    return normalizeRelPath(path.relative(realpathSync(this.files.root), absolute).split(path.sep).join("/"));
  }

  private retain(j: Journal, i: number, target: string) {
    const original = lstatSync(target);
    if (!original.isFile() && !original.isSymbolicLink()) throw errors.invalidInput("无法保留原始文件条目");
    const logical = this.relative(target);
    const dir = path.posix.join(path.posix.dirname(logical), CREATION_STAGE_PREFIX + randomUUID());
    const directory = this.entryPath(dir);
    const retained: RetainedEntry = {
      target: logical,
      originalIdentity: evidence(target),
      dir,
      parentIdentity: directoryIdentity(path.dirname(directory)),
    };
    j.step(i, { retained });
    j.track(this.files, dir, dir + "/original", dir + "/discarded");
    requireEvidence(directoryIdentity(path.dirname(directory)) === retained.parentIdentity, "保留目录父路径已变化");
    j.check();
    mkdirSync(directory, { mode: 0o700 });
    j.check();
    j.step(i, { retained: { ...retained, dirIdentity: directoryIdentity(directory) }, phase: "accepted" });
  }

  private changeExisting(j: Journal, step: StepRecord, target: string, stage?: string) {
    const retained = step.retained!;
    this.checkStepVersion(step);
    if (
      (stage && replacementPath(this.files.abs(step.path)) !== target) ||
      !matchesEntry(target, retained.originalIdentity, step.beforeVersion)
    ) {
      throw errors.versionConflict(this.files.currentVersion(step.path) ?? "");
    }
    const directory = this.retainedDirectory(retained);
    const original = path.join(directory, "original");
    j.move(target, original, step.path);
    requireEvidence(matchesEntry(original, retained.originalIdentity, step.beforeVersion), "原件在移动期间被修改");
    if (stage) {
      this.retainedDirectory(retained);
      this.verifyNew(step, stage);
      j.move(stage, target, step.path);
      this.verifyNew(step, target);
    }
  }

  private retainedDirectory(retained: RetainedEntry) {
    const directory = this.entryPath(retained.dir);
    requireEvidence(
      directoryIdentity(path.dirname(directory)) === retained.parentIdentity &&
        directoryIdentity(directory) === retained.dirIdentity,
      "保留目录身份不符",
    );
    return directory;
  }

  private rename(j: Journal, i: number, from: string, beforeOwnedDirectoryPublish?: (index: number) => void) {
    const step = j.record.steps[i]!;
    const parent = path.dirname(this.files.abs(step.path));
    j.check();
    mkdirSync(parent, { recursive: true });
    j.check();
    const source = this.entryPath(from);
    const renameIdentity = evidence(source);
    if (step.ownedFreshDirectory) {
      this.checkFreshContents(j.record, step, source);
      requireEvidence(
        directoryIdentity(path.dirname(source)) === step.ownedFreshDirectory.sourceParentIdentity &&
          directoryIdentity(parent) === step.ownedFreshDirectory.targetParentIdentity,
        "个人技能目录发布父路径已改变",
      );
    }
    let at = source;
    if (step.renameStage) {
      const stage = this.entryPath(step.renameStage);
      const directory = path.dirname(stage);
      const renameParentIdentity = directoryIdentity(path.dirname(directory));
      j.step(i, { renameIdentity, renameParentIdentity });
      j.track(this.files, path.posix.dirname(step.renameStage), step.renameStage);
      requireEvidence(directoryIdentity(path.dirname(directory)) === renameParentIdentity, "中转目录父路径已变化");
      j.check();
      mkdirSync(directory, { mode: 0o700 });
      j.check();
      j.step(i, { phase: "accepted", renameStageDirectoryIdentity: directoryIdentity(directory) });
      this.caseStage(j.record.steps[i]!);
      requireEvidence(
        this.hasExactName(from) && matchesEntry(source, renameIdentity, step.beforeVersion),
        "源条目已变化",
      );
      j.move(source, stage, from);
      at = stage;
    } else j.step(i, { phase: "accepted", renameIdentity });
    if (this.files.exists(step.path)) throw errors.nameConflict(step.path);
    if (step.renameStage) this.caseStage(j.record.steps[i]!);
    requireEvidence(matchesEntry(at, renameIdentity, step.beforeVersion), "移动前条目已变化");
    if (step.ownedFreshDirectory) {
      requireEvidence(beforeOwnedDirectoryPublish, "缺少个人技能目录发布许可");
      j.hook(() => beforeOwnedDirectoryPublish(i));
      this.checkFreshContents(j.record, step, source);
      requireEvidence(
        directoryIdentity(path.dirname(source)) === step.ownedFreshDirectory.sourceParentIdentity &&
          directoryIdentity(parent) === step.ownedFreshDirectory.targetParentIdentity,
        "个人技能目录发布父路径已改变",
      );
    }
    j.move(at, this.entryPath(step.path), step.path);
    if (step.ownedFreshDirectory) this.checkFreshContents(j.record, step, this.entryPath(step.path));
  }

  private caseStage(step: StepRecord) {
    const stage = this.entryPath(step.renameStage!);
    const directory = path.dirname(stage);
    requireEvidence(
      directoryIdentity(path.dirname(directory)) === step.renameParentIdentity &&
        directoryIdentity(directory) === step.renameStageDirectoryIdentity,
      "中转目录身份不符",
    );
    return stage;
  }

  private checkStepVersion(step: StepRecord): void {
    const target = step.from ?? step.path;
    if (created(step) && this.files.exists(target)) throw errors.nameConflict(target);
    const currentVersion = this.files.currentVersion(target);
    if (currentVersion !== step.beforeVersion) {
      throw new HuhuError("VERSION_CONFLICT", `文件在操作期间被修改：${target}`, {
        details: { path: target, currentVersion },
      });
    }
  }

  private stagePath(op: OpRecord, index: number, relative: string): string {
    if (op.state !== "committed") {
      // Undoing an earlier directory move also relocates the later
      // step's retained original, discarded entry and creation stage.
      for (let i = index - 1; i >= 0; i--) {
        const step = op.steps[i]!;
        if (step.undone && step.from && atOrBelow(relative, step.path))
          relative = step.from + relative.slice(step.path.length);
      }
      return relative;
    }
    for (const step of op.steps.slice(index + 1)) {
      if (step.action === "rename" && step.from && atOrBelow(relative, step.from)) {
        relative = step.path + relative.slice(step.from.length);
      }
    }
    return relative;
  }

  private entryPath(rel: string): string {
    if (normalizeRelPath(rel) !== rel) throw errors.pathOutsideVault(rel);
    const parent = path.posix.dirname(rel);
    return path.join(parent === "." ? realpathSync(this.files.root) : this.files.abs(parent), path.posix.basename(rel));
  }

  /** 大小写不敏感的文件系统支持查找原路径别名；回滚需核对实际拼写。 */
  private hasExactName(rel: string): boolean {
    const absolute = this.entryPath(rel);
    const parent = path.dirname(absolute);
    return (
      existsSync(parent) &&
      readdirSync(parent).some((name) => name.normalize("NFC") === path.basename(absolute).normalize("NFC"))
    );
  }

  private verifyNewIdentity(step: StepRecord, file: string, peer?: string) {
    const info = lstatSync(file, { bigint: true });
    requireEvidence(step.creationStageIdentity, "有暂存条目但未登记句柄身份");
    requireEvidence(info.isFile() && matchesNewIdentity(step, publicationIdentity(info)), "暂存文件类型或身份不符");
    requireEvidence(
      info.nlink === 1n ||
        (info.nlink === 2n && peer && peer !== file && entryIdentity(peer) === step.creationStageIdentity),
      "暂存文件存在意外硬链接",
    );
    return info;
  }

  private verifyNew(step: StepRecord, file: string, peer?: string, allowEmpty = false) {
    const info = this.verifyNewIdentity(step, file, peer);
    requireEvidence(
      (allowEmpty && info.size === 0n) || versionOf(readFileSync(file)) === step.afterVersion,
      "暂存内容不符",
    );
  }

  private rollbackRetained(j: Journal, step: StepRecord, r: RetainedEntry) {
    const target = this.entryPath(r.target);
    requireEvidence(directoryIdentity(path.dirname(target)) === r.parentIdentity, "目标父目录已变化");
    if (matchesEntry(target, r.originalIdentity, step.beforeVersion)) return;
    const directory = this.retainedDirectory(r);
    const original = path.join(directory, "original");
    requireEvidence(matchesEntry(original, r.originalIdentity, step.beforeVersion), "无法核实保留的原件");
    if (step.action === "write") {
      const discarded = path.join(directory, "discarded");
      if (present(target)) {
        this.verifyNew(step, target);
        j.move(target, discarded, step.path);
        this.verifyNew(step, discarded);
      } else if (present(discarded)) this.verifyNew(step, discarded);
      else {
        const staged = this.entryPath(step.creationStage!);
        requireEvidence(directoryIdentity(path.dirname(staged)) === step.stageParentIdentity, "暂存父目录已变化");
        this.verifyNew(step, staged);
      }
    }
    this.retainedDirectory(r);
    requireEvidence(matchesEntry(original, r.originalIdentity, step.beforeVersion), "保留原件已变化");
    j.move(original, target, step.path);
    requireEvidence(matchesEntry(target, r.originalIdentity, step.beforeVersion), "还原后条目不符");
  }

  private rollbackCreation(j: Journal, step: StepRecord) {
    const target = this.entryPath(step.path);
    const stage = this.entryPath(step.creationStage!);
    const parent = path.dirname(stage);
    requireEvidence(
      directoryIdentity(parent) === step.stageParentIdentity && replacementPath(path.dirname(target)) === parent,
      "创建父目录已变化",
    );
    if (!present(target)) return;
    this.verifyNew(step, target, stage);
    j.move(target, stage + "-rollback", step.path);
    this.verifyNew(step, stage + "-rollback", stage);
  }

  private rollbackRename(j: Journal, s: StepRecord) {
    requireEvidence(s.from && s.renameIdentity, "缺少移动来源身份");
    const source = this.entryPath(s.from);
    const owned = s.ownedFreshDirectory;
    if (owned)
      requireEvidence(
        directoryIdentity(path.dirname(source)) === owned.sourceParentIdentity,
        "个人技能暂存父目录已改变",
      );
    if (s.renameStage ? this.hasExactName(s.from) : present(source)) {
      if (owned) this.checkFreshContents(j.record, s, source);
      requireEvidence(matchesEntry(source, s.renameIdentity, s.beforeVersion), "源路径已被占用");
      return;
    }
    let at = this.entryPath(s.path);
    if (s.renameStage) {
      const temporary = this.caseStage(s);
      if (!present(temporary)) {
        requireEvidence(
          this.hasExactName(s.path) && matchesEntry(at, s.renameIdentity, s.afterVersion),
          "改名落点不符",
        );
        j.move(at, temporary, s.renameStage);
      }
      at = this.caseStage(s);
    }
    requireEvidence(!this.files.exists(s.from) && matchesEntry(at, s.renameIdentity, s.afterVersion), "移动落点已变化");
    if (owned) {
      requireEvidence(directoryIdentity(path.dirname(at)) === owned.targetParentIdentity, "个人技能目标父目录已改变");
      this.checkFreshContents(j.record, s, at);
    }
    j.move(at, source, s.from);
    if (owned) this.checkFreshContents(j.record, s, source);
    requireEvidence(matchesEntry(source, s.renameIdentity, s.beforeVersion), "移动还原后身份不符");
  }

  /** Explicit business reversal is separate from startup recovery. */
  rollback(op: OpRecord): OpRecord {
    return this.inspect(op, (j) => {
      const current = this.load(op.opId);
      if (!current || JSON.stringify(current) !== JSON.stringify(op)) throw new UncertainLog(op.opId);
      if (op.state === "rolled_back") return op;
      if (op.state !== "prepared")
        j.save((next) => {
          next.state = "prepared";
          delete next.attention;
          delete next.diagnostics;
        });
      return this.rollbackReserved(j);
    });
  }

  private rollbackReserved(j: Journal): OpRecord {
    this.revision++;
    j.compensating = true;
    j.check();
    const problems: Diagnostic[] = [];
    const blocked: string[] = [];
    for (let i = j.record.steps.length - 1; i >= 0; i--) {
      const s = j.record.steps[i]!;
      if (s.undone || s.phase === "prepared") continue;
      if (stepPaths([s]).some((p) => blocked.some((b) => atOrBelow(folded(p), b) || atOrBelow(b, folded(p))))) continue;
      try {
        j.check();
        if (s.action === "rename") this.rollbackRename(j, s);
        else if (s.retained) this.rollbackRetained(j, s, s.retained);
        else if (created(s)) this.rollbackCreation(j, s);
        else throw new Error("缺少可核实的保留条目");
      } catch (error) {
        j.scope.checkLost();
        j.check();
        problems.push({ step: i, path: s.path, reason: String(error) });
        blocked.push(...stepPaths([s]).map(folded));
        continue;
      }
      // Persist each reversal before an earlier write can re-use this path.
      j.step(i, { undone: true });
    }
    problems.push(...this.staging(j.record).problems);
    j.save((next) => {
      if (problems.length) {
        next.state = "needs_attention";
        next.attention = [...new Set(problems.flatMap(({ step }) => stepPaths([next.steps[step]!])))];
        next.diagnostics = problems;
      } else next.state = "rolled_back";
    });
    if (j.record.state === "rolled_back") this.clean(j);
    return j.record;
  }

  // A dry run examines *all* registered names, including prepared steps.
  // Only a settled record may supply a journal for destructive cleanup.
  private staging(op: OpRecord, j?: Journal, only?: ReadonlySet<string>, refuseExisting = false) {
    let cleared = 0;
    const problems: Diagnostic[] = [];
    for (const [i, s] of op.steps.entries()) {
      if (only && !only.has(s.path) && !(s.from && only.has(s.from))) continue;
      let relative = s.path;
      const at = (name: string) => this.stagePath(op, i, name);
      const locate = (name: string, parentIdentity: string | undefined) => {
        relative = at(name);
        const file = this.entryPath(relative);
        // A planned name may precede its parent registration. Once registered,
        // only that same directory can prove the entry is absent.
        if (parentIdentity !== undefined) {
          requireEvidence(directoryIdentity(path.dirname(file)) === parentIdentity, "暂存父目录身份不符");
        } else {
          requireEvidence(
            s.phase === "prepared" && !s.creationStageIdentity && !s.renameStageDirectoryIdentity && !present(file),
            "暂存父目录身份未登记",
          );
          return;
        }
        if (!present(file)) return;
        requireEvidence(!refuseExisting, "仍有待清理条目");
        requireEvidence(this.hasExactName(relative), "暂存条目拼写不符");
        return file;
      };
      const remove = (file: string, dir = false) => {
        if (!j) return;
        j.check();
        if (dir) rmdirSync(file);
        else rmSync(file);
        j.check();
      };
      try {
        if (s.creationStage) {
          const stage = s.creationStage;
          for (const name of created(s) ? [stage, stage + "-rollback"] : [stage]) {
            const file = locate(name, s.stageParentIdentity);
            if (!file) continue;
            requireEvidence(path.basename(stage).startsWith(CREATION_STAGE_PREFIX), "暂存文件名称不符");
            let peer: string | undefined;
            if (created(s)) {
              const later = op.steps
                .slice(i + 1)
                .findIndex((other) => other.retained?.originalIdentity === s.creationStageIdentity);
              const retained = later < 0 ? undefined : op.steps[i + later + 1]!.retained;
              const link = op.state !== "committed" ? stage + "-rollback" : s.path;
              peer = this.entryPath(
                name !== stage
                  ? at(stage)
                  : retained && op.state === "committed"
                    ? this.stagePath(op, i + later + 1, retained.dir + "/original")
                    : at(link),
              );
            }
            requireEvidence(entryIdentity(file) === s.creationStageIdentity, "暂存条目缺少匹配的句柄身份");
            this.verifyNew(s, file, peer, name === stage && s.phase === "prepared");
            remove(file);
          }
        }
        if (s.renameStage) {
          const directory = locate(path.posix.dirname(s.renameStage), s.renameParentIdentity);
          if (directory) {
            requireEvidence(directoryIdentity(directory) === s.renameStageDirectoryIdentity, "中转目录身份不符");
            requireEvidence(readdirSync(directory).length === 0, "中转目录非空");
            remove(directory, true);
          }
        }
        if (s.retained) {
          const r = s.retained;
          const directory = locate(r.dir, r.parentIdentity);
          if (!directory) continue;
          const verifyDir = () =>
            requireEvidence(
              path.basename(directory).startsWith(CREATION_STAGE_PREFIX) &&
                directoryIdentity(path.dirname(directory)) === r.parentIdentity &&
                directoryIdentity(directory) === r.dirIdentity,
              "保留目录身份不符",
            );
          verifyDir();
          for (const name of readdirSync(directory)) {
            relative = at(r.dir + "/" + name);
            const file = path.join(directory, name);
            verifyDir();
            if (name === "original") {
              requireEvidence(
                op.state === "committed" &&
                  matchesEntry(file, r.originalIdentity, s.beforeVersion) &&
                  lstatSync(file).nlink === 1,
                "原件身份、链接数或版本不符",
              );
            } else {
              requireEvidence(name === "discarded" && s.action === "write", "保留目录出现意外条目");
              this.verifyNew(s, file);
            }
            remove(file);
          }
          relative = at(r.dir);
          verifyDir();
          if (j) requireEvidence(readdirSync(directory).length === 0, "保留目录非空");
          remove(directory, true);
          if (j) cleared++;
        }
        if (j && op.state === "rolled_back" && s.ownedFreshDirectory && s.from) {
          relative = s.from;
          const stage = this.entryPath(s.from);
          if (present(stage)) {
            requireEvidence(
              directoryIdentity(path.dirname(stage)) === s.ownedFreshDirectory.sourceParentIdentity &&
                directoryIdentity(stage) === s.ownedFreshDirectory.directoryIdentity &&
                readdirSync(stage).length === 0,
              "个人技能暂存目录尚不能安全清理",
            );
            remove(stage, true);
          }
        }
      } catch (error) {
        j?.scope.checkLost();
        problems.push({ step: i, path: relative, reason: String(error) });
      }
    }
    return { problems, cleared };
  }

  private clean(j: Journal, only?: ReadonlySet<string>) {
    const { problems: diagnostics, cleared } = this.staging(j.record, j, only);
    if (diagnostics.length) {
      console.error("[huhu] operation cleanup deferred", j.record.opId, diagnostics);
      if (JSON.stringify(diagnostics) !== JSON.stringify(j.record.diagnostics))
        j.save((next) => {
          next.diagnostics = diagnostics;
        });
      return { complete: false, cleared };
    }
    if (!only && j.record.diagnostics)
      j.save((next) => {
        delete next.diagnostics;
      });
    return { complete: true, cleared };
  }

  purgeRetained(paths: ReadonlySet<string>): number {
    this.files.admitOperation();
    let cleared = 0;
    for (const op of this.list()) {
      if (!op.steps.some((s) => paths.has(s.path) || (s.from && paths.has(s.from)))) continue;
      this.inspect(op, (j) => {
        if (op.state === "prepared" || op.state === "needs_attention")
          throw new HuhuError("WRITE_PARTIAL", "待恢复操作仍持有需清理的版本", { retryable: true });
        const result = this.clean(j, paths);
        if (!result.complete) throw errors.permissionDenied("仍有待清理的操作副本");
        cleared += result.cleared;
      });
    }
    return cleared;
  }

  recover(): OpRecord[] {
    this.files.admitOperation();
    const results: OpRecord[] = [];
    if (existsSync(this.dir)) {
      for (const name of readdirSync(this.dir))
        if (name.endsWith(".tmp")) console.error("[huhu] unpublished operation draft retained", name);
    }
    for (const op of this.list()) {
      if (op.state === "needs_attention") continue;
      this.inspect(op, (j) => {
        if (op.state === "prepared") results.push(this.rollbackReserved(j));
        else if (this.clean(j).complete && !(op.state === "committed" && op.retainCommitProof)) {
          const file = this.logPath(op.opId);
          if (this.now() - statSync(file).mtimeMs > RETENTION_MS) {
            j.check();
            rmSync(file);
            j.check();
          }
        }
      });
    }
    return results;
  }
}
