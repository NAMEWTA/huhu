import { createHash } from "node:crypto";
import { constants, realpathSync, type BigIntStats } from "node:fs";
import { lstat, open } from "node:fs/promises";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { directoryInstance, filesystemIdentity } from "@huhu/vault";
import type { WorkbenchRepositoryBaseline } from "../shared/workbench-baseline.js";
import { gitSignal, type GitRunner } from "./git.js";

export { WorkbenchRepositoryBaseline } from "../shared/workbench-baseline.js";

// Large/unsupported indexes may still be listed, but cannot yield a verified comparison token.
const MAX_INDEX_BYTES = 64n * 1024n * 1024n;

export const workbenchBaselineChanged = () => errors.versionConflict("无法核实当前 Git 仓库与暂存区，请重新读取");
const changed = workbenchBaselineChanged;

function singleLine(output: string): string {
  if (!output.endsWith("\n")) throw changed();
  return output.slice(0, process.platform === "win32" && output.endsWith("\r\n") ? -2 : -1);
}

function canonical(absolute: string) {
  if (!path.isAbsolute(absolute)) throw changed();
  return realpathSync.native(absolute);
}

function physicalDirectory(absolute: string) {
  const physical = canonical(absolute);
  const instance = directoryInstance(physical);
  if (!instance) throw changed();
  return { physical, instance };
}

async function repositoryPaths(git: GitRunner, signal?: AbortSignal) {
  const fields = [["--show-toplevel"], ["--absolute-git-dir"], ["--git-common-dir"], ["--git-path", "index"]];
  const read = async (args: string[]) =>
    (await git.run(["rev-parse", "--path-format=absolute", ...args], gitSignal(signal))).stdout;
  const output = await read(fields.flat());
  let paths = singleLine(output).split(process.platform === "win32" ? /\r?\n/u : "\n");
  // rev-parse does not escape embedded newlines. Recover the exact field
  // boundaries separately and require agreement with the combined snapshot.
  if (paths.length > fields.length) {
    const individual: string[] = [];
    for (const args of fields) individual.push(await read(args));
    if (individual.join("") !== output) throw changed();
    paths = individual.map(singleLine);
  }
  const [top, gitdir, common, index] = paths;
  if (!top || !gitdir || !common || !index) throw changed();
  return { top, gitdir, common, index };
}

export async function workbenchIndexLayout(root: string, git: GitRunner, signal?: AbortSignal) {
  const worktree = physicalDirectory(root);
  const paths = await repositoryPaths(git, signal);
  const top = physicalDirectory(paths.top);
  if (
    path.relative(worktree.physical, top.physical) !== "" ||
    JSON.stringify(worktree.instance) !== JSON.stringify(top.instance)
  )
    throw changed();
  const gitdir = physicalDirectory(paths.gitdir);
  const common = physicalDirectory(paths.common);
  // The index digest alone cannot bind a split-index's separate shared file.
  // Until its actual bytes and dependency are proved, no approval token.
  const shared = (await git.run(["rev-parse", "--shared-index-path"], gitSignal(signal))).stdout;
  if (shared !== "" && shared !== "\n" && !(process.platform === "win32" && shared === "\r\n")) throw changed();
  const index = paths.index;
  if (!path.isAbsolute(index)) throw changed();
  const parent = physicalDirectory(path.dirname(index));
  const indexPath = path.join(parent.physical, path.basename(index));
  // Do not expose absolute host paths in the approval DTO. The digest binds
  // all actual directory instances, including a legitimate linked worktree.
  const id = createHash("sha256")
    .update(JSON.stringify([worktree, gitdir, common, parent, indexPath]))
    .digest("hex");
  return { id, indexPath, gitdirPath: gitdir.physical, commonPath: common.physical };
}

async function head(git: GitRunner, signal?: AbortSignal) {
  const symbolic = async (direct: boolean) => {
    const result = await git.run(["symbolic-ref", "--quiet", ...(direct ? ["--no-recurse"] : []), "HEAD"], {
      ...gitSignal(signal),
      okCodes: [1],
    });
    return result.code === 1 ? null : singleLine(result.stdout);
  };
  const symbolicRef = await symbolic(true);
  const resolvedRef = await symbolic(false);
  // An indirect symbolic chain is not a proven ordinary branch target.
  if (resolvedRef !== symbolicRef || (symbolicRef !== null && !symbolicRef.startsWith("refs/heads/"))) throw changed();
  const result = await git.run(["rev-parse", "--verify", "--quiet", "HEAD"], { ...gitSignal(signal), okCodes: [1] });
  const oid = result.code === 1 ? null : singleLine(result.stdout);
  if (oid !== null && !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(oid)) throw changed();
  if (oid === null) {
    if (!symbolicRef) throw changed();
    const existing = await git.run(["show-ref", "--verify", "--quiet", symbolicRef], {
      ...gitSignal(signal),
      okCodes: [1],
    });
    if (existing.code !== 1) throw changed();
  }
  return { head: oid, symbolicRef };
}

function regular(info: BigIntStats) {
  return info.isFile() && info.nlink === 1n && filesystemIdentity(info) !== null;
}

function revision(info: BigIntStats) {
  return [info.dev, info.ino, info.size, info.mode, info.nlink, info.birthtimeNs, info.mtimeNs, info.ctimeNs].join(
    "\0",
  );
}

/** Full bounded index bytes, not a filename/mtime approval. Missing is a distinct observation. */
export async function workbenchIndexDigest(absolute: string, signal?: AbortSignal): Promise<string | null> {
  const stat = async () => {
    try {
      return await lstat(absolute, { bigint: true });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw e;
    }
  };
  signal?.throwIfAborted();
  const before = await stat();
  if (!before) return null;
  if (!regular(before) || before.size > MAX_INDEX_BYTES) throw changed();
  const fd = await open(absolute, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = await fd.stat({ bigint: true });
    const version = revision(before);
    if (!regular(opened) || revision(opened) !== version) throw changed();
    const hash = createHash("sha256");
    const buf = Buffer.allocUnsafe(64 * 1024);
    let read = 0n;
    // Await each bounded disk read. Do not block the engine event loop or load a giant index into memory.
    while (read < opened.size) {
      signal?.throwIfAborted();
      const amount = Number(opened.size - read < BigInt(buf.length) ? opened.size - read : BigInt(buf.length));
      const { bytesRead } = await fd.read(buf, 0, amount, null);
      if (!bytesRead) throw changed();
      hash.update(buf.subarray(0, bytesRead));
      read += BigInt(bytesRead);
    }
    if ((await fd.read(buf, 0, 1, null)).bytesRead !== 0) throw changed();
    const after = await fd.stat({ bigint: true });
    const current = await stat();
    if (
      !current ||
      !regular(after) ||
      !regular(current) ||
      revision(after) !== version ||
      revision(current) !== version
    )
      throw changed();
    signal?.throwIfAborted();
    return hash.digest("hex");
  } finally {
    await fd.close();
  }
}

export function sameWorkbenchBaseline(a: WorkbenchRepositoryBaseline, b: WorkbenchRepositoryBaseline): boolean {
  return a.id === b.id && a.head === b.head && a.symbolicRef === b.symbolicRef && a.index === b.index;
}

/** A single observation; callers that need atomicity must acquire the native locks separately. */
export async function observeWorkbenchRepository(
  root: string,
  git: GitRunner,
  signal?: AbortSignal,
): Promise<WorkbenchRepositoryBaseline> {
  try {
    const location = await workbenchIndexLayout(root, git, signal);
    const currentHead = await head(git, signal);
    const index = await workbenchIndexDigest(location.indexPath, signal);
    signal?.throwIfAborted();
    return { id: location.id, ...currentHead, index };
  } catch {
    signal?.throwIfAborted();
    // A failed read is not proof of a missing ref or index. Never disclose host metadata paths.
    throw changed();
  }
}

/**
 * Bind an ordinary read to equal observations immediately before and after it.
 * Not a lock or an authorization token, and never sufficient for a later write.
 * Only the list-only fallback can call the reader with no opening observation.
 * A failed observation never yields a comparison token.
 */
export async function readWorkbenchStable<T>(
  root: string,
  git: GitRunner,
  read: (before: Readonly<WorkbenchRepositoryBaseline> | null) => Promise<T>,
  options: { signal?: AbortSignal; expected?: WorkbenchRepositoryBaseline; listOnlyFallback?: boolean } = {},
): Promise<{ value: T; workbenchRepository: WorkbenchRepositoryBaseline | null }> {
  const { expected, signal, listOnlyFallback } = options;
  let before: WorkbenchRepositoryBaseline;
  try {
    before = await observeWorkbenchRepository(root, git, signal);
  } catch (e) {
    signal?.throwIfAborted();
    if (!expected && listOnlyFallback) return { value: await read(null), workbenchRepository: null };
    throw e;
  }
  if (expected && !sameWorkbenchBaseline(expected, before)) throw changed();
  const value = await read(Object.freeze(before));
  const after = await observeWorkbenchRepository(root, git, signal);
  if (!sameWorkbenchBaseline(before, after)) throw changed();
  return { value, workbenchRepository: after };
}

export async function captureWorkbenchBaseline(
  root: string,
  git: GitRunner,
  signal?: AbortSignal,
): Promise<WorkbenchRepositoryBaseline> {
  const result = await readWorkbenchStable(root, git, async () => undefined, gitSignal(signal));
  if (!result.workbenchRepository) throw changed();
  return result.workbenchRepository;
}
