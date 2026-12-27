import path from "node:path";
import { sshCredentialPaths } from "@huhu/kernel";
import { CREATION_STAGE_PREFIX, isNotesDisplayPreferencesPath, isVaultLocalPath } from "@huhu/vault";
import { isSafePath } from "./safe-git.js";

/** `.huhu/` 下默认纳入同步的路径（其余一律跳过：runtime/cache/ui/history/drafts/operations/claims 等）。 */
const HUHU_INCLUDE = [
  "vault.json",
  "settings.json",
  "plugins.json",
  "notes/",
  "home/",
  "homecli/spaces/",
  "tasks/folder-tree.json",
  ...sshCredentialPaths.map((file) => file.slice(".huhu/".length)),
  "tasks/items/",
  "automations/task-runs/",
  "knowledge/wiki/",
  "automations/scripts.json",
]; // sync/config.json 含本机的远端与分支设置，不随同步传播（两台设备各自配置）

function globToRegex(pattern: string): RegExp {
  let p = pattern.trim();
  const anchored = p.startsWith("/");
  if (anchored) p = p.slice(1);
  const dirOnly = p.endsWith("/");
  if (dirOnly) p = p.slice(0, -1);
  const body = p
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "<<DS>>")
    .replace(/\*/g, "[^/]*")
    .replace(/<<DS>>/g, ".*")
    .replace(/\?/g, "[^/]");
  return new RegExp(`${anchored || p.includes("/") ? "^" : "(^|/)"}${body}${dirOnly ? "/" : "(/|$)"}`);
}

export type Verdict = { include: true } | { include: false; reason: string };

export function matchingExclude(rel: string, exclude: readonly string[]): string | undefined {
  return exclude.find((e) => e.trim() && !e.startsWith("#") && globToRegex(e).test(rel));
}

/** 判断一个 Vault 相对路径是否纳入同步。 */
export function classify(rel: string, exclude: readonly string[]): Verdict {
  if (isVaultLocalPath(rel) || isNotesDisplayPreferencesPath(rel)) return { include: false, reason: "资料库本地文件" };
  if (isSafePath(rel)) return { include: false, reason: "仅同步保险箱当前整代资料" };
  if (path.posix.basename(rel).startsWith(CREATION_STAGE_PREFIX))
    return { include: false, reason: "Vault 写入暂存条目" };
  if (rel.toLowerCase() === ".huhu" || rel.toLowerCase().startsWith(".huhu/")) {
    const inner = rel.slice(".huhu/".length);
    if (!HUHU_INCLUDE.some((i) => (i.endsWith("/") ? inner.startsWith(i) : inner === i)))
      return { include: false, reason: `.huhu/${inner.split("/")[0]}/ 不在同步范围` };
  } else if (rel === ".git" || rel.startsWith(".git/")) return { include: false, reason: "Git 内部文件" };
  const rule = matchingExclude(rel, exclude);
  if (rule) return { include: false, reason: `匹配排除规则 ${rule}` };
  return { include: true };
}
