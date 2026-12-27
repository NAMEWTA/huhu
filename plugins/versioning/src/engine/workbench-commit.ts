import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  constants,
  existsSync,
  lstatSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmdirSync,
  unlinkSync,
} from "node:fs";
import { copyFile, mkdir, mkdtemp, open } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { HuhuError, errors } from "@huhu/contracts";
import { filesystemIdentity, normalizeRelPath } from "@huhu/vault";
import { isPrivateGitPath } from "./repository-access.js";
import { GitRunner, gitSignal } from "./git.js";
import {
  observeWorkbenchRepository,
  sameWorkbenchBaseline,
  workbenchBaselineChanged as changed,
  workbenchIndexDigest,
  workbenchIndexLayout,
  type WorkbenchRepositoryBaseline,
} from "./workbench-baseline.js";
import {
  supported,
  uncertain,
  hex,
  regularIdentity,
  folderIdentity,
  line,
  ordinaryConfig,
  assertNoAppliedFilters,
  effectiveCommitSettings,
  verifiedPaths,
  equalPaths,
  alternate,
  nativeEnvironment,
} from "./workbench-commit-policy.js";

async function publishPreparedHead(
  root: string,
  expected: string,
  newOid: string,
  label: string,
  alternateObjects: string,
  emptyHooks: string,
  identityArgs: string[],
  signal: AbortSignal | undefined,
  before: (assertHeld: () => void) => Promise<void>,
  authorize: () => void,
  publicationSent: () => void,
): Promise<void> {
  if (!hex.test(expected) || !hex.test(newOid) || expected.length !== newOid.length) throw changed();
  signal?.throwIfAborted();
  // This path was admitted only when no hooks are active. The private empty
  // hooks directory prevents a disposable transaction from invoking hooks.
  const child = spawn(
    "git",
    ["-C", root, "-c", "core.hooksPath=" + emptyHooks, ...identityArgs, "update-ref", "-m", label, "--stdin"],
    {
      env: nativeEnvironment(alternateObjects),
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  const lines = createInterface({ input: child.stdout });
  const reader = lines[Symbol.asyncIterator]();
  let closed = false,
    failed = false,
    prepared = false,
    ending = false,
    sent = false;
  const exited = new Promise<number | null>((resolve) =>
    child.once("close", (code) => {
      closed = true;
      resolve(code);
    }),
  );
  child.on("error", () => {
    failed = true;
  });
  child.stdin.on("error", () => {
    failed = true;
  });
  child.stderr.resume();
  let force: ReturnType<typeof setTimeout> | undefined;
  const abandon = () => {
    if (closed || ending) return;
    ending = true;
    failed = true;
    if (!child.stdin.destroyed && child.stdin.writable) child.stdin.end(sent ? undefined : "abort\n");
    else child.kill();
    force = setTimeout(() => {
      if (!closed) child.kill();
    }, 5000);
  };
  const timer = setTimeout(() => {
    if (ending && !closed) child.kill();
    else abandon();
  }, 60_000);
  signal?.addEventListener("abort", abandon, { once: true });
  const command = async (input: string, reply: string) => {
    signal?.throwIfAborted();
    if (closed || failed || ending) throw changed();
    child.stdin.write(input);
    const row = await reader.next();
    signal?.throwIfAborted();
    if (row.done || row.value !== reply || failed) throw changed();
  };
  const assertHeld = () => {
    signal?.throwIfAborted();
    if (!prepared || closed || ending || failed || child.exitCode !== null) throw changed();
  };
  try {
    await command("start\n", "start: ok");
    // A single native update HEAD locks both HEAD and its current referent.
    // The actual symbolic branch is verified under those locks before commit.
    await command("update HEAD " + newOid + " " + expected + "\nprepare\n", "prepare: ok");
    prepared = true;
    await before(assertHeld);
    assertHeld();
    authorize();
    assertHeld();
    publicationSent();
    sent = true;
    await command("commit\n", "commit: ok");
    prepared = false;
    ending = true;
    child.stdin.end();
    if ((await exited) !== 0) throw uncertain();
  } finally {
    if (!closed && !ending) {
      ending = true;
      if (!child.stdin.destroyed && child.stdin.writable) child.stdin.end(prepared && !sent ? "abort\n" : undefined);
      else child.kill();
    }
    await exited;
    clearTimeout(timer);
    clearTimeout(force);
    signal?.removeEventListener("abort", abandon);
    lines.close();
  }
}

function candidateObjects(dir: string, oidLength: number): string[] {
  const found: string[] = [];
  let total = 0;
  for (const prefix of readdirSync(dir)) {
    const directory = path.join(dir, prefix);
    if (!folderIdentity(directory)) throw supported();
    if (prefix === "info" || prefix === "pack") {
      if (readdirSync(directory).length) throw supported();
      continue;
    }
    if (!/^[a-f0-9]{2}$/u.test(prefix)) throw supported();
    for (const suffix of readdirSync(directory)) {
      const object = path.join(directory, suffix);
      const oid = prefix + suffix;
      const info = lstatSync(object);
      if (oid.length !== oidLength || !hex.test(oid) || !regularIdentity(object)) throw supported();
      total += info.size;
      found.push(oid);
      if (total > 64 * 1024 * 1024 || found.length > 10000) throw supported();
    }
  }
  return found.sort();
}

// No general recursive deletion: only the expected native Git metadata of
// this one empty-template candidate is eligible for cleanup.
function removeCandidate(root: string, identity: string, branch: string, oidLength: number) {
  if (folderIdentity(root) !== identity) throw changed();
  const ref = ".git/refs/heads/" + branch;
  const log = ".git/logs/refs/heads/" + branch;
  const files = new Set([
    ".git/HEAD",
    ".git/config",
    ".git/index",
    ".git/COMMIT_EDITMSG",
    ".git/description",
    ".git/info/exclude",
    ".git/logs/HEAD",
    ref,
    log,
  ]);
  const folders = new Set([
    "",
    ".git",
    ".git/branches",
    ".git/hooks",
    ".git/info",
    ".git/objects",
    ".git/objects/info",
    ".git/objects/pack",
    ".git/refs",
    ".git/refs/heads",
    ".git/refs/tags",
    ".git/logs",
    ".git/logs/refs",
    ".git/logs/refs/heads",
    "empty-template",
    "empty-hooks",
  ]);
  for (const location of [ref, log]) {
    const parts = location.split("/");
    for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join("/"));
  }
  const remove = (rel: string) => {
    const absolute = rel ? path.join(root, ...rel.split("/")) : root;
    const info = lstatSync(absolute, { bigint: true });
    const objectFolder = /^\.git\/objects\/[a-f0-9]{2}$/u.test(rel);
    const object = /^\.git\/objects\/([a-f0-9]{2})\/([a-f0-9]+)$/u.exec(rel);
    const ownedObject = !!object && object[1]!.length + object[2]!.length === oidLength;
    if (info.isDirectory() && (folders.has(rel) || objectFolder) && filesystemIdentity(info)) {
      for (const name of readdirSync(absolute)) remove(rel ? rel + "/" + name : name);
      if (folderIdentity(absolute) !== filesystemIdentity(info)) throw changed();
      rmdirSync(absolute);
    } else if (info.isFile() && info.nlink === 1n && filesystemIdentity(info) && (files.has(rel) || ownedObject)) {
      if (regularIdentity(absolute) !== filesystemIdentity(info)) throw changed();
      unlinkSync(absolute);
    } else throw changed();
  };
  remove("");
}

export async function commitWorkbenchIndex(
  root: string,
  git: GitRunner,
  identity: { name: string; email: string },
  message: string,
  chosen: readonly string[],
  expected: WorkbenchRepositoryBaseline,
  authorize: () => void,
  signal?: AbortSignal,
): Promise<string> {
  if (!message.trim()) throw errors.invalidInput("提交说明不能为空");
  if (
    !expected.symbolicRef?.startsWith("refs/heads/") ||
    !expected.index ||
    (expected.head !== null && !hex.test(expected.head)) ||
    !chosen.length ||
    chosen.length > 10000
  )
    throw supported();
  const branch = expected.symbolicRef.slice("refs/heads/".length);
  const approved = [...chosen].sort();
  if (
    new Set(approved).size !== approved.length ||
    approved.some((name) => normalizeRelPath(name) !== name || isPrivateGitPath(name))
  )
    throw supported();
  const layout = await workbenchIndexLayout(root, git, signal);
  if (layout.id !== expected.id) throw changed();
  if (
    layout.gitdirPath !== layout.commonPath ||
    path.relative(path.join(realpathSync.native(root), ".git"), layout.gitdirPath) !== "" ||
    path.relative(layout.gitdirPath, layout.indexPath) !== "index"
  )
    throw supported();
  const original = path.join(layout.gitdirPath, "objects");
  const objectsId = folderIdentity(original);
  const packDirectory = path.join(original, "pack");
  const packDirectoryId = folderIdentity(packDirectory);
  if (!objectsId || !packDirectoryId) throw supported();
  const admitted = await ordinaryConfig(git, layout.gitdirPath, approved, signal);
  const commitArgs = ["-c", "user.name=" + identity.name, "-c", "user.email=" + identity.email];
  const settings = await effectiveCommitSettings(git, commitArgs, signal);
  const format = line((await git.run(["rev-parse", "--show-object-format"], gitSignal(signal))).stdout);
  if (format !== "sha1" && format !== "sha256") throw supported();
  const oidLength = format === "sha1" ? 40 : 64;
  if (expected.head !== null && expected.head.length !== oidLength) throw supported();
  // The all-zero old value requires the locked branch to still be absent.
  const oldOid = expected.head ?? "0".repeat(oidLength);
  const lockPath = layout.indexPath + ".lock";
  const lock = await open(lockPath, "wx", 0o600).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "EEXIST") throw changed();
    throw error;
  });
  let lockId: string | null = null;
  let directory: string | undefined,
    directoryId: string | null = null;
  let keeper: { path: string; id: string; reason: string } | null = null;
  let sent = false;
  let outcome: { done: true; value: string } | { done: false; error: unknown };
  try {
    lockId = filesystemIdentity(await lock.stat({ bigint: true }));
    if (!lockId || regularIdentity(lockPath) !== lockId) throw changed();
    const readback = async () => {
      if (
        !sameWorkbenchBaseline(await observeWorkbenchRepository(root, git, signal), expected) ||
        folderIdentity(original) !== objectsId ||
        folderIdentity(packDirectory) !== packDirectoryId ||
        regularIdentity(lockPath) !== lockId
      )
        throw changed();
      const current = await ordinaryConfig(git, layout.gitdirPath, approved, signal);
      if (
        current.configId !== admitted.configId ||
        current.digest !== admitted.digest ||
        (await effectiveCommitSettings(git, commitArgs, signal)) !== settings
      )
        throw changed();
      if (!equalPaths(await verifiedPaths(git, expected.head, signal), approved)) throw changed();
    };
    await readback();
    directory = await mkdtemp(path.join(layout.gitdirPath, "huhu-commit-"));
    directoryId = folderIdentity(directory);
    if (!directoryId) throw changed();
    const privateDir = directory;
    const hooks = path.join(privateDir, "empty-hooks");
    const template = path.join(privateDir, "empty-template");
    await mkdir(hooks, { mode: 0o700 });
    await mkdir(template, { mode: 0o700 });
    const privateGit = new GitRunner({
      workTree: privateDir,
      env: {
        GIT_ALTERNATE_OBJECT_DIRECTORIES: alternate(original),
        GIT_NO_REPLACE_OBJECTS: "1",
      },
    });
    await privateGit.run(
      ["init", "-q", "--template=" + template, "--object-format=" + format, "--initial-branch=" + branch],
      gitSignal(signal),
    );
    const privateMetadata = path.join(privateDir, ".git");
    if (
      path.relative(
        privateMetadata,
        line((await privateGit.run(["rev-parse", "--absolute-git-dir"], gitSignal(signal))).stdout),
      ) !== ""
    )
      throw changed();
    const privateObjects = path.join(privateMetadata, "objects");
    if (!folderIdentity(privateObjects)) throw changed();
    if (expected.head !== null) await privateGit.run(["update-ref", "HEAD", expected.head], gitSignal(signal));
    const candidateIndex = path.join(privateMetadata, "index");
    await copyFile(layout.indexPath, candidateIndex, constants.COPYFILE_EXCL);
    if ((await workbenchIndexDigest(candidateIndex, signal)) !== expected.index) throw changed();
    const args = [
      "-c",
      "include.path=" + admitted.config,
      "-c",
      "core.hooksPath=" + hooks,
      "-c",
      "maintenance.auto=false",
      "-c",
      "gc.auto=0",
      ...commitArgs,
    ];
    if (
      (await effectiveCommitSettings(privateGit, args, signal)) !== settings ||
      !equalPaths(await verifiedPaths(privateGit, expected.head, signal), approved)
    )
      throw changed();
    const privateNames = (
      await privateGit.run([...args, "config", "--includes", "--name-only", "--null", "--list"], gitSignal(signal))
    ).stdout.split("\0");
    await assertNoAppliedFilters(privateGit, approved, args, privateNames, signal);
    const tree = line((await privateGit.run([...args, "write-tree"], gitSignal(signal))).stdout);
    if (!hex.test(tree)) throw changed();
    await privateGit.run([...args, "commit", "--quiet", "-F", "-"], { input: message, ...gitSignal(signal) });
    const id = line((await privateGit.run(["rev-parse", "HEAD"], gitSignal(signal))).stdout);
    if (!hex.test(id) || id.length !== oidLength || id === oldOid) throw changed();
    if (line((await privateGit.run(["rev-parse", "HEAD^{tree}"], gitSignal(signal))).stdout) !== tree) throw changed();
    if (
      line((await privateGit.run(["rev-list", "--parents", "-n", "1", id], gitSignal(signal))).stdout) !==
      (expected.head === null ? id : id + " " + expected.head)
    )
      throw changed();
    const label = line(
      (await privateGit.run(["reflog", "show", "-1", "--format=%gs", "HEAD"], gitSignal(signal))).stdout,
    );
    if (!label) throw changed();
    const owned = candidateObjects(privateObjects, id.length);
    if (!owned.includes(id)) throw changed();
    const pack = await privateGit.runBuffer(["pack-objects", "--stdout", "--no-reuse-delta"], {
      input: owned.join("\n") + "\n",
      ...gitSignal(signal),
    });
    if (!pack.length || pack.length > 64 * 1024 * 1024) throw supported();

    const expectedRef = path.join(layout.commonPath, expected.symbolicRef + ".lock");
    await publishPreparedHead(
      root,
      oldOid,
      id,
      label,
      privateObjects,
      hooks,
      commitArgs,
      signal,
      async (assertHeld) => {
        const refLock = path.join(layout.gitdirPath, "HEAD.lock");
        const headId = regularIdentity(refLock);
        const branchId = regularIdentity(expectedRef);
        if (!headId || !branchId) throw changed();
        const stillHeld = () => {
          assertHeld();
          if (
            regularIdentity(refLock) !== headId ||
            regularIdentity(expectedRef) !== branchId ||
            regularIdentity(lockPath) !== lockId
          )
            throw changed();
        };
        await readback();
        stillHeld();
        // Only now, after original index/HEAD/branch/config and live permission
        // have all been checked under the native locks, import native objects.
        authorize();
        signal?.throwIfAborted();
        const reason = "huhu-approved-" + randomUUID();
        const result = await git.run(["index-pack", "--stdin", "--keep=" + reason], {
          input: pack,
          ...gitSignal(signal),
        });
        const match = /^(keep|pack)\t([a-f0-9]{40}|[a-f0-9]{64})$/u.exec(line(result.stdout));
        if (!match || match[2]!.length !== id.length) throw changed();
        if (match[1] === "keep") {
          const file = path.join(original, "pack", "pack-" + match[2] + ".keep");
          const keepId = regularIdentity(file);
          if (!keepId || lstatSync(file).size > 128 || readFileSync(file, "utf8").trimEnd() !== reason) throw changed();
          keeper = { path: file, id: keepId, reason };
        }
        await git.run(["cat-file", "-e", id + "^{commit}"], gitSignal(signal));
        await readback();
        stillHeld();
      },
      authorize,
      () => {
        sent = true;
      },
    );
    outcome = { done: true, value: id };
  } catch (error) {
    outcome = { done: false, error: sent ? uncertain() : error };
  }
  // Check every owned resource before returning the original commit receipt.
  let cleanupFailed = false;
  try {
    await lock.close();
  } catch {
    cleanupFailed = true;
  }
  try {
    if (lockId && regularIdentity(lockPath) === lockId) unlinkSync(lockPath);
    else if (existsSync(lockPath)) cleanupFailed = true;
  } catch {
    cleanupFailed = true;
  }
  try {
    const ownedKeeper = keeper as { path: string; id: string; reason: string } | null;
    if (ownedKeeper) {
      if (
        regularIdentity(ownedKeeper.path) !== ownedKeeper.id ||
        lstatSync(ownedKeeper.path).size > 128 ||
        readFileSync(ownedKeeper.path, "utf8").trimEnd() !== ownedKeeper.reason
      )
        throw changed();
      unlinkSync(ownedKeeper.path);
    }
  } catch {
    cleanupFailed = true;
  }
  try {
    if (directory) {
      if (!directoryId) throw changed();
      removeCandidate(directory, directoryId, branch, oidLength);
    }
  } catch {
    cleanupFailed = true;
  }
  if (cleanupFailed)
    throw sent
      ? uncertain()
      : new HuhuError("INTERNAL", "提交未发布，但临时 Git 材料未完全清理；请保留提交说明。", {
          retryable: false,
          details: { outcome: "not-accepted" },
        });
  if (!outcome.done) throw outcome.error;
  return outcome.value;
}
