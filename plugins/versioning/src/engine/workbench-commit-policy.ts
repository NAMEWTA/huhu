import { lstatSync, readdirSync } from "node:fs";
import path from "node:path";
import { HuhuError, errors } from "@huhu/contracts";
import { filesystemIdentity, normalizeRelPath } from "@huhu/vault";
import { isPrivateGitPath } from "./repository-access.js";
import { type GitRunner, gitSignal } from "./git.js";
import { workbenchBaselineChanged as changed, workbenchIndexDigest } from "./workbench-baseline.js";

export const supported = () =>
  errors.invalidInput("当前 Git 配置尚不能安全地核验整组提交；请保留暂存与提交说明，在 Git 中完成此类提交。");
export const uncertain = () =>
  new HuhuError("WRITE_PARTIAL", "原 Git 提交结果尚未核验，请回查原操作。", {
    retryable: false,
    details: { outcome: "unknown" },
  });
export const hex = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
export function regularIdentity(file: string): string | null {
  const info = lstatSync(file, { bigint: true, throwIfNoEntry: false });
  return info?.isFile() && info.nlink === 1n ? filesystemIdentity(info) : null;
}
export function folderIdentity(file: string): string | null {
  const info = lstatSync(file, { bigint: true, throwIfNoEntry: false });
  return info?.isDirectory() ? filesystemIdentity(info) : null;
}
export function line(stdout: string): string {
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
export async function ordinaryConfig(
  git: GitRunner,
  gitDir: string,
  approved: readonly string[],
  signal?: AbortSignal,
) {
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
  // The list includes all sources for this readback. Re-read it on every
  // admission, and let Git resolve overrides and boolean spellings for present keys.
  for (const [key, expected] of [
    ["core.splitIndex", "false"],
    ["core.sparseCheckout", "false"],
    ["index.sparse", "false"],
    ["commit.gpgSign", "false"],
    ["core.logAllRefUpdates", "true"],
  ] as const) {
    if (!names.includes(key.toLowerCase())) continue;
    const value = await git.run(["config", "--bool", "--get", key], { ...gitSignal(signal), okCodes: [1] });
    if (value.code === 0 && line(value.stdout) !== expected) throw supported();
  }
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
export async function assertNoAppliedFilters(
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
export async function effectiveCommitSettings(git: GitRunner, args: string[], signal?: AbortSignal) {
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

export async function verifiedPaths(git: GitRunner, expectedHead: string | null, signal?: AbortSignal) {
  // On an unborn branch Git compares the index to the empty tree when no revision is given.
  const base = expectedHead === null ? [] : [expectedHead];
  const diff = (mode: "--name-only" | "--raw") =>
    git.run(
      ["diff", "--cached", mode, "--no-renames", "--no-ext-diff", "--no-textconv", "-z", ...base, "--"],
      gitSignal(signal),
    );
  const staged = paths((await diff("--name-only")).stdout);
  if (
    !staged.length ||
    staged.length > 10000 ||
    staged.some((name) => isPrivateGitPath(name) || normalizeRelPath(name) !== name)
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
  const raw = (await diff("--raw")).stdout.split("\0").filter(Boolean);
  if (raw.length !== staged.length * 2) throw supported();
  for (let i = 0; i < raw.length; i += 2) {
    const [oldMode, newMode] = raw[i]!.split(" ");
    if (
      !oldMode ||
      !newMode ||
      (expectedHead === null && oldMode !== ":000000") ||
      ![":100644", ":100755", ":000000"].includes(oldMode) ||
      !["100644", "100755", "000000"].includes(newMode) ||
      !staged.includes(raw[i + 1]!)
    )
      throw supported();
  }
  return staged.sort();
}
export function equalPaths(first: readonly string[], second: readonly string[]) {
  return first.length === second.length && first.every((value, index) => value === second[index]);
}

// Git only receives a single absolute alternate directory. Paths with the
// platform path-list separator cannot be represented in this admitted subset.
export function alternate(directory: string): string {
  if (!path.isAbsolute(directory) || directory.includes(path.delimiter) || /[\r\n\0"]/u.test(directory))
    throw supported();
  return directory;
}

export function nativeEnvironment(objects: string): NodeJS.ProcessEnv {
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
