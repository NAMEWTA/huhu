import { errors } from "@huhu/contracts";
import { credentialDefinitionFile, credentialSnapshot, isCredentialFile, sshCredentialPaths } from "@huhu/kernel";
import type { GitRunner } from "../git.js";
import { isPrivateGitPath } from "../repository-access.js";
import { gitTree } from "../safe-git.js";
import { credentialOwners, credentialTree } from "../sync-credentials.js";
import type { Resolution } from "./conflicts.js";
import type { ConflictSession, Stage } from "./session.js";

const sshFiles = new Set<string>(sshCredentialPaths);
const labels: Record<string, string> = {
  mail: "邮箱",
  "mail.ai": "邮件 AI",
  "knowledge-model": "知识模型",
  "tools.deepseek": "DeepSeek 工具",
  "ssh.keys": "SSH 密钥库",
  "ssh.proxy": "SSH 代理",
};

export function privateConflictReason(file: string): string {
  if (sshFiles.has(file))
    return "SSH 主机列表、加密密钥与解锁材料必须统一选择本地或远端。选择会替换全部 SSH 主机及其凭据，内容已隐藏。";
  if (!isCredentialFile(file)) return "该文件包含本地私有资料，不显示内容。请核对同步范围后重新同步。";
  const owner = credentialOwners.find((id) => credentialDefinitionFile(id) === file);
  const label = owner ? (labels[owner] ?? owner) : "该模块";
  return label + "的全部配置与关联凭据将一起采用所选版本。同一组冲突须选择同一侧，内容已隐藏。";
}

type Group = { ours: ReadonlySet<string>; theirs: ReadonlySet<string> };
type Tree = ReadonlyMap<string, Stage>;

async function moduleFiles(git: GitRunner, tree: Tree) {
  const data = new Map<string, Buffer>();
  try {
    for (const [file, stage] of tree) {
      if (sshFiles.has(file) || !isCredentialFile(file)) continue;
      if (stage.mode !== "100644" && stage.mode !== "100755") throw errors.invalidInput("凭据必须是普通文件");
      data.set(file, await git.runBuffer(["cat-file", "blob", stage.oid]));
    }
    try {
      return credentialOwners.map((owner) => new Set(credentialSnapshot(data, [owner]).keys()));
    } catch {
      throw errors.invalidInput("提交中的模块凭据不完整，请核对两侧资料后重新同步");
    }
  } finally {
    for (const value of data.values()) value.fill(0);
  }
}

/** Replace only the conflicting owners. Other modules retain the result of Git's three-way merge. */
export async function resolveCredentialGroups(
  git: GitRunner,
  session: ConflictSession,
  choices: ReadonlyMap<string, Resolution>,
): Promise<Map<string, Stage | null>> {
  const privateFiles = session.files.filter((file) => isPrivateGitPath(file.path));
  const changes = new Map<string, Stage | null>();
  if (!privateFiles.length) return changes;

  const ours = credentialTree(await gitTree(git, session.localHead));
  const theirs = credentialTree(await gitTree(git, session.remoteHead));
  const ssh: Group = { ours: sshFiles, theirs: sshFiles };
  const chosen = new Map<Group, Tree>();
  const modules = new Map<string, Tree>();
  function choose(group: Group, side: Tree) {
    if (chosen.has(group) && chosen.get(group) !== side) throw errors.invalidInput("同一组凭据不能混选本地和远端版本");
    chosen.set(group, side);
  }

  for (const { path } of privateFiles) {
    const choice = choices.get(path);
    if (!choice || "blocks" in choice) throw errors.invalidInput("只能选择完整的一侧凭据");
    let side: Tree;
    if (choice.whole === "delete") {
      if (ours.has(path) === theirs.has(path)) throw errors.invalidInput("不能单独删除凭据文件");
      side = ours.has(path) ? theirs : ours;
    } else {
      side = choice.whole === "ours" ? ours : theirs;
      if (!side.has(path)) throw errors.invalidInput("所选版本中没有该凭据文件");
    }
    if (sshFiles.has(path)) choose(ssh, side);
    else if (isCredentialFile(path)) modules.set(path, side);
    else throw errors.invalidInput("请核对私有文件的同步范围后重新同步");
  }

  if (modules.size) {
    const local = await moduleFiles(git, ours);
    const remote = await moduleFiles(git, theirs);
    const groups = local.map((files, index) => ({ ours: files, theirs: remote[index]! }));
    for (const [file, side] of modules) {
      const group = groups.find((item) => item.ours.has(file) || item.theirs.has(file));
      if (!group) throw errors.invalidInput("无法确定冲突文件所属的模块凭据");
      choose(group, side);
    }
  }

  for (const [group, side] of chosen) {
    const selected = side === ours ? group.ours : group.theirs;
    for (const file of new Set([...group.ours, ...group.theirs]))
      changes.set(file, selected.has(file) ? (side.get(file) ?? null) : null);
  }
  return changes;
}
