import {
  gitHistoryPath,
  type DocumentCommitsRequest,
  type DocumentCommitsResponse,
  type DocumentCommit,
  type GitHistoryPageOwner,
  type GitHistoryRunner,
} from "@huhu/contracts/git-history";

const invalid = () => new Error("当前文档的提交范围已变化或无法核实，请刷新时间线。");
const OID = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;
function records(stdout: string, current: string, allowed: (path: string) => boolean) {
  const entries: DocumentCommit[] = [];
  const ids = new Set<string>();
  let path = current,
    limited = false;
  if (!stdout) return { entries, limited };
  const a = stdout.split("\0");
  let i = 0;
  while (i < a.length - 1) {
    if (a[i++] !== "") throw invalid();
    const id = a[i++],
      at = a[i++],
      subject = a[i++];
    if (!id || !OID.test(id) || ids.has(id) || !at || !Number.isFinite(Date.parse(at)) || subject === undefined)
      throw invalid();
    ids.add(id);
    const changes: { path: string; oldPath: string | null; copy: boolean }[] = [];
    while (i < a.length - 1 && a[i] !== "") {
      const status = a[i++]?.replace(/^\r?\n/u, "");
      if (!status || !/^(?:[ADMT]|[RC][0-9]{1,3})$/u.test(status)) throw invalid();
      const first = a[i++];
      if (!first || !gitHistoryPath.safeParse(first).success) throw invalid();
      if (status[0] === "R" || status[0] === "C") {
        const next = a[i++];
        if (!next || !gitHistoryPath.safeParse(next).success) throw invalid();
        changes.push({ path: next, oldPath: first, copy: status[0] === "C" });
      } else changes.push({ path: first, oldPath: null, copy: false });
    }
    const matching = changes.filter((x) => x.path === path);
    if (matching.length !== 1 || !allowed(path) || (matching[0]!.oldPath !== null && !allowed(matching[0]!.oldPath!))) {
      limited = true;
      break;
    }
    const change = matching[0]!;
    // A copy creates this note; never follow another document's older history.
    entries.push({ id, at, subject, path, oldPath: change.copy ? null : change.oldPath });
    if (change.copy) break;
    if (change.oldPath) path = change.oldPath;
  }
  return { entries, limited };
}

/** Always replay following from the bound HEAD. Git log --skip combined with --follow also counts unrelated revisions on some Git versions. */
export async function readDocumentCommits(
  git: GitHistoryRunner,
  request: DocumentCommitsRequest,
  canRead: (path: string) => boolean,
  owner: GitHistoryPageOwner,
  issue = true,
): Promise<DocumentCommitsResponse> {
  const run = (args: string[]) => git(["--no-replace-objects", "--no-optional-locks", "--literal-pathspecs", ...args]);
  if (!canRead(request.path)) throw invalid();
  const snapshot = async () => {
    const principal = await owner.current();
    const current = await run(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]);
    const head = current.stdout.trim();
    if (current.code === 0 && OID.test(head)) return { head, principal };
    if (current.code !== 1 || head) throw invalid();
    const branch = await run(["symbolic-ref", "--quiet", "HEAD"]);
    const target = branch.stdout.trim();
    if (
      branch.code !== 0 ||
      !target.startsWith("refs/heads/") ||
      (await run(["show-ref", "--verify", "--quiet", target])).code !== 1
    )
      throw invalid();
    return { head: null, principal };
  };
  const before = await snapshot();
  const identity = JSON.stringify(["document", before.principal.scope, before.head, request.path, request.limit]);
  const prior = request.cursor ? owner.pager.read(request.cursor, identity) : null;
  if (!before.head) {
    if (prior || !canRead(request.path)) throw invalid();
    const after = await snapshot();
    if (after.head !== null || after.principal.scope !== before.principal.scope) throw invalid();
    return { kind: "document-commits", state: "unborn", head: null, entries: [], next: null, boundary: "complete" };
  }
  const offset = prior?.offset ?? 0;
  const count = offset + request.limit + 1;
  if (!Number.isSafeInteger(count)) throw invalid();
  const result = await run([
    "log",
    "--no-show-signature",
    "--follow",
    "--find-renames",
    "--no-ext-diff",
    "--no-textconv",
    "--no-color",
    "--name-status",
    "--max-count=" + count,
    "--format=%x00%H%x00%cI%x00%s",
    "-z",
    before.head,
    "--",
    request.path,
  ]);
  if (result.code !== 0) throw invalid();
  const { entries, limited } = records(result.stdout, request.path, canRead);
  if (entries.length > count || (prior && (entries[offset - 1]?.id !== prior.anchor || !entries[offset])))
    throw invalid();
  const after = await snapshot();
  if (
    after.head !== before.head ||
    after.principal.scope !== before.principal.scope ||
    after.principal.canContinue !== before.principal.canContinue ||
    !canRead(request.path)
  )
    throw invalid();
  if (prior) owner.pager.read(request.cursor!, identity);
  const page = entries.slice(offset, offset + request.limit);
  if (page.some((e) => !canRead(e.path) || (e.oldPath !== null && !canRead(e.oldPath)))) throw invalid();
  const more = entries.length > offset + page.length;
  const next =
    more && issue && after.principal.canContinue
      ? owner.pager.issue(identity, offset + page.length, page[page.length - 1]!.id)
      : null;
  return {
    kind: "document-commits",
    state: "ready",
    head: before.head,
    entries: page,
    next,
    boundary: more && !after.principal.canContinue ? "limited" : more ? "more" : limited ? "limited" : "complete",
  };
}
