import { lstatSync } from "node:fs";
import {
  gitHistoryEnvironment,
  historyCounts,
  readHistoryBlob,
  type HistoryFileContent,
} from "@huhu/contracts/git-history";
import { errors } from "@huhu/contracts";
import { readAsset, resolveInVault } from "@huhu/vault";
import type { GitRunner } from "./git.js";
import { allowToolPath, assertToolPath } from "./repo.js";
import { isSafePath } from "./safe-git.js";
import type { SyncConfig } from "./sync-config-store.js";
import { classify } from "./sync-policy.js";
import type { SyncComparison } from "./sync.js";

/** Read the actual local/remote comparison; the existing outer sync owner
 * retains the exclusive queue, network selection and Safe planning lock. */
export async function readSyncComparison(
  git: GitRunner,
  local: string | null,
  remote: string | null,
  signal: AbortSignal,
) {
  let base: string | null = null;
  let pull: string[] = [];
  let ahead = 0;
  let behind = 0;
  if (local && remote) {
    base = (await git.run(["merge-base", local, remote], { signal, okCodes: [1] })).stdout.trim() || null;
    const result = await git.run(["rev-list", "--left-right", "--count", `${local}...${remote}`], { signal });
    ({ ahead, behind } = historyCounts(result.stdout));
  } else if (remote || local) {
    const count = Number((await git.run(["rev-list", "--count", (remote ?? local)!], { signal })).stdout.trim());
    if (remote) behind = count;
    else ahead = count;
  }
  if (remote) {
    const args = base
      ? ["diff", "--name-only", "-z", base, remote, "--"]
      : ["ls-tree", "-r", "--name-only", "-z", remote];
    pull = (await git.run(args, { signal })).stdout.split("\0").filter(Boolean);
  }
  return { base, pull, ahead, behind };
}

type SyncPreviewFileOwner = {
  root: string;
  git: GitRunner;
  config(): SyncConfig;
  revision(): string;
  head(ref?: string): Promise<string | null>;
};

/** A bounded, read-only view of the exact comparison supplied by its VaultSync.
 * Reuses all existing path checks and both comparison verification points. */
export async function readSyncPreviewFile(
  owner: SyncPreviewFileOwner,
  comparison: SyncComparison,
  direction: "push" | "pull",
  file: string,
  signal: AbortSignal,
) {
  const config = owner.config();
  const verify = async () => {
    if (
      comparison.revision !== owner.revision() ||
      comparison.branch !== config.branch ||
      comparison.local !== (await owner.head()) ||
      comparison.remote !== (await owner.head(`refs/remotes/origin/${config.branch}`))
    ) {
      throw errors.versionConflict("同步来源已变化，请重新获取预览。");
    }
  };
  await verify();
  const canRead = (name: string) => allowToolPath(name) && !isSafePath(name) && classify(name, config.exclude).include;
  if (!canRead(file)) {
    if (!classify(file, config.exclude).include && !isSafePath(file))
      throw errors.permissionDenied("此文件不在可预览的同步范围。");
    // 同步可以包含受保护资源，预览仍只提供状态。
    const restricted = { kind: "restricted" } as const;
    return { kind: "file" as const, before: restricted, after: restricted };
  }
  const git = (args: string[]) =>
    owner.git.run(["--no-replace-objects", ...args], { signal, env: gitHistoryEnvironment, okCodes: [1, 128] });
  let before: HistoryFileContent;
  let after: HistoryFileContent;
  if (direction === "pull") {
    const base =
      comparison.local && comparison.remote
        ? (
            await owner.git.run(["merge-base", comparison.local, comparison.remote], { signal, okCodes: [1] })
          ).stdout.trim() || null
        : null;
    if (base !== comparison.base || !comparison.remote) throw errors.versionConflict("同步基线已变化。");
    before =
      !base && comparison.local
        ? { kind: "unavailable" }
        : await readHistoryBlob(git, base ?? undefined, file, canRead);
    after = await readHistoryBlob(git, comparison.remote, file, canRead);
  } else {
    before = await readHistoryBlob(git, comparison.local ?? undefined, file, canRead);
    const relative = assertToolPath(owner.root, file);
    if (!canRead(relative)) throw errors.permissionDenied("此文件不在可预览的同步范围。");
    if (!lstatSync(resolveInVault(owner.root, relative), { throwIfNoEntry: false })) after = { kind: "absent" };
    else {
      const { bytes, size } = readAsset(owner.root, relative, 0, 96 * 1024);
      const text = bytes.toString("utf8");
      after =
        size > 96 * 1024
          ? { kind: "truncated" }
          : text.includes("\0") || text.includes("\ufffd")
            ? { kind: "binary" }
            : { kind: "text", text };
    }
  }
  await verify();
  return { kind: "file" as const, before, after };
}
