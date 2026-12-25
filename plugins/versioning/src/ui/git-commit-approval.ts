import type { WorkbenchRepositoryBaseline } from "../shared/workbench-baseline.js";
import type { GitStatus } from "./versioning-location.js";

type GitFile = GitStatus["files"][number];
export const isStaged = (file: GitFile) => file.index !== " " && file.index !== "?";
const unmergedStatuses = new Set(["DD", "AU", "UD", "UA", "DU", "AA", "UU"]);
export const isUnmerged = (file: GitFile) => unmergedStatuses.has(file.index + file.worktree);

function stagedIdentity(status: GitStatus) {
  return JSON.stringify([
    status.branch,
    status.workbenchRepository,
    status.files.filter(isStaged).map(({ path, from, index }) => [path, from, index]),
  ]);
}

export type CommitApproval = { expected: WorkbenchRepositoryBaseline; paths: string[]; pin: string };
export type CommitReview = CommitApproval & { message: string; intentKey: string };
export function approvedCommitStatus(status: GitStatus | undefined): CommitApproval | null {
  const expected = status?.workbenchRepository;
  if (
    !status?.isRepo ||
    !expected?.index ||
    !expected.head ||
    !status.branch ||
    expected.symbolicRef !== "refs/heads/" + status.branch ||
    !/^[0-9a-f]{64}$/u.test(expected.id) ||
    !/^[0-9a-f]{64}$/u.test(expected.index) ||
    !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u.test(expected.head) ||
    status.files.some(isUnmerged)
  )
    return null;
  const files = status.files.filter(isStaged).map((file) => ({ ...file }));
  if (files.some((file) => file.index === "R" && !file.from)) return null;
  // Native --no-renames staged names include both sides of a rename.
  // Search/layout never changes this complete approved collection.
  const paths = [
    ...new Set(files.flatMap((file) => (file.index === "R" && file.from ? [file.from, file.path] : [file.path]))),
  ].sort();
  if (!paths.length || paths.length > 10000) return null;
  return { expected: { ...expected }, paths, pin: stagedIdentity(status) };
}
