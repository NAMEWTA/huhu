import { randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  gitHistoryEnvironment,
  historyCounts,
  readHistoryBlob,
  type HistoryFileContent,
} from "@huhu/contracts/git-history";
import { HuhuError, errors } from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import {
  CREATION_STAGE_PREFIX,
  isVaultLocalPath,
  directoryInstance,
  readAsset,
  resolveInVault,
  versionOf,
} from "@huhu/vault";
import { z } from "zod";
import { canSendAuthentication } from "../shared/git-auth.js";
import { askpassCommand, openAskpass, scrubEnvironment } from "./askpass.js";
import type { AutoSyncConfig } from "./auto-sync.js";
import { buildScopePreview, readScopeDestination, type SyncScopeSources } from "./sync-scope-preview.js";
import type { SyncScopeSelection, SyncScopePreview } from "../shared/sync-scope.js";
import { ScopeSendConfirmation, SCOPE_MANIFEST_PATH } from "../shared/sync-scope-confirmation.js";
import type { ScopeSendJournal } from "./sync-scope-journal.js";
import type { ScopeRestorePointerJournal } from "./sync-scope-restore-journal.js";
import {
  captureScopeMaterial,
  readScopeTip,
  requireScopeDraftReady,
  scopeSnapshotRef,
  sendScopeSnapshot,
  withPrivateScopeRepository,
} from "./sync-scope-snapshot.js";
import { ScopeReceiveSession, type ScopeReceiveContext } from "./sync-scope-receive-session.js";
import type { WorkbenchRepositoryBaseline } from "./workbench-baseline.js";
import { SyncConflicts, type ConflictHooks, type Resolution } from "./conflicts/conflicts.js";
import { loadSession } from "./conflicts/session.js";
import { GitRunner, gitCancelled, type GitResult } from "./git.js";
import { allowToolPath, assertToolPath, VaultGit } from "./repo.js";
import { differentSafePaths, gitTree, isSafePath, SafeGit, safeTree, type SafeGitSnapshots } from "./safe-git.js";
import {
  authenticationFailed,
  hasUrlCredentials,
  httpTarget,
  isPlainSyncRemote,
  isSyncAuthError,
  toolRemote,
  SyncAuthFailure,
  type ConfigureGitAuth,
  type GitAuthSummary,
  type GitLogin,
  type GitRemoteCredentials,
  type VersioningAuth,
} from "./remote-auth.js";

export const SyncConfigSchema = z.object({
  remote: z.string(),
  branch: z.string(),
  mode: z.enum(["off", "follow", "full"]),
  pullIntervalSec: z.number().int(),
  pushIntervalSec: z.number().int(),
  exclude: z.array(z.string()),
});
export const SyncConfigPatch = SyncConfigSchema.extend({
  remote: z.string().refine(isPlainSyncRemote, "远端地址无效或包含认证材料"),
})
  .partial()
  .strict();
export type SyncConfig = z.infer<typeof SyncConfigSchema>;
type StoredSyncConfig = { config: SyncConfig; authReconfigurationRequired: boolean };
type SyncTarget = {
  repositoryId: string;
  head: string | null;
  remote: string;
  branch: string;
  authRevision: string | null;
};
type ConflictTarget = { sessionId: string; localHead: string; remoteHead: string };

/**
 * 只回答针对配置主机（HUHU_GIT_HOST，含端口）的提示：被重定向到别的主机（含名字相似的主机）时不交出令牌。
 * git 的提示形如 `Username for 'https://host:port': ` / `Password for 'https://user@host:port': `。
 */
export const POSIX_ASKPASS = `#!/bin/sh
q="'"
url="\${1#*$q}"
url="\${url%%$q*}"
rest="\${url#*://}"
rest="\${rest%%/*}"
host="\${rest##*@}"
want="$(printf %s "$HUHU_GIT_HOST" | tr 'A-Z' 'a-z')"
got="$(printf %s "$host" | tr 'A-Z' 'a-z')"
[ -n "$got" ] && [ "$got" = "$want" ] || exit 1
case "$1" in
  Username*) printf %s "$HUHU_GIT_USER" ;;
  *) printf %s "$HUHU_GIT_TOKEN" ;;
esac
`;

export const DEFAULT_SYNC: SyncConfig = {
  remote: "",
  branch: "main",
  mode: "off",
  pullIntervalSec: 30,
  pushIntervalSec: 60,
  exclude: [
    "/.huhu/knowledge/wiki/*/memories/",
    "/.huhu/knowledge/evidence/",
    "/.huhu/knowledge/wiki/*/MEMORY.md",
    "/.huhu/knowledge/skill-drafts/",
  ],
};

/** `.huhu/` 下默认纳入同步的路径（其余一律跳过：runtime/cache/ui/history/drafts/operations/claims 等）。 */
const HUHU_INCLUDE = [
  "vault.json",
  "settings.json",
  "plugins.json",
  "notes/",
  "home/",
  "homecli/spaces/",
  "tasks/folder-tree.json",
  "ssh/hosts/index.json",
  "ssh/credentials/key.json",
  "tasks/items/",
  "automations/task-runs/",
  "knowledge/wiki/",
  "ssh/known_hosts",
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

function matchingExclude(rel: string, exclude: readonly string[]): string | undefined {
  return exclude.find((e) => e.trim() && !e.startsWith("#") && globToRegex(e).test(rel));
}

/** 判断一个 Vault 相对路径是否纳入同步。 */
export function classify(rel: string, exclude: readonly string[]): Verdict {
  if (isVaultLocalPath(rel)) return { include: false, reason: "资料库本地文件" };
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

const syncOid = z
  .string()
  .regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u)
  .nullable();
export const SyncComparison = z.object({
  revision: z.string(),
  branch: z.string(),
  local: syncOid,
  remote: syncOid,
  base: syncOid,
});
export type SyncComparison = z.infer<typeof SyncComparison>;
export interface SyncPreview {
  comparison: SyncComparison;
  push: string[];
  skipped: { path: string; reason: string }[];
  pull: string[];
  ahead: number;
  behind: number;
}

// Only the workbench receives these immutable, one-use approval coordinates.
export const PushHeadApproval = z.strictObject({
  id: z.uuidv4(),
  revision: z.string(),
  repositoryId: z.string(),
  remote: z.string(),
  branch: z.string(),
  localBranch: z.string(),
  authRevision: z.string().nullable(),
  head: syncOid.unwrap(),
  upstream: syncOid,
});
export type PushHeadApproval = z.infer<typeof PushHeadApproval>;
export const PushHeadPreview = z.strictObject({
  approval: PushHeadApproval,
  commits: z.array(syncOid.unwrap()),
  paths: z.array(z.string()),
});
export type PushHeadPreview = z.infer<typeof PushHeadPreview>;
export const PushHeadResult = z.strictObject({
  head: syncOid.unwrap(),
  remoteHead: syncOid.unwrap(),
  pushed: z.literal(true),
  pulled: z.literal(false),
  committed: z.literal(false),
});
export type PushHeadResult = z.infer<typeof PushHeadResult>;
type HeadNetwork = { id: string; operation: "read" | "hydrate" | "send" };
type ApprovedScope = {
  owner: string;
  confirmation: ScopeSendConfirmation;
  draft: SyncScopePreview;
  baseline: WorkbenchRepositoryBaseline;
  authRevision: string | null;
};

export type SyncStatusName =
  | "idle"
  | "conflict"
  | "offline"
  | "auth-failed"
  | "not-configured"
  | "read-only"
  | "unknown";
type NetworkAuth = { scope: VersioningAuth; summary: GitAuthSummary };

function withMigrationStatus(summary: GitAuthSummary, needsReplacement: boolean): GitAuthSummary {
  return needsReplacement && (summary.revision === null || summary.state === "unconfigured")
    ? { ...summary, state: "needs-reconfiguration" }
    : summary;
}

export interface KnowledgeSyncPolicy {
  known(path: string): boolean;
  inspect(path: string): boolean;
  check(path: string, bytes: Uint8Array, direction: "outbound" | "inbound"): string | undefined;
  assertCurrent(): void;
}

export interface SyncTreeValidation {
  matches(path: string): boolean;
  withWrite<T>(write: () => Promise<T>): Promise<T>;
  validate(
    files: readonly { path: string; read: () => Promise<Uint8Array> }[],
  ): Promise<{ paths: string[]; reason: string } | undefined>;
}

/** 远端同步：纳入范围只含指定文件；冲突时回退合并并报告，不留下半合并状态。 */
export class VaultSync {
  private git: GitRunner;
  private _status: { name: SyncStatusName; detail: string } = { name: "idle", detail: "" };
  private readonly cf: SyncConflicts;
  private readonly safeGit: SafeGit;
  private tail: Promise<unknown> = Promise.resolve();
  private readonly lifetime = new AbortController();
  private approvedScope: ApprovedScope | undefined;
  private readonly scopeReceiveSession = new ScopeReceiveSession();
  private approvedPushHead: { owner: string; approval: PushHeadApproval } | undefined;

  constructor(
    private readonly root: string,
    private readonly identity = { name: "HUHU", email: "huhu@localhost" },
    hooks: ConflictHooks = {},
    private readonly credentials?: GitRemoteCredentials,
    private readonly readOnly = false,
    snapshots?: SafeGitSnapshots,
    private readonly planConfig?: () => AutoSyncConfig,
    private readonly knowledgeSync?: () => KnowledgeSyncPolicy,
    private readonly candidateValidation?: SyncTreeValidation,
    private readonly scopeSources?: SyncScopeSources,
    private readonly scopeJournal?: ScopeSendJournal,
    private readonly scopeRestoreJournal?: ScopeRestorePointerJournal,
  ) {
    // 文件名里的 * ? [ 不是通配符：否则排除的 xsecret.md 会被纳入文件 `x*` 的 pathspec 一并加入
    this.git = new GitRunner({ workTree: root, env: { GIT_LITERAL_PATHSPECS: "1", GIT_NO_REPLACE_OBJECTS: "1" } });
    this.safeGit = new SafeGit(this.git, snapshots);
    this.cf = new SyncConflicts(root, this.git, identity, {
      ...hooks,
      validateTree: async (tree, localParent, remoteParent) => {
        const ours = safeTree(await gitTree(this.git, localParent));
        const theirs = safeTree(await gitTree(this.git, remoteParent));
        const expected = await this.safeGit.mergeGeneration(localParent, remoteParent, ours, theirs);
        if (!expected) throw errors.invalidInput("保险箱整代发生分歧，已保留本地和远端版本");
        if (differentSafePaths(ours, theirs).length) await this.safeGit.validate(expected);
        await this.verifyMergedSafe(tree, expected, ours);
        await this.verifyIncomingKnowledge(tree, localParent, this.knowledgeSync?.());
        const issue = await this.validateCandidate(await gitTree(this.git, tree));
        if (issue) throw errors.invalidInput(issue.reason, { files: issue.paths });
        await this.assertCandidateWorktree(tree, localParent);
      },
    });
  }

  dispose(): void {
    this.approvedScope = undefined;
    this.scopeReceiveSession.dispose();
    this.lifetime.abort();
  }

  async idle(): Promise<void> {
    await this.tail;
  }

  private signal(signal?: AbortSignal): AbortSignal {
    return signal ? AbortSignal.any([this.lifetime.signal, signal]) : this.lifetime.signal;
  }

  /** 进程内互斥：preview/run/resolve/cancel 不会交错执行（规格：同一时刻只有一个同步类 Git 操作）。 */
  exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const job = this.tail.then(fn);
    this.tail = job.catch(() => undefined);
    return job;
  }

  /** 解析 `status --porcelain=v1 -z`：重命名/复制条目后面紧跟一个"旧路径"条目，需要跳过。 */
  private async changedPaths(): Promise<string[]> {
    const parts = (await this.git.run(["status", "--porcelain=v1", "-z", "--untracked-files=all"])).stdout
      .split("\0")
      .filter(Boolean);
    const out: string[] = [];
    for (let i = 0; i < parts.length; i++) {
      const e = parts[i] as string;
      out.push(e.slice(3));
      if (e[0] === "R" || e[0] === "C") {
        // 重命名的旧路径也要算作"变更"（它的删除要被提交，否则远端留下旧文件）；复制的来源没有改动
        if (e[0] === "R" && parts[i + 1]) out.push(parts[i + 1] as string);
        i++;
      }
    }
    return out;
  }

  private cfgFile(): string {
    return resolveInVault(this.root, ".huhu/sync/config.json");
  }

  private readStoredConfig(): StoredSyncConfig {
    try {
      const raw = JSON.parse(readFileSync(this.cfgFile(), "utf8")) as Partial<SyncConfig> & {
        credential?: unknown;
        authReconfigurationRequired?: unknown;
      };
      const c = { ...DEFAULT_SYNC, ...raw };
      // 手改文件写出的非法间隔回退默认值，避免调度器拿到 NaN
      for (const k of ["pullIntervalSec", "pushIntervalSec"] as const)
        if (!Number.isInteger(c[k]) || c[k] < 30 || c[k] > 3600) c[k] = DEFAULT_SYNC[k];
      const config = SyncConfigSchema.parse(c);
      // 旧字段只用来判断是否需要补配，任何值都不进入能力输出或网络路径。
      const authReconfigurationRequired =
        c.authReconfigurationRequired === true || (typeof c.credential === "string" && c.credential.trim().length > 0);
      return { config, authReconfigurationRequired };
    } catch {
      return { config: { ...DEFAULT_SYNC }, authReconfigurationRequired: false };
    }
  }

  private readConfig(): StoredSyncConfig {
    const stored = this.readStoredConfig();
    return { ...stored, config: { ...stored.config, ...this.planConfig?.() } };
  }

  remote(): string {
    return this.readStoredConfig().config.remote;
  }

  config(): SyncConfig {
    return this.readConfig().config;
  }

  toolConfig() {
    const stored = this.readConfig();
    const config = stored.config;
    let remote = "";
    try {
      remote = toolRemote(config.remote);
    } catch {
      // Legacy settings may contain inline secrets or unsupported transports.
    }
    return { ...config, remote, revision: this.configRevision(stored) };
  }

  private configRevision(stored: StoredSyncConfig): string {
    const vault = directoryInstance(this.root) ?? this.root;
    return versionOf(Buffer.from(JSON.stringify([vault, stored])));
  }

  update(patch: z.input<typeof SyncConfigPatch>): SyncConfig {
    const { config, stored } = this.prepareConfig(patch);
    this.saveConfig(stored);
    return config;
  }

  private prepareConfig(patch: z.input<typeof SyncConfigPatch>) {
    this.requireWritable();
    const { config: previous, authReconfigurationRequired } = this.readConfig();
    const next = { ...previous, ...patch } as SyncConfig;
    if (!["off", "follow", "full"].includes(next.mode)) throw errors.invalidInput("同步模式无效");
    if (next.remote && /^\s|\s$|[\0\n]/.test(next.remote)) throw errors.invalidInput("远端地址无效");
    if (next.remote.startsWith("-")) throw errors.invalidInput("远端地址不能以 - 开头");
    // 凭据不能写进远端地址（配置文件、日志、错误信息都会带出来）：https://user:token@host 之类一律拒绝
    // （http/https 的 userinfo 即便只有一段也多半是令牌，如 https://ghp_xxx@github.com/…；ssh://git@host 这类用户名是正常写法）
    if (hasUrlCredentials(next.remote)) throw errors.invalidInput("远端地址不能包含用户名密码或令牌");
    next.remote = httpTarget(next.remote) ?? next.remote;
    for (const k of ["pullIntervalSec", "pushIntervalSec"] as const) {
      const v = next[k];
      if (!Number.isInteger(v) || v < 30 || v > 3600) throw errors.invalidInput("同步间隔需要在 30–3600 秒之间");
    }
    if (!/^[A-Za-z0-9._/-]+$/.test(next.branch) || next.branch.startsWith("-")) throw errors.invalidInput("分支名无效");
    const config = SyncConfigSchema.parse(next);
    const sameTarget =
      config.remote === previous.remote ||
      (isPlainSyncRemote(previous.remote) && config.remote === httpTarget(previous.remote));
    const domain = this.planConfig ? { remote: config.remote, branch: config.branch, exclude: config.exclude } : config;
    const stored =
      authReconfigurationRequired && sameTarget && httpTarget(config.remote)
        ? { ...domain, authReconfigurationRequired: true }
        : domain;
    return { config, stored };
  }

  private saveConfig(stored: object): void {
    const configFile = this.cfgFile();
    mkdirSync(path.dirname(configFile), { recursive: true });
    const temporary = `${configFile}.${randomUUID()}.tmp`;
    try {
      writeFileSync(temporary, JSON.stringify(stored, null, 2), { flag: "wx" });
      renameSync(temporary, configFile);
    } finally {
      rmSync(temporary, { force: true });
    }
  }

  updateConfig(
    patch: z.input<typeof SyncConfigPatch>,
    signal?: AbortSignal,
    expectedRevision?: string,
    check?: () => void,
    updatePlans?: (next: SyncConfig) => Promise<void>,
    restricted = expectedRevision !== undefined,
  ): Promise<SyncConfig & { revision?: string }> {
    return this.exclusive(async () => {
      if (this.signal(signal).aborted) throw gitCancelled();
      if (expectedRevision !== undefined) {
        const { revision } = this.toolConfig();
        if (revision !== expectedRevision) throw errors.versionConflict(revision);
        if (restricted) {
          const previous = this.config();
          const remote = toolRemote(patch.remote ?? previous.remote);
          if ((patch.mode ?? previous.mode) !== "off") {
            if (!remote) throw errors.invalidInput("自动同步需要已配置的 Git 远端");
            await new VaultGit(this.root).toolIdentity();
            if (this.toolConfig().revision !== expectedRevision)
              throw errors.versionConflict(this.toolConfig().revision);
          }
        }
      }
      check?.();
      const { config, stored } = this.prepareConfig(patch);
      await updatePlans?.(config);
      this.saveConfig(stored);
      return restricted ? this.toolConfig() : this.config();
    });
  }

  private async authSummary(target: string | null, authReconfigurationRequired: boolean): Promise<GitAuthSummary> {
    const summary = (await this.credentials?.status(target)) ?? { revision: null, state: "temporarily-unavailable" };
    return withMigrationStatus(summary, target !== null && authReconfigurationRequired);
  }

  authStatus(expectedRemote?: string) {
    const { config, authReconfigurationRequired } = this.readConfig();
    const target = isPlainSyncRemote(config.remote) ? httpTarget(config.remote) : null;
    if (expectedRemote !== undefined && (!target || httpTarget(expectedRemote) !== target))
      throw errors.invalidInput("认证状态属于当前同步目标");
    return this.authSummary(target, authReconfigurationRequired);
  }

  configureAuth(
    input: ConfigureGitAuth,
    signal?: AbortSignal,
    onSaved?: (target: string, summary: GitAuthSummary) => void,
    check?: () => void,
  ) {
    return this.exclusive(async () => {
      const operation = this.signal(signal);
      if (operation.aborted) throw gitCancelled();
      this.requireWritable();
      const { config, authReconfigurationRequired } = this.readConfig();
      const target = httpTarget(input.remote);
      if (!target || target !== httpTarget(config.remote) || !canSendAuthentication(target))
        throw errors.invalidInput("请先保存要配置的 HTTPS 远端");
      if (!this.credentials) throw authenticationFailed("local-protection-unavailable");
      check?.();
      const summary = withMigrationStatus(
        await this.credentials.configure(target, input, operation, check),
        authReconfigurationRequired,
      );
      onSaved?.(target, summary);
      return summary;
    });
  }

  status(): { name: SyncStatusName; detail: string } {
    if (this.readOnly) return { name: "read-only", detail: errors.readOnlyVault().message };
    // 冲突状态以会话文件为准：重启后仍在
    const sess = loadSession(this.root);
    if (sess) return { name: "conflict", detail: sess.files.map((f) => f.path).join("、") };
    return this._status.name === "conflict" ? { name: "idle", detail: "" } : this._status;
  }

  /** Legacy references need an actionable status before the first network operation. */
  async visibleStatus(): Promise<ReturnType<VaultSync["status"]>> {
    const status = this.status();
    if (status.name === "conflict" || status.name === "read-only" || status.name === "auth-failed") return status;
    const { config, authReconfigurationRequired } = this.readConfig();
    if (!authReconfigurationRequired) return status;
    const target = httpTarget(config.remote);
    if (!target) return status;
    const { state } = await this.authSummary(target, authReconfigurationRequired);
    return state === "configured" ? status : { name: "auth-failed", detail: authenticationFailed(state).message };
  }

  private requireWritable(): void {
    if (this.readOnly) throw errors.readOnlyVault();
  }

  private async assertToolTarget(stored: StoredSyncConfig, expected: SyncTarget, signal: AbortSignal) {
    const { config } = stored;
    const remote = toolRemote(config.remote);
    if (!remote || toolRemote(expected.remote) !== remote || expected.branch !== config.branch)
      throw errors.versionConflict(this.toolConfig().revision);
    if (
      (await new VaultGit(this.root).toolIdentity()) !== expected.repositoryId ||
      (await this.head()) !== expected.head
    )
      throw errors.versionConflict("Git HEAD");
    const auth = await this.networkAuth(stored);
    if ((auth?.scope.revision ?? null) !== expected.authRevision)
      throw errors.versionConflict(auth?.scope.revision ?? "");
    signal.throwIfAborted();
    return auth;
  }

  private async assertEffectiveRemote(config: SyncConfig, signal: AbortSignal, push = false): Promise<void> {
    const expected = toolRemote(config.remote);
    const urls = await this.git.run(["remote", "get-url", "--all", ...(push ? ["--push"] : []), "origin"], {
      signal,
      privateNetwork: true,
    });
    const targets = urls.stdout.trim().split(/\r?\n/);
    if (targets.length !== 1 || toolRemote(targets[0]!) !== expected)
      throw errors.invalidInput("Git origin 的实际地址与同步配置不符");
  }

  private async assertConflict(expected: ConflictTarget): Promise<void> {
    const session = this.cf.session();
    if (
      !session ||
      session.id !== expected.sessionId ||
      session.localHead !== expected.localHead ||
      session.remoteHead !== expected.remoteHead
    )
      throw errors.versionConflict(session?.id ?? "");
    if (!/^refs\/remotes\/origin\/[\w./-]+$/.test(session.remoteRef)) throw errors.versionConflict(session.id);
    await new VaultGit(this.root).toolIdentity();
    if ((await this.head()) !== expected.localHead || (await this.head(session.remoteRef)) !== expected.remoteHead)
      throw errors.versionConflict(session.id);
  }

  private async ready(c: SyncConfig): Promise<void> {
    this.requireWritable();
    if (!existsSync(path.join(this.root, ".git")))
      throw errors.invalidInput("此 Vault 不是 Git 仓库，请先在 Git 页初始化");
    if (!c.remote) {
      this._status = { name: "not-configured", detail: "尚未配置远端" };
      throw errors.invalidInput("尚未配置远端");
    }
    const has = await this.git.run(["remote", "get-url", "origin"]).then(
      (r) => r.stdout.trim(),
      () => null,
    );
    if (has === null) await this.git.run(["remote", "add", "origin", "--", c.remote]);
    else if (has !== c.remote) await this.git.run(["remote", "set-url", "origin", "--", c.remote]);
  }

  /**
   * 需要联网的 Git 命令（fetch/push）的环境：使用当前远端的本机认证，通过一次性 GIT_ASKPASS 交给系统 Git，
   * Windows 通过命名管道取值，POSIX 通过该次 Git 子进程的环境取值，结束后删除启动器目录。
   */
  private async authenticatedGit(
    target: string,
    args: string[],
    login: GitLogin,
    signal: AbortSignal,
    runner = this.git,
    finalAuthorize?: () => void,
  ) {
    if (process.platform === "win32") {
      const askpass = await openAskpass(target, login);
      try {
        finalAuthorize?.();
        return await runner.run([...askpass.args, ...args], { env: askpass.env, signal, privateNetwork: true });
      } finally {
        askpass.close();
      }
    }
    const dir = mkdtempSync(path.join(os.tmpdir(), "huhu-askpass-")); // 0700
    try {
      const script = path.join(dir, "askpass.sh");
      writeFileSync(script, POSIX_ASKPASS, { mode: 0o700 });
      const command = askpassCommand(target, script);
      finalAuthorize?.();
      return await runner.run([...command.args, ...args], {
        env: {
          ...command.env,
          HUHU_GIT_USER: login.username,
          HUHU_GIT_TOKEN: login.token,
          HUHU_GIT_HOST: new URL(target).host,
        },
        signal,
        privateNetwork: true,
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  authTarget(): string | null {
    return httpTarget(this.remote());
  }

  private async networkAuth({ config, authReconfigurationRequired }: StoredSyncConfig): Promise<NetworkAuth | null> {
    const target = httpTarget(config.remote);
    if (!target) return null;
    const summary = await this.authSummary(target, authReconfigurationRequired);
    const scope: VersioningAuth = { source: "versioning", target, revision: summary.revision };
    if (authReconfigurationRequired && summary.state !== "configured")
      throw new SyncAuthFailure(authenticationFailed(summary.state), scope);
    return { scope, summary };
  }

  private async network(
    config: SyncConfig,
    auth: NetworkAuth | null,
    signal: AbortSignal,
    source?: string,
    tool = false,
    headNetwork?: HeadNetwork,
    beforeSend?: () => void | Promise<void>,
    runner = this.git,
    invocation?: (remote: string) => string[],
    finalAuthorize?: () => void,
  ): Promise<GitResult> {
    if (!this.knowledgeSync && existsSync(path.join(this.root, ".huhu", "knowledge")))
      throw errors.permissionDenied("知识授权已启用，当前 Git 同步需要受控导出");
    const headRemote = headNetwork ? "huhu-head-" + headNetwork.id : undefined;
    // Explicit pushurl keeps Git's pushInsteadOf from selecting a different target.
    const headConfig = headRemote
      ? [
          "-c",
          "remote." + headRemote + ".url=" + config.remote,
          "-c",
          "remote." + headRemote + ".pushurl=" + config.remote,
        ]
      : [];
    const args = (remote: string) => {
      if (invocation) return [...headConfig, ...invocation(remote)];
      if (headNetwork?.operation === "read")
        return [...headConfig, "ls-remote", "--refs", remote, "refs/heads/" + config.branch];
      if (headNetwork?.operation === "hydrate")
        return [
          ...headConfig,
          "fetch",
          "--quiet",
          "--no-tags",
          "--no-recurse-submodules",
          "--no-write-fetch-head",
          remote,
          "refs/heads/" + config.branch,
        ];
      return source
        ? [
            ...headConfig,
            "push",
            "--quiet",
            "--no-follow-tags",
            "--recurse-submodules=no",
            remote,
            source + ":refs/heads/" + config.branch,
          ]
        : ["fetch", "--quiet", "--prune", remote, "+refs/heads/*:refs/remotes/origin/*"];
    };
    if (headRemote) {
      // Both directions must resolve to the configured target; do not rewrite origin/pushurl.
      const normalize = (value: string) => httpTarget(value) ?? value;
      // Git remote get-url does not recognize a command-only remote on all supported Git versions.
      // Validate its exact configured values and let ls-remote resolve the command-only fetch URL.
      for (const setting of ["url", "pushurl"]) {
        const urls = (
          await runner.run([...headConfig, "config", "--get-all", "remote." + headRemote + "." + setting], {
            signal,
            privateNetwork: true,
          })
        ).stdout
          .trim()
          .split(/\r?\n/);
        if (urls.length !== 1 || normalize(urls[0]!) !== normalize(config.remote))
          throw errors.invalidInput("Git 实际远端地址与纯推送目标不符");
      }
      const resolved = (
        await runner.run([...headConfig, "ls-remote", "--get-url", headRemote], { signal, privateNetwork: true })
      ).stdout.trim();
      if (normalize(resolved) !== normalize(config.remote))
        throw errors.invalidInput("Git 实际远端地址与纯推送目标不符");
      const named = (await runner.run(["remote"], { signal, privateNetwork: true })).stdout.trim().split(/\r?\n/);
      if (named.includes("origin")) {
        for (const push of [false, true]) {
          const urls = (
            await runner.run(["remote", "get-url", "--all", ...(push ? ["--push"] : []), "origin"], {
              signal,
              privateNetwork: true,
            })
          ).stdout
            .trim()
            .split(/\r?\n/);
          if (urls.length !== 1 || normalize(urls[0]!) !== normalize(config.remote))
            throw errors.invalidInput("Git origin 的实际地址与同步配置不符");
        }
      }
    }
    if (!auth) {
      if (headRemote) {
        await beforeSend?.();
        finalAuthorize?.();
        return runner.run(args(headRemote), {
          signal,
          privateNetwork: true,
          ...(invocation
            ? { env: { ...scrubEnvironment(), GIT_ALLOW_PROTOCOL: path.isAbsolute(config.remote) ? "file" : "ssh" } }
            : {}),
        });
      }
      if (tool) {
        return runner.run(args(toolRemote(config.remote)), {
          env: { ...scrubEnvironment(), GIT_ALLOW_PROTOCOL: "ssh" },
          signal,
          privateNetwork: true,
        });
      }
      return runner.run(args("origin"), { signal });
    }
    const { scope, summary } = auth;
    const target = scope.target;
    const settings = (key: string, value: string) => ["-c", `${key}=${value}`];
    const networkArgs = [
      ...settings("credential.helper", ""),
      ...settings("core.askPass", ""),
      ...settings("credential.useHttpPath", "true"),
      ...settings(`credential.${target}.useHttpPath`, "true"),
      ...settings(`http.${target}.followRedirects`, "false"),
      ...settings("http.followRedirects", "false"),
      ...settings(`http.${target}.sslVerify`, "true"),
      ...settings("http.extraHeader", ""),
      ...settings(`http.${target}.extraHeader`, ""),
      ...settings(`http.${target}.proxy`, ""),
      ...settings(`http.${target}.cookieFile`, ""),
      ...settings(`http.${target}.saveCookies`, "false"),
      ...args(headRemote ?? target),
    ];
    try {
      if (!headRemote) {
        const urls = await runner.run(["remote", "get-url", "--all", ...(source ? ["--push"] : []), "origin"], {
          signal,
          privateNetwork: true,
        });
        const effective = urls.stdout.trim().split(/\r?\n/);
        if (effective.length !== 1 || httpTarget(effective[0]!) !== target)
          throw authenticationFailed("target-mismatch");
      }
      if (summary.revision && summary.state !== "unconfigured") {
        if (!canSendAuthentication(target)) throw authenticationFailed("insecure-target");
        if (summary.state !== "configured") throw authenticationFailed(summary.state);
        await beforeSend?.();
        return await this.credentials!.use(target, (login) =>
          this.authenticatedGit(target, networkArgs, login, signal, runner, finalAuthorize),
        );
      } else {
        await beforeSend?.();
        finalAuthorize?.();
        return await runner.run(networkArgs, {
          env: { ...scrubEnvironment(), GIT_ASKPASS: "", GIT_ALLOW_PROTOCOL: new URL(target).protocol.slice(0, -1) },
          signal,
          privateNetwork: true,
        });
      }
    } catch (e) {
      if (e instanceof HuhuError && isSyncAuthError(e.code)) throw new SyncAuthFailure(e, scope);
      throw e;
    }
  }

  private track(e: unknown): never {
    if (e instanceof HuhuError) {
      const map: Record<string, SyncStatusName> = {
        GIT_OFFLINE: "offline",
        GIT_AUTH_FAILED: "auth-failed",
        GIT_CONFLICT: "conflict",
      };
      this._status = { name: map[e.code] ?? "unknown", detail: e.message };
    }
    throw e;
  }

  private pushHeadChanged(): HuhuError {
    return new HuhuError("VERSION_CONFLICT", "推送来源或远端目标已变化，请重新预览", { retryable: false });
  }

  private async pushHeadSource(signal: AbortSignal) {
    this.requireWritable();
    signal.throwIfAborted();
    const stored = this.readConfig();
    const { config } = stored;
    const revision = this.configRevision(stored);
    if (!config.remote) throw errors.invalidInput("尚未配置推送远端");
    if (!isPlainSyncRemote(config.remote) || config.remote.startsWith("-") || /[\0\r\n]/.test(config.remote))
      throw errors.invalidInput("推送远端无效");
    // Workbench supports a local bare repository as well as the established HTTPS/SSH transports.
    if (!path.isAbsolute(config.remote) && !httpTarget(config.remote)) toolRemote(config.remote);
    await this.git.run(["check-ref-format", "refs/heads/" + config.branch], { signal });
    if (loadSession(this.root)) throw errors.invalidInput("请先处理当前同步冲突");
    const repositoryId = await new VaultGit(this.root).toolIdentity();
    if ((await this.git.run(["rev-parse", "--is-shallow-repository"], { signal })).stdout.trim() !== "false")
      throw errors.invalidInput("浅克隆无法核对全部待发送的历史，请先补全历史");
    const localBranch = (
      await this.git.run(["symbolic-ref", "--short", "--quiet", "HEAD"], { signal, okCodes: [1] })
    ).stdout.trim();
    const head = await this.head();
    if (!head || !localBranch) throw errors.invalidInput("当前分支没有可确认的 Git 提交");
    const auth = await this.networkAuth(stored);
    if (revision !== this.toolConfig().revision) throw this.pushHeadChanged();
    return { config, auth, revision, repositoryId, localBranch, head };
  }

  private matchesPushHead(
    expected: PushHeadApproval,
    source: Awaited<ReturnType<VaultSync["pushHeadSource"]>>,
    local: boolean,
  ) {
    return (
      expected.revision === source.revision &&
      expected.repositoryId === source.repositoryId &&
      expected.remote === source.config.remote &&
      expected.branch === source.config.branch &&
      expected.authRevision === (source.auth?.scope.revision ?? null) &&
      (!local || (expected.head === source.head && expected.localBranch === source.localBranch))
    );
  }

  private async readPushHeadRemote(
    source: Awaited<ReturnType<VaultSync["pushHeadSource"]>>,
    id: string,
    signal: AbortSignal,
  ): Promise<string | null> {
    const { stdout } = await this.network(source.config, source.auth, signal, undefined, false, {
      id,
      operation: "read",
    });
    if (!stdout.trim()) return null;
    const rows = stdout.trim().split(/\r?\n/);
    const fields = rows[0]?.split("\t") ?? [];
    if (rows.length !== 1 || fields.length !== 2 || fields[1] !== "refs/heads/" + source.config.branch)
      throw errors.invalidInput("无法确认远端分支");
    return syncOid.unwrap().parse(fields[0]);
  }

  private async pushHeadCommits(head: string, upstream: string | null, signal: AbortSignal): Promise<string[]> {
    if (upstream === head) return [];
    if (
      upstream &&
      (await this.git.run(["merge-base", "--is-ancestor", upstream, head], { signal, okCodes: [1] })).code !== 0
    )
      throw this.pushHeadChanged();
    const { stdout } = await this.git.run(
      ["rev-list", "--max-count=1001", head, ...(upstream ? ["^" + upstream] : [])],
      { signal },
    );
    const commits = stdout
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((id) => syncOid.unwrap().parse(id));
    if (commits.length > 1000) throw errors.invalidInput("待推送历史超过单次完整预览上限");
    return commits;
  }

  private async verifyPushHead(
    source: Awaited<ReturnType<VaultSync["pushHeadSource"]>>,
    upstream: string | null,
    signal: AbortSignal,
  ) {
    const policy = this.knowledgeSync?.();
    const issue = await this.validateCandidate(await gitTree(this.git, source.head));
    if (issue) throw errors.invalidInput(issue.reason, { files: issue.paths });
    await this.verifyOutbound(source.head, upstream, source.config.exclude, signal, policy, true);
    return policy;
  }

  previewPushHead(signal?: AbortSignal, check?: () => void, owner = "local"): Promise<PushHeadPreview> {
    return this.exclusive(async () => {
      const active = this.signal(signal);
      this.approvedPushHead = undefined;
      check?.();
      try {
        const source = await this.pushHeadSource(active);
        const id = randomUUID();
        const upstream = await this.readPushHeadRemote(source, id, active);
        if (upstream && !(await this.head(upstream))) {
          // Fetch only the required objects. No tracking ref, FETCH_HEAD, index or worktree update.
          await this.network(source.config, source.auth, active, undefined, false, { id, operation: "hydrate" });
          if ((await this.head(upstream)) !== upstream) throw this.pushHeadChanged();
        }
        const commits = await this.pushHeadCommits(source.head, upstream, active);
        if (commits.length) await this.verifyPushHead(source, upstream, active);
        const paths = new Set<string>();
        for (const commit of commits) {
          const { stdout } = await this.git.run(
            ["diff-tree", "--root", "-m", "-r", "--no-commit-id", "--name-only", "-z", commit, "--"],
            { signal: active },
          );
          for (const file of stdout.split("\0").filter(Boolean)) paths.add(file);
          if (paths.size > 10000) throw errors.invalidInput("待推送路径超过单次完整预览上限");
        }
        const approval: PushHeadApproval = {
          id,
          revision: source.revision,
          repositoryId: source.repositoryId,
          remote: source.config.remote,
          branch: source.config.branch,
          localBranch: source.localBranch,
          authRevision: source.auth?.scope.revision ?? null,
          head: source.head,
          upstream,
        };
        const latest = await this.pushHeadSource(active);
        if (
          !this.matchesPushHead(approval, latest, true) ||
          (await this.readPushHeadRemote(latest, id, active)) !== upstream
        )
          throw this.pushHeadChanged();
        check?.();
        active.throwIfAborted();
        this.approvedPushHead = { owner, approval };
        return { approval, commits, paths: [...paths].sort() };
      } catch (e) {
        return this.track(e);
      }
    });
  }

  private unknownPushHead(approval: PushHeadApproval): HuhuError {
    return new HuhuError("INTERNAL", "纯推送的远端结果尚未确认，请回查原推送，不要再次发送", {
      retryable: false,
      details: { outcome: "unknown", previewId: approval.id },
    });
  }

  private async inspectPushHeadLocked(
    approval: PushHeadApproval,
    signal: AbortSignal,
    check?: () => void,
  ): Promise<PushHeadResult> {
    check?.();
    const source = await this.pushHeadSource(signal);
    if (!this.matchesPushHead(approval, source, false)) throw this.unknownPushHead(approval);
    const remoteHead = await this.readPushHeadRemote(source, approval.id, signal);
    check?.();
    if (remoteHead !== approval.head) throw this.unknownPushHead(approval);
    return { head: approval.head, remoteHead, pushed: true, pulled: false, committed: false };
  }

  // A durable accepted intent may only read back its original destination, never resend.
  inspectPushHead(approval: PushHeadApproval, signal?: AbortSignal, check?: () => void): Promise<PushHeadResult> {
    return this.exclusive(async () => {
      try {
        const receipt = await this.inspectPushHeadLocked(approval, this.signal(signal), check);
        this._status = { name: "idle", detail: "" };
        return receipt;
      } catch {
        throw this.unknownPushHead(approval);
      }
    });
  }

  pushHead(
    approval: PushHeadApproval,
    signal?: AbortSignal,
    check?: () => void,
    owner = "local",
  ): Promise<PushHeadResult> {
    return this.exclusive(async () => {
      const active = this.signal(signal);
      const accepted = this.approvedPushHead;
      if (
        !accepted ||
        accepted.owner !== owner ||
        JSON.stringify(PushHeadApproval.parse(accepted.approval)) !== JSON.stringify(PushHeadApproval.parse(approval))
      )
        throw this.pushHeadChanged();
      this.approvedPushHead = undefined;
      try {
        check?.();
        const source = await this.pushHeadSource(active).catch((error: unknown) => {
          if (this.toolConfig().revision !== approval.revision) throw this.pushHeadChanged();
          throw error;
        });
        if (
          !this.matchesPushHead(approval, source, true) ||
          (await this.readPushHeadRemote(source, approval.id, active)) !== approval.upstream
        )
          throw this.pushHeadChanged();
        if (!(await this.pushHeadCommits(source.head, approval.upstream, active)).length)
          throw errors.invalidInput("没有待推送的已提交内容");
        const policy = await this.verifyPushHead(source, approval.upstream, active);
        const latest = await this.pushHeadSource(active);
        if (
          !this.matchesPushHead(approval, latest, true) ||
          (await this.readPushHeadRemote(latest, approval.id, active)) !== approval.upstream
        )
          throw this.pushHeadChanged();
        policy?.assertCurrent();
        check?.();
        active.throwIfAborted();
        // The fixed full refspec has no '+' prefix, force or merge. Normal Git fast-forward checks apply.
        let mayHaveSent = false;
        try {
          await this.network(
            latest.config,
            latest.auth,
            active,
            approval.head,
            false,
            { id: approval.id, operation: "send" },
            async () => {
              const atSend = await this.pushHeadSource(active);
              if (!this.matchesPushHead(approval, atSend, true)) throw this.pushHeadChanged();
              policy?.assertCurrent();
              check?.();
              active.throwIfAborted();
              mayHaveSent = true;
            },
          );
        } catch (error) {
          // A preflight rejection is not an unknown delivery. After spawn admission, the read-back decides.
          if (!mayHaveSent) throw error;
        }
        try {
          const receipt = await this.inspectPushHeadLocked(approval, active, check);
          this._status = { name: "idle", detail: "" };
          return receipt;
        } catch {
          throw this.unknownPushHead(approval);
        }
      } catch (e) {
        return this.track(e);
      }
    });
  }

  /** A local draft: no ready(), credentials, network, config, index or ref write. */
  previewScope(selection: SyncScopeSelection, signal?: AbortSignal): Promise<SyncScopePreview> {
    return this.exclusive(() => this.previewScopeLocked(selection, this.signal(signal)));
  }

  private async previewScopeLocked(selection: SyncScopeSelection, active: AbortSignal): Promise<SyncScopePreview> {
    active.throwIfAborted();
    if (!existsSync(path.join(this.root, ".git"))) throw errors.invalidInput("此 Vault 不是 Git 仓库");
    const stored = this.readConfig();
    const revision = this.configRevision(stored);
    const { config } = stored;
    const destination = await readScopeDestination(this.git, config.remote, config.branch, active);
    const head = await this.head();
    const plan = await this.safeGit.withLock(() => this.planIncluded(head, config.exclude));
    const result = await buildScopePreview(
      selection,
      revision,
      head,
      destination,
      plan,
      (file) => matchingExclude(file, config.exclude),
      this.scopeSources,
      active,
    );
    active.throwIfAborted();
    if (
      revision !== this.configRevision(this.readConfig()) ||
      head !== (await this.head()) ||
      JSON.stringify(destination) !==
        JSON.stringify(await readScopeDestination(this.git, config.remote, config.branch, active))
    )
      throw errors.versionConflict("同步范围或目标已变化");
    active.throwIfAborted();
    return result;
  }

  private async scopeContext(selection: SyncScopeSelection, active: AbortSignal, check: () => void) {
    this.requireWritable();
    if (!this.scopeSources || !this.scopeJournal) throw errors.invalidInput("本机未启用显式资料同步");
    check();
    active.throwIfAborted();
    const stored = this.readConfig();
    const baseline = await new VaultGit(this.root).workbenchBaseline(active);
    const draft = await this.previewScopeLocked(selection, active);
    if (
      draft.destination.status !== "matched" ||
      draft.revision !== this.configRevision(stored) ||
      draft.head !== baseline.head
    )
      throw errors.versionConflict("同步目标或本机工作区已变化");
    const auth = await this.networkAuth(stored);
    const actual = await new VaultGit(this.root).workbenchBaseline(active);
    if (
      JSON.stringify(actual) !== JSON.stringify(baseline) ||
      this.configRevision(this.readConfig()) !== draft.revision
    )
      throw errors.versionConflict("同步范围或暂存区已变化");
    check();
    active.throwIfAborted();
    return { baseline, draft, config: stored.config, auth };
  }

  private scopeTransport(
    config: SyncConfig,
    auth: NetworkAuth | null,
    id: string,
    target: string,
    current: () => void | Promise<void>,
    authorize: () => void,
    onPush?: () => void,
  ) {
    return (runner: GitRunner, args: readonly string[], signal: AbortSignal) => {
      if (
        !["ls-remote", "fetch", "push"].includes(args[0] ?? "") ||
        args.filter((part) => part === target).length !== 1
      )
        throw errors.invalidInput("显式资料同步传输命令无效");
      // Existing bound-target transport, credentials and redaction. Its Git
      // execution is redirected only to the private projection repository.
      return this.network(
        config,
        auth,
        signal,
        undefined,
        false,
        { id, operation: "read" },
        current,
        runner,
        (named) => args.map((part) => (part === target ? named : part)),
        () => {
          authorize();
          if (args[0] === "push") onPush?.();
        },
      );
    };
  }

  private assertApprovalContext(approved: ApprovedScope, actual: Awaited<ReturnType<VaultSync["scopeContext"]>>) {
    if (
      JSON.stringify(approved.baseline) !== JSON.stringify(actual.baseline) ||
      JSON.stringify(approved.draft) !== JSON.stringify(actual.draft) ||
      approved.authRevision !== (actual.auth?.scope.revision ?? null)
    )
      throw errors.versionConflict("显式同步范围、认证或 Git 工作区已变化");
  }

  prepareScopeSend(proposed: SyncScopePreview, signal: AbortSignal | undefined, check: () => void, owner: string) {
    return this.exclusive(async () => {
      this.approvedScope = undefined;
      this.scopeJournal?.assertCanPrepare();
      const active = this.signal(signal);
      const actual = await this.scopeContext(proposed.selection, active, check);
      if (JSON.stringify(actual.draft) !== JSON.stringify(proposed)) throw errors.versionConflict("显式同步预览已变化");
      const selected = actual.draft.selection;
      const revisions = actual.draft.sourceRevisions;
      if (
        ((selected.includeLedgerRecords || selected.includeLedgerAttachments) && !revisions.ledger) ||
        (selected.includeMcpPortable && !revisions.mcp)
      )
        throw errors.invalidInput("选定的资料快照尚未核验");
      const id = randomUUID();
      const ref = scopeSnapshotRef(actual.config.branch);
      requireScopeDraftReady(actual.draft, ref);
      const remote = actual.draft.destination.remote;
      const previous = await withPrivateScopeRepository(active, (git) =>
        readScopeTip(
          git,
          this.scopeTransport(actual.config, actual.auth, id, remote, check, check),
          remote,
          ref,
          active,
        ),
      );
      const confirmation = ScopeSendConfirmation.parse({
        id,
        revision: actual.draft.revision,
        remote,
        ordinaryBranch: actual.config.branch,
        ref,
        previous,
        selection: selected,
        sourceRevisions: revisions,
        manifestPath: SCOPE_MANIFEST_PATH,
        planned: actual.draft.planned.filter((row) => row.category !== "default"),
      });
      const approved: ApprovedScope = {
        owner,
        confirmation,
        draft: actual.draft,
        baseline: actual.baseline,
        authRevision: actual.auth?.scope.revision ?? null,
      };
      this.assertApprovalContext(approved, await this.scopeContext(selected, active, check));
      check();
      active.throwIfAborted();
      this.approvedScope = approved;
      return confirmation;
    });
  }

  cancelScopeSend(id: string, owner: string) {
    return this.exclusive(async () => {
      if (this.approvedScope?.owner === owner && this.approvedScope.confirmation.id === id)
        this.approvedScope = undefined;
      return { cancelled: true as const };
    });
  }

  scopeReceipt(owner: string) {
    return this.scopeJournal?.receipt(owner) ?? null;
  }

  readScopeReceipt(owner: string, check: () => void) {
    return this.exclusive(async () => {
      check();
      return this.scopeReceipt(owner);
    });
  }

  sendApprovedScope(id: string, signal: AbortSignal | undefined, check: () => void, owner: string) {
    return this.exclusive(async () => {
      const journal = this.scopeJournal;
      if (!journal || !this.scopeSources) throw errors.invalidInput("本机未启用显式资料同步");
      journal.assertCanPrepare();
      const approved = this.approvedScope;
      if (!approved || approved.owner !== owner || approved.confirmation.id !== id)
        throw errors.invalidInput("显式资料确认已失效，请重新预览");
      this.approvedScope = undefined; // single use, including rejection
      const active = this.signal(signal);
      const { confirmation, draft } = approved;
      let staged = false;
      let invokedPush = false;
      const current = async () =>
        this.assertApprovalContext(approved, await this.scopeContext(draft.selection, active, check));
      const latest = await this.scopeContext(draft.selection, active, check);
      this.assertApprovalContext(approved, latest);
      const material = await captureScopeMaterial(draft, confirmation.ref, this.scopeSources, active);
      await current();
      try {
        const result = await sendScopeSnapshot(
          material,
          confirmation.remote,
          confirmation.ref,
          confirmation.previous,
          active,
          this.scopeTransport(latest.config, latest.auth, id, confirmation.remote, current, check, () => {
            invokedPush = true;
          }),
          current,
          (commit) => {
            check();
            active.throwIfAborted();
            journal.stage(owner, confirmation, commit);
            staged = true;
          },
        );
        if (result.ref !== confirmation.ref || !result.confirmed) throw errors.invalidInput("远端资料快照尚未确认");
        return journal.finish(owner, id, "confirmed");
      } catch (error) {
        // Before the actual push invocation there is proof no remote write
        // was attempted. Afterwards, retaining unknown always beats a resend.
        if (staged && !invokedPush) return journal.finish(owner, id, "not-sent");
        if (staged && invokedPush) return journal.receipt(owner)!;
        throw error;
      }
    });
  }

  readBackScopeSend(signal: AbortSignal | undefined, check: () => void, owner: string) {
    return this.exclusive(async () => {
      const journal = this.scopeJournal;
      const receipt = journal?.receipt(owner);
      if (!journal || !receipt || receipt.phase !== "unknown") return receipt ?? null;
      const active = this.signal(signal);
      const stored = this.readConfig();
      const { config } = stored;
      const revision = this.configRevision(stored);
      const current = async () => {
        check();
        const destination = await readScopeDestination(this.git, config.remote, config.branch, active);
        if (
          destination.status !== "matched" ||
          destination.remote !== receipt.remote ||
          scopeSnapshotRef(config.branch) !== receipt.ref ||
          this.configRevision(this.readConfig()) !== revision
        )
          throw errors.versionConflict("原显式资料同步目标不再匹配");
        check();
        active.throwIfAborted();
      };
      await current();
      const auth = await this.networkAuth(stored);
      const tip = await withPrivateScopeRepository(active, (git) =>
        readScopeTip(
          git,
          this.scopeTransport(config, auth, randomUUID(), receipt.remote, current, check),
          receipt.remote,
          receipt.ref,
          active,
        ),
      );
      await current();
      return tip === receipt.candidate ? journal.finish(owner, receipt.id, "confirmed") : receipt;
    });
  }

  private async scopeReceiveContext(active: AbortSignal, check: () => void): Promise<ScopeReceiveContext> {
    check();
    active.throwIfAborted();
    const stored = this.readConfig();
    const revision = this.configRevision(stored);
    const { config } = stored;
    const destination = await readScopeDestination(this.git, config.remote, config.branch, active);
    if (destination.status !== "matched") throw errors.invalidInput("请先绑定并核对当前配置的 Git 远端");
    const remote = destination.remote;
    const ref = scopeSnapshotRef(config.branch);
    const auth = await this.networkAuth(stored);
    const current = async () => {
      check();
      active.throwIfAborted();
      const latest = this.readConfig();
      if (this.configRevision(latest) !== revision) throw errors.versionConflict("显式资料读取目标已变化");
      const actual = await readScopeDestination(this.git, config.remote, config.branch, active);
      const nextAuth = await this.networkAuth(latest);
      if (
        actual.status !== "matched" ||
        actual.remote !== remote ||
        scopeSnapshotRef(actual.branch) !== ref ||
        (nextAuth?.scope.revision ?? null) !== (auth?.scope.revision ?? null)
      )
        throw errors.versionConflict("显式资料远端或认证已变化");
      check();
      active.throwIfAborted();
    };
    await current();
    return {
      remote,
      ref,
      checkCurrent: current,
      invoke: this.scopeTransport(config, auth, randomUUID(), remote, current, check),
    };
  }

  previewScopeReceive(signal: AbortSignal | undefined, check: () => void, owner: string) {
    return this.exclusive(async () => {
      const active = this.signal(signal);
      return this.scopeReceiveSession.preview(await this.scopeReceiveContext(active, check), owner, active);
    });
  }

  prepareScopeReceiveBook(
    id: string,
    bookId: string,
    signal: AbortSignal | undefined,
    check: () => void,
    owner: string,
  ) {
    return this.exclusive(async () => {
      const active = this.signal(signal);
      this.scopeRestoreJournal?.assertCanPrepare();
      const context = await this.scopeReceiveContext(active, check);
      return this.scopeReceiveSession.book(context, owner, id, bookId, this.scopeSources, active);
    });
  }

  cancelScopeReceive(id: string, owner: string) {
    return this.exclusive(async () => this.scopeReceiveSession.cancel(owner, id));
  }

  trackScopeRestore(
    id: string,
    bookId: string,
    previewId: string,
    signal: AbortSignal | undefined,
    check: () => void,
    owner: string,
  ) {
    return this.exclusive(async () => {
      this.requireWritable();
      const tracker = this.scopeRestoreJournal;
      if (!tracker) throw errors.invalidInput("本机恢复回执不可用");
      tracker.assertCanPrepare();
      const active = this.signal(signal);
      const pointer = this.scopeReceiveSession.restorePointer(owner, id, bookId, previewId);
      const context = await this.scopeReceiveContext(active, check);
      if (context.remote !== pointer.remote || context.ref !== pointer.ref)
        throw errors.versionConflict("显式资料恢复来源已变化");
      const tip = await withPrivateScopeRepository(active, (git) =>
        readScopeTip(git, context.invoke, context.remote, context.ref, active),
      );
      if (tip !== pointer.commit) throw errors.versionConflict("显式资料已变化，请重新读取并核对恢复");
      await context.checkCurrent();
      check();
      active.throwIfAborted();
      const tracked = tracker.track(owner, pointer);
      this.scopeReceiveSession.consumePreparedBook(owner, id, bookId);
      return tracked;
    });
  }

  readScopeRestorePointer(owner: string, check: () => void) {
    return this.exclusive(async () => {
      check();
      return this.scopeRestoreJournal?.current(owner) ?? null;
    });
  }

  clearScopeRestorePointer(
    owner: string,
    previewId: string,
    decision: "confirmed" | "abandon",
    context: CapabilityContext,
    check: () => void,
  ) {
    return this.exclusive(async () => {
      check();
      const journal = this.scopeRestoreJournal;
      const pointer = journal?.current(owner);
      if (!journal || !pointer || pointer.previewId !== previewId || !this.scopeSources?.settleLedgerRestore)
        throw errors.invalidInput("原恢复回执不可核验，保留本机指针");
      const outcome = await this.scopeSources.settleLedgerRestore(context, previewId, decision);
      check();
      if (!outcome || (decision === "confirmed" && outcome !== "confirmed"))
        throw errors.invalidInput("Ledger owner 尚无已提交或已取消原恢复的确证，保留指针");
      return { ...journal.clear(owner, previewId), outcome };
    });
  }

  preview(signal?: AbortSignal, expected?: SyncTarget, check?: () => void): Promise<SyncPreview> {
    return this.exclusive(() => this.previewLocked(this.signal(signal), expected, check));
  }

  private async previewLocked(signal: AbortSignal, expected?: SyncTarget, check?: () => void): Promise<SyncPreview> {
    if (signal.aborted) throw gitCancelled();
    const stored = this.readConfig();
    const c = stored.config;
    const revision = this.toolConfig().revision;
    const auth = expected ? await this.assertToolTarget(stored, expected, signal) : undefined;
    check?.();
    await this.ready(c);
    if (expected) await this.assertEffectiveRemote(c, signal);
    try {
      await this.network(
        c,
        auth === undefined ? await this.networkAuth(stored) : auth,
        signal,
        undefined,
        Boolean(expected),
      );
    } catch (e) {
      this.track(e);
    }
    const local = await this.head();
    const { push, skipped } = await this.safeGit.withLock(() => this.planIncluded(local, c.exclude));
    const remote = await this.head(`refs/remotes/origin/${c.branch}`);
    let base: string | null = null;
    let pull: string[] = [];
    let ahead = 0;
    let behind = 0;
    if (local && remote) {
      base = (await this.git.run(["merge-base", local, remote], { signal, okCodes: [1] })).stdout.trim() || null;
      const result = await this.git.run(["rev-list", "--left-right", "--count", `${local}...${remote}`], { signal });
      ({ ahead, behind } = historyCounts(result.stdout));
    } else if (remote || local) {
      const count = Number((await this.git.run(["rev-list", "--count", (remote ?? local)!], { signal })).stdout.trim());
      if (remote) behind = count;
      else ahead = count;
    }
    if (remote) {
      const args = base
        ? ["diff", "--name-only", "-z", base, remote, "--"]
        : ["ls-tree", "-r", "--name-only", "-z", remote];
      pull = (await this.git.run(args, { signal })).stdout.split("\0").filter(Boolean);
    }
    if (revision !== this.toolConfig().revision) throw errors.versionConflict("同步配置");
    if (expected && (await this.head()) !== expected.head) throw errors.versionConflict("Git HEAD");
    return { push, skipped, pull, ahead, behind, comparison: { revision, branch: c.branch, local, remote, base } };
  }

  async previewFile(comparison: SyncComparison, direction: "push" | "pull", file: string, signal: AbortSignal) {
    const config = this.config();
    const verify = async () => {
      if (
        comparison.revision !== this.toolConfig().revision ||
        comparison.branch !== config.branch ||
        comparison.local !== (await this.head()) ||
        comparison.remote !== (await this.head(`refs/remotes/origin/${config.branch}`))
      ) {
        throw errors.versionConflict("同步来源已变化，请重新获取预览。");
      }
    };
    await verify();
    const canRead = (name: string) =>
      allowToolPath(name) && !isSafePath(name) && classify(name, config.exclude).include;
    if (!canRead(file)) {
      if (!classify(file, config.exclude).include && !isSafePath(file))
        throw errors.permissionDenied("此文件不在可预览的同步范围。");
      // 同步可以包含受保护资源，预览仍只提供状态。
      const restricted = { kind: "restricted" } as const;
      return { kind: "file" as const, before: restricted, after: restricted };
    }
    const git = (args: string[]) =>
      this.git.run(["--no-replace-objects", ...args], { signal, env: gitHistoryEnvironment, okCodes: [1, 128] });
    let before: HistoryFileContent;
    let after: HistoryFileContent;
    if (direction === "pull") {
      const base =
        comparison.local && comparison.remote
          ? (
              await this.git.run(["merge-base", comparison.local, comparison.remote], { signal, okCodes: [1] })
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
      const relative = assertToolPath(this.root, file);
      if (!canRead(relative)) throw errors.permissionDenied("此文件不在可预览的同步范围。");
      if (!lstatSync(resolveInVault(this.root, relative), { throwIfNoEntry: false })) after = { kind: "absent" };
      else {
        const { bytes, size } = readAsset(this.root, relative, 0, 96 * 1024);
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

  private async head(ref = "HEAD"): Promise<string | null> {
    const result = await this.git.run(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], { okCodes: [1] });
    return result.stdout.trim() || null;
  }

  private async planIncluded(head: string | null, exclude: readonly string[], policy = this.knowledgeSync?.()) {
    const snapshot = this.safeGit.capture();
    const tree = await gitTree(this.git, head);
    const previousSafe = safeTree(tree);
    const safeRule = [...snapshot.keys()]
      .map((file) => matchingExclude(file, exclude))
      .find((rule) => rule !== undefined);
    const keepSafe = safeRule === undefined;
    const blocked =
      previousSafe.size > 0 && !snapshot.size
        ? "已跟踪保险箱缺少当前整代快照，已保留本地资料"
        : previousSafe.size > 0 && !keepSafe
          ? `排除规则 ${safeRule} 会破坏已跟踪保险箱整代同步`
          : undefined;
    const safeChanged = keepSafe && !blocked && !(await this.safeGit.matches(previousSafe, snapshot));
    const files: string[] = [];
    const skipped = new Map<string, string>();
    for (const file of await this.changedPaths()) {
      if (snapshot.has(file)) continue;
      const verdict = classify(file, exclude);
      if (!verdict.include) {
        skipped.set(file, verdict.reason);
        continue;
      }
      // Git can report literal POSIX filenames (including "*") outside the portable Vault namespace.
      const inspect = policy?.inspect(file);
      const location = inspect ? resolveInVault(this.root, file) : path.join(this.root, file);
      const stat = lstatSync(location, { throwIfNoEntry: false });
      if (stat?.isFile() && stat.nlink > 1) {
        skipped.set(file, "跳过硬链接文件");
        continue;
      }
      const denied =
        inspect &&
        stat?.isFile() &&
        (stat.size > 10 * 1024 * 1024
          ? "文本超过同步治理核查上限"
          : policy!.check(file, readFileSync(location), "outbound"));
      if (denied) skipped.set(file, denied);
      else files.push(file);
    }
    if (!keepSafe || blocked) {
      for (const file of new Set([...snapshot.keys(), ...previousSafe.keys()]))
        skipped.set(file, blocked ?? `排除规则 ${safeRule} 命中保险箱成员，跳过整个保险箱`);
    }
    for (const file of previousSafe.keys()) {
      if (safeChanged && !snapshot.has(file)) skipped.set(file, "已脱离保险箱当前代，将移出同步树并保留本地文件");
    }
    const pruned: string[] = [];
    const included = new Set(files);
    for (const [file, entry] of tree) {
      if (isSafePath(file)) continue;
      const base = classify(file, []);
      const configured = classify(file, exclude);
      const reason = !base.include
        ? base.reason
        : policy?.known(file) && !configured.include
          ? configured.reason
          : policy && !included.has(file)
            ? await this.checkKnowledgeBlob(policy, file, entry, "outbound")
            : undefined;
      if (!reason) continue;
      pruned.push(file);
      skipped.set(file, reason + "，将移出同步树并保留本地文件");
    }
    policy?.assertCurrent();
    return {
      files,
      push: [...files, ...(safeChanged ? snapshot.keys() : [])],
      skipped: [...skipped].map(([path, reason]) => ({ path, reason })),
      previousSafe,
      selectedSafe: keepSafe ? snapshot : new Map<string, Buffer>(),
      safeChanged,
      pruned,
      blocked,
    };
  }

  /** 从固定 HEAD 构造候选，只把没有手工暂存的路径与新 HEAD 对齐。 */
  private async commitIncluded(
    message: string,
    exclude: readonly string[],
    policy: KnowledgeSyncPolicy | undefined,
  ): Promise<{ head: string | null; committed: boolean }> {
    const oldHead = await this.head();
    const { files, previousSafe, selectedSafe, safeChanged, pruned, blocked } = await this.planIncluded(
      oldHead,
      exclude,
      policy,
    );
    if (blocked) throw errors.invalidInput(blocked);
    if (!files.length && !safeChanged && !pruned.length) return { head: oldHead, committed: false };
    if (await this.head("MERGE_HEAD")) throw errors.invalidInput("请先完成当前 Git 合并，再运行同步");
    const stagedBefore = new Set(
      (await this.git.run(["diff", "--cached", "--no-renames", "--name-only", "-z"])).stdout.split("\0"),
    );
    const dir = mkdtempSync(path.join(os.tmpdir(), "huhu-idx-"));
    const env = {
      GIT_INDEX_FILE: path.join(dir, "index"),
      GIT_AUTHOR_NAME: this.identity.name,
      GIT_AUTHOR_EMAIL: this.identity.email,
      GIT_COMMITTER_NAME: this.identity.name,
      GIT_COMMITTER_EMAIL: this.identity.email,
    };
    try {
      if (oldHead) await this.git.run(["read-tree", oldHead], { env });
      if (files.length) await this.git.run(["add", "-A", "--", ...files], { env });
      if (pruned.length)
        await this.git.run(["update-index", "--force-remove", "-z", "--stdin"], {
          env,
          input: `${pruned.join("\0")}\0`,
        });
      if (safeChanged) await this.safeGit.stage(previousSafe, selectedSafe, env);
      const tree = (await this.git.run(["write-tree"], { env })).stdout.trim();
      if (oldHead && tree === (await this.git.run(["rev-parse", `${oldHead}^{tree}`])).stdout.trim())
        return { head: oldHead, committed: false };
      const candidate = await gitTree(this.git, tree);
      this.verifyAllowed(candidate);
      await this.verifyKnowledgeTree(candidate, policy, exclude);
      if (!(await this.safeGit.matches(safeTree(candidate), selectedSafe)))
        throw errors.invalidInput("Git 候选中的保险箱路径或字节与当前整代快照不一致");
      await this.safeGit.validate(safeTree(candidate));
      const parent = oldHead ? ["-p", oldHead] : [];
      const commit = (await this.git.run(["commit-tree", tree, ...parent, "-m", message], { env })).stdout.trim();
      // 带旧值校验：同步期间用户自己做了提交时不会被覆盖
      policy?.assertCurrent();
      await this.git.run(["update-ref", "-m", "huhu sync", "HEAD", commit, oldHead ?? "0".repeat(commit.length)]);
      // 用户自己的 index 与新的 HEAD 对齐：只重置用户没有手动暂存过的路径，用户暂存的内容保留
      const safePaths = safeChanged ? [...previousSafe.keys(), ...selectedSafe.keys()] : [];
      const toReset = [...new Set([...files, ...safePaths, ...pruned])].filter((f) => !stagedBefore.has(f));
      if (toReset.length) await this.git.run(["reset", "--quiet", commit, "--", ...toReset]).catch(() => undefined);
      return { head: commit, committed: true };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  private verifyAllowed(tree: Awaited<ReturnType<typeof gitTree>>): void {
    const forbidden = [...tree.keys()].find((file) => !isSafePath(file) && !classify(file, []).include);
    if (forbidden) throw errors.invalidInput("待推送的 Git 树含同步白名单外的资料，请检查本地提交和暂存区");
  }

  private async checkKnowledgeBlob(
    policy: KnowledgeSyncPolicy,
    file: string,
    entry: { mode: string; oid: string },
    direction: "outbound" | "inbound",
  ) {
    if (!policy.inspect(file)) return;
    if (!["100644", "100755"].includes(entry.mode)) return policy.known(file) ? "受管文件不再是普通文件" : undefined;
    const size = Number((await this.git.run(["cat-file", "-s", entry.oid])).stdout);
    if (size > 10 * 1024 * 1024) return "文本超过同步治理核查上限";
    const bytes = await this.git.runBuffer(["cat-file", "blob", entry.oid]);
    return policy.check(file, bytes, direction);
  }

  private async verifyKnowledgeTree(
    tree: Awaited<ReturnType<typeof gitTree>>,
    policy: KnowledgeSyncPolicy | undefined,
    exclude: readonly string[],
    checked = new Set<string>(),
  ) {
    if (!policy) return;
    for (const [file, entry] of tree) {
      const key = JSON.stringify([file, entry.mode, entry.oid]);
      if (checked.has(key)) continue;
      const rule = policy.known(file) && matchingExclude(file, exclude);
      const reason = rule ? `匹配排除规则 ${rule}` : await this.checkKnowledgeBlob(policy, file, entry, "outbound");
      if (reason) throw errors.permissionDenied(`待推送的 Git 提交包含受限路径 ${file}（${reason}）`);
      checked.add(key);
    }
    policy.assertCurrent();
  }

  private async verifyIncomingKnowledge(tree: string, base: string | null, policy: KnowledgeSyncPolicy | undefined) {
    if (!policy) return;
    const before = await gitTree(this.git, base);
    const after = await gitTree(this.git, tree);
    for (const file of new Set([...before.keys(), ...after.keys()])) {
      const prior = before.get(file),
        next = after.get(file);
      if (prior?.oid === next?.oid && prior?.mode === next?.mode) continue;
      const denied = next
        ? await this.checkKnowledgeBlob(policy, file, next, "inbound")
        : policy.known(file) && "远端删除需要保全本机受管内容";
      if (denied) throw errors.permissionDenied(`无法接纳远端路径 ${file}（${denied}）`);
    }
    policy.assertCurrent();
  }

  private async verifyOutbound(
    head: string,
    upstream: string | null,
    exclude: readonly string[],
    signal: AbortSignal,
    policy: KnowledgeSyncPolicy | undefined,
    strictExclude = false,
  ): Promise<void> {
    const { stdout } = await this.git.run(["rev-list", head, ...(upstream ? [`^${upstream}`] : [])], { signal });
    const checked = new Set<string>();
    for (const oid of new Set([head, ...stdout.trim().split("\n").filter(Boolean)])) {
      if (signal.aborted) throw gitCancelled();
      const tree = await gitTree(this.git, oid);
      this.verifyAllowed(tree);
      if (strictExclude && [...tree.keys()].some((file) => matchingExclude(file, exclude)))
        throw errors.invalidInput("待推送的 Git 历史含排除范围内的文件，不能只推送其中一部分");
      await this.verifyKnowledgeTree(tree, policy, exclude, checked);
      const safe = safeTree(tree);
      if ([...safe.keys()].some((file) => matchingExclude(file, exclude)))
        throw errors.invalidInput("待推送的 Git 提交含已排除的保险箱成员，无法推送整代资料");
      await this.safeGit.validate(safe);
    }
  }

  private async verifyMergedSafe(
    tree: string,
    expected: ReturnType<typeof safeTree>,
    ours: ReturnType<typeof safeTree>,
  ): Promise<void> {
    if (differentSafePaths(expected, safeTree(await gitTree(this.git, tree))).length)
      throw errors.invalidInput("合并结果改变了保险箱整代，已保留两侧资料");
    if (differentSafePaths(ours, expected).length) {
      if (!expected.size || !(await this.safeGit.matches(ours, this.safeGit.capture())))
        throw errors.invalidInput("拉取会覆盖或移除本地保险箱资料，请先处理本地改动");
      await this.safeGit.verifyCheckout(tree, [...expected.keys()]);
    }
  }

  private validateCandidate(tree: Awaited<ReturnType<typeof gitTree>>) {
    const validator = this.candidateValidation;
    if (!validator) return;
    const files = [...tree].flatMap(([path, { mode, oid }]) =>
      (mode === "100644" || mode === "100755") && validator.matches(path)
        ? [{ path, read: () => this.git.runBuffer(["cat-file", "blob", oid]) }]
        : [],
    );
    return validator.validate(files);
  }

  private async assertCandidateWorktree(tree: string, localHead: string | null): Promise<void> {
    const validator = this.candidateValidation;
    if (!validator) return;
    if (localHead) {
      const { stdout } = await this.git.run(["diff", "--name-only", "--no-renames", "-z", localHead, tree, "--"]);
      if (!stdout.split("\0").some(validator.matches)) return;
    }
    if ((await this.changedPaths()).some(validator.matches))
      throw errors.invalidInput("本地任务图有尚未提交的改动，请保存 Git 版本后重试同步");
  }

  private withCandidateWrite<T>(write: () => Promise<T>): Promise<T> {
    return this.candidateValidation ? this.candidateValidation.withWrite(write) : write();
  }

  private async verifyIncomingCandidate(
    tree: string,
    localHead: string | null,
    remoteHead: string,
    remoteRef: string,
    base: string | null,
  ): Promise<void> {
    const validator = this.candidateValidation;
    if (!validator) return;
    const candidate = await gitTree(this.git, tree);
    const issue = await this.validateCandidate(candidate);
    if (!issue) return;
    if (!localHead) throw new HuhuError("GIT_CONFLICT", issue.reason, { details: { files: issue.paths } });
    const [parent, local, remote] = await Promise.all([
      gitTree(this.git, base),
      gitTree(this.git, localHead),
      gitTree(this.git, remoteHead),
    ]);
    // Include removed task files so an orphan can be resolved by restoring its prerequisite.
    const removed = [...parent.keys()].filter(
      (path) => !candidate.has(path) && (local.has(path) || remote.has(path)) && validator.matches(path),
    );
    const paths = [...new Set([...issue.paths, ...removed])];
    const files = paths.map((path) => ({
      path,
      base: parent.get(path) ?? null,
      ours: local.get(path) ?? null,
      theirs: remote.get(path) ?? null,
      wholeReason: issue.reason,
    }));
    const session = await this.cf.record(localHead, remoteHead, remoteRef, files);
    throw new HuhuError("GIT_CONFLICT", issue.reason, { details: { files: paths, sessionId: session.id } });
  }

  private async mergeRemote(
    remoteRef: string,
    remoteHead: string,
    policy: KnowledgeSyncPolicy | undefined,
  ): Promise<boolean> {
    const localHead = await this.head();
    if (
      localHead &&
      (await this.git.run(["merge-base", "--is-ancestor", remoteHead, localHead], { okCodes: [1] })).code === 0
    )
      return false;
    const base = localHead
      ? (await this.git.run(["merge-base", localHead, remoteHead], { okCodes: [1] })).stdout.trim() || null
      : null;
    await this.verifyIncomingKnowledge(remoteHead, base, policy);
    const ours = safeTree(await gitTree(this.git, localHead));
    const theirs = safeTree(await gitTree(this.git, remoteHead));
    const changed = differentSafePaths(ours, theirs);
    const fastForward =
      !localHead ||
      (await this.git.run(["merge-base", "--is-ancestor", localHead, remoteHead], { okCodes: [1] })).code === 0;
    const safeFastForward = changed.length > 0 && fastForward;
    let verifiedTree: string | undefined;
    if (safeFastForward) {
      await this.safeGit.validate(theirs);
      await this.verifyMergedSafe(remoteHead, theirs, ours);
    } else if (localHead) {
      const expected = await this.safeGit.mergeGeneration(localHead, remoteHead, ours, theirs);
      if (!expected) {
        const sess = await this.cf.record(
          localHead,
          remoteHead,
          remoteRef,
          changed.map((file) => ({
            path: file,
            base: null,
            ours: ours.get(file) ?? null,
            theirs: theirs.get(file) ?? null,
          })),
          true,
        );
        throw new HuhuError("GIT_CONFLICT", "保险箱整代发生分歧，已保留本地和远端版本", {
          details: { files: changed, sessionId: sess.id },
        });
      }
      if (changed.length) await this.safeGit.validate(expected);
      const merge = await this.cf.detect(localHead, remoteHead, remoteRef);
      if (merge && "conflict" in merge) {
        const sess = merge.conflict;
        const files = sess.files.map((f) => f.path);
        throw new HuhuError("GIT_CONFLICT", `同步冲突：${files.join("、")}`, {
          details: { files, sessionId: sess.id },
        });
      }
      if (merge) {
        await this.verifyMergedSafe(merge.tree, expected, ours);
        await this.verifyIncomingKnowledge(merge.tree, localHead, policy);
        if (changed.length || ((policy || this.candidateValidation) && !fastForward)) verifiedTree = merge.tree;
      } else if (ours.size || theirs.size || ((policy || this.candidateValidation) && !fastForward))
        throw errors.invalidInput("无法核对受管内容的 Git 合并结果");
    }
    await this.verifyIncomingCandidate(verifiedTree ?? remoteHead, localHead, remoteHead, remoteRef, base);
    await this.assertCandidateWorktree(verifiedTree ?? remoteHead, localHead);
    if ((await this.head()) !== localHead || (await this.head("MERGE_HEAD")))
      throw errors.invalidInput("本地 Git 状态已变化，请处理当前操作后重试");
    policy?.assertCurrent();
    if (localHead && verifiedTree) {
      await this.cf.mergeVerifiedTree(localHead, remoteHead, verifiedTree);
      return true;
    }
    try {
      await this.git.run([
        "-c",
        `user.name=${this.identity.name}`,
        "-c",
        `user.email=${this.identity.email}`,
        "merge",
        "--no-edit",
        "--no-overwrite-ignore",
        ...(fastForward ? ["--ff-only"] : []),
        remoteHead,
      ]);
      return true;
    } catch {
      const files = (
        await this.git.run(["diff", "--name-only", "--diff-filter=U", "-z"]).catch(() => ({ stdout: "" }))
      ).stdout
        .split("\0")
        .filter(Boolean);
      await this.git.run(["merge", "--abort"]).catch(() => undefined);
      if (!files.length)
        throw new HuhuError("INTERNAL", "无法合并远端变更：本地有未提交且会被覆盖的文件，请先处理这些文件", {
          retryable: false,
        });
      throw new HuhuError("GIT_CONFLICT", `同步冲突：${files.join("、")}`, { details: { files } });
    }
  }

  /** 同步一次：follow = 只拉取；full = 拉取后推送。冲突 → 回退合并、状态 conflict，抛 GIT_CONFLICT（附冲突文件）。 */
  run(
    mode: "pull" | "push" | "sync",
    signal?: AbortSignal,
    expected?: SyncTarget,
    check?: () => void,
  ): Promise<{ pulled: boolean; pushed: boolean; committed: boolean }> {
    return this.exclusive(() => this.runLocked(mode, this.signal(signal), undefined, undefined, expected, check));
  }

  runAutomatic(
    mode: "pull" | "sync",
    isCurrent: () => boolean,
    repair?: VersioningAuth,
    planSignal?: AbortSignal,
    manual = false,
  ): Promise<boolean> {
    // 与配置保存共用队列，拿到执行权后再次确认当前修订。
    return this.exclusive(async () => {
      const stored = this.readConfig();
      const c = stored.config;
      const signal = this.signal(planSignal);
      if (
        !isCurrent() ||
        signal.aborted ||
        this.readOnly ||
        loadSession(this.root) ||
        (!manual && (c.mode === "off" || (mode === "sync" && c.mode !== "full")))
      )
        return false;
      if (!repair) {
        await this.runLocked(mode, signal, stored, undefined, undefined, () => {
          if (!isCurrent()) throw gitCancelled();
        });
      } else {
        const auth = await this.networkAuth(stored);
        if (
          !isCurrent() ||
          signal.aborted ||
          auth?.scope.target !== repair.target ||
          auth.scope.revision !== repair.revision ||
          auth.summary.state !== "configured"
        )
          return false;
        await this.runLocked(mode, signal, stored, auth, undefined, () => {
          if (!isCurrent()) throw gitCancelled();
        });
      }
      return true;
    });
  }

  private async runLocked(
    mode: "pull" | "push" | "sync",
    signal: AbortSignal,
    stored = this.readConfig(),
    preparedAuth?: NetworkAuth,
    expected?: SyncTarget,
    check?: () => void,
  ): Promise<{ pulled: boolean; pushed: boolean; committed: boolean }> {
    if (signal.aborted) throw gitCancelled();
    const c = stored.config;
    const fixedAuth = expected ? await this.assertToolTarget(stored, expected, signal) : undefined;
    check?.();
    await this.ready(c);
    try {
      if (expected) {
        await this.assertEffectiveRemote(c, signal);
        if (mode !== "pull") await this.assertEffectiveRemote(c, signal, true);
      }
      const auth = fixedAuth === undefined ? (preparedAuth ?? (await this.networkAuth(stored))) : fixedAuth;
      const policy = this.knowledgeSync?.();
      const candidate =
        mode === "pull"
          ? null
          : await this.withCandidateWrite(() =>
              this.safeGit.withLock(() => this.commitIncluded("HUHU 同步", c.exclude, policy)),
            );
      await this.network(c, auth, signal, undefined, Boolean(expected));
      const remoteRef = `refs/remotes/origin/${c.branch}`;
      const upstream = await this.head(remoteRef);
      if (signal.aborted) throw gitCancelled();
      if (candidate && (await this.head()) !== candidate.head)
        throw errors.invalidInput("本地 Git 提交已变化，请重新同步");
      if (!candidate && expected && (await this.head()) !== expected.head) throw errors.versionConflict("Git HEAD");
      const pulled =
        mode !== "push" &&
        upstream !== null &&
        (await this.withCandidateWrite(() =>
          this.safeGit.withLock(() => this.mergeRemote(remoteRef, upstream, policy)),
        ));
      let pushed = false;
      if (candidate) {
        const source = pulled ? await this.head() : candidate.head;
        if (!source) throw errors.invalidInput("没有可推送的 Git 提交");
        if (this.candidateValidation) {
          const issue = await this.validateCandidate(await gitTree(this.git, source));
          if (issue) throw errors.invalidInput(issue.reason, { files: issue.paths });
        }
        // Only subtract history known to be at the destination of the push.
        const fetchUrl = (await this.git.run(["remote", "get-url", "origin"])).stdout;
        const pushUrl = (await this.git.run(["remote", "get-url", "--push", "--all", "origin"])).stdout;
        await this.verifyOutbound(source, fetchUrl === pushUrl ? upstream : null, c.exclude, signal, policy);
        policy?.assertCurrent();
        await this.network(c, auth, signal, source, Boolean(expected));
        pushed = true;
      }
      this._status = { name: "idle", detail: "" };
      return { pulled, pushed, committed: candidate?.committed ?? false };
    } catch (e) {
      return this.track(e);
    }
  }

  // ---- 冲突解决 ----

  conflicts() {
    return this.cf.list();
  }

  conflictSummary() {
    const session = this.cf.session();
    if (!session) return null;
    const { id, createdAt, localHead, remoteHead, files } = session;
    return {
      id,
      createdAt,
      localHead,
      remoteHead,
      files: files
        .filter((file) => allowToolPath(file.path))
        .map((file) => ({ path: file.path, ...(file.summary ?? { kind: "unknown" as const, blocks: 0 }) })),
    };
  }

  conflictFile(p: string, expected?: ConflictTarget) {
    return this.exclusive(async () => {
      if (expected) {
        await this.assertConflict(expected);
        p = assertToolPath(this.root, p);
      }
      return this.cf.read(p);
    });
  }

  /** 放弃当前冲突会话（不改动任何文件；下次同步会重新检测）。 */
  cancelConflicts(expected?: ConflictTarget, check?: () => void): Promise<{ cancelled: boolean }> {
    return this.exclusive(async () => {
      this.requireWritable();
      if (expected) await this.assertConflict(expected);
      check?.();
      const cancelled = this.cf.cancel();
      this._status = { name: "idle", detail: "" };
      return { cancelled };
    });
  }

  /** 应用逐块选择，生成合并提交；之后 full 模式继续同步（推送失败不回退合并提交，只报告原因）。 */
  resolveConflicts(
    sessionId: string,
    resolutions: Resolution[],
    onSyncFailure?: (error: unknown) => void,
    expected?: ConflictTarget,
    check?: () => void,
  ): Promise<{ commit: string; pushed: boolean; syncError?: string }> {
    return this.exclusive(async () => {
      this.requireWritable();
      let target: SyncTarget | undefined;
      if (expected) {
        await this.assertConflict(expected);
        if (expected.sessionId !== sessionId) throw errors.versionConflict(expected.sessionId);
        resolutions = resolutions.map((r) => ({ ...r, path: assertToolPath(this.root, r.path) }));
        const stored = this.readConfig();
        if (stored.config.mode === "full") {
          const remote = toolRemote(stored.config.remote);
          if (!remote || this.cf.session()?.remoteRef !== `refs/remotes/origin/${stored.config.branch}`)
            throw errors.versionConflict(expected.remoteHead);
          const auth = await this.networkAuth(stored);
          target = {
            repositoryId: await new VaultGit(this.root).toolIdentity(),
            head: null,
            remote,
            branch: stored.config.branch,
            authRevision: auth?.scope.revision ?? null,
          };
        }
      }
      check?.();
      const commit = await this.withCandidateWrite(() =>
        this.safeGit.withLock(() => this.cf.resolve(sessionId, resolutions)),
      );
      this._status = { name: "idle", detail: "" };
      if (this.config().mode !== "full") return { commit, pushed: false };
      try {
        const r = await this.runLocked(
          "sync",
          this.signal(),
          undefined,
          undefined,
          target && { ...target, head: commit },
          check,
        );
        return { commit, pushed: r.pushed };
      } catch (e) {
        onSyncFailure?.(e);
        return { commit, pushed: false, syncError: e instanceof HuhuError ? e.code : "INTERNAL" };
      }
    });
  }
}
