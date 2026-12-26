import { appendFileSync, mkdirSync } from "node:fs";
import { readAuditTail } from "./audit-tail.js";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { HuhuError, errors, newId } from "@huhu/contracts";
import type { Client } from "ssh2";
import type { WebSessionPrincipal } from "@huhu/kernel";
import type {
  ConnectionStatus,
  HostKeyPrompt,
  KnownHostAuthority,
  KnownHostKey,
  SshAuthenticationPrompt,
} from "../shared/trust.js";
import { agentAuth, type ManagedHost } from "./host-configurations.js";
import { workspaceTarget } from "./workspace-target.js";
import type { ReconnectProgress } from "../shared/preferences.js";
import type { DraftConnectionResult } from "../shared/draft-connection.js";
import type { QuickEndpoint } from "../shared/quick-connection.js";
import type {
  AuditEntry,
  ExternalAudit,
  SshDeps,
  Conn,
  WorkspaceRecovery,
  ReconnectPlan,
  Attempt,
  PublicAuthenticationPrompt,
  DialResult,
  ForwardOwner,
  ForwardLease,
  MonitorConnection,
  ShellInfo,
} from "./manager-types.js";
import { SshDialer } from "./ssh-dialer.js";
import { SshChannels } from "./ssh-channels.js";
import { describeHost, isQuickHost } from "./manager-types.js";
export type {
  AuditEntry,
  SshDeps,
  PublicAuthenticationPrompt,
  PrivilegedFileLease,
  SftpSource,
  ForwardLease,
  MonitorConnection,
  ShellInfo,
} from "./manager-types.js";
export { keyTypeOf } from "./connection-hop.js";

const auditOwner = (vaultInstance: string, owner: string) =>
  createHash("sha256")
    .update(JSON.stringify([vaultInstance, owner]))
    .digest("hex");

const quickHostId = (id: string) => `host-quick-${id}`;

/** 连接管理：逐跳连接、逐跳主机密钥确认、认证、Exec、审计。 */
export class SshManager extends SshChannels {
  private reconnectPlans = new Map<string, ReconnectPlan>();
  private quick = new Map<string, { shellId?: string }>();
  private readonly dialer: SshDialer;

  constructor(d: SshDeps) {
    super(d);
    this.dialer = new SshDialer(d, this.conns, this.fileOrigins);
  }

  // ---- 审计（不含凭据）----
  protected audit(e: Omit<AuditEntry, "at"> | Omit<ExternalAudit, "at">, directory = this.d.auditDir): void {
    if (isQuickHost(e.hostId)) return;
    const at = this.d.now().toISOString();
    mkdirSync(directory, { recursive: true });
    appendFileSync(path.join(directory, `${at.slice(0, 7)}.ndjson`), JSON.stringify({ at, ...e }) + "\n");
  }

  recordExternalAudit(
    owner: string,
    binding: { hostId: string; routeRevision: string },
    action: "connect" | "exec",
    result: AuditEntry["result"],
  ): void {
    const journal = this.d.externalAudit;
    if (!journal) return;
    try {
      const { hostId, routeRevision } = binding;
      this.audit(
        { hostId, action, result, detail: "", owner: auditOwner(journal.vaultInstance, owner), routeRevision },
        journal.directory,
      );
    } catch {
      // Failing to write audit metadata must not change the connection or job result.
    }
  }

  auditList(hostId?: string, limit = 200, signal?: AbortSignal): Promise<AuditEntry[]> {
    return readAuditTail<AuditEntry>(
      this.auditMonth(this.d.auditDir),
      limit,
      (entry) => !hostId || entry.hostId === hostId,
      signal,
    );
  }

  async externalAuditList(
    owner: string,
    initialRoutes: ReadonlyMap<string, { routeRevision: string }>,
    hostId: string | undefined,
    limit: number,
    currentRoutes: () => ReadonlyMap<string, { routeRevision: string }>,
    signal: AbortSignal,
  ): Promise<AuditEntry[]> {
    const journal = this.d.externalAudit;
    if (!journal) return [];
    const ownerId = auditOwner(journal.vaultInstance, owner);
    const allowed = (entry: ExternalAudit, routes: ReadonlyMap<string, { routeRevision: string }>) => {
      if ((hostId !== undefined && entry.hostId !== hostId) || entry.owner !== ownerId) return false;
      const route = routes.get(entry.hostId);
      return route !== undefined && route.routeRevision === entry.routeRevision;
    };
    const entries = await readAuditTail<ExternalAudit>(
      this.auditMonth(journal.directory),
      limit,
      (entry) => allowed(entry, initialRoutes),
      signal,
    );
    // This read now yields. A route/credential authority lost during I/O must
    // not reveal a row selected under the earlier, more permissive snapshot.
    signal.throwIfAborted();
    const finalRoutes = currentRoutes();
    return entries
      .filter((entry) => allowed(entry, finalRoutes))
      .map(({ at, action, result, hostId }) => ({ at, action, result, hostId, detail: "" }));
  }

  private auditMonth(directory: string): string {
    return path.join(directory, `${this.d.now().toISOString().slice(0, 7)}.ndjson`);
  }

  isConnected(hostId: string): boolean {
    return this.conns.has(hostId);
  }

  hasWorkbenchConnection(hostId: string): boolean {
    return (
      [...this.conns.values()].some((connection) => connection.hostId === hostId) ||
      [...this.dialer.connecting.values()].some(({ attempt }) => attempt.hostId === hostId)
    );
  }

  connectionStatuses(): ConnectionStatus[] {
    return [...this.dialer.statuses]
      .filter(([, { hostId }]) => !isQuickHost(hostId))
      .map(([slot, status]) => {
        const reconnect = this.reconnectStatus(slot);
        return reconnect ? { ...status, reconnect } : status;
      });
  }

  reconnectStatus(slot: string): ReconnectProgress | undefined {
    return this.reconnectPlans.get(slot)?.progress;
  }

  knownHosts(): KnownHostKey[] {
    return this.dialer.known.list();
  }

  forgetHostKey(key: KnownHostKey, assertCurrent?: () => void): Promise<void> {
    return this.dialer.known.forget(key, assertCurrent);
  }

  knownAuthorities() {
    return this.dialer.known.authorities();
  }

  addHostAuthority(
    host: Pick<ManagedHost, "host" | "port">,
    publicKey: string,
    revision: string | null,
    signal: AbortSignal,
  ) {
    return this.dialer.known.addAuthority(host.host, host.port, publicKey, revision, signal);
  }

  removeHostAuthority(authority: KnownHostAuthority, revision: string | null, signal: AbortSignal) {
    return this.dialer.known.removeAuthority(authority, revision, signal);
  }

  /** 只消费当前连接和跳的待答项。旧调用者使用唯一 attemptId + hop。 */
  decide(attemptId: string, hop: number, accept: boolean, promptId?: string, remember = true): boolean {
    const attempt = this.dialer.attempts.get(attemptId);
    if (attempt?.publicProbe) return false;
    return this.answerPrompt(attempt, hop, accept, promptId, remember);
  }

  decidePublicProbe(attemptId: string, hop: number, promptId: string, accept: boolean): boolean {
    const attempt = this.dialer.attempts.get(attemptId);
    if (!attempt?.publicProbe) return false;
    attempt.publicProbe.validate();
    return this.answerPrompt(attempt, hop, accept, promptId, false);
  }

  decideAuthentication(
    attemptId: string,
    hop: number,
    promptId: string,
    answers: string[] | null,
    cancel = false,
  ): boolean {
    const attempt = this.dialer.attempts.get(attemptId);
    const pending = attempt?.authentication;
    if (
      !attempt ||
      attempt.signal.aborted ||
      pending?.prompt.hop !== hop ||
      pending.prompt.promptId !== promptId ||
      (pending.prompt.expiresAt && Date.parse(pending.prompt.expiresAt) <= Date.now())
    )
      return false;
    if (answers !== null) {
      if (pending.prompt.recovery) {
        const [method, password] = answers;
        if (
          !(method === "keyboard-interactive" && answers.length === 1) &&
          !(method === "password" && answers.length === 2 && password)
        )
          return false;
      } else if (
        answers.length !== pending.prompt.questions.length ||
        (pending.prompt.method === "password" && !answers[0])
      )
        return false;
    }
    attempt.authentication = undefined;
    pending.answer(answers, cancel);
    return true;
  }

  private answerPrompt(
    attempt: Attempt | undefined,
    hop: number,
    accept: boolean,
    promptId: string | undefined,
    remember: boolean,
  ): boolean {
    const pending = attempt?.pending;
    if (
      !attempt ||
      attempt.signal.aborted ||
      pending?.prompt.hop !== hop ||
      (promptId === undefined ? attempt.requirePromptId : pending.prompt.promptId !== promptId)
    )
      return false;
    attempt.pending = undefined;
    pending.answer(accept, remember);
    return true;
  }

  respondPublicAuthentication(attemptId: string, promptId: string, hop: number, responses: string[] | null): boolean {
    const attempt = this.dialer.attempts.get(attemptId);
    const pending = attempt?.publicAuthentication;
    if (
      !attempt?.publicProbe ||
      attempt.signal.aborted ||
      !pending ||
      pending.prompt.promptId !== promptId ||
      pending.prompt.hop !== hop ||
      Date.parse(pending.prompt.expiresAt) <= Date.now()
    )
      return false;
    const count = pending.prompt.method === "password" ? 1 : pending.prompt.prompts.length;
    if (responses && responses.length !== count) throw errors.invalidInput("SSH 认证响应数量不匹配");
    attempt.publicProbe.validate();
    attempt.publicAuthentication = undefined;
    pending.answer(responses);
    return true;
  }

  openExternalConnection(
    chain: ManagedHost[],
    signal: AbortSignal,
    validate: () => void,
    report: (status: ConnectionStatus, code?: HuhuError["code"]) => void,
    challenge: (prompt: PublicAuthenticationPrompt) => void,
  ) {
    const id = newId("cap").replace("cap", "att");
    const hostId = chain.at(-1)!.id;
    const attempt: Attempt = {
      id,
      hostId,
      signal,
      requirePromptId: true,
      report,
      publicProbe: { validate, challenge },
    };
    this.dialer.attempts.set(id, attempt);
    const opened: Client[] = [];
    const close = () => {
      signal.removeEventListener("abort", close);
      for (const client of opened.splice(0).reverse()) {
        client.off("close", close);
        client.end();
      }
    };
    signal.addEventListener("abort", close, { once: true });
    const ready = Promise.resolve()
      .then(() => this.dialer.dialChain(chain, attempt, opened))
      .then((client) => {
        signal.throwIfAborted();
        validate();
        for (const hop of opened) hop.once("close", close);
        report({ hostId, attemptId: id, state: "connected" });
        return client;
      })
      .catch((error: unknown) => {
        close();
        if (attempt.changed) report({ hostId, attemptId: id, state: "key-changed", prompt: attempt.changed });
        else {
          const hop = error instanceof HuhuError ? error.details?.hop : undefined;
          report(
            {
              hostId,
              attemptId: id,
              state: "failed",
              message: "SSH 连接核验失败",
              ...(typeof hop === "number" && { hop }),
            },
            error instanceof HuhuError ? error.code : undefined,
          );
        }
        throw error;
      })
      .finally(() => this.dialer.attempts.delete(id));
    return { attemptId: id, ready };
  }

  /** 同一主机的并发 connect 合并为一次，避免产生被遗弃的重复连接。 */
  async connect(hostId: string, signal?: AbortSignal): Promise<{ attemptId: string }> {
    const { attemptId } = await this.begin(hostId, signal).promise;
    return { attemptId };
  }

  /** 桌面工作台切换页面时，已发起的连接仍由 Engine 持有。 */
  start(hostId: string): { attemptId: string } {
    const { attempt, promise } = this.begin(hostId, AbortSignal.timeout(5 * 60_000), true);
    void promise.catch(() => undefined); // 终态由连接快照读取。
    return { attemptId: attempt.id };
  }

  startQuick(
    id: string,
    endpoint: QuickEndpoint,
    password?: string,
    options?: { authKind?: "password" | "agent"; jumpHostIds?: string[]; routeDisabled?: boolean },
  ): { hostId: string } {
    const hostId = quickHostId(id);
    if (this.quick.has(hostId)) return { hostId };
    if (this.dialer.connecting.has(hostId)) throw errors.versionConflict("上一次临时连接正在关闭");
    const host: ManagedHost = {
      ...endpoint,
      id: hostId,
      name: `${endpoint.user}@${endpoint.host}`,
      revision: randomUUID(),
      configId: randomUUID(),
      jumpHostIds: options?.jumpHostIds ?? [],
      ...(options?.routeDisabled && { routeDisabled: true }),
      tags: [],
      auth: { kind: options?.authKind ?? "password", source: "ssh" },
      authState: {},
      configured: true,
    };
    const session: { shellId?: string } = {};
    this.quick.set(hostId, session);
    const auth = host.auth.kind === "agent" ? agentAuth() : password ? { password } : {};
    const { promise, attempt } = this.begin(hostId, AbortSignal.timeout(5 * 60_000), true, undefined, { host, auth });
    void promise
      .then(async ({ connection }) => {
        if (this.quick.get(hostId) !== session) return;
        const shell = await this.openShell(hostId, undefined, connection, () =>
          queueMicrotask(() => {
            if (this.quick.get(hostId) === session) this.closeQuick(id);
          }),
        );
        if (this.quick.get(hostId) !== session) {
          this.closeShell(shell.id);
          this.shells.delete(shell.id);
          return;
        }
        session.shellId = shell.id;
        this.dialer.update({ hostId, attemptId: attempt.id, state: "connected", route: connection.route });
      })
      .catch((error: unknown) => {
        if (this.quick.get(hostId) !== session || this.dialer.statuses.get(hostId)?.state !== "connected") return;
        this.drop(hostId);
        this.dialer.update({
          hostId,
          attemptId: attempt.id,
          state: "failed",
          message: error instanceof HuhuError ? error.message : "无法打开临时终端",
        });
      });
    return { hostId };
  }

  quickStatus(id: string) {
    const hostId = quickHostId(id);
    const session = this.quick.get(hostId);
    const status = this.dialer.statuses.get(hostId);
    return session && status ? { status, ...(session.shellId && { shellId: session.shellId }) } : null;
  }

  writeQuick(id: string, bytes: Buffer) {
    const shellId = this.quick.get(quickHostId(id))?.shellId;
    const shell = shellId && this.shells.get(shellId);
    if (!shell || shell.state !== "running") throw new HuhuError("SSH_DISCONNECTED", "当前临时终端已关闭");
    if (shell.channel.writableLength + bytes.length > 64 * 1024) throw errors.invalidInput("SSH 终端输入缓冲区已满");
    shell.directory?.input(bytes);
    shell.channel.write(bytes);
  }

  isQuickAttempt(attemptId: string): boolean {
    return Boolean(this.dialer.attempts.get(attemptId)?.quick);
  }

  closeQuick(id: string): boolean {
    const hostId = quickHostId(id);
    const session = this.quick.get(hostId);
    if (!session) return false;
    this.quick.delete(hostId);
    this.forgetConnection(hostId);
    if (session.shellId) this.shells.delete(session.shellId);
    return true;
  }

  private begin(
    hostId: string,
    signal?: AbortSignal,
    requirePromptId = false,
    expectedTarget?: string,
    quick?: Attempt["quick"],
    reconnectRoute?: string,
    owner?: { slot: string; purpose: NonNullable<Attempt["purpose"]> },
  ) {
    if (this.dialer.disposed) throw new HuhuError("SSH_DISCONNECTED", "SSH 连接所属 Vault 已关闭");
    const slot = owner?.slot ?? hostId;
    if (!reconnectRoute) this.cancelReconnect(slot);
    const running = this.dialer.connecting.get(slot);
    if (running) {
      if (!expectedTarget) running.direct = true;
      return running;
    }
    const abort = new AbortController();
    const attempt: Attempt = {
      id: newId("cap").replace("cap", "att"),
      hostId,
      signal: signal ? AbortSignal.any([signal, abort.signal]) : abort.signal,
      requirePromptId,
      ...owner,
      ...(expectedTarget && { expectedTarget }),
      ...(quick && { quick }),
      ...(reconnectRoute && { reconnectRoute }),
    };
    const promise = Promise.resolve()
      .then(() => this.doConnect(attempt))
      .finally(() => {
        if (this.dialer.connecting.get(slot)?.attempt === attempt) this.dialer.connecting.delete(slot);
        this.dialer.attempts.delete(attempt.id);
        delete attempt.quick;
      });
    const created = { attempt, abort, promise, direct: !expectedTarget, workspaces: 0 };
    this.dialer.connecting.set(slot, created);
    this.dialer.attempts.set(attempt.id, attempt);
    this.dialer.update({ hostId, attemptId: attempt.id, state: "connecting" });
    return created;
  }

  private async doConnect(attempt: Attempt): Promise<DialResult> {
    const { hostId, id: attemptId, signal } = attempt;
    const slot = attempt.slot ?? hostId;
    const current = () => this.dialer.statuses.get(slot)?.attemptId === attemptId;
    const opened: Client[] = [];
    let stage: { hop: number; server: HostKeyPrompt["server"] } | undefined;
    const closeOpened = () => {
      for (const client of opened.toReversed()) {
        if (this.dialer.disposed) client.destroy();
        else client.end();
      }
    };
    signal.addEventListener("abort", closeOpened, { once: true });
    try {
      const hosts = attempt.quick
        ? [...(attempt.quick.host.jumpHostIds.length ? await this.d.hosts.list() : []), attempt.quick.host]
        : await this.d.hosts.list();
      if (!hosts.some((host) => host.id === hostId)) {
        if (current()) this.dialer.statuses.delete(slot);
        throw errors.notFound("SSH 主机不存在");
      }
      const chain = this.dialer.route(hostId, hosts);
      attempt.routeTarget = workspaceTarget(chain);
      if (attempt.expectedTarget && attempt.routeTarget !== attempt.expectedTarget)
        throw new HuhuError("VERSION_CONFLICT", "绑定的 SSH 主机、账户或跳板身份已变更");
      if (signal.aborted) throw new HuhuError("SSH_DISCONNECTED", "SSH 连接已取消");
      const target = chain[chain.length - 1]!;
      const outbound = this.d.outbound?.resolve(target);
      if (outbound) attempt.outbound = outbound;
      const routeIdentity = this.dialer.routeIdentity(chain, outbound);
      if (attempt.reconnectRoute && attempt.reconnectRoute !== routeIdentity)
        throw new HuhuError("VERSION_CONFLICT", "原 SSH 路由已变更，自动重连已停止");
      const existing = this.conns.get(slot);
      if (existing?.routeIdentity === routeIdentity) {
        existing.attemptId = attemptId;
        existing.reconnected = false;
        const connectionId = this.fileOrigins.get(existing)?.connectionId;
        this.dialer.update({
          hostId,
          attemptId,
          state: "connected",
          route: existing.route,
          ...(connectionId && { connectionId }),
        });
        return { attemptId: "existing", connection: existing };
      }
      this.drop(slot);
      attempt.route = [];
      const client = await this.dialer.dialChain(chain, attempt, opened, (hop, host) => {
        stage = { hop, server: describeHost(host) };
      });
      if (signal.aborted) throw new HuhuError("SSH_DISCONNECTED", "SSH 连接已取消");
      const connection: Conn = {
        slot,
        hostId,
        attemptId,
        routeIdentity,
        clients: opened,
        target: client,
        route: [...attempt.route],
        reconnected: attempt.reconnectRoute !== undefined,
      };
      this.conns.set(slot, connection);
      const connectionId = newId("cap");
      this.fileOrigins.set(connection, {
        connectionId,
        hostId,
        name: target.name,
        host: target.host,
        user: target.user,
        port: target.port,
      });
      const lost = () => {
        if (this.conns.get(slot) !== connection) return;
        this.drop(slot);
        if (!isQuickHost(hostId) && !connection.reconnected && (!attempt.purpose || connection.recovery))
          this.scheduleReconnect(connection);
      };
      for (const hop of opened) hop.once("close", lost);
      this.audit({
        hostId,
        action: "connect",
        result: "ok",
        detail: `${target.user}@${target.host}:${target.port}（${chain.length - 1} 个跳板）`,
      });
      this.dialer.update({ hostId, attemptId, state: "connected", connectionId });
      return { attemptId, connection };
    } catch (e) {
      closeOpened();
      if (this.dialer.disposed) throw e;
      this.audit({ hostId, action: "connect", result: "failed", detail: e instanceof HuhuError ? e.code : "error" });
      if (current()) {
        if (stage) this.dialer.trace(attempt, stage.hop, "failed");
        if (attempt.changed)
          this.dialer.update({
            hostId,
            attemptId,
            state: "key-changed",
            prompt: attempt.changed,
            ...(this.dialer.connecting.get(attempt.slot ?? hostId)?.workspaces && { workspace: true as const }),
          });
        else
          this.dialer.update({
            hostId,
            attemptId,
            state: "failed",
            message: e instanceof HuhuError ? e.message : "SSH 连接失败",
            ...stage,
          });
      }
      throw e;
    } finally {
      signal.removeEventListener("abort", closeOpened);
    }
  }

  testDraft(
    chain: ManagedHost[],
    authenticate: NonNullable<Attempt["draft"]>["authenticate"],
    callerSignal: AbortSignal,
    validate?: () => void,
  ): Promise<DraftConnectionResult> {
    return this.dialer.testDraft(chain, authenticate, callerSignal, validate);
  }

  async acquireForward(
    hostId: string,
    boundTarget: string,
    signal: AbortSignal,
    notify: ForwardOwner,
    originalRoute?: string,
  ): Promise<ForwardLease> {
    return this.dialer.acquireTransport("forward", hostId, signal, notify, boundTarget, originalRoute);
  }

  async acquireMonitor(hostId: string, signal: AbortSignal, notify: ForwardOwner): Promise<MonitorConnection> {
    const lease = await this.dialer.acquireTransport("monitor", hostId, signal, notify);
    return {
      id: lease.id,
      client: lease.client,
      routeIdentity: lease.routeIdentity,
      release: lease.release,
      onClose: (closed) => {
        lease.client.once("close", closed);
        return () => lease.client.off("close", closed);
      },
    };
  }

  // ---- Shell ----
  workspacePrompt(slot: string, target: string): HostKeyPrompt | undefined {
    const status = this.dialer.statuses.get(slot);
    return status?.state === "waiting" && this.dialer.attempts.get(status.attemptId)?.routeTarget === target
      ? status.prompt
      : undefined;
  }

  workspaceAuthentication(slot: string, target: string): SshAuthenticationPrompt | undefined {
    const status = this.dialer.statuses.get(slot);
    return status?.state === "auth-waiting" && this.dialer.attempts.get(status.attemptId)?.routeTarget === target
      ? status.authPrompt
      : undefined;
  }

  async openWorkspaceShell(
    pane: { hostId: string; target: string; loginCommand?: string | undefined },
    request: AbortSignal,
    onEnd: () => void,
    slot = pane.hostId,
    options: { recovery?: WorkspaceRecovery; recoveryRoute?: string; webOwner?: WebSessionPrincipal } = {},
  ): Promise<ShellInfo> {
    const { hostId, target, loginCommand } = pane;
    const { recovery, recoveryRoute, webOwner } = options;
    if (webOwner && isQuickHost(hostId)) throw errors.permissionDenied("快速 SSH 终端");
    const signal = webOwner ? AbortSignal.any([request, webOwner.signal]) : request;
    const chain = this.dialer.route(hostId, await this.d.hosts.list());
    const bindingChanged = () => new HuhuError("VERSION_CONFLICT", "绑定的 SSH 主机、账户或跳板身份已变更");
    if (workspaceTarget(chain) !== target) throw bindingChanged();
    signal.throwIfAborted();
    const owner = slot === hostId ? undefined : { slot, purpose: "pane" as const };
    const dial = this.begin(hostId, owner ? signal : undefined, true, target, undefined, recoveryRoute, owner);
    dial.workspaces++;
    const status = this.dialer.statuses.get(slot);
    if (
      status?.attemptId === dial.attempt.id &&
      (status.state === "waiting" || status.state === "key-changed" || status.state === "auth-waiting") &&
      !status.workspace
    )
      this.dialer.update({ ...status, workspace: true });
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      if (--dial.workspaces === 0 && !dial.direct && this.dialer.connecting.get(slot) === dial && !this.conns.has(slot))
        dial.abort.abort();
    };
    signal.addEventListener("abort", release, { once: true });
    let connection: Conn;
    try {
      ({ connection } = await dial.promise);
    } finally {
      signal.removeEventListener("abort", release);
      release();
    }
    if (
      connection.routeIdentity !== this.dialer.routeIdentity(chain) ||
      workspaceTarget(this.dialer.route(hostId, await this.d.hosts.list())) !== target
    )
      throw bindingChanged();
    signal.throwIfAborted();
    const shell = await this.openShell(hostId, undefined, connection, onEnd, !loginCommand);
    this.finishWorkbenchShell(shell, signal, webOwner);
    if (owner && recovery) connection.recovery = recovery;
    if (loginCommand) {
      const rec = this.shells.get(shell.id);
      if (rec?.state === "running") rec.channel.write(loginCommand + "\r");
    }
    return shell;
  }

  private drop(slot: string): void {
    const connection = this.conns.get(slot);
    if (!connection) return;
    this.conns.delete(slot);
    for (const shell of this.shells.values()) {
      if (this.shellConnections.get(shell) === connection) this.endShell(shell);
    }
    for (const client of connection.clients.toReversed()) {
      if (this.dialer.disposed) client.destroy();
      else client.end();
    }
    const { hostId, attemptId } = connection;
    if (this.dialer.statuses.get(slot)?.attemptId === attemptId)
      this.dialer.update({ hostId, attemptId, state: "disconnected" }, slot);
    if (!this.dialer.disposed) this.d.onConnectionRemoved?.();
  }

  newPaneSlot(hostId: string): string {
    return this.d.connectionPreferences?.().shareConnections === false ? newId("cap") : hostId;
  }

  closeOwnedConnection(slot: string): void {
    const dial = this.dialer.connecting.get(slot);
    if (dial) {
      this.dialer.connecting.delete(slot);
      dial.abort.abort();
    }
    this.cancelReconnect(slot);
    this.drop(slot);
    const status = this.dialer.statuses.get(slot);
    if (status) {
      this.dialer.statuses.delete(slot);
      if (!this.dialer.disposed)
        this.d.publish("ssh.connectionChanged", { hostId: status.hostId, state: "disconnected" });
    }
  }

  retainFileConnection(hostId: string, connectionId: string): () => void {
    const connection = this.findConnection(hostId, connectionId);
    if (!connection || connection.slot === hostId) return () => undefined;
    connection.fileHolders = (connection.fileHolders ?? 0) + 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      connection.fileHolders!--;
      if (connection.fileHolders === 0 && connection.ownerReleased && this.conns.get(connection.slot) === connection)
        this.closeOwnedConnection(connection.slot);
    };
  }

  releaseOwnedConnection(slot: string): void {
    const connection = this.conns.get(slot);
    if (!connection?.fileHolders) return this.closeOwnedConnection(slot);
    connection.ownerReleased = true;
    delete connection.recovery;
    this.cancelReconnect(slot);
  }

  async openFileConnection(hostId: string, signal: AbortSignal) {
    const slot = newId("cap");
    const close = () => this.releaseOwnedConnection(slot);
    try {
      const { connection } = await this.begin(hostId, signal, true, undefined, undefined, undefined, {
        slot,
        purpose: "files",
      }).promise;
      signal.throwIfAborted();
      return { origin: this.fileOrigins.get(connection)!, close };
    } catch (error) {
      close();
      throw error;
    }
  }

  async openWorkbenchShell(
    hostId: string,
    size: { cols: number; rows: number },
    signal: AbortSignal,
    webOwner?: WebSessionPrincipal,
  ): Promise<ShellInfo> {
    const active = webOwner ? AbortSignal.any([signal, webOwner.signal]) : signal;
    if (webOwner && isQuickHost(hostId)) throw errors.permissionDenied("快速 SSH 终端");
    if (this.d.connectionPreferences?.().shareConnections !== false) {
      if (!webOwner) return this.openShell(hostId, size);
      active.throwIfAborted();
      return this.finishWorkbenchShell(await this.openShell(hostId, size), active, webOwner);
    }
    const slot = newId("cap");
    try {
      const { connection } = await this.begin(hostId, active, true, undefined, undefined, undefined, {
        slot,
        purpose: "shell",
      }).promise;
      active.throwIfAborted();
      const shell = await this.openShell(hostId, size, connection, () => this.releaseOwnedConnection(slot));
      return this.finishWorkbenchShell(shell, active, webOwner);
    } catch (error) {
      this.closeOwnedConnection(slot);
      throw error;
    }
  }

  private scheduleReconnect(connection: Conn): void {
    const preferences = this.d.connectionPreferences?.();
    if (this.dialer.disposed || !preferences?.autoReconnect) return;
    const { hostId, slot, routeIdentity, recovery } = connection;
    if (this.reconnectPlans.has(slot)) return;
    const { attempts, intervalSec, maxDelaySec } = preferences.reconnect;
    const plan: ReconnectPlan = {
      connection,
      cancel: new AbortController(),
      progress: { attempt: 1, total: attempts, nextAt: null },
    };
    this.reconnectPlans.set(slot, plan);
    const current = () => this.reconnectPlans.get(slot) === plan;
    const notify = () =>
      this.d.publish("ssh.connectionChanged", {
        hostId,
        state: this.dialer.statuses.get(slot)?.state ?? "disconnected",
      });
    const finish = () => {
      this.reconnectPlans.delete(slot);
      notify();
    };
    const schedule = (attempt: number) => {
      const delay = Math.min(maxDelaySec, intervalSec * 2 ** (attempt - 1)) * 1000;
      plan.progress = { attempt, total: attempts, nextAt: new Date(this.d.now().getTime() + delay).toISOString() };
      // oxlint-disable-next-line huhu-scheduling/no-private-periodic-timer -- 仅恢复已断开的连接，受最大尝试次数与取消信号限制。
      plan.timer = setTimeout(() => void dial(attempt), delay);
      plan.timer.unref();
      notify();
    };
    const dial = async (attempt: number) => {
      if (!current()) return;
      if (!this.d.connectionPreferences?.().autoReconnect || this.conns.has(slot) || this.dialer.connecting.has(slot)) {
        finish();
        return;
      }
      plan.progress = { ...plan.progress, nextAt: null };
      const signal = AbortSignal.any([plan.cancel.signal, AbortSignal.timeout(90_000)]);
      try {
        if (recovery) await recovery.reopen(routeIdentity, signal);
        else await this.begin(hostId, signal, true, undefined, undefined, routeIdentity).promise;
        if (current()) finish();
      } catch (error) {
        if (!current()) return;
        if (recovery) this.drop(slot);
        const retryable =
          error instanceof HuhuError && (error.code === "SSH_DISCONNECTED" || error.code === "SSH_TIMEOUT");
        if (retryable && attempt < attempts && this.d.connectionPreferences?.().autoReconnect) {
          schedule(attempt + 1);
        } else {
          finish();
          recovery?.failed(error);
        }
      }
    };
    schedule(1);
  }

  cancelReconnect(slot: string): boolean {
    const plan = this.reconnectPlans.get(slot);
    if (!plan) return false;
    this.reconnectPlans.delete(slot);
    clearTimeout(plan.timer);
    plan.cancel.abort();
    const dial = this.dialer.connecting.get(slot);
    if (dial?.attempt.reconnectRoute) {
      this.dialer.connecting.delete(slot);
      dial.abort.abort();
    }
    if (plan.connection.recovery) this.drop(slot);
    if (!this.conns.has(slot)) {
      const { hostId, attemptId } = plan.connection;
      this.dialer.update({ hostId, attemptId, state: "disconnected" }, slot);
    }
    return true;
  }

  disconnect(hostId: string): void {
    this.cancelReconnect(hostId);
    this.dialer.connecting.get(hostId)?.abort.abort();
    if (this.conns.has(hostId)) {
      this.drop(hostId);
      this.audit({ hostId, action: "disconnect", result: "ok", detail: "" });
    }
  }

  forgetConnection(hostId: string): void {
    this.disconnect(hostId);
    this.dialer.statuses.delete(hostId);
  }

  disposeAll(): void {
    if (this.dialer.disposed) return;
    this.dialer.disposed = true;
    for (const slot of this.reconnectPlans.keys()) this.cancelReconnect(slot);
    this.dialer.abortPending();
    for (const { controller } of this.transferring.values()) controller.abort();
    for (const slot of this.conns.keys()) this.drop(slot);
    this.dialer.attempts.clear();
    this.dialer.statuses.clear();
    this.shells.clear();
    this.quick.clear();
  }
}
