import { randomUUID } from "node:crypto";
import path from "node:path";
import { HuhuError, errors } from "@huhu/contracts";
import { loadSession } from "./conflicts/session.js";
import type { GitRunner, GitResult } from "./git.js";
import { VaultGit } from "./repo.js";
import { httpTarget, isPlainSyncRemote, toolRemote } from "./remote-auth.js";
import { gitTree } from "./safe-git.js";
import type { SyncConfig, SyncConfigStore, StoredSyncConfig } from "./sync-config-store.js";
import type { KnowledgeSyncPolicy, SyncContent } from "./sync-content.js";
import {
  PushHeadApproval,
  syncOid,
  type HeadNetwork,
  type NetworkAuth,
  type PushHeadPreview,
  type PushHeadResult,
} from "./sync-contract.js";
import type { SyncTreeValidation } from "./sync.js";

type PushHeadOwner = {
  root: string;
  git: GitRunner;
  content: SyncContent;
  requireWritable(): void;
  readConfig(): StoredSyncConfig;
  configRevision(stored: StoredSyncConfig): string;
  toolConfig(): ReturnType<SyncConfigStore["toolConfig"]>;
  head(ref?: string): Promise<string | null>;
  networkAuth(stored: StoredSyncConfig): Promise<NetworkAuth | null>;
  network(
    config: SyncConfig,
    auth: NetworkAuth | null,
    signal: AbortSignal,
    source?: string,
    tool?: boolean,
    headNetwork?: HeadNetwork,
    beforeSend?: () => void | Promise<void>,
  ): Promise<GitResult>;
  knowledgeSync: () => KnowledgeSyncPolicy | undefined;
  validateCandidate(tree: Awaited<ReturnType<typeof gitTree>>): ReturnType<SyncTreeValidation["validate"]> | undefined;
  exclusive<T>(work: () => Promise<T>): Promise<T>;
  signal(signal?: AbortSignal): AbortSignal;
  markIdle(): void;
  track(error: unknown): never;
};

/** Exactly one approval per VaultSync. The original queue, lifetime, target
 * validation, network transport and status remain with their original owners. */
export class SyncPushHead {
  private approvedPushHead: { owner: string; approval: PushHeadApproval } | undefined;

  constructor(private readonly owner: PushHeadOwner) {}

  private pushHeadChanged(): HuhuError {
    return new HuhuError("VERSION_CONFLICT", "推送来源或远端目标已变化，请重新预览", { retryable: false });
  }

  private async pushHeadSource(signal: AbortSignal) {
    this.owner.requireWritable();
    signal.throwIfAborted();
    const stored = this.owner.readConfig();
    const { config } = stored;
    const revision = this.owner.configRevision(stored);
    if (!config.remote) throw errors.invalidInput("尚未配置推送远端");
    if (!isPlainSyncRemote(config.remote) || config.remote.startsWith("-") || /[\0\r\n]/.test(config.remote))
      throw errors.invalidInput("推送远端无效");
    // Workbench supports a local bare repository as well as the established HTTPS/SSH transports.
    if (!path.isAbsolute(config.remote) && !httpTarget(config.remote)) toolRemote(config.remote);
    await this.owner.git.run(["check-ref-format", "refs/heads/" + config.branch], { signal });
    if (loadSession(this.owner.root)) throw errors.invalidInput("请先处理当前同步冲突");
    const repositoryId = await new VaultGit(this.owner.root).toolIdentity();
    if ((await this.owner.git.run(["rev-parse", "--is-shallow-repository"], { signal })).stdout.trim() !== "false")
      throw errors.invalidInput("浅克隆无法核对全部待发送的历史，请先补全历史");
    const localBranch = (
      await this.owner.git.run(["symbolic-ref", "--short", "--quiet", "HEAD"], { signal, okCodes: [1] })
    ).stdout.trim();
    const head = await this.owner.head();
    if (!head || !localBranch) throw errors.invalidInput("当前分支没有可确认的 Git 提交");
    const auth = await this.owner.networkAuth(stored);
    if (revision !== this.owner.toolConfig().revision) throw this.pushHeadChanged();
    return { config, auth, revision, repositoryId, localBranch, head };
  }

  private matchesPushHead(
    expected: PushHeadApproval,
    source: Awaited<ReturnType<SyncPushHead["pushHeadSource"]>>,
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

  async readBranchSnapshot(
    config: SyncConfig,
    auth: NetworkAuth | null,
    active: AbortSignal,
    id: string = randomUUID(),
    priorOrigin?: string | null,
  ) {
    const upstream = await this.readPushHeadRemote({ config, auth }, id, active, priorOrigin);
    if (upstream && !(await this.owner.head(upstream))) {
      // Fetch only the required objects. No tracking ref, FETCH_HEAD, index or worktree update.
      await this.owner.network(config, auth, active, undefined, false, { id, operation: "hydrate", priorOrigin });
      if ((await this.owner.head(upstream)) !== upstream) throw errors.versionConflict("Git 远端");
    }
    return upstream;
  }

  private async readPushHeadRemote(
    source: { config: SyncConfig; auth: NetworkAuth | null },
    id: string,
    signal: AbortSignal,
    priorOrigin?: string | null,
  ): Promise<string | null> {
    const { stdout } = await this.owner.network(source.config, source.auth, signal, undefined, false, {
      id,
      operation: "read",
      priorOrigin,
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
      (await this.owner.git.run(["merge-base", "--is-ancestor", upstream, head], { signal, okCodes: [1] })).code !== 0
    )
      throw this.pushHeadChanged();
    const { stdout } = await this.owner.git.run(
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
    source: Awaited<ReturnType<SyncPushHead["pushHeadSource"]>>,
    upstream: string | null,
    signal: AbortSignal,
  ) {
    const policy = this.owner.knowledgeSync?.();
    const issue = await this.owner.validateCandidate(await gitTree(this.owner.git, source.head));
    if (issue) throw errors.invalidInput(issue.reason, { files: issue.paths });
    await this.owner.content.verifyOutbound(source.head, upstream, source.config.exclude, signal, policy, true);
    return policy;
  }

  previewPushHead(signal?: AbortSignal, check?: () => void, owner = "local"): Promise<PushHeadPreview> {
    return this.owner.exclusive(async () => {
      const active = this.owner.signal(signal);
      this.approvedPushHead = undefined;
      check?.();
      try {
        const source = await this.pushHeadSource(active);
        const id = randomUUID();
        const upstream = await this.readBranchSnapshot(source.config, source.auth, active, id);
        const commits = await this.pushHeadCommits(source.head, upstream, active);
        if (commits.length) await this.verifyPushHead(source, upstream, active);
        const paths = new Set<string>();
        for (const commit of commits) {
          const { stdout } = await this.owner.git.run(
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
        return this.owner.track(e);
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
    return this.owner.exclusive(async () => {
      try {
        const receipt = await this.inspectPushHeadLocked(approval, this.owner.signal(signal), check);
        this.owner.markIdle();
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
    return this.owner.exclusive(async () => {
      const active = this.owner.signal(signal);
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
          if (this.owner.toolConfig().revision !== approval.revision) throw this.pushHeadChanged();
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
          await this.owner.network(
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
          this.owner.markIdle();
          return receipt;
        } catch {
          throw this.unknownPushHead(approval);
        }
      } catch (e) {
        return this.owner.track(e);
      }
    });
  }
}
