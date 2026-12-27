import { execFileSync } from "node:child_process";

/**
 * The complete index already exceeds Node's default 1 MiB stdout limit.
 * @param {string} root
 */
export function repositoryFiles(root, { includeUntracked = false } = {}) {
  const flags = includeUntracked ? ["-co", "--exclude-standard"] : [];
  return execFileSync("git", ["ls-files", "-z", ...flags], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  })
    .split("\0")
    .filter(Boolean);
}
