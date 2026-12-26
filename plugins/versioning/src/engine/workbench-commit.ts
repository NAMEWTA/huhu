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
import { filesystemIdentity, isVaultLocalPath, normalizeRelPath } from "@huhu/vault";
import { GitRunner, gitSignal } from "./git.js";
import {
  observeWorkbenchRepository,
  sameWorkbenchBaseline,
  workbenchBaselineChanged as changed,
  workbenchIndexDigest,
  workbenchIndexLayout,
  type WorkbenchRepositoryBaseline,
} from "./workbench-baseline.js";

const supported = () =>
  errors.invalidInput("当前 Git 配置尚不能安全地核验整组提交；请保留暂存与提交说明，在 Git 中完成此类提交。");
const uncertain = () =>
  new HuhuError("WRITE_PARTIAL", "原 Git 提交结果尚未核验，请回查原操作。", {
    retryable: false,
    details: { outcome: "unknown" },
  });
const hex = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
function regularIdentity(file: string): string | null {
  const info = lstatSync(file, { bigint: true, throwIfNoEntry: false });
  return info?.isFile() && info.nlink === 1n ? filesystemIdentity(info) : null;
}
function folderIdentity(file: string): string | null {
  const info = lstatSync(file, { bigint: true, throwIfNoEntry: false });
  return info?.isDirectory() ? filesystemIdentity(info) : null;
}
function line(stdout: string): string {
  const ending = process.platform === "win32" && stdout.endsWith("\r\n") ? "\r\n" : "\n";
  if (!stdout.endsWith(ending)) throw changed();
  const value = stdout.slice(0, -ending.length);
  if (/[\r\n\0]/u.test(value)) throw changed();
  return value;
}
function paths(stdout: string): string[] {
  if (stdout.includes("\ufffd")) throw changed();
  const values = stdout.split("\0").filter(Boolean);
  if (new Set(values).size !== values.length) throw changed();
  return values;
}

/** Narrow first supported native-CAS commit: a conventional files-ref checkout,
 * no active hooks or special commit/index/config contexts. Existing ordinary Git
 * commit is not replaced for those contexts. */
async function ordinaryConfig(git: GitRunner, gitDir: string, approved: readonly string[], signal?: AbortSignal) {
  if (
    process.env.GIT_CONFIG ||
    process.env.GIT_CONFIG_PARAMETERS ||
    (process.env.GIT_CONFIG_COUNT && process.env.GIT_CONFIG_COUNT !== "0")
  )
    throw supported();
  for (const file of [
    "MERGE_HEAD",
    "CHERRY_PICK_HEAD",
    "REVERT_HEAD",
    "rebase-merge",
    "rebase-apply",
    "sequencer",
    "commondir",
    "shallow",
    "info/grafts",
    "objects/info/alternates",
    "objects/info/http-alternates",
  ]) {
    if (lstatSync(path.join(gitDir, file), { throwIfNoEntry: false })) throw supported();
  }
  const config = path.join(gitDir, "config");
  const configId = regularIdentity(config);
  if (!configId) throw supported();
  const names = (await git.run(["config", "--includes", "--name-only", "--null", "--list"], gitSignal(signal))).stdout
    .split("\0")
    .filter(Boolean)
    .map((name) => name.toLowerCase());
  // Only admit the normal configuration whose effective commit settings can be
  // mirrored by Git itself. Reject includes, custom hooks, alternate refs,
  // effective external filters, promisor/submodule configuration and special layouts.
  if (
    names.some((name) =>
      /^(?:include(?:if)?\.|submodule\.|extensions\.(?:worktreeconfig|refstorage|partialclone)|core\.(?:worktree|hookspath|alternaterefscommand)|commit\.template|remote\..*\.promisor$)/u.test(
        name,
      ),
    )
  )
    throw supported();
  for (const key of ["core.splitIndex", "core.sparseCheckout", "index.sparse", "commit.gpgSign"]) {
    const value = await git.run(["config", "--bool", "--get", key], { ...gitSignal(signal), okCodes: [1] });
    if (value.code === 0 && line(value.stdout) !== "false") throw supported();
  }
  const reflog = await git.run(["config", "--bool", "--get", "core.logAllRefUpdates"], {
    ...gitSignal(signal),
    okCodes: [1],
  });
  if (reflog.code === 0 && line(reflog.stdout) !== "true") throw supported();
  const hooks = path.join(gitDir, "hooks");
  const hookInfo = lstatSync(hooks, { throwIfNoEntry: false });
  if (hookInfo && (!hookInfo.isDirectory() || readdirSync(hooks).some((name) => !name.endsWith(".sample"))))
    throw supported();
  if ((await git.run(["for-each-ref", "--format=%(refname)", "refs/replace"], gitSignal(signal))).stdout.trim())
    throw supported();
  await assertNoAppliedFilters(git, approved, [], names, signal);
  const digest = await workbenchIndexDigest(config, signal);
  if (!digest || regularIdentity(config) !== configId) throw supported();
  return { config, configId, digest };
}

/** A host may define drivers that none of the approved paths uses. Ask Git's
 * read-only attribute resolver about the exact paths in both views; never
 * execute a driver. Textual absence markers can also be literal driver names,
 * so a definition under either marker is conservatively unsupported. */
async function assertNoAppliedFilters(
  git: GitRunner,
  approved: readonly string[],
  args: string[],
  names: readonly string[],
  signal?: AbortSignal,
) {
  if (names.some((name) => /^filter\.(?:unspecified|unset)\./iu.test(name))) throw supported();
  const input = Buffer.from(approved.join("\0") + "\0", "utf8");
  for (const cached of [false, true]) {
    const result = await git.run([...args, "check-attr", ...(cached ? ["--cached"] : []), "-z", "--stdin", "filter"], {
      input,
      ...gitSignal(signal),
    });
    const values = result.stdout.split("\0");
    if (
      result.stderr ||
      values.pop() !== "" ||
      values.length !== approved.length * 3 ||
      approved.some(
        (name, i) =>
          values[i * 3] !== name ||
          values[i * 3 + 1] !== "filter" ||
          !["unspecified", "unset"].includes(values[i * 3 + 2]!),
      )
    )
      throw supported();
  }
}

const commitSettings = "^(author\\.|committer\\.|user\\.|commit\\.|i18n\\.|core\\.comment(char|string)$)";
async function effectiveCommitSettings(git: GitRunner, args: string[], signal?: AbortSignal) {
  const result = await git.run([...args, "config", "--null", "--get-regexp", commitSettings], {
    ...gitSignal(signal),
    okCodes: [1],
  });
  // Native -F commit uses the last value for each of these scalar settings.
  // Compare values in memory only; do not expose identities/config in receipts.
  const settings = new Map<string, string>();
  for (const row of result.stdout.split("\0").filter(Boolean)) {
    const split = row.indexOf("\n");
    if (split <= 0) throw supported();
    settings.set(row.slice(0, split), row.slice(split + 1));
  }
  return JSON.stringify([...settings].sort(([a], [b]) => a.localeCompare(b)));
}

async function verifiedPaths(git: GitRunner, expectedHead: string, signal?: AbortSignal) {
  const staged = paths(
    (
      await git.run(
        ["diff", "--cached", "--name-only", "--no-renames", "--no-ext-diff", "--no-textconv", "-z", expectedHead, "--"],
        gitSignal(signal),
      )
    ).stdout,
  );
  if (
    !staged.length ||
    staged.length > 10000 ||
    staged.some((name) => isVaultLocalPath(name) || normalizeRelPath(name) !== name)
  )
    throw supported();
  const entries = paths((await git.run(["ls-files", "-v", "--stage", "-z"], gitSignal(signal))).stdout);
  for (const entry of entries) {
    const tab = entry.indexOf("\t");
    const [tag, mode, oid, stage] = entry.slice(0, tab).split(" ");
    if (
      tag !== "H" ||
      tab < 0 ||
      !mode ||
      !["100644", "100755"].includes(mode) ||
      !oid ||
      !hex.test(oid) ||
      stage !== "0"
    )
      throw supported();
  }
  // Reject even a staged deletion of an unsupported mode such as a gitlink.
  const raw = (
    await git.run(
      ["diff", "--cached", "--raw", "--no-renames", "--no-ext-diff", "--no-textconv", "-z", expectedHead, "--"],
      gitSignal(signal),
    )
  ).stdout
    .split("\0")
    .filter(Boolean);
  if (raw.length !== staged.length * 2) throw supported();
  for (let i = 0; i < raw.length; i += 2) {
    const [oldMode, newMode] = raw[i]!.split(" ");
    if (
      !oldMode ||
      !newMode ||
      ![":100644", ":100755", ":000000"].includes(oldMode) ||
      !["100644", "100755", "000000"].includes(newMode) ||
      !staged.includes(raw[i + 1]!)
    )
      throw supported();
  }
  return staged.sort();
}
function equalPaths(first: readonly string[], second: readonly string[]) {
  return first.length === second.length && first.every((value, index) => value === second[index]);
}

// Git only receives a single absolute alternate directory. Paths with the
// platform path-list separator cannot be represented in this admitted subset.
function alternate(directory: string): string {
  if (!path.isAbsolute(directory) || directory.includes(path.delimiter) || /[\r\n\0"]/u.test(directory))
    throw supported();
  return directory;
}

function nativeEnvironment(objects: string): NodeJS.ProcessEnv {
  const env = { ...process.env };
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
    GIT_ALTERNATE_OBJECT_DIRECTORIES: alternate(objects),
    GIT_TERMINAL_PROMPT: "0",
    GIT_OPTIONAL_LOCKS: "0",
    GIT_NO_LAZY_FETCH: "1",
    GIT_NO_REPLACE_OBJECTS: "1",
    LC_ALL: "C",
  };
}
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
    !expected.head ||
    !expected.symbolicRef?.startsWith("refs/heads/") ||
    !expected.index ||
    !hex.test(expected.head) ||
    !chosen.length ||
    chosen.length > 10000
  )
    throw supported();
  const branch = expected.symbolicRef.slice("refs/heads/".length);
  const approved = [...chosen].sort();
  if (
    new Set(approved).size !== approved.length ||
    approved.some((name) => normalizeRelPath(name) !== name || isVaultLocalPath(name))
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
  if ((format !== "sha1" && format !== "sha256") || expected.head.length !== (format === "sha1" ? 40 : 64))
    throw supported();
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
      if (!equalPaths(await verifiedPaths(git, expected.head!, signal), approved)) throw changed();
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
    await privateGit.run(["update-ref", "HEAD", expected.head], gitSignal(signal));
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
    if (!hex.test(id) || id.length !== expected.head.length || id === expected.head) throw changed();
    if (line((await privateGit.run(["rev-parse", "HEAD^{tree}"], gitSignal(signal))).stdout) !== tree) throw changed();
    if (
      line((await privateGit.run(["rev-list", "--parents", "-n", "1", id], gitSignal(signal))).stdout) !==
      id + " " + expected.head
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
      expected.head,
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
      removeCandidate(directory, directoryId, branch, expected.head.length);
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
