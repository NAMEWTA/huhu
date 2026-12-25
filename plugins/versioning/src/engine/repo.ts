import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  gitHistoryEnvironment,
  GitHistoryPager,
  gitHistoryProjectScope,
  readGitHistory,
  type GitHistoryRequest,
  type DocumentCommitsRequest,
  type DocumentFileRequest,
  type DocumentCommitsResponse,
  type HistoryFileContent,
} from "@huhu/contracts/git-history";
import type { CapabilityContext } from "@huhu/kernel";
import { errors, HuhuError } from "@huhu/contracts";
import {
  AUTOMATION_DATABASE_FILES,
  CREATION_STAGE_PREFIX,
  directoryInstance,
  isAutomationDatabasePath,
  isVaultLocalPath,
  LOCAL_VAULT_DIR,
  normalizeRelPath,
  protectedKindOf,
  resolveInVault,
} from "@huhu/vault";
import { readDocumentCommits } from "./document-commits.js";
import type { FileHistory } from "./history.js";
import { GitRunner, gitSignal, gitInstalled } from "./git.js";
import {
  captureWorkbenchBaseline,
  readWorkbenchStable,
  workbenchBaselineChanged,
  type WorkbenchRepositoryBaseline,
} from "./workbench-baseline.js";
import { unstageWorkbenchIndex } from "./workbench-index.js";
import { commitWorkbenchIndex } from "./workbench-commit.js";

export interface GitFileStatus {
  path: string;
  /** 暂存区状态 / 工作区状态（git status --porcelain 的 XY）。 */
  index: string;
  worktree: string;
  from?: string;
}

export interface GitCommit {
  id: string;
  short: string;
  author: string;
  at: string;
  subject: string;
}

export interface RepositoryBaseline {
  id: string;
  head: string | null;
  index: string | null;
}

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
const localExclusions = [...AUTOMATION_DATABASE_FILES, LOCAL_VAULT_DIR].map(
  (file) => `:(top,literal,icase,exclude)${file}`,
);
// Git for Windows accepts /dev/null but rejects the Windows device path returned by os.devNull.
const toolReadOptions = {
  env: {
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_COUNT: undefined,
    GIT_CONFIG_PARAMETERS: undefined,
  },
};

/** Vault 根目录下用户自己的 Git 仓库（与文件历史的 shadow 仓库无关）。 */
export class VaultGit {
  private git: GitRunner;
  private readonly historyPager = new GitHistoryPager();

  constructor(
    private readonly root: string,
    private readonly identity: { name: string; email: string } = { name: "HUHU", email: "huhu@localhost" },
  ) {
    this.git = new GitRunner({ workTree: root });
  }

  isRepo(): boolean {
    return existsSync(path.join(this.root, ".git"));
  }

  async toolIdentity(): Promise<string> {
    const dir = path.join(this.root, ".git");
    const info = lstatSync(dir, { throwIfNoEntry: false });
    const instance = info?.isDirectory() && directoryInstance(dir);
    if (!instance || existsSync(path.join(dir, "commondir")))
      throw errors.permissionDenied("需要当前 Vault 的独立 Git 仓库");
    for (const entry of ["config", "index", "HEAD", "objects", "refs", "objects/info/alternates", "info/grafts"]) {
      if (lstatSync(path.join(dir, entry), { throwIfNoEntry: false })?.isSymbolicLink())
        throw errors.permissionDenied("Git 元数据指向其他位置");
    }
    // Tool calls may not execute commands supplied by repository-local configuration.
    const config = await this.git.run(["config", "--local", "--no-includes", "--name-only", "--null", "--list"]);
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

  /** Read-only comparison token. It does not authorize or lock a later write. */
  workbenchBaseline(signal?: AbortSignal): Promise<WorkbenchRepositoryBaseline> {
    return captureWorkbenchBaseline(this.root, this.git, signal);
  }

  async workbenchStatus(signal?: AbortSignal) {
    const { value, workbenchRepository } = await readWorkbenchStable(
      this.root,
      this.git,
      () => this.status(false, signal),
      { ...gitSignal(signal), listOnlyFallback: true },
    );
    return { ...value, workbenchRepository };
  }

  async stagedPreview(path: string, expected: WorkbenchRepositoryBaseline, signal?: AbortSignal) {
    const { value, workbenchRepository } = await readWorkbenchStable(
      this.root,
      this.git,
      () => this.diff({ path, staged: true, stablePreview: true, ...gitSignal(signal) }),
      { ...gitSignal(signal), expected },
    );
    if (!workbenchRepository) throw workbenchBaselineChanged();
    return { diff: value, workbenchRepository };
  }

  async baseline(): Promise<RepositoryBaseline> {
    const id = await this.toolIdentity();
    const head =
      (await this.git.run(["rev-parse", "--verify", "--quiet", "HEAD"], { okCodes: [1] })).stdout.trim() || null;
    const indexFile = path.join(this.root, ".git", "index");
    const index = existsSync(indexFile) ? createHash("sha256").update(readFileSync(indexFile)).digest("hex") : null;
    return { id, head, index };
  }

  async assertBaseline(expected: RepositoryBaseline): Promise<void> {
    const actual = await this.baseline();
    if (actual.id !== expected.id || actual.head !== expected.head || actual.index !== expected.index)
      throw errors.versionConflict(JSON.stringify(actual));
  }

  private assertRepo(): void {
    if (!this.isRepo()) throw errors.invalidInput("此 Vault 不是 Git 仓库");
  }

  /** 初始化仓库；写入默认 .gitignore（已存在则不覆盖）。返回将创建的 .gitignore 内容供界面确认。 */
  async init(tool = false): Promise<{ created: boolean; gitignore: string }> {
    if (tool && lstatSync(path.join(this.root, ".git"), { throwIfNoEntry: false })) await this.toolIdentity();
    if (this.isRepo()) return { created: false, gitignore: "" };
    await this.git.run(["init", "--quiet", ...(tool ? ["--template="] : [])]);
    const ignore = path.join(this.root, ".gitignore");
    if (!lstatSync(ignore, { throwIfNoEntry: false })) writeFileSync(ignore, DEFAULT_GITIGNORE, { flag: "wx" });
    return { created: true, gitignore: DEFAULT_GITIGNORE };
  }

  async status(tool = false, signal?: AbortSignal): Promise<{ branch: string | null; files: GitFileStatus[] }> {
    this.assertRepo();
    const out = (
      await this.git.run(
        [
          "status",
          "--porcelain=v1",
          "-z",
          "--branch",
          "--untracked-files=all",
          ...(tool ? ["--ignore-submodules=all"] : []),
        ],
        { ...(tool ? toolReadOptions : {}), ...gitSignal(signal) },
      )
    ).stdout;
    const parts = out.split("\0").filter(Boolean);
    const head = parts.shift() ?? "";
    const branch = head.startsWith("## ")
      ? (head
          .slice(3)
          .split("...")[0]
          ?.replace(/^No commits yet on /, "") ?? null)
      : null;
    const files: GitFileStatus[] = [];
    for (let i = 0; i < parts.length; i++) {
      const e = parts[i] as string;
      const x = e[0] as string;
      const y = e[1] as string;
      const p = e.slice(3);
      if (x === "R" || x === "C") files.push({ path: p, index: x, worktree: y, from: parts[++i] as string });
      else files.push({ path: p, index: x, worktree: y });
    }
    return {
      branch,
      files: files.filter(({ path, from }) => !isVaultLocalPath(path) && !(from && isVaultLocalPath(from))),
    };
  }

  /** The NoteInspector uses the existing project authority but never enumerates unrelated commits or changed files. */
  async documentVersion(
    request: DocumentCommitsRequest | DocumentFileRequest,
    context: CapabilityContext,
    history: FileHistory,
  ): Promise<DocumentCommitsResponse | { kind: "document-file"; id: string; content: HistoryFileContent }> {
    const { caller, subject, requestId, signal } = context;
    const current = () => {
      signal.throwIfAborted();
      context.assertCapabilityCurrent?.();
    };
    const guard = () => context.currentKnowledge?.() ?? context.knowledge;
    const canRead = (p: string) => {
      current();
      const now = guard();
      return allowToolPath(p) && history.canReference(p) && (now ? now.allowPath(p, "evidence") : caller === "desktop");
    };
    current();
    assertToolPath(this.root, request.path);
    if (!canRead(request.path)) throw errors.notFound("此文档的项目历史不可读");
    const available = await gitInstalled();
    current();
    if (!available || !this.isRepo()) {
      if (request.kind === "document-file") throw errors.notFound("项目仓库不再可用");
      return {
        kind: "document-commits",
        state: available ? "not-repository" : "git-unavailable",
        head: null,
        entries: [],
        next: null,
        boundary: "complete",
      };
    }
    const git = (args: string[], input?: string) =>
      this.git.run(args, {
        signal,
        env: gitHistoryEnvironment,
        okCodes: [1, 128],
        ...(input !== undefined && { input }),
      });
    const owner = {
      pager: this.historyPager,
      current: async () => {
        current();
        this.assertRepo();
        const now = guard();
        const scope = await gitHistoryProjectScope(git, [
          "document",
          caller,
          subject ?? requestId,
          this.root,
          now?.policyStamp ?? null,
          now?.deletionEpoch ?? null,
        ]);
        current();
        return { scope, canContinue: !!subject };
      },
    };
    if (request.kind === "document-commits") return readDocumentCommits(git, request, canRead, owner);
    const listRequest: DocumentCommitsRequest = {
      kind: "document-commits",
      path: request.path,
      limit: request.limit,
      ...(request.cursor ? { cursor: request.cursor } : {}),
    };
    const locate = async () => {
      const page = await readDocumentCommits(git, listRequest, canRead, owner, false);
      const entry = page.entries.find((row) => row.id === request.id);
      if (request.head !== page.head || !entry) throw errors.notFound("此文件的所选项目版本不再可读");
      return entry;
    };
    const entry = await locate();
    const selected = await readGitHistory(git, { kind: "file", id: entry.id, path: entry.path }, canRead, owner);
    if (selected.kind !== "file" || selected.id !== entry.id || selected.path !== entry.path)
      throw errors.notFound("此项目版本不再可读");
    const final = await locate();
    if (entry.path !== final.path || entry.oldPath !== final.oldPath) throw errors.notFound("此项目版本不再可读");
    current();
    if (selected.after.kind === "text" && !history.canRecord(entry.path, Buffer.from(selected.after.text)))
      return { kind: "document-file", id: entry.id, content: { kind: "restricted" } };
    return { kind: "document-file", id: entry.id, content: selected.after };
  }

  async history(request: GitHistoryRequest, context: CapabilityContext) {
    const { signal, caller, subject, requestId } = context;
    this.assertRepo();
    const git = (args: string[], input?: string) =>
      this.git.run(args, {
        signal,
        env: gitHistoryEnvironment,
        okCodes: [1, 128],
        ...(input !== undefined && { input }),
      });
    const current = async () => {
      signal.throwIfAborted();
      context.assertCapabilityCurrent?.();
      this.assertRepo();
      const scope = await gitHistoryProjectScope(git, ["vault", caller, subject ?? requestId, this.root]);
      signal.throwIfAborted();
      context.assertCapabilityCurrent?.();
      return { scope, canContinue: !!subject };
    };
    return readGitHistory(git, request, allowToolPath, { pager: this.historyPager, current });
  }

  async log(limit = 50, ref = "HEAD", tool = false): Promise<GitCommit[]> {
    this.assertRepo();
    const options = tool ? toolReadOptions : {};
    const has = await this.git.run(["rev-parse", "--verify", ref], options).then(
      () => true,
      () => false,
    );
    if (!has) return [];
    const out = (
      await this.git.run(["log", `-n${Math.min(limit, 500)}`, "--format=%H%x1f%an%x1f%cI%x1f%s%x1e", ref], options)
    ).stdout;
    return out
      .split("\u001e")
      .map((r) => r.trim())
      .filter(Boolean)
      .map((r) => {
        const [id = "", author = "", at = "", subject = ""] = r.split("\u001f");
        return { id, short: id.slice(0, 7), author, at, subject };
      });
  }

  /** 差异：`staged` 比较暂存区与 HEAD，否则工作区与暂存区；`commit` 给出某次提交的变更。 */
  async diff(opts: {
    path?: string;
    staged?: boolean;
    commit?: string;
    tool?: boolean;
    stablePreview?: boolean;
    signal?: AbortSignal;
  }): Promise<string> {
    this.assertRepo();
    if (opts.commit !== undefined && !/^[0-9a-f]{40,64}$/.test(opts.commit)) throw errors.invalidInput("提交 id 无效");
    const p = opts.path !== undefined ? normalizeRelPath(opts.path) : undefined;
    if (p && isVaultLocalPath(p)) throw errors.permissionDenied(p);
    const flags = [
      "--no-color",
      ...(opts.tool || opts.stablePreview ? ["--no-ext-diff", "--no-textconv"] : []),
      ...(opts.tool ? ["--ignore-submodules=all", "--no-renames"] : []),
    ];
    const args = opts.commit
      ? ["show", "--format=", ...flags, opts.commit]
      : // Porcelain diff may otherwise write refreshed stat data into the user's
        // index after a confirmed worktree-only restore, even with optional locks off.
        // Scope the setting to this one observer; never change repository config.
        ["-c", "diff.autoRefreshIndex=false", "diff", ...flags, ...(opts.staged ? ["--cached"] : [])];
    return (
      await this.git.run(
        [...args, "--", ...(p ? [":(top,literal)" + p] : []), ":(top,literal,icase,exclude).huhu/local"],
        {
          ...(opts.tool ? toolReadOptions : {}),
          ...gitSignal(opts.signal),
          env: { ...(opts.tool ? toolReadOptions.env : {}), GIT_LITERAL_PATHSPECS: "0" },
        },
      )
    ).stdout;
  }

  async stage(paths: string[]): Promise<void> {
    this.assertRepo();
    const selected = paths
      .map(normalizeRelPath)
      .filter((relative) => !isAutomationDatabasePath(relative) && !isVaultLocalPath(relative));
    // With only exclude pathspecs Git would stage everything else in the repository.
    if (selected.length === 0) return;
    // Git can report an ignored .huhu directory for an unrelated explicit add when an exclusion points inside it.
    const coversLocalDatabase = selected.some((relative) =>
      AUTOMATION_DATABASE_FILES.some((file) => file.startsWith(`${relative.toLowerCase()}/`)),
    );
    await this.git.run(
      [
        "add",
        "-A",
        "--",
        ...selected.map((relative) => `:(top,literal)${relative}`),
        ...(coversLocalDatabase ? localExclusions : []),
      ],
      {
        env: {
          GIT_LITERAL_PATHSPECS: "0",
          GIT_GLOB_PATHSPECS: "0",
          GIT_NOGLOB_PATHSPECS: "0",
          GIT_ICASE_PATHSPECS: "0",
        },
      },
    );
  }

  unstageApproved(paths: string[], expected: WorkbenchRepositoryBaseline, check: () => void, signal?: AbortSignal) {
    return unstageWorkbenchIndex(this.root, this.git, paths, expected, check, signal);
  }

  async unstage(paths: string[]): Promise<void> {
    this.assertRepo();
    if (paths.length === 0) return;
    const hasHead = await this.git.run(["rev-parse", "--verify", "HEAD"]).then(
      () => true,
      () => false,
    );
    const ps = paths.map(normalizeRelPath);
    await this.git.run(
      hasHead ? ["reset", "--quiet", "HEAD", "--", ...ps] : ["rm", "--cached", "--quiet", "-r", "--", ...ps],
    );
  }

  async commitApproved(
    message: string,
    paths: string[],
    expected: WorkbenchRepositoryBaseline,
    check: () => void,
    signal?: AbortSignal,
  ): Promise<GitCommit> {
    this.assertRepo();
    const id = await commitWorkbenchIndex(this.root, this.git, this.identity, message, paths, expected, check, signal);
    try {
      const committed = (await this.log(1, id))[0];
      if (!committed || committed.id !== id) throw workbenchBaselineChanged();
      return committed;
    } catch {
      throw new HuhuError("WRITE_PARTIAL", "提交已发布，但回执未核验，请回查原操作。", {
        retryable: false,
        details: { outcome: "unknown" },
      });
    }
  }

  async commit(message: string): Promise<GitCommit> {
    this.assertRepo();
    if (!message.trim()) throw errors.invalidInput("提交说明不能为空");
    const staged = await this.git.run(["diff", "--cached", "--quiet"]).then(
      () => false,
      () => true,
    );
    if (!staged) throw errors.invalidInput("暂存区没有变更");
    const changes = await this.git.run(["diff", "--cached", "--name-only", "--no-renames", "-z"]);
    if (changes.stdout.split("\0").some(isVaultLocalPath)) throw errors.permissionDenied(LOCAL_VAULT_DIR);
    // 用 -F - 从 stdin 读说明：说明以 - 开头也不会被当成选项
    await this.git.run(
      [
        "-c",
        `user.name=${this.identity.name}`,
        "-c",
        `user.email=${this.identity.email}`,
        "commit",
        "--quiet",
        "-F",
        "-",
      ],
      { input: message },
    );
    return (await this.log(1))[0] as GitCommit;
  }

  async commitExpected(
    message: string,
    expected: RepositoryBaseline,
    check: () => void,
  ): Promise<Omit<GitCommit, "subject">> {
    if (!message.trim()) throw errors.invalidInput("提交说明不能为空");
    await this.assertBaseline(expected);
    if (!expected.index) throw errors.invalidInput("暂存区没有变更");
    if (existsSync(path.join(this.root, ".git", "MERGE_HEAD")))
      throw errors.invalidInput("请在工作台完成当前 Git 合并");

    const index = readFileSync(path.join(this.root, ".git", "index"));
    if (createHash("sha256").update(index).digest("hex") !== expected.index) throw errors.versionConflict("Git index");
    const dir = mkdtempSync(path.join(os.tmpdir(), "huhu-commit-"));
    const env = {
      GIT_INDEX_FILE: path.join(dir, "index"),
      GIT_AUTHOR_NAME: this.identity.name,
      GIT_AUTHOR_EMAIL: this.identity.email,
      GIT_COMMITTER_NAME: this.identity.name,
      GIT_COMMITTER_EMAIL: this.identity.email,
    };
    try {
      writeFileSync(env.GIT_INDEX_FILE, index, { mode: 0o600 });
      const out = (
        await this.git.run(
          ["diff", "--cached", "--no-renames", "--raw", "-z", ...(expected.head ? [expected.head] : [])],
          { env },
        )
      ).stdout;
      if (!out) throw errors.invalidInput("暂存区没有变更");
      const changes = out.split("\0");
      for (let i = 0; i + 1 < changes.length; i += 2) {
        const rel = assertToolPath(this.root, changes[i + 1]!);
        const mode = changes[i]!.split(" ")[1];
        if (mode !== "100644" && mode !== "100755" && mode !== "000000") throw errors.permissionDenied(rel);
      }
      const tree = (await this.git.run(["write-tree"], { env })).stdout.trim();
      const id = (
        await this.git.run(
          [
            "-c",
            "commit.gpgSign=false",
            "commit-tree",
            tree,
            ...(expected.head ? ["-p", expected.head] : []),
            "-F",
            "-",
          ],
          { input: message, env },
        )
      ).stdout.trim();
      await this.assertBaseline(expected);
      check();
      await this.git.run(["update-ref", "-m", "huhu git commit", "HEAD", id, expected.head ?? "0".repeat(id.length)]);
      const { subject: _, ...commit } = (await this.log(1, id))[0]!;
      return commit;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}
