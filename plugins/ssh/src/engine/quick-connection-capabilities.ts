import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { CapabilityIntentKeySchema, errors, HuhuError } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { ExecOutputPage } from "../shared/exec.js";
import { parseQuickEndpoint } from "../shared/quick-connection.js";
import { ConnectionStatus, SshAuthenticationPrompt, HostKeyPrompt } from "../shared/trust.js";
import { SshAuthenticationAnswerFields } from "./authentication-capability.js";
import { OwnedHostId, SshRouteRevision } from "./auth-profile.js";
import { ExecOutput } from "./job-output.js";
import type { SshManager } from "./manager.js";
import { ReadOutputFields } from "./public-jobs.js";
import { assertSshManagement, externalSshOwner, readBoundRoute } from "./public-resources.js";

const capability = {
  plugin: "ssh",
  desktopOnly: true,
  exposable: true,
  defaultExposed: false,
  resourceGuarded: "ssh.hosts",
} as const;
const target = z.strictObject({ id: z.uuidv4() });
const state = z.strictObject({ status: ConnectionStatus, shellId: z.string().optional() }).nullable();
const applied = z.strictObject({ applied: z.boolean() });
const prompt = SshAuthenticationPrompt.pick({ hop: true, promptId: true }).shape;

export const sshQuickConnectionDescriptors = {
  quickConnectionStart: defineCapabilityDescriptor({
    ...capability,
    name: "ssh.quickConnections.start",
    title: "快速连接未保存的 SSH 目标",
    description: "打开一次性 SSH 终端。外部工具需要管理授权，旧 ID 只能重取相同请求。",
    scope: "execute",
    risk: "high",
    idempotency: "handler",
    input: target.extend({
      endpoint: z.string().min(1).max(400),
      authKind: z.enum(["password", "agent"]).default("password"),
      password: z.string().max(4096).optional(),
      jumpHostIds: z.array(OwnedHostId).max(1).optional(),
      jumpRouteRevision: SshRouteRevision.optional(),
      routeDisabled: z.boolean().optional(),
    }),
    output: z.strictObject({ hostId: z.string() }),
  }),
  quickConnectionStatus: defineCapabilityDescriptor({
    ...capability,
    name: "ssh.quickConnections.status",
    title: "查询临时 SSH 连接",
    description: "查看本主体临时连接的信任、认证与终端状态。",
    scope: "read",
    risk: "normal",
    input: target,
    output: state,
  }),
  quickConnectionClose: defineCapabilityDescriptor({
    ...capability,
    name: "ssh.quickConnections.close",
    title: "回收临时 SSH 连接",
    description: "取消拨号或关闭本主体的临时终端及 SSH 连接。",
    scope: "execute",
    risk: "normal",
    input: target,
    output: z.strictObject({ closed: z.boolean() }),
  }),
  quickConnectionTrust: defineCapabilityDescriptor({
    ...capability,
    name: "ssh.quickConnections.trust",
    title: "核对临时 SSH 连接的指纹",
    description: "在同一外部主体和当前跳点决定临时信任。",
    scope: "execute",
    risk: "high",
    idempotency: "handler",
    input: target.extend({ ...prompt, fingerprint: HostKeyPrompt.shape.fingerprint, accept: z.boolean() }),
    output: applied,
  }),
  quickConnectionAnswer: defineCapabilityDescriptor({
    ...capability,
    name: "ssh.quickConnections.answer",
    title: "回答临时 SSH 连接的认证提示",
    description: "在原临时连接、跳点和提示中提交密码或多轮认证。",
    scope: "execute",
    risk: "high",
    idempotency: "handler",
    input: target.extend({ ...prompt, ...SshAuthenticationAnswerFields }),
    output: applied,
  }),
  quickConnectionRead: defineCapabilityDescriptor({
    ...capability,
    name: "ssh.quickConnections.read",
    title: "读取临时 SSH 终端输出",
    description: "仅本主体按字节游标读取有界终端输出。",
    scope: "read",
    risk: "normal",
    input: target.extend(ReadOutputFields),
    output: ExecOutputPage,
  }),
  quickConnectionWrite: defineCapabilityDescriptor({
    ...capability,
    name: "ssh.quickConnections.write",
    title: "向临时 SSH 终端输入",
    description: "仅本主体可向已认证的临时终端提交有界字节和稳定意图键。",
    scope: "execute",
    risk: "high",
    idempotency: "handler",
    input: target.extend({ dataBase64: z.base64().min(4).max(5464), intentKey: CapabilityIntentKeySchema }),
    output: z.strictObject({ bytes: z.int().min(1).max(4096) }),
  }),
};

type Session = {
  managerId: string;
  hostId: string;
  digest: string;
  authorized(): boolean;
  timer: ReturnType<typeof setTimeout>;
  stream?: { output: ExecOutput; detach(): void };
  writes: Map<string, { digest: string; bytes: number }>;
};

export function registerQuickConnections(api: HuhuApi, manager: SshManager) {
  const descriptors = sshQuickConnectionDescriptors;
  const sessions = new Map<string, Session>();
  const retired = new Map<string, number>();
  const seal = randomBytes(32);
  const key = (context: CapabilityContext, id: string) => JSON.stringify([externalSshOwner(context), id]);

  function close(key: string, session: Session) {
    sessions.delete(key);
    retired.set(key, Date.now() + 10 * 60_000);
    clearTimeout(session.timer);
    session.stream?.output.finish();
    session.stream?.detach();
    return manager.closeQuick(session.managerId);
  }

  function require(context: CapabilityContext, id: string) {
    context.signal.throwIfAborted();
    assertSshManagement(context);
    const owner = key(context, id);
    const session = sessions.get(owner);
    if (session && !session.authorized()) close(owner, session);
    if (!session || !sessions.has(owner)) throw errors.notFound("当前主体的临时 SSH 连接");
    return session;
  }

  function output(session: Session) {
    if (!session.stream) {
      const shellId = manager.quickStatus(session.managerId)?.shellId;
      if (!shellId) throw new HuhuError("SSH_DISCONNECTED", "当前临时终端尚未就绪");
      const output = new ExecOutput();
      const attachment = manager.attachShell(shellId, {
        onData: (bytes) => output.append(bytes),
        onEnd: () => output.finish(),
      });
      if (!attachment) throw new HuhuError("SSH_DISCONNECTED", "当前临时终端已关闭");
      session.stream = { output, detach: attachment.detach };
    }
    return session.stream.output;
  }

  api.defineCapability(
    bindCapability(descriptors.quickConnectionStart, (context, input) => {
      const { id, endpoint, password, authKind, jumpHostIds, routeDisabled, jumpRouteRevision } = input;
      const address = parseQuickEndpoint(endpoint);
      if (!address || (address.host.includes(":") && isIP(address.host) !== 6))
        throw errors.invalidInput("请输入 user@host[:port] 格式的 SSH 目标");
      if (authKind === "agent" && password) throw errors.invalidInput("密码仅适用于密码认证");
      context.signal.throwIfAborted();
      const options = {
        authKind,
        ...(jumpHostIds && { jumpHostIds }),
        ...(routeDisabled !== undefined && { routeDisabled }),
      };
      if (context.caller === "desktop") return manager.startQuick(id, address, password, options);
      assertSshManagement(context);
      const owner = key(context, id);
      if (authKind !== "password") throw errors.permissionDenied("外部临时连接使用密码认证");
      const jump = jumpHostIds?.[0];
      if (jump && !jumpRouteRevision) throw errors.invalidInput("临时路由需要跳板的原修订");
      const checkRoute = () => {
        if (jump && jumpRouteRevision)
          readBoundRoute(api.vault.files, context, { hostId: jump, routeRevision: jumpRouteRevision });
      };
      checkRoute();
      const digest = createHmac("sha256", seal).update(JSON.stringify(input)).digest("hex");
      const previous = sessions.get(owner);
      if (previous) {
        if (previous.digest !== digest) throw errors.idempotencyMismatch();
        return { hostId: previous.hostId };
      }
      const now = Date.now();
      for (const [id, expires] of retired) if (expires <= now) retired.delete(id);
      if (retired.has(owner)) throw errors.notFound("该临时连接已结束");
      if (sessions.size >= 16 || sessions.size + retired.size >= 256)
        throw errors.invalidInput("当前临时连接数量已达上限");
      const managerId = randomUUID();
      const { hostId } = manager.startQuick(managerId, address, password, options);
      const session: Session = {
        managerId,
        hostId,
        digest,
        authorized: () => {
          if (!context.sshManagementGrant?.()) return false;
          try {
            context.assertCapabilityCurrent?.();
            checkRoute();
            return true;
          } catch {
            return false;
          }
        },
        timer: setTimeout(() => close(owner, session), 5 * 60_000),
        writes: new Map(),
      };
      session.timer.unref();
      sessions.set(owner, session);
      return { hostId };
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.quickConnectionStatus, (context, { id }) =>
      manager.quickStatus(context.caller === "desktop" ? id : require(context, id).managerId),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.quickConnectionClose, (context, { id }) => {
      if (context.caller === "desktop") return { closed: manager.closeQuick(id) };
      const owner = key(context, id);
      const session = sessions.get(owner);
      return { closed: Boolean(session && close(owner, session)) };
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.quickConnectionTrust, (context, { id, hop, promptId, fingerprint, accept }) => {
      const session = require(context, id);
      const status = manager.quickStatus(session.managerId)?.status;
      if (
        status?.state !== "waiting" ||
        status.prompt.promptId !== promptId ||
        status.prompt.hop !== hop ||
        status.prompt.fingerprint !== fingerprint
      )
        return { applied: false };
      return { applied: manager.decide(status.attemptId, hop, accept, promptId, false) };
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.quickConnectionAnswer, (context, { id, hop, promptId, answers, cancel }) => {
      const status = manager.quickStatus(require(context, id).managerId)?.status;
      if (status?.state !== "auth-waiting" || status.authPrompt.promptId !== promptId || status.authPrompt.hop !== hop)
        return { applied: false };
      return { applied: manager.decideAuthentication(status.attemptId, hop, promptId, answers, cancel) };
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.quickConnectionRead, async (context, { id, cursor, limit, waitMs }) => {
      const session = require(context, id);
      await output(session).wait(cursor, waitMs, context.signal);
      require(context, id);
      return output(session).read(cursor, limit);
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.quickConnectionWrite, (context, { id, dataBase64, intentKey }) => {
      const session = require(context, id);
      const data = Buffer.from(dataBase64, "base64");
      if (data.length < 1 || data.length > 4096) throw errors.invalidInput("空输入或超过终端请求上限");
      const digest = createHash("sha256").update(data).digest("hex");
      const earlier = session.writes.get(intentKey);
      if (earlier) {
        if (digest !== earlier.digest) throw errors.idempotencyMismatch();
        return { bytes: earlier.bytes };
      }
      if (session.writes.size >= 1024) throw errors.invalidInput("临时终端的输入次数已达上限");
      output(session);
      manager.writeQuick(session.managerId, data);
      session.writes.set(intentKey, { digest, bytes: data.length });
      return { bytes: data.length };
    }),
  );
  api.events.subscribe((event) => {
    if (
      event.type !== "entity.changed" ||
      !("kind" in event.payload) ||
      typeof event.payload.kind !== "string" ||
      !["tool-access", "ssh-host", "ssh-outbound-proxy"].includes(event.payload.kind)
    )
      return;
    for (const [owner, session] of sessions) {
      if (!session.authorized()) close(owner, session);
    }
  });
  return () => {
    for (const [owner, session] of sessions) close(owner, session);
    retired.clear();
    seal.fill(0);
  };
}
