import { errors } from "@huhu/contracts";
import {
  credentialDefinitionFile,
  credentialSnapshot,
  isCredentialFile,
  sshCredentialPaths,
  sshCredentialStorage,
  validateSshCredentialGroup,
} from "@huhu/kernel";
import { VaultFiles } from "@huhu/vault";
import type { GitRunner } from "./git.js";
import type { gitTree, SafeGit } from "./safe-git.js";
import { matchingExclude } from "./sync-policy.js";

type Tree = Awaited<ReturnType<typeof gitTree>>;

// MCP declarations have their own opt-in redaction policy. Git's own login never goes to its remote.
export const credentialOwners = [
  "mail",
  "mail.ai",
  "ssh.keys",
  "ssh.proxy",
  "knowledge-model",
  "tools.deepseek",
] as const;
const sshFiles = new Set<string>(sshCredentialPaths);
export const managedCredential = (file: string) => isCredentialFile(file) || sshFiles.has(file);

function capture(root: string) {
  try {
    const files = new VaultFiles(root, undefined, true);
    const ssh = new Map<string, Buffer>();
    for (const file of sshCredentialPaths) {
      sshCredentialStorage.checkedPath(files, file);
      const body = files.read(file);
      if (body) ssh.set(file, body.bytes);
    }
    validateSshCredentialGroup(ssh);
    return new Map([...credentialSnapshot(files, credentialOwners), ...ssh]);
  } catch {
    throw errors.invalidInput("资料库模块凭据不完整，请恢复资料或重新配置");
  }
}

export function assertCredentialRecords(previous: Tree, next: ReadonlyMap<string, unknown>) {
  const [hosts] = sshCredentialPaths;
  if (previous.has(hosts) && !next.has(hosts)) throw errors.invalidInput("缺少已同步的 SSH 主机配置，请先恢复");
  for (const owner of credentialOwners) {
    const path = credentialDefinitionFile(owner);
    // Intentional removal publishes a new definition, even for the last account.
    if (previous.has(path) && !next.has(path)) throw errors.invalidInput("缺少已同步的模块凭据定义，请先恢复");
  }
}
export const credentialTree = (tree: Tree) => new Map([...tree].filter(([file]) => managedCredential(file)));

export async function planCredentials(root: string, tree: Tree, blobs: SafeGit, exclude: readonly string[]) {
  const previous = credentialTree(tree);
  const captured = capture(root);
  assertCredentialRecords(previous, captured);
  const members = new Set([...previous.keys(), ...captured.keys()]);
  const excludedGroups = new Set(
    [...members].filter((file) => matchingExclude(file, exclude)).map((file) => sshFiles.has(file)),
  );
  const omitted = new Set([...members].filter((file) => excludedGroups.has(sshFiles.has(file))));
  const blocked = [...previous.keys()].some((file) => omitted.has(file))
    ? "排除规则会拆分已同步的凭据，请核对同步范围"
    : undefined;
  const snapshot = new Map([...captured].filter(([file]) => !omitted.has(file)));
  const changed = !blocked && !(await blobs.matches(previous, snapshot));
  const files = new Set([...previous.keys(), ...snapshot.keys()]);
  return { previous, snapshot, captured, files, omitted, changed, blocked };
}

export function assertCredentialSnapshot(root: string, expected: ReadonlyMap<string, Buffer>) {
  const current = capture(root);
  if (current.size !== expected.size || [...expected].some(([file, value]) => !current.get(file)?.equals(value)))
    throw errors.versionConflict("同步期间模块凭据已更改，请重新预览");
}

/** Validate the committed reference set even for a pre-existing HEAD and a merge candidate. */
export async function validateCredentialTree(git: GitRunner, tree: Tree, exclude: readonly string[]) {
  const entries = credentialTree(tree);
  if (!entries.size) return;
  const data = new Map<string, Buffer>();
  const ssh = new Map<string, Buffer>();
  for (const [file, entry] of entries) {
    if (matchingExclude(file, exclude)) throw errors.invalidInput("待同步的提交含已排除的模块凭据");
    if (entry.mode !== "100644" && entry.mode !== "100755") throw errors.invalidInput("模块凭据必须为普通文件");
    (sshFiles.has(file) ? ssh : data).set(file, await git.runBuffer(["cat-file", "blob", entry.oid]));
  }
  try {
    validateSshCredentialGroup(ssh);
    if (credentialSnapshot(data, credentialOwners).size === data.size) return;
  } catch {
    // Both malformed and unreferenced files invalidate the entire credential set.
  }
  throw errors.invalidInput("Git 树中的模块凭据不完整或包含范围外的文件");
}
