import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  realpathSync,
  type BigIntStats,
} from "node:fs";
import path from "node:path";
import { errors, HuhuError } from "@huhu/contracts";
import {
  CREATION_STAGE_PREFIX,
  directoryIdentity,
  normalizeRelPath,
  protectedKindOf,
  publicationIdentity,
  type CreationPeerProof,
  type OperationLog,
  type VaultFiles,
} from "@huhu/vault";
import {
  WORKBENCH_DISCARD_MAX_BYTES,
  WorkbenchDiscardReview,
  type WorkbenchDiscardReceipt,
} from "../shared/workbench-discard.js";
import { gitSignal, type GitRunner } from "./git.js";
import {
  type WorkbenchRepositoryBaseline,
  readWorkbenchStable,
  workbenchBaselineChanged as changed,
  sameWorkbenchBaseline,
} from "./workbench-baseline.js";
import { assertOrdinaryWorkbenchIndex, withPinnedWorkbenchIndex } from "./workbench-index.js";

const MAX_BYTES = WORKBENCH_DISCARD_MAX_BYTES;
const sha = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
const notSupported = () =>
  errors.invalidInput(
    "仅支持已跟踪的普通文件内容变化或删除。未跟踪、特殊属性、模式变化与冲突请在 Git 中另行处理；不会删除原文件。",
  );
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Only an exact ordinary Vault file; no directory/pathspec, alias, protected
// content, symlink or shared hardlink. Authorization is also checked by the
// owning capability at every publication fence.
function target(files: VaultFiles, value: string) {
  const relative = normalizeRelPath(value);
  if (
    relative !== value ||
    !relative ||
    protectedKindOf(relative) ||
    relative.split("/").some((p) => p.startsWith(CREATION_STAGE_PREFIX))
  )
    throw errors.permissionDenied(relative);
  const root = realpathSync.native(files.root);
  const segments = relative.split("/");
  let parent = root;
  for (const part of segments.slice(0, -1)) {
    parent = path.join(parent, part);
    const info = lstatSync(parent, { bigint: true, throwIfNoEntry: false });
    if (!info?.isDirectory() || info.isSymbolicLink() || realpathSync.native(parent) !== parent) throw notSupported();
  }
  const absolute = path.join(parent, segments.at(-1)!);
  if (realpathSync.native(parent) !== parent) throw changed();
  return { relative, absolute, parent, parentIdentity: sha(directoryIdentity(parent)) };
}
function readTarget(files: VaultFiles, name: string, ownedCreationPeer?: (info: BigIntStats) => boolean) {
  const entry = target(files, name);
  const info = lstatSync(entry.absolute, { bigint: true, throwIfNoEntry: false });
  if (!info) return { parentIdentity: entry.parentIdentity, before: null, executable: null };
  const regular = (s: BigIntStats) =>
    s.isFile() &&
    !!publicationIdentity(s) &&
    s.size <= BigInt(MAX_BYTES) &&
    (s.nlink === 1n || (s.nlink === 2n && ownedCreationPeer?.(s) === true));
  const state = (s: BigIntStats) =>
    [s.dev, s.ino, s.mode, s.nlink, s.size, s.birthtimeNs, s.mtimeNs, s.ctimeNs].join("\0");
  if (!regular(info) || realpathSync.native(entry.absolute) !== entry.absolute) throw notSupported();
  const fd = openSync(entry.absolute, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd, { bigint: true });
    if (!regular(opened) || state(opened) !== state(info)) throw changed();
    const hash = createHash("sha256"),
      scratch = Buffer.alloc(65536);
    let seen = 0;
    for (;;) {
      const count = readSync(fd, scratch, 0, scratch.length, null);
      if (!count) break;
      seen += count;
      if (seen > Number(opened.size)) throw changed();
      hash.update(scratch.subarray(0, count));
    }
    const after = fstatSync(fd, { bigint: true });
    const current = lstatSync(entry.absolute, { bigint: true, throwIfNoEntry: false });
    if (
      !current ||
      !regular(after) ||
      !regular(current) ||
      state(after) !== state(opened) ||
      state(current) !== state(opened) ||
      seen !== Number(opened.size) ||
      target(files, name).parentIdentity !== entry.parentIdentity
    )
      throw changed();
    return {
      parentIdentity: entry.parentIdentity,
      before: { sha256: hash.digest("hex"), bytes: seen, identity: sha(state(opened)) },
      executable: !!(opened.mode & 0o100n),
    };
  } finally {
    closeSync(fd);
  }
}

async function indexSource(git: GitRunner, relative: string, signal?: AbortSignal) {
  const opt = gitSignal(signal);
  if ((await git.run(["ls-files", "-u", "-z"], opt)).stdout) throw notSupported();
  const listed = (await git.run(["ls-files", "-v", "--stage", "-z", "--", relative], opt)).stdout;
  const rows = listed.split("\0");
  const match =
    rows.length === 2 && rows[1] === ""
      ? /^H (100644|100755) ([0-9a-f]{40}(?:[0-9a-f]{24})?) 0\t([\s\S]+)$/u.exec(rows[0]!)
      : null;
  if (!match || match[3] !== relative) throw notSupported();
  const mode = match[1] as "100644" | "100755",
    oid = match[2]!;
  // Intent-to-add and any special per-entry flag are not verified staged
  // content. Never replace an untracked working file with its empty placeholder.
  const debug = (await git.run(["ls-files", "--debug", "--", relative], opt)).stdout;
  const flags = [...debug.matchAll(/\bflags: ([0-9a-f]+)\r?$/gmu)];
  if (flags.length !== 1 || flags[0]![1] !== "0") throw notSupported();
  // Native raw blob copy is only valid when no checkout conversion applies.
  // Do not invoke `git restore`, checkout filters or external commands.
  const attrs = ["filter", "text", "eol", "working-tree-encoding", "ident", "crlf"];
  const values = (await git.run(["check-attr", "-z", ...attrs, "--", relative], opt)).stdout.split("\0");
  if (
    values.pop() !== "" ||
    values.length !== attrs.length * 3 ||
    attrs.some(
      (attr, i) =>
        values[i * 3] !== relative ||
        values[i * 3 + 1] !== attr ||
        !["unspecified", "unset"].includes(values[i * 3 + 2]!),
    )
  )
    throw notSupported();
  const size = (await git.run(["cat-file", "-s", oid], opt)).stdout.trim();
  if (!/^\d+$/u.test(size) || !Number.isSafeInteger(Number(size)) || Number(size) > MAX_BYTES) throw notSupported();
  const bytes = await git.runBuffer(["cat-file", "blob", oid], opt);
  if (bytes.length !== Number(size)) throw changed();
  return { mode, oid, bytes };
}

async function inspect(
  files: VaultFiles,
  git: GitRunner,
  name: string,
  expected: WorkbenchRepositoryBaseline,
  check: () => void,
  signal?: AbortSignal,
) {
  if (!expected.index) throw notSupported();
  check();
  signal?.throwIfAborted();
  const entry = target(files, name);
  await assertOrdinaryWorkbenchIndex(files.root, git, signal);
  const { value, workbenchRepository } = await readWorkbenchStable(
    files.root,
    git,
    async () => {
      const current = readTarget(files, entry.relative);
      const index = await indexSource(git, entry.relative, signal);
      const expectedExecutable = index.mode === "100755";
      if (
        (process.platform === "win32" && expectedExecutable) ||
        (current.executable === null ? expectedExecutable : current.executable !== expectedExecutable)
      )
        throw notSupported();
      if (current.before?.sha256 === sha(index.bytes)) throw notSupported();
      if (!equal(readTarget(files, entry.relative), current)) throw changed();
      return { current, index };
    },
    { expected, ...gitSignal(signal) },
  );
  check();
  signal?.throwIfAborted();
  if (!workbenchRepository) throw changed();
  const { current, index } = value;
  const review: WorkbenchDiscardReview = {
    path: entry.relative,
    repository: workbenchRepository,
    parentIdentity: current.parentIdentity,
    indexBlob: index.oid,
    indexMode: index.mode,
    before: current.before,
    restoredSha256: sha(index.bytes),
    restoredBytes: index.bytes.length,
  };
  return { review, bytes: index.bytes };
}

/** Read-only, exact selected-path preview; no operation or history write. */
export async function previewWorkbenchDiscard(
  files: VaultFiles,
  git: GitRunner,
  path: string,
  expected: WorkbenchRepositoryBaseline,
  check: () => void,
  signal?: AbortSignal,
) {
  return (await inspect(files, git, path, expected, check, signal)).review;
}
const uncertain = () =>
  new HuhuError("WRITE_PARTIAL", "原工作区弃用可能已执行或仍需恢复，请回查原操作。", {
    retryable: false,
    details: { outcome: "unknown" },
    recovery: [{ action: "open-health", label: "查看恢复详情" }],
  });

/** A single explicit durable user intent. The Vault operation journal owns
 * the original entry and no-replace publication/compensation, not a raw Git
 * checkout or rename over an unverified working file. */
export async function discardWorkbenchFile(
  files: VaultFiles,
  operations: OperationLog,
  git: GitRunner,
  approval: WorkbenchDiscardReview,
  operationId: string,
  check: () => void,
  signal?: AbortSignal,
): Promise<WorkbenchDiscardReceipt> {
  const reviewed = WorkbenchDiscardReview.parse(approval);
  const index = reviewed.repository.index;
  if (!index) throw notSupported();
  check();
  files.assertWritable();
  let committed = false;
  try {
    return await withPinnedWorkbenchIndex(
      files.root,
      git,
      reviewed.repository,
      check,
      async (assertPinned) => {
        const observed = await inspect(files, git, reviewed.path, reviewed.repository, check, signal);
        if (!equal(observed.review, reviewed)) throw changed();
        const current = () => {
          assertPinned();
          files.assertWritable();
          const value = readTarget(files, reviewed.path);
          if (value.parentIdentity !== reviewed.parentIdentity || !equal(value.before, reviewed.before))
            throw changed();
        };
        const verifyPublished = (proof: CreationPeerProof) => {
          assertPinned();
          const value = readTarget(
            files,
            reviewed.path,
            reviewed.before === null
              ? (info) => proof(reviewed.path, info, reviewed.restoredSha256.slice(0, 16))
              : undefined,
          );
          if (
            value.parentIdentity !== reviewed.parentIdentity ||
            value.before?.sha256 !== reviewed.restoredSha256 ||
            value.before.bytes !== reviewed.restoredBytes ||
            value.executable !== (reviewed.indexMode === "100755")
          )
            throw changed();
          const step = operations.load(operationId)?.steps[0];
          const original = reviewed.before && step ? operations.retainedOriginal(step) : null;
          if (reviewed.before && (!original || sha(original) !== reviewed.before.sha256)) throw changed();
        };
        current();
        const record = await operations.run(
          operationId,
          "git-discard-unstaged",
          [
            {
              action: "write",
              path: reviewed.path,
              bytes: observed.bytes,
              expectedVersion: reviewed.before?.sha256.slice(0, 16) ?? null,
            },
          ],
          {
            beforeCommit: current,
            beforePublish: current,
            afterPublish: (_index, proof) => verifyPublished(proof),
            beforeFinalize: verifyPublished,
          },
        );
        committed = record.state === "committed";
        if (!committed || record.diagnostics?.length) throw uncertain();
        const latest = readTarget(files, reviewed.path);
        if (
          latest.parentIdentity !== reviewed.parentIdentity ||
          latest.before?.sha256 !== reviewed.restoredSha256 ||
          latest.before.bytes !== reviewed.restoredBytes ||
          latest.executable !== (reviewed.indexMode === "100755")
        )
          throw uncertain();
        assertPinned();
        const post = await readWorkbenchStable(files.root, git, async () => readTarget(files, reviewed.path), {
          expected: reviewed.repository,
          ...gitSignal(signal),
        });
        if (
          !post.workbenchRepository ||
          !sameWorkbenchBaseline(post.workbenchRepository, reviewed.repository) ||
          post.value.before?.sha256 !== reviewed.restoredSha256 ||
          post.value.parentIdentity !== reviewed.parentIdentity
        )
          throw uncertain();
        return { ok: true, path: reviewed.path, index, restoredSha256: reviewed.restoredSha256 };
      },
      signal,
    );
  } catch (error) {
    // OperationLog may have committed while its receipt/lock cleanup failed;
    // classify anything past publication as uncertain, never invite replay.
    let state;
    try {
      state = operations.load(operationId)?.state;
    } catch {
      throw uncertain();
    }
    if (committed || state === "committed" || state === "needs_attention" || state === "prepared") throw uncertain();
    throw error;
  }
}
