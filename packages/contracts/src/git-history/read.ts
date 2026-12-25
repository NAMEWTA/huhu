import { z } from "zod";

const oid = z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u);
const cursorId = z.uuidv4();
export const gitHistoryPath = z
  .string()
  .min(1)
  .max(4096)
  .refine(
    (value) =>
      !/^[\\/]/u.test(value) &&
      !value.includes("\0") &&
      value.split("/").every((part) => part && part !== "." && part !== ".."),
  );
const ref = z.object({ id: z.string(), name: z.string(), commit: oid, kind: z.enum(["branch", "remote", "tag"]) });
const commit = z.object({ id: oid, parents: z.array(oid), author: z.string(), at: z.string(), subject: z.string() });
const lineCount = z.int().nonnegative().nullable();
const change = z.object({
  path: gitHistoryPath,
  oldPath: gitHistoryPath.nullable(),
  status: z.string(),
  additions: lineCount,
  deletions: lineCount,
});
const content = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), text: z.string() }),
  z.object({ kind: z.enum(["absent", "binary", "truncated", "unavailable", "restricted"]) }),
]);
/** Sync preview also compares two versions, but it has no single selected commit/parent. */
export const gitFileVersionsResponse = z.object({ kind: z.literal("file"), before: content, after: content });
export type GitFileVersionsResponse = z.infer<typeof gitFileVersionsResponse>;

export const gitHistoryRequest = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("history"),
    ref: z.string().max(1024),
    limit: z.int().min(1).max(1000),
    cursor: cursorId.optional(),
  }),
  z.strictObject({ kind: z.literal("commit"), id: oid, parent: oid.optional() }),
  z.strictObject({ kind: z.literal("file"), id: oid, path: gitHistoryPath, parent: oid.optional() }),
]);
export const gitHistoryResponse = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("history"),
    head: oid.nullable(),
    branch: z.string().nullable(),
    refs: z.array(ref),
    commits: z.array(commit),
    next: cursorId.nullable(),
    continuationError: z.string().optional(),
  }),
  z.object({
    kind: z.literal("commit"),
    commit,
    parent: oid.nullable(),
    changes: z.array(change),
    truncated: z.boolean(),
    restricted: z.boolean(),
    comparisonError: z.string().optional(),
  }),
  gitFileVersionsResponse.extend({
    id: oid,
    parent: oid.nullable(),
    path: gitHistoryPath,
    oldPath: gitHistoryPath.nullable(),
    comparisonError: z.string().optional(),
  }),
]);
/** These requests are implemented only by the authenticated workbench Vault; SSH and ordinary graph callers keep their original contract. */
const documentCommit = z.strictObject({
  id: oid,
  at: z.string(),
  subject: z.string(),
  path: gitHistoryPath,
  oldPath: gitHistoryPath.nullable(),
});
export const documentCommitsRequest = z.strictObject({
  kind: z.literal("document-commits"),
  path: gitHistoryPath,
  limit: z.int().min(1).max(50),
  cursor: cursorId.optional(),
});
export const documentFileRequest = z.strictObject({
  kind: z.literal("document-file"),
  path: gitHistoryPath,
  limit: z.int().min(1).max(50),
  cursor: cursorId.optional(),
  head: oid,
  id: oid,
});
export const documentCommitsResponse = z.strictObject({
  kind: z.literal("document-commits"),
  state: z.enum(["not-repository", "git-unavailable", "unborn", "ready"]),
  head: oid.nullable(),
  entries: z.array(documentCommit).max(50),
  next: cursorId.nullable(),
  boundary: z.enum(["more", "complete", "limited"]),
});
export const documentFileResponse = z.strictObject({ kind: z.literal("document-file"), id: oid, content });
export const vaultHistoryRequest = z.union([gitHistoryRequest, documentCommitsRequest, documentFileRequest]);
export const vaultHistoryResponse = z.union([gitHistoryResponse, documentCommitsResponse, documentFileResponse]);
export type DocumentCommit = z.infer<typeof documentCommit>;
export type DocumentCommitsRequest = z.infer<typeof documentCommitsRequest>;
export type DocumentFileRequest = z.infer<typeof documentFileRequest>;
export type DocumentCommitsResponse = z.infer<typeof documentCommitsResponse>;
export type GitHistoryRequest = z.infer<typeof gitHistoryRequest>;
export type GitHistoryResponse = z.infer<typeof gitHistoryResponse>;
export type HistoryCommit = z.infer<typeof commit>;
export type HistoryRef = z.infer<typeof ref>;
export type HistoryFileContent = z.infer<typeof content>;
export type GitHistoryRunner = (
  args: string[],
  input?: string,
) => Promise<{ code: number | null | undefined; stdout: string; stderr?: string }>;

type PageState = Readonly<{ snapshot: string; offset: number; anchor: string; expiresAt: number }>;
const changedHistory = () => new Error("提交图谱已变化或续页过期，请刷新后按原提交定位。");

/** Bounded server-owned cursor registry. No commit bodies, paths or grants are cached. */
export class GitHistoryPager {
  private readonly entries = new Map<string, PageState>();
  private readonly now: () => number;
  private readonly ttl: number;
  private readonly capacity: number;

  constructor(options: { now?: () => number; ttlMs?: number; capacity?: number } = {}) {
    this.now = options.now ?? Date.now;
    this.ttl = options.ttlMs ?? 5 * 60 * 1000;
    this.capacity = options.capacity ?? 256;
    if (
      !Number.isSafeInteger(this.ttl) ||
      this.ttl <= 0 ||
      this.ttl > 5 * 60 * 1000 ||
      !Number.isSafeInteger(this.capacity) ||
      this.capacity < 1 ||
      this.capacity > 256
    )
      throw new Error("提交图谱续页配置无效。");
  }

  read(cursor: string, snapshot: string): PageState {
    const state = this.entries.get(cursor);
    if (!state || state.expiresAt <= this.now() || state.snapshot !== snapshot) throw changedHistory();
    return state;
  }

  issue(snapshot: string, offset: number, anchor: string): string {
    if (!Number.isSafeInteger(offset) || offset < 1) throw changedHistory();
    const now = this.now();
    for (const [key, state] of this.entries) if (state.expiresAt <= now) this.entries.delete(key);
    while (this.entries.size >= this.capacity) this.entries.delete(this.entries.keys().next().value!);
    const id = crypto.randomUUID();
    this.entries.set(id, { snapshot, offset, anchor, expiresAt: now + this.ttl });
    return id;
  }
}

export type GitHistoryPageProof = { scope: string; canContinue: boolean };
export type GitHistoryPageOwner = {
  pager: GitHistoryPager;
  /** Re-check the existing authorization and actual Git project for every sample. */
  current(): Promise<GitHistoryPageProof>;
};

/** Read only Git's existing metadata about the selected project; never open a metadata file. */
export async function gitHistoryProjectScope(git: GitHistoryRunner, owner: readonly unknown[]): Promise<string> {
  const result = await git([
    "--no-replace-objects",
    "--no-optional-locks",
    "--literal-pathspecs",
    "rev-parse",
    "--path-format=absolute",
    "--show-toplevel",
    "--git-dir",
    "--git-common-dir",
  ]);
  const directories = result.stdout.replace(/\r?\n$/u, "").split(/\r?\n/u);
  if (
    result.code !== 0 ||
    directories.length !== 3 ||
    directories.some((directory) => !directory || /[\r\n\0]/u.test(directory))
  )
    throw changedHistory();
  return JSON.stringify([owner, directories]);
}

async function historyFingerprint(value: unknown) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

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
    refs.push(
      ref.parse({
        id,
        name: match[2],
        commit: oid,
        kind: match[1] === "heads" ? "branch" : match[1] === "remotes" ? "remote" : "tag",
      }),
    );
  }
  return refs;
}

export function historyCounts(text: string) {
  const match = /^(\d+)\s+(\d+)$/u.exec(text.trim());
  if (!match) throw new Error("Git 未返回有效的领先提交计数。");
  return { ahead: Number(match[1]), behind: Number(match[2]) };
}

// --raw 和 --numstat 共用一次树比较。按完整路径关联，改名两端都获准才展示或计数。
function historyChanges(output: string, canRead: (path: string) => boolean, selectedPath?: string) {
  const fields = output.split("\0");
  const visible = new Map<string, Pick<z.infer<typeof change>, "path" | "oldPath" | "status">>();
  const changes: z.infer<typeof change>[] = [];
  let restricted = false;
  let truncated = false;
  let index = 0;
  while (fields[index]?.startsWith(":")) {
    const status = fields[index++]!.split(" ").at(-1)!.charAt(0);
    const oldPath = status === "R" || status === "C" ? fields[index++] : null;
    const path = fields[index++];
    if (!path || oldPath === undefined) throw new Error("Git 返回的变更路径不完整。");
    if (selectedPath !== undefined && selectedPath !== path) continue;
    if (
      !gitHistoryPath.safeParse(path).success ||
      !canRead(path) ||
      (oldPath !== null && (!gitHistoryPath.safeParse(oldPath).success || !canRead(oldPath)))
    ) {
      restricted = true;
      continue;
    }
    if (visible.size >= maxPaths) truncated = true;
    else visible.set(path, { path, oldPath, status });
  }
  // 与 HomeCLI reviewDiff 一样，只拆前两个制表符。改名时路径另占两个 NUL 字段。
  while (fields[index]) {
    const stat = /^(\d+|-)\t(\d+|-)\t(.*)$/su.exec(fields[index++]!);
    if (!stat) throw new Error("Git 未返回有效的增删行数。");
    const oldPath = stat[3] ? null : fields[index++];
    const path = stat[3] || fields[index++];
    const entry = path && visible.get(path);
    if (!entry || entry.oldPath !== oldPath) continue;
    changes.push({
      ...entry,
      additions: stat[1] === "-" ? null : Number(stat[1]),
      deletions: stat[2] === "-" ? null : Number(stat[2]),
    });
    visible.delete(entry.path);
  }
  if (visible.size) throw new Error("Git 返回的文件统计不完整。");
  return { changes, truncated, restricted };
}

/** 这里只接受固定读操作。引用选择先匹配 Git 返回的完整 ref，再用对象 ID 调 Git。 */
export async function readGitHistory(
  git: GitHistoryRunner,
  request: GitHistoryRequest,
  canRead: (path: string) => boolean,
  owner?: GitHistoryPageOwner,
): Promise<GitHistoryResponse> {
  const run = (args: string[], input?: string) =>
    git(["--no-replace-objects", "--no-optional-locks", "--literal-pathspecs", ...args], input);
  async function read(args: string[], input?: string) {
    const result = await run(args, input);
    if (result.code !== 0) throw new Error(result.stderr?.trim().slice(0, 400) || "无法读取 Git 历史对象。");
    return result.stdout;
  }

  async function parentsOf(id: string) {
    const header = (await read(["cat-file", "commit", id])).split("\n\n", 1)[0] ?? "";
    return header
      .split("\n")
      .filter((line) => line.startsWith("parent "))
      .map((line) => oid.parse(line.slice(7)));
  }

  if (request.kind === "history") {
    if (!owner) throw new Error("无法核实提交图谱的当前读取范围。");
    const pageOwner = owner;
    const input = gitHistoryRequest.parse(request);
    if (input.kind !== "history") throw new Error("提交图谱读取参数无效。");

    const snapshot = async () => {
      const proof = await pageOwner.current();
      if (!proof.scope) throw changedHistory();
      const shallow = (await read(["rev-parse", "--is-shallow-repository"])).trim();
      if (shallow !== "true" && shallow !== "false") throw changedHistory();
      const headResult = await run(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]);
      if (headResult.code !== 0 && headResult.code !== 1)
        throw new Error("无法读取当前 Git 仓库，确认目录和 Git 是否可用。");
      const head = headResult.code === 0 ? oid.parse(headResult.stdout.trim()) : null;
      const branchResult = await run(["symbolic-ref", "--quiet", "HEAD"]);
      if (branchResult.code !== 0 && branchResult.code !== 1) throw changedHistory();
      const branch = branchResult.code === 0 ? branchResult.stdout.trim() : null;
      const refs = parseHistoryRefs(
        await read([
          "for-each-ref",
          "--sort=refname",
          "--format=%(refname)%00%(objecttype)%00%(objectname)%00%(*objecttype)%00%(*objectname)%00%(symref)",
          "refs/heads",
          "refs/remotes",
          "refs/tags",
        ]),
      );
      const identity = await historyFingerprint([
        proof.scope,
        proof.canContinue,
        shallow,
        input.ref,
        head,
        branch,
        refs,
      ]);
      return { proof, head, branch, refs, shallow: shallow === "true", identity };
    };

    const before = await snapshot();
    if (input.cursor && (before.shallow || !before.proof.canContinue)) throw changedHistory();
    const prior = input.cursor ? pageOwner.pager.read(input.cursor, before.identity) : undefined;
    const offset = prior?.offset ?? 0;
    const tip = input.ref === "@head" ? before.head : before.refs.find(({ id }) => id === input.ref)?.commit;
    const targets =
      input.ref === "*"
        ? [...new Set([...(before.head ? [before.head] : []), ...before.refs.map(({ commit }) => commit)])]
        : tip
          ? [tip]
          : [];
    const readCount = input.limit + (prior ? 2 : 1);
    async function readPage() {
      const commits = targets.length
        ? parseCommits(
            await read(
              [
                "log",
                "--topo-order",
                "--no-show-signature",
                `--skip=${prior ? offset - 1 : 0}`,
                `--max-count=${readCount}`,
                `--format=${format}`,
                "-z",
                "--stdin",
              ],
              targets.join("\n") + "\n",
            ),
          )
        : [];
      if (commits.length > readCount) throw changedHistory();
      if (prior && commits.shift()?.id !== prior.anchor) throw changedHistory();
      if (new Set(commits.map(({ id }) => id)).size !== commits.length || (prior && !commits.length))
        throw changedHistory();
      // Git omits parents at shallow boundaries. Resolve only roots in this
      // bounded returned page; no ref walk or direct metadata-file read.
      if (before.shallow) {
        for (const commit of commits) if (!commit.parents.length) commit.parents = await parentsOf(commit.id);
      }
      return commits;
    }

    const commits = await readPage();
    const after = await snapshot();
    if (after.identity !== before.identity) throw changedHistory();
    if (before.shallow) {
      // The complete shallow boundary set is not available through this
      // reader. Verify the bounded visible page again, not an entire graph,
      // and never issue a continuation that cannot prove its topology.
      const verified = await readPage();
      if (JSON.stringify(verified) !== JSON.stringify(commits)) throw changedHistory();
      if ((await snapshot()).identity !== before.identity) throw changedHistory();
    }
    const finalProof = await pageOwner.current();
    if (finalProof.scope !== after.proof.scope || finalProof.canContinue !== after.proof.canContinue)
      throw changedHistory();
    if (input.cursor) pageOwner.pager.read(input.cursor, before.identity);
    const page = commits.slice(0, input.limit);
    const remaining = commits.length > input.limit;
    const continuationError =
      remaining && (before.shallow || !before.proof.canContinue)
        ? before.shallow
          ? "浅克隆的后续拓扑暂不能稳定核实。请刷新或按引用缩小范围。"
          : "当前连接无法核实连续读取身份。请刷新或按引用缩小范围。"
        : undefined;
    const next =
      remaining && !continuationError
        ? pageOwner.pager.issue(before.identity, offset + page.length, page.at(-1)!.id)
        : null;
    return {
      kind: "history",
      head: before.head,
      branch: before.branch,
      refs: before.refs,
      commits: page,
      next,
      ...(continuationError && { continuationError }),
    };
  }

  const [selected] = parseCommits(
    await read(["log", "-1", "--no-show-signature", `--format=${format}`, "-z", request.id, "--"]),
  );
  if (!selected || selected.id !== request.id) throw new Error("提交对象不可用。");
  // Shallow boundaries can elide parents in git log. The commit header still carries their IDs.
  selected.parents = await parentsOf(selected.id);
  // Use only an actual direct parent. An omitted parent retains the first-parent default;
  // a root has no parent and Git's --root compares it against the actual empty tree.
  if (request.parent !== undefined && !selected.parents.includes(request.parent))
    throw new Error("所选比较基线不是该提交的直接父提交。");
  const parent = request.parent ?? selected.parents[0];
  const comparisonError = "比较所需的父提交或文件对象不可用。";
  const comparison = await run([
    "diff-tree",
    "--no-commit-id",
    "--root",
    "-r",
    "-M",
    "--no-ext-diff",
    "--no-textconv",
    "--no-color",
    "--raw",
    "--numstat",
    "-z",
    ...(parent ? [parent] : []),
    selected.id,
    "--",
  ]);

  if (request.kind === "commit") {
    if (comparison.code !== 0)
      return {
        kind: "commit",
        commit: selected,
        parent: parent ?? null,
        changes: [],
        truncated: false,
        restricted: false,
        comparisonError,
      };
    return { kind: "commit", commit: selected, parent: parent ?? null, ...historyChanges(comparison.stdout, canRead) };
  }

  const file = { kind: "file" as const, id: selected.id, parent: parent ?? null, path: request.path };
  const restricted = { kind: "restricted" as const };
  const unavailable = { kind: "unavailable" as const };
  if (!canRead(request.path)) return { ...file, oldPath: null, before: restricted, after: restricted };
  if (comparison.code !== 0) {
    // Only an actual shallow boundary has the existing current-version viewing
    // affordance. Ordinary comparison I/O failure is not proof of such a boundary.
    let after: HistoryFileContent = unavailable;
    if (parent) {
      const shallow = await run(["rev-parse", "--is-shallow-repository"]);
      if (shallow.code === 0 && shallow.stdout.trim() === "true") {
        const visible = await run(["rev-list", "--parents", "--max-count=1", selected.id]);
        const [id, ...visibleParents] = visible.stdout.trim().split(" ");
        if (visible.code === 0 && id === selected.id && !visibleParents.includes(parent))
          after = await readHistoryBlob(run, selected.id, request.path, canRead);
      }
    }
    if (!canRead(request.path) || after.kind === "restricted")
      return { ...file, oldPath: null, before: restricted, after: restricted };
    return { ...file, oldPath: null, before: unavailable, after, comparisonError };
  }

  // Select from the actual comparison, rather than accepting a client-supplied
  // oldPath. Both ends of a rename must be authorized before either is returned.
  const found = historyChanges(comparison.stdout, canRead, request.path);
  if (found.restricted) return { ...file, oldPath: null, before: restricted, after: restricted };
  const change = found.changes[0];
  if (!change)
    return {
      ...file,
      oldPath: null,
      before: unavailable,
      after: unavailable,
      comparisonError: "当前比较中没有该文件的变更。",
    };
  const permitted = () => canRead(change.path) && (change.oldPath === null || canRead(change.oldPath));
  if (!permitted()) return { ...file, oldPath: null, before: restricted, after: restricted };
  const before = await readHistoryBlob(run, parent, change.oldPath ?? change.path, canRead);
  const after = await readHistoryBlob(run, selected.id, change.path, canRead);
  if (!permitted() || before.kind === "restricted" || after.kind === "restricted")
    return { ...file, oldPath: null, before: restricted, after: restricted };
  return { ...file, oldPath: change.oldPath, before, after };
}

export async function readHistoryBlob(
  run: GitHistoryRunner,
  revision: string | undefined,
  name: string,
  canRead: (path: string) => boolean,
): Promise<HistoryFileContent> {
  if (!canRead(name)) return { kind: "restricted" };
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
