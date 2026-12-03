import { z } from "zod";

const oid = z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u);
export const gitHistoryPath = z
  .string()
  .min(1)
  .max(4096)
  .refine((value) => !/^[\\/]/u.test(value) && !value.includes("\0") && value.split("/").every((part) => part && part !== "." && part !== ".."));
const ref = z.object({ id: z.string(), name: z.string(), commit: oid, kind: z.enum(["branch", "remote", "tag"]) });
const commit = z.object({ id: oid, parents: z.array(oid), author: z.string(), at: z.string(), subject: z.string() });
const change = z.object({ path: gitHistoryPath, oldPath: gitHistoryPath.nullable(), status: z.string() });
const content = z.discriminatedUnion("kind", [z.object({ kind: z.literal("text"), text: z.string() }), z.object({ kind: z.enum(["absent", "binary", "truncated", "unavailable", "restricted"]) })]);
export const gitHistoryRequest = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("history"), ref: z.string().max(1024), limit: z.int().min(1).max(1000) }),
  z.object({ kind: z.literal("commit"), id: oid }),
  z.object({ kind: z.literal("file"), id: oid, path: gitHistoryPath, oldPath: gitHistoryPath.nullable() }),
]);
export const gitHistoryResponse = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("history"), head: oid.nullable(), branch: z.string().nullable(), refs: z.array(ref), commits: z.array(commit), more: z.boolean() }),
  z.object({ kind: z.literal("commit"), commit, changes: z.array(change), truncated: z.boolean(), comparisonError: z.string().optional() }),
  z.object({ kind: z.literal("file"), before: content, after: content }),
]);
export type GitHistoryRequest = z.infer<typeof gitHistoryRequest>;
export type GitHistoryResponse = z.infer<typeof gitHistoryResponse>;
export type HistoryCommit = z.infer<typeof commit>;
export type HistoryRef = z.infer<typeof ref>;
export type HistoryFileContent = z.infer<typeof content>;
export type GitHistoryRunner = (args: string[]) => Promise<{ code: number | null | undefined; stdout: string; stderr?: string }>;

const format = "%H%x00%P%x00%an%x00%aI%x00%s";
/** Graph queries read only objects already present in the repository. */
export const gitHistoryEnvironment = { GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" } as const;
const maxBlobBytes = 96 * 1024;
const maxPaths = 500;

function parseCommits(text: string): HistoryCommit[] {
  if (!text) return [];
  const fields = text.split("\0");
  const items: HistoryCommit[] = [];
  for (let index = 0; index + 4 < fields.length; index += 5) {
    const [id, parents, author, at, subject] = fields.slice(index, index + 5);
    items.push(commit.parse({ id, parents: parents ? parents.split(" ") : [], author, at, subject }));
  }
  return items;
}

export function parseHistoryRefs(text: string): HistoryRef[] {
  const refs: HistoryRef[] = [];
  for (const line of text.split(/\r?\n/u)) {
    const [id = "", type, hash, peeledType, peeledHash, symbolic] = line.split("\0");
    const oid = type === "commit" ? hash : peeledType === "commit" ? peeledHash : undefined;
    if (symbolic || !oid) continue;
    const match = /^refs\/(heads|remotes|tags)\/(.+)$/u.exec(id);
    if (!match) continue;
    refs.push(ref.parse({ id, name: match[2], commit: oid, kind: match[1] === "heads" ? "branch" : match[1] === "remotes" ? "remote" : "tag" }));
  }
  return refs;
}

export function historyCounts(text: string) {
  const match = /^(\d+)\s+(\d+)$/u.exec(text.trim());
  if (!match) throw new Error("Git 未返回有效的领先提交计数。");
  return { ahead: Number(match[1]), behind: Number(match[2]) };
}

/** 这里只接受固定读操作。引用选择先匹配 Git 返回的完整 ref，再用对象 ID 调 Git。 */
export async function readGitHistory(git: GitHistoryRunner, request: GitHistoryRequest, canRead: (path: string) => boolean): Promise<GitHistoryResponse> {
  const run = (args: string[]) => git(["--no-replace-objects", "--no-optional-locks", "--literal-pathspecs", ...args]);
  async function read(args: string[]) {
    const result = await run(args);
    if (result.code !== 0) throw new Error(result.stderr?.trim().slice(0, 400) || "无法读取 Git 历史对象。");
    return result.stdout;
  }

  if (request.kind === "history") {
    const headResult = await run(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]);
    if (headResult.code !== 0 && headResult.code !== 1) throw new Error(headResult.stderr?.trim() || "无法读取当前 Git 仓库，确认目录和 Git 是否可用。");
    const head = headResult.code === 0 ? oid.parse(headResult.stdout.trim()) : null;
    const branchResult = await run(["symbolic-ref", "--quiet", "HEAD"]);
    const branch = branchResult.code === 0 ? branchResult.stdout.trim() : null;
    const refs = parseHistoryRefs(await read(["for-each-ref", "--format=%(refname)%00%(objecttype)%00%(objectname)%00%(*objecttype)%00%(*objectname)%00%(symref)", "refs/heads", "refs/remotes", "refs/tags"]));
    const tip = request.ref === "@head" ? head : refs.find(({ id }) => id === request.ref)?.commit;
    const targets = request.ref === "*" ? [...(head ? [head] : []), "--branches", "--remotes", "--tags"] : tip ? [tip] : [];
    const commits = targets.length ? parseCommits(await read(["log", "--topo-order", "--no-show-signature", `--max-count=${request.limit + 1}`, `--format=${format}`, "-z", ...targets, "--"])) : [];
    return { kind: "history", head, branch, refs, commits: commits.slice(0, request.limit), more: commits.length > request.limit };
  }

  const [selected] = parseCommits(await read(["log", "-1", "--no-show-signature", `--format=${format}`, "-z", request.id, "--"]));
  if (!selected || selected.id !== request.id) throw new Error("提交对象不可用。");
  // Shallow boundaries can elide parents in git log. The commit header still carries their IDs.
  const header = (await read(["cat-file", "commit", selected.id])).split("\n\n", 1)[0] ?? "";
  selected.parents = header
    .split("\n")
    .filter((line) => line.startsWith("parent "))
    .map((line) => oid.parse(line.slice(7)));
  const parent = selected.parents[0];

  if (request.kind === "commit") {
    const comparison = await run(["diff-tree", "--no-commit-id", "--root", "-r", "-M", "--no-ext-diff", "--no-textconv", "--name-status", "-z", ...(parent ? [parent] : []), selected.id, "--"]);
    if (comparison.code !== 0) return { kind: "commit", commit: selected, changes: [], truncated: false, comparisonError: "比较所需的父提交或文件对象不可用。" };
    const fields = comparison.stdout.split("\0");
    const changes: z.infer<typeof change>[] = [];
    for (let index = 0; fields[index];) {
      const status = fields[index++]!.charAt(0);
      const first = fields[index++];
      const oldPath = status === "R" || status === "C" ? (first ?? null) : null;
      const name = oldPath ? fields[index++] : first;
      if (!name || !gitHistoryPath.safeParse(name).success || !canRead(name) || (oldPath && (!gitHistoryPath.safeParse(oldPath).success || !canRead(oldPath)))) continue;
      changes.push({ path: name, oldPath, status });
      if (changes.length > maxPaths) break;
    }
    return { kind: "commit", commit: selected, changes: changes.slice(0, maxPaths), truncated: changes.length > maxPaths };
  }

  const before = await readHistoryBlob(run, parent, request.oldPath ?? request.path, canRead);
  const after = await readHistoryBlob(run, selected.id, request.path, canRead);
  return { kind: "file", before, after };
}

export async function readHistoryBlob(run: GitHistoryRunner, revision: string | undefined, name: string, canRead: (path: string) => boolean): Promise<HistoryFileContent> {
  if (!canRead(name)) return { kind: "unavailable" };
  if (!revision) return { kind: "absent" };
  const entry = await run(["ls-tree", "-z", revision, "--", name]);
  if (entry.code !== 0) return { kind: "unavailable" };
  if (!entry.stdout) return { kind: "absent" };
  const match = /^100(?:644|755) blob ([0-9a-f]+)\t/u.exec(entry.stdout);
  if (!match) return { kind: "unavailable" };
  const object = oid.parse(match[1]);
  const size = await run(["cat-file", "-s", object]);
  if (size.code !== 0) return { kind: "unavailable" };
  if (Number(size.stdout.trim()) > maxBlobBytes) return { kind: "truncated" };
  const data = await run(["cat-file", "blob", object]);
  if (data.code !== 0) return { kind: "unavailable" };
  if (data.stdout.includes("\0") || data.stdout.includes("\ufffd")) return { kind: "binary" };
  return { kind: "text", text: data.stdout };
}
