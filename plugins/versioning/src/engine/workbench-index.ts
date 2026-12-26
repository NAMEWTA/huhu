import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  renameSync,
  rmdirSync,
  unlinkSync,
  type BigIntStats,
} from "node:fs";
import { copyFile, lstat, mkdir, mkdtemp, open, type FileHandle } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { HuhuError, errors } from "@huhu/contracts";
import { filesystemIdentity, isVaultLocalPath, normalizeRelPath } from "@huhu/vault";
import { gitSignal, type GitRunner } from "./git.js";
import {
  observeWorkbenchRepository,
  sameWorkbenchBaseline,
  workbenchBaselineChanged,
  workbenchIndexDigest,
  workbenchIndexLayout,
  type WorkbenchRepositoryBaseline,
} from "./workbench-baseline.js";

const changed = workbenchBaselineChanged;
const MAX_INDEX_BYTES = 64n * 1024n * 1024n;

function nativeLockIdentity(file: string): string | null {
  const stat = lstatSync(file, { bigint: true, throwIfNoEntry: false });
  return stat?.isFile() && stat.nlink === 1n ? filesystemIdentity(stat) : null;
}

function directoryIdentity(file: string): string | null {
  const stat = lstatSync(file, { bigint: true, throwIfNoEntry: false });
  return stat?.isDirectory() ? filesystemIdentity(stat) : null;
}

function ordinaryGitEnvironment(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  // Same repository-location boundary as GitRunner. The direct child is only
  // Git's interactive verify transaction; it never receives a transport or user input.
  for (const name of [
    "GIT_DIR",
    "GIT_COMMON_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_NAMESPACE",
  ])
    delete env[name];
  return {
    ...env,
    GIT_TERMINAL_PROMPT: "0",
    GIT_OPTIONAL_LOCKS: "0",
    GIT_NO_LAZY_FETCH: "1",
    GIT_NO_REPLACE_OBJECTS: "1",
    LC_ALL: "C",
  };
}

/** Git's own prepared verify transaction holds both HEAD and the current referent.
 * No ref changes are requested. Abort releases the verification locks. */
async function withHeadVerification<T>(
  root: string,
  oid: string,
  emptyHooks: string,
  signal: AbortSignal | undefined,
  use: (assertHeld: () => void) => Promise<T>,
): Promise<T> {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(oid)) throw changed();
  signal?.throwIfAborted();
  // A verification-only ref transaction must not run extra user ref hooks for
  // an index-only operation. This command-only empty hooks path never changes config.
  const child = spawn("git", ["-C", root, "-c", "core.hooksPath=" + emptyHooks, "update-ref", "--stdin"], {
    env: ordinaryGitEnvironment(),
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });
  const lines = createInterface({ input: child.stdout });
  const reader = lines[Symbol.asyncIterator]();
  let closed = false;
  let failed = false;
  let prepared = false;
  let ending = false;
  const exited = new Promise<number | null>((resolve) => {
    child.once("close", (code) => {
      closed = true;
      resolve(code);
    });
  });
  child.on("error", () => {
    failed = true;
  });
  child.stdin.on("error", () => {
    failed = true;
  });
  child.stderr.resume();
  let hardTimeout: ReturnType<typeof setTimeout> | undefined;
  const abandon = () => {
    if (closed || ending) return;
    failed = true;
    ending = true;
    // Git can release its own verification locks, even if cancellation arrived
    // while prepare was in flight. Force termination only if graceful EOF fails.
    if (!child.stdin.destroyed && child.stdin.writable) child.stdin.end("abort\n");
    else child.kill();
    hardTimeout = setTimeout(() => {
      if (!closed) child.kill();
    }, 5_000);
  };
  const timeout = setTimeout(() => {
    if (ending) {
      failed = true;
      if (!closed) child.kill();
    } else abandon();
  }, 60_000);
  signal?.addEventListener("abort", abandon, { once: true });
  const unable = () =>
    new HuhuError("VERSION_CONFLICT", "Git 引用正在变化或无法建立可核验事务，请刷新后再试。", { retryable: false });
  const command = async (input: string, expected: string) => {
    signal?.throwIfAborted();
    if (failed || closed || ending) throw unable();
    child.stdin.write(input);
    const line = await reader.next();
    signal?.throwIfAborted();
    if (line.done || line.value !== expected || failed) throw unable();
  };
  const assertHeld = () => {
    signal?.throwIfAborted();
    if (closed || failed || ending || !prepared || child.exitCode !== null) throw unable();
  };
  try {
    await command("start\n", "start: ok");
    // verify HEAD dereferences it and locks HEAD itself as well as its
    // current branch; a separate symref-verify for that branch conflicts in Git.
    await command("verify HEAD " + oid + "\nprepare\n", "prepare: ok");
    prepared = true;
    const result = await use(assertHeld);
    assertHeld();
    await command("abort\n", "abort: ok");
    prepared = false;
    ending = true;
    child.stdin.end();
    if ((await exited) !== 0) throw unable();
    return result;
  } finally {
    if (!closed && !ending) {
      ending = true;
      if (prepared && !child.stdin.destroyed) child.stdin.end("abort\n");
      else child.stdin.end();
    }
    await exited;
    clearTimeout(timeout);
    clearTimeout(hardTimeout);
    signal?.removeEventListener("abort", abandon);
    lines.close();
  }
}

async function rejectUnsupportedIndex(git: GitRunner, gitdir: string, signal?: AbortSignal) {
  const operations = ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply", "sequencer"];
  if (operations.some((entry) => existsSync(path.join(gitdir, entry))))
    throw errors.invalidInput("当前 Git 正在合并或延续其他操作，请先完成该操作再变更当前工作区或暂存区。");
  for (const key of ["core.splitIndex", "core.sparseCheckout", "index.sparse"]) {
    const result = await git.run(["config", "--bool", "--get", key], { ...gitSignal(signal), okCodes: [1] });
    if (result.code === 0 && result.stdout.trim() !== "false")
      throw errors.invalidInput("当前 Git 使用尚未核验的拆分或稀疏索引，不能安全变更当前工作区或暂存区。");
  }
}

/** Read-only admission for preview; the publication fence repeats it. */
export async function assertOrdinaryWorkbenchIndex(root: string, git: GitRunner, signal?: AbortSignal): Promise<void> {
  const layout = await workbenchIndexLayout(root, git, signal);
  await rejectUnsupportedIndex(git, layout.gitdirPath, signal);
}

function pathsIn(stdout: string): string[] {
  if (stdout.includes("\ufffd")) throw changed();
  const rows = stdout.split("\0").filter(Boolean);
  if (new Set(rows).size !== rows.length) throw changed();
  return rows;
}

function indexEntries(stdout: string): Map<string, string> {
  const entries = new Map<string, string>();
  for (const row of pathsIn(stdout)) {
    const tab = row.indexOf("\t");
    const name = row.slice(tab + 1);
    const [tag, mode, oid, stage] = row.slice(0, tab).split(" ");
    if (stage !== "0") throw errors.invalidInput("当前 Git 存在未解决的索引冲突。");
    if (
      tab < 1 ||
      !name ||
      !mode ||
      !/^[A-Za-z?]$/u.test(tag ?? "") ||
      !/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/u.test(oid ?? "") ||
      entries.has(name)
    )
      throw changed();
    entries.set(name, tag + " " + mode + " " + oid);
  }
  return entries;
}

async function copyToOwnedLock(candidate: string, lock: FileHandle, signal?: AbortSignal) {
  const stat = await lstat(candidate, { bigint: true });
  if (!stat.isFile() || stat.nlink !== 1n || stat.size > MAX_INDEX_BYTES) throw changed();
  const source = await open(candidate, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const buffer = Buffer.allocUnsafe(64 * 1024);
    let offset = 0n;
    while (offset < stat.size) {
      signal?.throwIfAborted();
      const n = Number(stat.size - offset < BigInt(buffer.length) ? stat.size - offset : BigInt(buffer.length));
      const { bytesRead } = await source.read(buffer, 0, n, null);
      if (!bytesRead) throw changed();
      let written = 0;
      while (written < bytesRead) {
        const result = await lock.write(buffer, written, bytesRead - written, null);
        if (!result.bytesWritten) throw changed();
        written += result.bytesWritten;
      }
      offset += BigInt(bytesRead);
    }
    if ((await source.read(buffer, 0, 1, null)).bytesRead !== 0) throw changed();
  } finally {
    await source.close();
  }
}

/** Approved cancellation of selected staging only. Ordinary Git writers honor index.lock
 * and the native prepared HEAD verification locks. No worktree or ref is changed. */
export async function unstageWorkbenchIndex(
  root: string,
  git: GitRunner,
  input: readonly string[],
  expected: WorkbenchRepositoryBaseline,
  check: () => void,
  signal?: AbortSignal,
): Promise<{ ok: true; index: string }> {
  if (!expected.index || !input.length) throw errors.invalidInput("没有已核对的暂存文件。");
  const selected = new Set(
    input.map((name) => {
      const normalized = normalizeRelPath(name);
      if (normalized !== name || isVaultLocalPath(normalized))
        throw errors.invalidInput("请从当前明确的暂存文件中选择。");
      return normalized;
    }),
  );
  if (selected.size !== input.length) throw errors.invalidInput("暂存文件不可重复。");
  signal?.throwIfAborted();
  const layout = await workbenchIndexLayout(root, git, signal);
  if (layout.id !== expected.id) throw changed();
  await rejectUnsupportedIndex(git, layout.gitdirPath, signal);
  const indexPath = layout.indexPath;
  const initial = await lstat(indexPath, { bigint: true });
  if (!initial.isFile() || initial.nlink !== 1n || !filesystemIdentity(initial)) throw changed();
  const lockPath = indexPath + ".lock";
  let lock: FileHandle;
  try {
    lock = await open(lockPath, "wx", 0o600);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST")
      throw new HuhuError("VERSION_CONFLICT", "另一个 Git 操作正在使用暂存区，请刷新后再试。", { retryable: false });
    throw e;
  }
  let closed = false;
  let published = false;
  let directory: string | undefined;
  let directoryId: string | null = null;
  let hooksId: string | null = null;
  let candidateId: string | null = null;
  let lockIdentity: string | null = null;
  let outcome: { done: true; value: { ok: true; index: string } } | { done: false; error: unknown };
  try {
    const opened = await lock.stat({ bigint: true });
    lockIdentity = filesystemIdentity(opened);
    if (!lockIdentity || nativeLockIdentity(lockPath) !== lockIdentity) throw changed();
    directory = await mkdtemp(path.join(path.dirname(indexPath), "huhu-unstage-"));
    directoryId = directoryIdentity(directory);
    if (!directoryId) throw changed();
    const candidate = path.join(directory, "index");
    const emptyHooks = path.join(directory, "empty-hooks");
    await mkdir(emptyHooks, { mode: 0o700 });
    hooksId = directoryIdentity(emptyHooks);
    if (!hooksId) throw changed();
    const format = (await git.run(["rev-parse", "--show-object-format"], gitSignal(signal))).stdout.trim();
    if (format !== "sha1" && format !== "sha256") throw changed();
    const oid = expected.head ?? "0".repeat(format === "sha1" ? 40 : 64);
    const value = await withHeadVerification(root, oid, emptyHooks, signal, async (assertHeld) => {
      const current = await observeWorkbenchRepository(root, git, signal);
      if (!sameWorkbenchBaseline(current, expected)) throw changed();
      await rejectUnsupportedIndex(git, layout.gitdirPath, signal);
      const refLockPaths = [
        path.join(layout.gitdirPath, "HEAD.lock"),
        ...(current.symbolicRef ? [path.join(layout.commonPath, current.symbolicRef + ".lock")] : []),
      ];
      const native = refLockPaths.map((file) => ({ file, identity: nativeLockIdentity(file) }));
      if (native.some((entry) => !entry.identity))
        throw errors.invalidInput("当前 Git 引用存储无法核验完整原生事务锁。");
      const original: BigIntStats = await lstat(indexPath, { bigint: true });
      if (!original.isFile() || original.nlink !== 1n || original.size > MAX_INDEX_BYTES) throw changed();
      if (directoryIdentity(directory!) !== directoryId || directoryIdentity(emptyHooks) !== hooksId) throw changed();
      await copyFile(indexPath, candidate, constants.COPYFILE_EXCL);
      candidateId = nativeLockIdentity(candidate);
      if (!candidateId || (await workbenchIndexDigest(candidate, signal)) !== expected.index) throw changed();

      const env = { GIT_INDEX_FILE: candidate, GIT_LITERAL_PATHSPECS: "1", GIT_NO_REPLACE_OBJECTS: "1" };
      // The private candidate is not the user's real index; it must not run
      // the user's index-change hooks. Like verification, this is a command-only
      // setting and never edits repository configuration.
      const run = (args: string[], payload?: Buffer) => {
        if (directoryIdentity(directory!) !== directoryId || directoryIdentity(emptyHooks) !== hooksId) throw changed();
        return git.run(["-c", "core.hooksPath=" + emptyHooks, ...args], {
          env,
          ...gitSignal(signal),
          ...(payload && { input: payload }),
        });
      };
      const entries = async () => indexEntries((await run(["ls-files", "-v", "--stage", "-z"])).stdout);
      const changedPaths = async () =>
        new Set(
          pathsIn(
            (
              await run([
                "diff",
                "--cached",
                "--no-ext-diff",
                "--no-textconv",
                "--no-renames",
                "--name-only",
                "-z",
                ...(current.head ? [current.head] : []),
                "--",
              ])
            ).stdout,
          ),
        );
      const beforeEntries = await entries();
      const staged = await changedPaths();
      if ([...selected].some((name) => !staged.has(name))) throw changed();
      const payload = Buffer.from([...selected].join("\0") + "\0", "utf8");
      if (payload.byteLength > 16 * 1024 * 1024)
        throw errors.invalidInput("取消暂存路径超过一次完整核验上限，请分组操作。");
      if (current.head)
        await run(
          ["reset", "--quiet", "--no-refresh", current.head, "--pathspec-from-file=-", "--pathspec-file-nul"],
          payload,
        );
      else await run(["update-index", "--force-remove", "-z", "--stdin"], payload);
      // Native Git may replace its candidate index with a new inode.
      candidateId = nativeLockIdentity(candidate);
      if (!candidateId) throw changed();
      const afterEntries = await entries();
      const afterStaged = await changedPaths();
      if ([...selected].some((name) => afterStaged.has(name))) throw changed();
      for (const name of new Set([...beforeEntries.keys(), ...afterEntries.keys()]))
        if (!selected.has(name) && beforeEntries.get(name) !== afterEntries.get(name)) throw changed();
      for (const name of new Set([...staged, ...afterStaged]))
        if (!selected.has(name) && staged.has(name) !== afterStaged.has(name)) throw changed();

      const index = await workbenchIndexDigest(candidate, signal);
      if (!index || index === expected.index) throw changed();
      await copyToOwnedLock(candidate, lock, signal);
      await lock.chmod(Number(original.mode & 0o777n));
      await lock.sync();
      await lock.close();
      closed = true;
      if ((await workbenchIndexDigest(lockPath, signal)) !== index) throw changed();

      // Recheck actual checkout and approved index while both native locks remain held.
      if (!sameWorkbenchBaseline(await observeWorkbenchRepository(root, git, signal), expected)) throw changed();
      assertHeld();
      if (
        nativeLockIdentity(lockPath) !== lockIdentity ||
        native.some(({ file, identity }) => nativeLockIdentity(file) !== identity)
      )
        throw changed();
      // Live permission and cancellation immediately precede the atomic publication.
      check();
      signal?.throwIfAborted();
      assertHeld();
      renameSync(lockPath, indexPath);
      published = true;
      return { ok: true as const, index };
    });
    outcome = { done: true, value };
  } catch (error) {
    outcome = {
      done: false,
      error: published
        ? new HuhuError("WRITE_PARTIAL", "暂存区已发生变化，但原 Git 事务回执未核验，请刷新后回查原操作。", {
            retryable: false,
            details: { outcome: "unknown" },
          })
        : error,
    };
  }
  // Report the owned cleanup result before settling the original operation.
  let cleanupFailed = false;
  try {
    if (!closed) await lock.close();
  } catch {
    cleanupFailed = true;
  }
  try {
    // Never remove another writer's lock or alter the real index as cleanup.
    if (!published && lockIdentity && nativeLockIdentity(lockPath) === lockIdentity) unlinkSync(lockPath);
    else if (!published && existsSync(lockPath)) cleanupFailed = true;
  } catch {
    cleanupFailed = true;
  }
  try {
    // Only resources created/observed by this transaction are ours to
    // remove. Leave unexpected material for inspection instead of using a
    // recursive deletion of the directory.
    if (directory) {
      if (!directoryId || directoryIdentity(directory) !== directoryId) throw changed();
      const candidate = path.join(directory, "index");
      const emptyHooks = path.join(directory, "empty-hooks");
      const candidateInfo = lstatSync(candidate, { bigint: true, throwIfNoEntry: false });
      if (candidateInfo) {
        if (
          !candidateId ||
          !candidateInfo.isFile() ||
          candidateInfo.nlink !== 1n ||
          filesystemIdentity(candidateInfo) !== candidateId
        )
          throw changed();
        unlinkSync(candidate);
      }
      const hooksInfo = lstatSync(emptyHooks, { bigint: true, throwIfNoEntry: false });
      if (hooksInfo) {
        if (!hooksId || !hooksInfo.isDirectory() || filesystemIdentity(hooksInfo) !== hooksId) throw changed();
        rmdirSync(emptyHooks);
      }
      rmdirSync(directory);
    }
  } catch {
    cleanupFailed = true;
  }
  if (cleanupFailed)
    throw new HuhuError(
      published ? "WRITE_PARTIAL" : "INTERNAL",
      published
        ? "暂存区已更新，但临时事务材料未完全清理，请回查原操作。"
        : "暂存区未发布，临时事务材料未完全清理，请核对 Git 状态。",
      { retryable: false, details: { outcome: published ? "unknown" : "not-accepted" } },
    );
  if (!outcome.done) throw outcome.error;
  return outcome.value;
}

/** The discard writer must NOT publish index.lock. This separate read-only
 * fence reuses the original native prepared HEAD verify and observes the same
 * index bytes before/after all ordinary working-file publications. */
export async function withPinnedWorkbenchIndex<T>(
  root: string,
  git: GitRunner,
  expected: WorkbenchRepositoryBaseline,
  check: () => void,
  use: (assertPinned: () => void) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (!expected.index) throw errors.invalidInput("当前 Git 暂存区无法核对。");
  check();
  signal?.throwIfAborted();
  const layout = await workbenchIndexLayout(root, git, signal);
  if (layout.id !== expected.id) throw changed();
  await rejectUnsupportedIndex(git, layout.gitdirPath, signal);
  const lockPath = layout.indexPath + ".lock";
  const lock = await open(lockPath, "wx", 0o600).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw changed();
    throw error;
  });
  let lockId: string | null = null;
  let directory: string | undefined;
  let dirId: string | null = null;
  let hooksId: string | null = null;
  let result: T | undefined;
  let outcome: { ok: true; value: T } | { ok: false; error: unknown };
  try {
    lockId = filesystemIdentity(await lock.stat({ bigint: true }));
    if (!lockId || nativeLockIdentity(lockPath) !== lockId) throw changed();
    directory = await mkdtemp(path.join(path.dirname(layout.indexPath), "huhu-discard-"));
    dirId = directoryIdentity(directory);
    if (!dirId) throw changed();
    const emptyHooks = path.join(directory, "empty-hooks");
    await mkdir(emptyHooks, { mode: 0o700 });
    hooksId = directoryIdentity(emptyHooks);
    if (!hooksId) throw changed();
    const format = (await git.run(["rev-parse", "--show-object-format"], gitSignal(signal))).stdout.trim();
    if (format !== "sha1" && format !== "sha256") throw changed();
    const oid = expected.head ?? "0".repeat(format === "sha1" ? 40 : 64);
    result = await withHeadVerification(root, oid, emptyHooks, signal, async (assertHeld) => {
      if (!sameWorkbenchBaseline(await observeWorkbenchRepository(root, git, signal), expected)) throw changed();
      await rejectUnsupportedIndex(git, layout.gitdirPath, signal);
      const refs = [
        path.join(layout.gitdirPath, "HEAD.lock"),
        ...(expected.symbolicRef ? [path.join(layout.commonPath, expected.symbolicRef + ".lock")] : []),
      ].map((file) => ({ file, id: nativeLockIdentity(file) }));
      if (refs.some((item) => !item.id)) throw changed();
      const assertPinned = () => {
        check();
        signal?.throwIfAborted();
        assertHeld();
        if (
          nativeLockIdentity(lockPath) !== lockId ||
          refs.some((item) => nativeLockIdentity(item.file) !== item.id) ||
          directoryIdentity(directory!) !== dirId ||
          directoryIdentity(emptyHooks) !== hooksId ||
          readPinnedIndex(layout.indexPath) !== expected.index
        )
          throw changed();
      };
      assertPinned();
      const value = await use(assertPinned);
      assertPinned();
      if (!sameWorkbenchBaseline(await observeWorkbenchRepository(root, git, signal), expected)) throw changed();
      return value;
    });
    outcome = { ok: true, value: result };
  } catch (error) {
    outcome = { ok: false, error };
  }
  let clean = true;
  try {
    await lock.close();
  } catch {
    clean = false;
  }
  try {
    if (!lockId || nativeLockIdentity(lockPath) !== lockId) clean = false;
    else unlinkSync(lockPath);
  } catch {
    clean = false;
  }
  try {
    if (directory) {
      const target = path.join(directory, "empty-hooks");
      if (!dirId || directoryIdentity(directory) !== dirId) throw changed();
      if (existsSync(target)) {
        if (!hooksId || directoryIdentity(target) !== hooksId) throw changed();
        rmdirSync(target);
      }
      rmdirSync(directory);
    }
  } catch {
    clean = false;
  }
  if (!clean)
    throw new HuhuError("WRITE_PARTIAL", "无法核验原 Git 工作区操作的锁释放，请回查原操作。", {
      retryable: false,
      details: { outcome: "unknown" },
    });
  if (!outcome.ok) throw outcome.error;
  return outcome.value;
}

// Bounded full digest, not mtime or pathname. Synchronous so the original
// OperationLog's final publication hook can recheck without an async gap.
function readPinnedIndex(absolute: string): string {
  const state = (s: BigIntStats) =>
    [s.dev, s.ino, s.size, s.mode, s.nlink, s.birthtimeNs, s.mtimeNs, s.ctimeNs].join("\0");
  const regular = (s: BigIntStats) =>
    s.isFile() && s.nlink === 1n && !!filesystemIdentity(s) && s.size <= MAX_INDEX_BYTES;
  const before = lstatSync(absolute, { bigint: true });
  if (!regular(before)) throw changed();
  const fd = openSync(absolute, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd, { bigint: true });
    if (!regular(opened) || state(before) !== state(opened)) throw changed();
    const hash = createHash("sha256");
    const buffer = Buffer.alloc(65536);
    let seen = 0n;
    for (;;) {
      const n = readSync(fd, buffer, 0, buffer.length, null);
      if (!n) break;
      seen += BigInt(n);
      if (seen > opened.size) throw changed();
      hash.update(buffer.subarray(0, n));
    }
    const after = fstatSync(fd, { bigint: true }),
      current = lstatSync(absolute, { bigint: true });
    if (
      seen !== opened.size ||
      !regular(after) ||
      !regular(current) ||
      state(after) !== state(opened) ||
      state(current) !== state(opened)
    )
      throw changed();
    return hash.digest("hex");
  } finally {
    closeSync(fd);
  }
}
