import { existsSync, lstatSync, readdirSync } from "node:fs";
import path from "node:path";
import { errors } from "@huhu/contracts";
import {
  AUTOMATION_DATABASE_FILES,
  CREATION_STAGE_PREFIX,
  directoryInstance,
  LOCAL_VAULT_DIR,
  normalizeRelPath,
  protectedKindOf,
  resolveInVault,
} from "@huhu/vault";
import type { GitRunner } from "./git.js";

export function allowToolPath(rel: string): boolean {
  return !protectedKindOf(rel) && !rel.split("/").some((part) => part.startsWith(CREATION_STAGE_PREFIX));
}

export function assertToolPath(root: string, value: string): string {
  const rel = normalizeRelPath(value);
  if (!allowToolPath(rel)) throw errors.permissionDenied(rel);
  const parts = rel.split("/");
  for (let i = 1; i <= parts.length; i++) {
    const prefix = parts.slice(0, i).join("/");
    const info = lstatSync(resolveInVault(root, prefix), { throwIfNoEntry: false });
    if (info?.isSymbolicLink() || (info && (i === parts.length ? !info.isFile() : !info.isDirectory())))
      throw errors.permissionDenied(rel);
  }
  return rel;
}

export const DEFAULT_GITIGNORE = [
  "/.huhu/local/",
  ".huhu/runtime/",
  ".huhu/cache/",
  ".huhu/ui/",
  ".huhu/history/",
  ".huhu/diagnostics/",
  ...AUTOMATION_DATABASE_FILES.map((file) => `/${file}`),
  "",
].join("\n");
export const localExclusions = [...AUTOMATION_DATABASE_FILES, LOCAL_VAULT_DIR].map(
  (file) => `:(top,literal,icase,exclude)${file}`,
);
// Git for Windows accepts /dev/null but rejects the Windows device path returned by os.devNull.
export const toolReadOptions = {
  env: {
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_COUNT: undefined,
    GIT_CONFIG_PARAMETERS: undefined,
  },
};

export async function toolRepositoryIdentity(root: string, git: GitRunner): Promise<string> {
  const dir = path.join(root, ".git");
  const info = lstatSync(dir, { throwIfNoEntry: false });
  const instance = info?.isDirectory() && directoryInstance(dir);
  if (!instance || existsSync(path.join(dir, "commondir")))
    throw errors.permissionDenied("需要当前 Vault 的独立 Git 仓库");
  for (const entry of ["config", "index", "HEAD", "objects", "refs", "objects/info/alternates", "info/grafts"]) {
    if (lstatSync(path.join(dir, entry), { throwIfNoEntry: false })?.isSymbolicLink())
      throw errors.permissionDenied("Git 元数据指向其他位置");
  }
  // Tool calls may not execute commands supplied by repository-local configuration.
  const config = await git.run(["config", "--local", "--no-includes", "--name-only", "--null", "--list"]);
  if (
    config.stdout
      .split("\0")
      .some((key) =>
        /^(include(?:if)?\.|filter\.|merge\..*\.driver$|core\.(?:worktree|hookspath|sshcommand)$|remote\..*\.(?:uploadpack|receivepack|promisor)$)/i.test(
          key,
        ),
      )
  ) {
    throw errors.permissionDenied("此仓库含仅供工作台使用的 Git 配置");
  }
  if (existsSync(path.join(dir, "objects/info/alternates"))) throw errors.permissionDenied("Git 对象来自其他仓库");
  const hooks = path.join(dir, "hooks");
  if (existsSync(hooks) && readdirSync(hooks).some((name) => !name.endsWith(".sample")))
    throw errors.permissionDenied("此仓库的 Git hooks 仅供工作台使用");
  return JSON.stringify(instance);
}
