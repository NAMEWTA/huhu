import type { DraftConnectionResult } from "../shared/draft-connection.js";
import { HuhuError, errors, newId } from "@huhu/contracts";
import { Client, type ClientChannel } from "ssh2";
import type { ConnectionHop, ConnectionStatus, SshAuthenticationPrompt } from "../shared/trust.js";
import { KnownHosts, knownHostRouteScope } from "./known-hosts.js";
import type { ConnectionAuth, ManagedHost } from "./host-configurations.js";
import { connectionIdentity, routeForHost, workspaceTarget } from "./workspace-target.js";
import type { FileOrigin } from "../shared/files.js";
import { defaultVaultPreferences } from "../shared/preferences.js";
import type { z } from "zod";
import { outboundProxyVersion, summarizeOutboundProxy } from "./outbound-proxies.js";
import { sshRequest } from "./ssh-request.js";
import { dialShellRelay } from "./shell-relay.js";
import type { SshDeps, Conn, Attempt, DialResult, ForwardOwner, ForwardDial, ForwardLease } from "./manager-types.js";
import { connectHop } from "./connection-hop.js";
import { describeHost } from "./manager-types.js";

/** 每个资料库独立持有拨号尝试、信任记录与转发连接池。 */
export class SshDialer {
  disposed = false;
  private readonly drafts = new Set<AbortController>();
  readonly attempts = new Map<string, Attempt>();
  private readonly forwardDials = new Map<string, ForwardDial>();
  private readonly borrowedForwards = new WeakMap<Conn, Set<ForwardOwner>>();
  readonly statuses = new Map<string, ConnectionStatus>();
  readonly known: KnownHosts;
  readonly connecting = new Map<
    string,
    { attempt: Attempt; abort: AbortController; promise: Promise<DialResult>; direct: boolean; workspaces: number }
  >();
  constructor(
    readonly d: SshDeps,
    private readonly conns: ReadonlyMap<string, Conn>,
    private readonly fileOrigins: WeakMap<Conn, z.infer<typeof FileOrigin>>,
  ) {
    this.known = new KnownHosts(d.knownHostsFile, d.knownHostsFiles);
  }

  update(status: ConnectionStatus, slot?: string) {
    if (this.disposed) return;
    const attempt = this.attempts.get(status.attemptId);
    const key = slot ?? attempt?.slot ?? status.hostId;
    const route = status.route ?? attempt?.route;
    const purpose = attempt?.purpose ?? this.statuses.get(key)?.purpose;
    this.statuses.set(key, { ...status, ...(route && { route: [...route] }), ...(purpose && { purpose }) });
    const state =
      status.state === "key-changed" ? "failed" : status.state === "auth-waiting" ? "waiting" : status.state;
    this.d.publish("ssh.connectionChanged", { hostId: status.hostId, state });
  }

  trace(attempt: Attempt, hop: number, stage: ConnectionHop["stage"], auth?: ConnectionHop["auth"]) {
    const step = attempt.route?.[hop];
    if (!step || !attempt.route) return;
    const last = step.timeline.at(-1);
    const timeline =
      last?.stage === stage ? step.timeline : [...step.timeline.slice(-63), { stage, at: this.d.now().toISOString() }];
    attempt.route[hop] = { ...step, stage, timeline, ...(auth && { auth }) };
    if (this.statuses.get(attempt.slot ?? attempt.hostId)?.attemptId === attempt.id)
      this.update({ hostId: attempt.hostId, attemptId: attempt.id, state: "connecting" });
  }

  route(hostId: string, hosts: readonly ManagedHost[]): ManagedHost[] {
    return routeForHost(new Map(hosts.map((host) => [host.id, host])), hostId);
  }

  routeIdentity(chain: readonly ManagedHost[], outbound = this.d.outbound?.resolve(chain.at(-1)!)): string {
    const command = this.d.deviceProxy?.commands.read(chain.at(-1)!.id);
    return connectionIdentity(
      chain,
      command ? `command:${command.revision}` : outbound && outboundProxyVersion(outbound),
    );
  }

  async dialChain(
    chain: ManagedHost[],
    attempt: Attempt,
    opened: Client[],
    onHop?: (hop: number, host: ManagedHost) => void,
  ): Promise<Client> {
    const target = chain[chain.length - 1]!;
    const defaults = this.d.connectionPreferences?.() ?? defaultVaultPreferences.connection;
    const outbound = attempt.outbound ?? this.d.outbound?.resolve(target);
    const outboundVersion = outbound && outboundProxyVersion(outbound);
    const device = this.d.deviceProxy;
    const command = device?.commands.read(target.id);
    const validate = () => {
      (attempt.publicProbe?.validate ?? attempt.draft?.validate)?.();
      if (device?.commands.read(target.id)?.revision !== command?.revision)
        throw errors.versionConflict("本机 SSH ProxyCommand 批准已变更");
      if (command) {
        if (command.route !== device?.currentRoute(target.id))
          throw errors.invalidInput("SSH 路由已变更，请重新批准本机 ProxyCommand");
        return;
      }
      const current = this.d.outbound?.resolve(target);
      if ((current && outboundProxyVersion(current)) !== outboundVersion)
        throw errors.versionConflict("SSH 出站代理已更新");
    };
    attempt.validateRoute = validate;
    let socket: unknown;
    for (const [hop, host] of chain.entries()) {
      attempt.signal.throwIfAborted();
      onHop?.(hop, host);
      if (attempt.route) {
        const proxy =
          hop === 0
            ? command
              ? { source: "command" as const }
              : outbound && summarizeOutboundProxy(outbound)
            : undefined;
        attempt.route.push({
          ...describeHost(host),
          user: host.user,
          auth: host.keyId ? "key-library" : host.auth.kind,
          stage: "dialing",
          timeline: [],
          ...(proxy && { outboundProxy: proxy }),
          ...(hop > 0 && host.viaShell && { viaShell: true as const }),
        });
        this.trace(attempt, hop, "dialing");
      }
      if (command && attempt.publicProbe) throw errors.permissionDenied("本机 SSH ProxyCommand");
      validate();
      const client = new Client();
      opened.push(client);
      const authenticate = async (auth: ConnectionAuth) => {
        validate();
        const preferences = {
          connectTimeoutSec: host.connectTimeoutSec ?? defaults.connectTimeoutSec,
          keepaliveIntervalSec: host.keepaliveIntervalSec ?? defaults.keepaliveIntervalSec,
          keepaliveCountMax: host.keepaliveCountMax ?? defaults.keepaliveCountMax,
        };
        const proxy = this.d.outbound;
        const profile = outbound?.profile;
        const dial =
          device && command
            ? (signal: AbortSignal) => device.commands.dial(command, chain, signal, validate)
            : proxy && profile
              ? (signal: AbortSignal) => proxy.dial(profile, host, signal, validate)
              : undefined;
        const trustScope = knownHostRouteScope(chain, hop);
        if (hop !== 0 || !dial)
          return connectHop(this, client, host, target, hop, attempt, auth, socket, preferences, trustScope);
        this.trace(attempt, hop, "proxy");
        const deadline = AbortSignal.any([attempt.signal, AbortSignal.timeout(preferences.connectTimeoutSec * 1000)]);
        const stream = await dial(deadline);
        try {
          deadline.throwIfAborted();
          validate();
          this.trace(attempt, hop, "dialing");
          await connectHop(this, client, host, target, hop, attempt, auth, stream, preferences, trustScope);
        } catch (error) {
          stream.destroy();
          throw error;
        }
      };
      if (attempt.quick?.host.id === host.id) await authenticate(attempt.quick.auth);
      else if (attempt.draft && host === target) await attempt.draft.authenticate(authenticate);
      else {
        let started = false;
        try {
          await this.d.withManagedAuth(host, (auth) => {
            started = true;
            return authenticate(auth);
          });
        } catch (error) {
          if (
            started ||
            attempt.publicProbe ||
            attempt.report ||
            attempt.draft ||
            attempt.reconnectRoute ||
            !(error instanceof HuhuError) ||
            error.details?.reason !== "identity-file-unavailable"
          )
            throw error;
          const auth = await this.recoverIdentity(attempt, target, host, hop);
          const current = this.route(target.id, await this.d.hosts.list());
          if (
            current.length !== chain.length ||
            current.some((item, index) => item.id !== chain[index]?.id || item.revision !== chain[index]?.revision)
          ) {
            throw errors.versionConflict("SSH 主机或跳板配置已更新");
          }
          attempt.signal.throwIfAborted();
          this.trace(attempt, hop, "dialing", auth.password === undefined ? "keyboard-interactive" : "password");
          await authenticate(auth);
        }
      }
      client.setNoDelay(true);
      const next = chain[hop + 1];
      if (next) {
        validate();
        this.trace(attempt, hop, "forwarding");
        if (next.viaShell) {
          const timeout = (next.connectTimeoutSec ?? defaults.connectTimeoutSec) * 1000;
          socket = await dialShellRelay(client, next, AbortSignal.any([attempt.signal, AbortSignal.timeout(timeout)]));
        } else {
          const timeout = (next.connectTimeoutSec ?? defaults.connectTimeoutSec) * 1000;
          const deadline = AbortSignal.any([attempt.signal, AbortSignal.timeout(timeout)]);
          try {
            socket = await sshRequest<ClientChannel>(
              client,
              deadline,
              (done) => client.forwardOut("127.0.0.1", 0, next.host, next.port, done),
              (stream) => stream.destroy(),
            );
          } catch (error) {
            if (attempt.signal.aborted) throw new HuhuError("SSH_DISCONNECTED", "SSH 连接已取消", { details: { hop } });
            const reason = error instanceof HuhuError && error.code === "SSH_TIMEOUT";
            onHop?.(hop + 1, next);
            throw new HuhuError(
              reason ? "SSH_TIMEOUT" : "SSH_DISCONNECTED",
              `无法从第 ${hop + 1} 跳到达第 ${hop + 2} 跳`,
              { details: { hop: hop + 1 } },
            );
          }
        }
      }
      this.trace(attempt, hop, "connected");
    }
    return opened[opened.length - 1]!;
  }

  private recoverIdentity(
    attempt: Attempt,
    target: ManagedHost,
    host: ManagedHost,
    hop: number,
  ): Promise<ConnectionAuth> {
    const { id: attemptId, hostId, signal } = attempt;
    const prompt: SshAuthenticationPrompt = {
      promptId: newId("cap").replace("cap", "prompt"),
      attemptId,
      hop,
      target: describeHost(target),
      server: describeHost(host),
      name: "本机身份文件不可用",
      instructions: "可为此跳选择一次性密码或服务器交互认证。",
      recovery: "identity-file-unavailable",
      questions: [{ text: "一次性密码", echo: false }],
    };
    return new Promise((resolve, reject) => {
      const finish = (error?: HuhuError, auth: ConnectionAuth = {}) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        if (attempt.authentication?.prompt === prompt) attempt.authentication = undefined;
        if (error) reject(error);
        else resolve(auth);
      };
      const abort = () => finish(new HuhuError("SSH_DISCONNECTED", "已取消本机身份恢复", { details: { hop } }));
      const timer = setTimeout(
        () => finish(new HuhuError("SSH_TIMEOUT", "等待替代 SSH 凭据超时", { details: { hop } })),
        this.d.decisionTimeoutMs ?? 120_000,
      );
      if (signal.aborted) return abort();
      signal.addEventListener("abort", abort, { once: true });
      attempt.authentication = {
        prompt,
        answer: (answers) => {
          if (answers === null) return abort();
          finish(undefined, answers[0] === "password" ? { password: answers[1]! } : {});
        },
      };
      this.trace(attempt, hop, "answering");
      this.update({
        hostId,
        attemptId,
        state: "auth-waiting",
        authPrompt: prompt,
        ...(this.connecting.get(attempt.slot ?? hostId)?.workspaces && { workspace: true as const }),
      });
    });
  }

  /** A draft probe owns its transports and never registers them as Workbench connections. */
  async testDraft(
    chain: ManagedHost[],
    authenticate: NonNullable<Attempt["draft"]>["authenticate"],
    callerSignal: AbortSignal,
    validate?: () => void,
  ): Promise<DraftConnectionResult> {
    const lifetime = new AbortController();
    this.drafts.add(lifetime);
    const signal = AbortSignal.any([callerSignal, lifetime.signal, AbortSignal.timeout(30_000)]);
    const draft: NonNullable<Attempt["draft"]> = { authenticate, validate };
    const attempt: Attempt = { id: newId("cap"), hostId: chain.at(-1)!.id, signal, requirePromptId: true, draft };
    const opened: Client[] = [];
    let hop: number | undefined;
    const close = () => {
      for (const client of opened.toReversed()) client.destroy();
    };
    signal.addEventListener("abort", close, { once: true });
    try {
      await this.dialChain(chain, attempt, opened, (index) => {
        hop = index;
      });
      signal.throwIfAborted();
      validate?.();
      return { state: "authenticated" };
    } catch (error) {
      if (callerSignal.aborted || lifetime.signal.aborted) throw new HuhuError("SSH_DISCONNECTED", "测试连接已取消");
      validate?.();
      if (draft.reachable) return draft.reachable;
      return {
        state: "failed",
        ...(hop !== undefined && { hop }),
        message: signal.aborted ? "测试连接超时" : error instanceof HuhuError ? error.message : "测试连接失败",
      };
    } finally {
      this.drafts.delete(lifetime);
      signal.removeEventListener("abort", close);
      close();
    }
  }

  abortPending() {
    for (const draft of this.drafts) draft.abort();
    for (const { abort } of this.connecting.values()) abort.abort();
    for (const { abort } of this.forwardDials.values()) abort.abort();
  }

  async acquireTransport(
    scope: "forward" | "monitor",
    hostId: string,
    signal: AbortSignal,
    notify: ForwardOwner,
    boundTarget?: string,
    originalRoute?: string,
  ): Promise<ForwardLease> {
    const chain = this.route(hostId, await this.d.hosts.list());
    const stale = () =>
      new HuhuError(
        "VERSION_CONFLICT",
        scope === "forward" ? "转发规则所绑定的主机、账户或跳板配置已变更" : "监控的主机、账户或跳板配置已变更",
      );
    if (boundTarget && workspaceTarget(chain) !== boundTarget) throw stale();
    const identity = this.routeIdentity(chain);
    if (originalRoute && identity !== originalRoute)
      throw new HuhuError("VERSION_CONFLICT", "原隧道的 SSH 路由或出口已变更，请在规则中核对后重新启动");
    const validate = async () => {
      if (this.routeIdentity(this.route(hostId, await this.d.hosts.list())) !== identity) throw stale();
      signal.throwIfAborted();
    };
    signal.throwIfAborted();
    const borrowed = this.conns.get(hostId);
    if (borrowed?.routeIdentity === identity) {
      if (scope === "monitor")
        return {
          id: this.fileOrigins.get(borrowed)!.connectionId,
          client: borrowed.target,
          routeIdentity: identity,
          kind: "borrowed",
          holders: () => 0,
          validate,
          release: () => undefined,
        };
      const owners = this.borrowedForwards.get(borrowed) ?? new Set<ForwardOwner>();
      owners.add(notify);
      this.borrowedForwards.set(borrowed, owners);
      return {
        id: this.fileOrigins.get(borrowed)!.connectionId,
        client: borrowed.target,
        routeIdentity: identity,
        kind: "borrowed",
        holders: () => owners.size,
        validate,
        release: () => {
          owners.delete(notify);
        },
      };
    }

    const poolKey = `${scope}:${identity}`;
    const dial = this.forwardDials.get(poolKey) ?? this.openForwardDial(poolKey, chain, hostId);
    dial.owners.add(notify);
    const release = () => {
      if (dial.owners.delete(notify) && dial.owners.size === 0) dial.abort.abort();
    };
    let detach = () => {};
    const cancelled = new Promise<never>((_, reject) => {
      const stop = () => reject(signal.reason);
      signal.addEventListener("abort", stop, { once: true });
      detach = () => signal.removeEventListener("abort", stop);
    });
    if (dial.status) notify(dial.status);
    try {
      const client = await Promise.race([dial.ready, cancelled]);
      await validate();
      if (dial.abort.signal.aborted) throw new HuhuError("SSH_DISCONNECTED", "SSH 专用连接已结束");
      return {
        id: dial.id,
        client,
        routeIdentity: identity,
        kind: "dedicated",
        holders: () => dial.owners.size,
        validate,
        release,
      };
    } catch (error) {
      release();
      throw error;
    } finally {
      detach();
    }
  }

  private openForwardDial(identity: string, chain: ManagedHost[], hostId: string): ForwardDial {
    const abort = new AbortController();
    const signal = abort.signal;
    const opened: Client[] = [];
    const owners = new Set<ForwardOwner>();
    const cleanup = () => {
      if (this.forwardDials.get(identity) === dial) this.forwardDials.delete(identity);
      for (const client of opened.toReversed()) {
        if (this.disposed) client.destroy();
        else client.end();
      }
    };
    const attempt: Attempt = {
      id: newId("cap").replace("cap", "att"),
      hostId,
      signal,
      requirePromptId: true,
      report: (status) => {
        dial.status = status;
        for (const owner of owners) owner(status);
      },
    };
    const ready = Promise.resolve()
      .then(() => this.dialChain(chain, attempt, opened))
      .then((client) => {
        signal.throwIfAborted();
        for (const hop of opened) hop.once("close", () => abort.abort());
        return client;
      })
      .catch((error: unknown) => {
        if (attempt.changed)
          attempt.report?.({ hostId, attemptId: attempt.id, state: "key-changed", prompt: attempt.changed });
        abort.abort();
        throw error;
      })
      .finally(() => this.attempts.delete(attempt.id));
    const dial: ForwardDial = { id: newId("cap"), abort, owners, ready };
    signal.addEventListener("abort", cleanup, { once: true });
    this.forwardDials.set(identity, dial);
    this.attempts.set(attempt.id, attempt);
    return dial;
  }
}
