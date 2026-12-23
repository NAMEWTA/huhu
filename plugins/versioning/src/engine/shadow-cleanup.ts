import { existsSync, mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import type { GitRunner } from "./git.js";

/** Remove selected entries from the private linear shadow repository. */
export async function purgeShadowHistory(
  git: GitRunner,
  directory: string,
  paths: ReadonlySet<string>,
  sources: ReadonlySet<string>,
  sensitive: (text: string) => boolean,
) {
  if (!existsSync(path.join(directory, "HEAD"))) return 0;
  const head = (await git.run(["rev-parse", "--verify", "--quiet", "HEAD"], { okCodes: [1] })).stdout.trim();
  if (!head) return 0;
  const commits = (await git.run(["rev-list", "--reverse", head])).stdout.trim().split("\n");
  const staging = mkdtempSync(path.join(directory, "purge-"));
  const env = { GIT_INDEX_FILE: path.join(staging, "index") };
  const selected = [...new Set([...paths, ...sources])];
  const forbidden = new Set<string>();
  const content = new Map<string, boolean>();
  let parent: string | undefined;
  let count = 0;
  try {
    for (const commit of commits) {
      const remove: string[] = [];
      const tree = (await git.run(["--literal-pathspecs", "ls-tree", "-rz", commit, "--", ...selected])).stdout;
      for (const line of tree.split("\0").filter(Boolean)) {
        const tab = line.indexOf("\t");
        const relative = line.slice(tab + 1);
        const oid = line.slice(0, tab).split(" ").at(-1)!;
        if (!selected.includes(relative)) continue;
        if (!paths.has(relative)) {
          let matches = content.get(oid);
          if (matches === undefined) {
            matches = sensitive((await git.run(["cat-file", "blob", oid])).stdout);
            content.set(oid, matches);
          }
          if (!matches) continue;
        }
        remove.push(relative);
        forbidden.add(oid);
      }
      if (!count && !remove.length) {
        parent = commit;
        continue;
      }
      count += remove.length;
      await git.run(["read-tree", commit], { env });
      if (remove.length) await git.run(["update-index", "--force-remove", "--", ...remove], { env });
      const clean = (await git.run(["write-tree"], { env })).stdout.trim();
      const raw = (await git.run(["show", "-s", "--format=%an%x00%ae%x00%aI%x00%cn%x00%ce%x00%cI%x00%B", commit]))
        .stdout;
      const [author, email, date, committer, committerEmail, committerDate, message = ""] = raw.split("\0");
      const subject = message.trimEnd().split("\n")[0] ?? "";
      const safe =
        remove.some((relative) => subject.endsWith("|" + relative)) || sensitive(message) ? "edit|" : message.trimEnd();
      parent = (
        await git.run(
          ["-c", "commit.gpgSign=false", "commit-tree", clean, ...(parent ? ["-p", parent] : []), "-F", "-"],
          {
            env: {
              ...env,
              GIT_AUTHOR_NAME: author,
              GIT_AUTHOR_EMAIL: email,
              GIT_AUTHOR_DATE: date,
              GIT_COMMITTER_NAME: committer,
              GIT_COMMITTER_EMAIL: committerEmail,
              GIT_COMMITTER_DATE: committerDate,
            },
            input: safe,
          },
        )
      ).stdout.trim();
    }
    if (parent && head !== parent) await git.run(["update-ref", "HEAD", parent, head]);
    // A prior run may have moved HEAD and stopped before pruning the detached objects.
    await git.run(["read-tree", "HEAD"]);
    await git.run(["reflog", "expire", "--expire=now", "--expire-unreachable=now", "--all"]);
    await git.run(["gc", "--prune=now", "--quiet"]);
    const live = new Set(
      (await git.run(["rev-list", "--objects", "HEAD"])).stdout.split("\n").map((line) => line.split(" ")[0]),
    );
    for (const oid of forbidden) {
      if (live.has(oid)) continue; // Equal bytes may independently belong to another retained entry.
      const exists = await git.run(["cat-file", "-e", oid]).then(
        () => true,
        () => false,
      );
      if (exists) throw new Error("影子仓库仍保留待清理的对象");
    }
    return count;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
