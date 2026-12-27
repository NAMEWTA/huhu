import { errors } from "@huhu/contracts";
import type { GitRunner } from "./git.js";
import { syncOid } from "./sync-contract.js";

/** Subtract only history reachable at the reviewed destination, including on a fork. */
export async function outgoingCommits(
  git: GitRunner,
  head: string,
  upstream: string | null,
  signal: AbortSignal,
  limit?: number,
) {
  if (head === upstream) return [];
  const { stdout } = await git.run(
    ["rev-list", ...(limit ? ["--max-count=" + (limit + 1)] : []), head, ...(upstream ? ["^" + upstream] : [])],
    { signal },
  );
  const commits = stdout
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((id) => syncOid.unwrap().parse(id));
  if (limit && commits.length > limit) throw errors.invalidInput("待推送历史超过单次完整预览上限");
  return commits;
}

/** Include every parent and intermediate paths no longer present at HEAD. */
export async function outgoingPaths(git: GitRunner, commits: readonly string[], signal: AbortSignal, limit?: number) {
  const paths = new Set<string>();
  for (let i = 0; i < commits.length; i += 64) {
    signal.throwIfAborted();
    const { stdout } = await git.run(
      ["diff-tree", "--root", "-m", "-r", "--no-renames", "--no-commit-id", "--name-only", "-z", "--stdin"],
      { signal, input: commits.slice(i, i + 64).join("\n") + "\n" },
    );
    for (const file of stdout.split("\0")) if (file) paths.add(file);
    if (limit && paths.size > limit) throw errors.invalidInput("待推送路径超过单次完整预览上限");
  }
  return [...paths].sort();
}
