import { HuhuError, errors, newId } from "@huhu/contracts";
import type { Client, AuthHandlerMiddleware } from "ssh2";
import type { HostKeyPrompt, SshAuthenticationPrompt } from "../shared/trust.js";
import { type KnownHosts, fingerprintSha256, type TrustBlock } from "./known-hosts.js";
import { OPENSSH_ED25519_CERT } from "./host-certificate.js";
import type { ConnectionAuth, ManagedHost } from "./host-configurations.js";
import type { ConnectionPreferences } from "../shared/preferences.js";
import type { Attempt } from "./manager-types.js";
import type { SshDialer } from "./ssh-dialer.js";
import { describeHost } from "./manager-types.js";

const hostTrustErrors: Partial<Record<TrustBlock, string>> = {
  revoked: "SSH 主机身份或签发 CA 已撤销",
  "untrusted-ca": "主机证书的签发 CA 未获批准",
  "certificate-required": "此主机需要可信 CA 签发的证书",
  "principal-mismatch": "SSH 主机证书与此跳的主机地址不匹配",
  "no-principals": "SSH 主机证书未绑定主机地址",
  expired: "SSH 主机证书已过期",
  "not-yet-valid": "SSH 主机证书尚未生效",
  "invalid-host-policy": "已知主机信任规则无效",
  "unsupported-certificate": "当前 SSH 主机证书只支持 OpenSSH Ed25519 算法",
  "unsupported-authority": "当前 SSH 主机证书只支持 Ed25519 签发 CA",
};

/** SSH 密钥类型名取自公钥 blob 的第一个字符串。 */
export function keyTypeOf(key: Buffer): string {
  const len = key.readUInt32BE(0);
  return key.subarray(4, 4 + len).toString("ascii");
}

export function connectHop(
  dialer: SshDialer,
  client: Client,
  h: ManagedHost,
  target: ManagedHost,
  hop: number,
  attempt: Attempt,
  auth: ConnectionAuth,
  sock: unknown,
  preferences: Pick<ConnectionPreferences, "connectTimeoutSec" | "keepaliveIntervalSec" | "keepaliveCountMax">,
  trustScope?: string,
): Promise<void> {
  const { id: attemptId, hostId, signal } = attempt;
  return new Promise((resolve, reject) => {
    let timer: NodeJS.Timeout | undefined;
    let done = false;
    let ready = false;
    let certificateRequired = false;
    let accepted: { key: Buffer; authority?: Buffer } | undefined;
    const finish = (error?: HuhuError) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      if (attempt.pending?.prompt.hop === hop) attempt.pending = undefined;
      if (attempt.publicAuthentication?.prompt.hop === hop) attempt.publicAuthentication = undefined;
      if (attempt.authentication?.prompt.hop === hop) attempt.authentication = undefined;
      signal.removeEventListener("abort", cancel);
      if (error) reject(error);
      else resolve();
    };
    const cancel = () => {
      finish(
        signal.reason instanceof HuhuError
          ? signal.reason
          : new HuhuError("SSH_DISCONNECTED", "SSH 连接已取消", { details: { hop } }),
      );
      client.end();
    };
    const resumeTimer = () => {
      timer = setTimeout(() => {
        finish(new HuhuError("SSH_TIMEOUT", `连接超时（第 ${hop + 1} 跳）`, { details: { hop } }));
        client.end();
      }, preferences.connectTimeoutSec * 1000);
    };
    const publishKey = (prompt: HostKeyPrompt, reason: "first" | "changed") => {
      if (attempt.publicProbe) return;
      if (dialer.disposed || signal.aborted) return;
      dialer.d.publish("ssh.hostKeyPrompt", {
        attemptId,
        hostId: h.id,
        hop,
        fingerprint: prompt.fingerprint,
        keyType: prompt.keyType,
        reason,
      });
    };
    const currentTarget = () => {
      try {
        const validate = attempt.validateRoute ?? attempt.publicProbe?.validate ?? attempt.draft?.validate;
        validate?.();
        return true;
      } catch (error) {
        finish(error instanceof HuhuError ? error : errors.invalidInput("无法核对 SSH 路由"));
        return false;
      }
    };
    const blockChanged = (prompt: HostKeyPrompt, verify: (ok: boolean) => void) => {
      if (attempt.draft) {
        finish(new HuhuError("SSH_HOST_KEY_MISMATCH", "主机密钥与记录不符，请在已知主机中核对", { details: { hop } }));
        return verify(false);
      }
      attempt.changed = prompt;
      publishKey(prompt, "changed");
      finish(new HuhuError("SSH_HOST_KEY_MISMATCH", "主机密钥与记录不符，已拒绝连接", { details: { hop } }));
      verify(false);
    };
    const blockTrust = (reason: TrustBlock, verify: (ok: boolean) => void) => {
      finish(
        new HuhuError("SSH_HOST_KEY_MISMATCH", hostTrustErrors[reason] ?? "SSH 主机证书核验失败", {
          details: { hop, reason },
        }),
      );
      verify(false);
    };
    const acceptTrust = (key: Buffer, authority: Buffer | undefined, verify: (ok: boolean) => void) => {
      accepted = { key: Buffer.from(key), ...(authority && { authority: Buffer.from(authority) }) };
      const step = attempt.route?.[hop];
      if (step) {
        const fingerprint = fingerprintSha256(key);
        step.verifiedHost = authority
          ? { kind: "certificate", fingerprint, authority: fingerprintSha256(authority) }
          : { kind: "fingerprint", fingerprint };
      }
      dialer.trace(attempt, hop, "authenticating");
      verify(true);
    };
    if (signal.aborted) return cancel();
    signal.addEventListener("abort", cancel, { once: true });
    client.once("ready", () => {
      if (done) return;
      ready = true;
      finish();
    });
    client.once("close", () => finish(new HuhuError("SSH_DISCONNECTED", "SSH 连接已关闭", { details: { hop } })));
    client.on("error", (e: Error & { level?: string }) => {
      if (e.level === "client-authentication") {
        if (attempt.draft && !auth.password && !auth.privateKey && !auth.agent)
          attempt.draft.reachable = { state: "reachable", hop, reason: "authentication-required" };
        if (h.auth.kind === "agent" && !auth.agent)
          return finish(
            new HuhuError("SSH_AUTH_FAILED", "本机 SSH Agent 不可用，请检查 SSH_AUTH_SOCK 或系统服务", {
              details: { hop, reason: "agent-unavailable" },
            }),
          );
        return finish(new HuhuError("SSH_AUTH_FAILED", `认证失败（第 ${hop + 1} 跳）`, { details: { hop } }));
      }
      if (certificateRequired && e.level === "handshake")
        return finish(
          new HuhuError("SSH_HOST_KEY_MISMATCH", "SSH 主机证书握手未通过", {
            details: { hop, reason: "certificate-handshake" },
          }),
        );
      finish(new HuhuError("SSH_DISCONNECTED", `连接失败（第 ${hop + 1} 跳）`, { details: { hop } }));
    });
    const setWaiting = !attempt.report && !attempt.draft;
    const authenticationFailure = (code: "SSH_TIMEOUT" | "SSH_AUTH_FAILED" | "SSH_DISCONNECTED", message: string) => {
      finish(new HuhuError(code, message, { details: { hop } }));
      client.end();
    };
    const waitForAuthentication = (
      challenge:
        | { method: "password" }
        | { method: "keyboard-interactive"; instructions: string; prompts: { label: string; echo: boolean }[] },
      name: string,
      respond: (answers: string[]) => void,
    ) => {
      if (done || !currentTarget()) return;
      if (attempt.draft) {
        attempt.draft.reachable = { state: "reachable", hop, reason: "authentication-required" };
        return authenticationFailure("SSH_AUTH_FAILED", "SSH 服务器需要认证输入");
      }
      if (!setWaiting && !attempt.publicProbe)
        return authenticationFailure("SSH_AUTH_FAILED", "SSH 服务器需要交互认证");
      const windowMs = dialer.d.decisionTimeoutMs ?? 120_000;
      const expiresAt = new Date(Date.now() + windowMs).toISOString();
      const promptId = newId("cap").replace("cap", "prompt");
      const answer = (answers: string[] | null, cancel = false) => {
        clearTimeout(timer);
        if (!currentTarget()) return;
        if (cancel) return authenticationFailure("SSH_DISCONNECTED", "已取消 SSH 连接");
        if (answers === null) return authenticationFailure("SSH_AUTH_FAILED", "已拒绝当前 SSH 认证请求");
        const status = { hostId, attemptId, state: "connecting" } as const;
        if (attempt.report) attempt.report(status);
        dialer.trace(attempt, hop, "authenticating", challenge.method);
        resumeTimer();
        respond(answers);
      };
      clearTimeout(timer);
      timer = setTimeout(() => authenticationFailure("SSH_TIMEOUT", "等待 SSH 认证回答超时"), windowMs);
      dialer.trace(attempt, hop, "answering", challenge.method);
      if (attempt.publicProbe) {
        const prompt = { ...challenge, promptId, hop, serverHostId: h.id, expiresAt };
        attempt.publicAuthentication = { prompt, answer };
        attempt.publicProbe.challenge(prompt);
        return;
      }
      const authPrompt: SshAuthenticationPrompt = {
        attemptId,
        promptId,
        hop,
        target: describeHost(target),
        server: describeHost(h),
        name: name.slice(0, 2048),
        expiresAt,
        instructions: challenge.method === "password" ? "密码仅用于本次连接。" : challenge.instructions,
        questions:
          challenge.method === "password"
            ? [{ text: "本次连接密码", echo: false }]
            : challenge.prompts.map(({ label, echo }) => ({ text: label, echo })),
        ...(challenge.method === "password" && { method: "password" as const }),
      };
      attempt.authentication = { prompt: authPrompt, answer };
      dialer.update({
        hostId,
        attemptId,
        state: "auth-waiting",
        authPrompt,
        ...(dialer.connecting.get(attempt.slot ?? hostId)?.workspaces && { workspace: true as const }),
      });
    };
    const interactive = Boolean(attempt.publicProbe || setWaiting || attempt.draft);
    if (interactive) {
      client.on("keyboard-interactive", (name, instructions, _language, prompts, respond) => {
        if (done || !currentTarget()) return;
        const limits = attempt.publicProbe
          ? { count: 8, label: 512, instructions: 1024 }
          : { count: 32, label: 2048, instructions: 4096 };
        if (prompts.length > limits.count || attempt.publicAuthentication || attempt.authentication)
          return authenticationFailure("SSH_AUTH_FAILED", "SSH 键盘交互请求无效");
        if (!prompts.length) return respond([]);
        waitForAuthentication(
          {
            method: "keyboard-interactive",
            instructions: instructions.slice(0, limits.instructions),
            prompts: prompts.map(({ prompt, echo }) => ({
              label: prompt.slice(0, limits.label),
              echo: echo === true,
            })),
          },
          name,
          respond,
        );
      });
    }
    let passwordTried = false;
    let keyboardAttempts = 0;
    const passwordAuthentication: AuthHandlerMiddleware = (methods, partial, next) => {
      if (done || !currentTarget()) return;
      if (!methods) return next("none");
      if (methods.includes("password") && !passwordTried && keyboardAttempts === 0) {
        passwordTried = true;
        if (auth.password !== undefined) return next("password");
        return waitForAuthentication({ method: "password" }, "", ([password]) =>
          next({ type: "password", username: h.user, password: password! }),
        );
      }
      if (
        interactive &&
        methods.includes("keyboard-interactive") &&
        (!passwordTried || partial) &&
        keyboardAttempts < 3
      ) {
        keyboardAttempts++;
        return next("keyboard-interactive");
      }
      authenticationFailure("SSH_AUTH_FAILED", `认证失败（第 ${hop + 1} 跳）`);
    };
    resumeTimer();
    try {
      certificateRequired = dialer.known.certificateRequired(h.host, h.port);
      client.connect({
        ...(sock ? { sock: sock as never } : { host: h.host, port: h.port }),
        username: h.user,
        // 网络和认证的计时在等待用户核对指纹期间暂停。
        readyTimeout: 0,
        ...(preferences.keepaliveIntervalSec !== null
          ? { keepaliveInterval: preferences.keepaliveIntervalSec * 1000 }
          : {}),
        ...(preferences.keepaliveCountMax !== null ? { keepaliveCountMax: preferences.keepaliveCountMax } : {}),
        ...auth,
        ...(certificateRequired && { algorithms: { serverHostKey: [OPENSSH_ED25519_CERT] } }),
        ...(interactive && { tryKeyboard: true }),
        ...(h.auth.kind === "password" && { authHandler: passwordAuthentication }),
        hostVerifier: (key: Buffer, verify: (ok: boolean) => void) => {
          if (!ready && (signal.aborted || done || !currentTarget())) return verify(false);
          const keyType = keyTypeOf(key);
          let check: ReturnType<KnownHosts["check"]>;
          try {
            check = dialer.known.check(h.host, h.port, keyType, key, dialer.d.now(), trustScope);
          } catch {
            finish(new HuhuError("INTERNAL", "读取已知主机记录失败", { details: { hop } }));
            return verify(false);
          }
          if (accepted) {
            // Rekey verifies the authenticated identity again, without any new trust prompt.
            if (check.state === "trusted") {
              const sameAuthority = accepted.authority
                ? check.authority !== undefined && accepted.authority.equals(check.authority)
                : !check.authority;
              return verify(sameAuthority && accepted.key.equals(check.key));
            }
            return verify(check.state === "unknown" && !accepted.authority && accepted.key.equals(key));
          }
          if (check.state === "blocked") return blockTrust(check.reason, verify);
          if (check.state === "trusted") {
            return acceptTrust(check.key, check.authority, verify);
          }
          const prompt: HostKeyPrompt = {
            promptId: newId("cap").replace("cap", "prompt"),
            attemptId,
            target: describeHost(target),
            server: describeHost(h),
            hop,
            keyType: keyType === OPENSSH_ED25519_CERT ? "ssh-ed25519" : keyType,
            fingerprint: fingerprintSha256(check.state === "mismatch" ? check.key : key),
            recorded: check.state === "mismatch" ? check.recorded : [],
          };
          if (check.state === "mismatch") return blockChanged(prompt, verify);
          if (attempt.draft) {
            attempt.draft.reachable = { state: "reachable", hop, reason: "host-key" };
            finish(new HuhuError("SSH_DISCONNECTED", "SSH 服务器指纹待确认", { details: { hop } }));
            return verify(false);
          }
          clearTimeout(timer);
          timer = setTimeout(() => {
            finish(new HuhuError("SSH_DISCONNECTED", "等待主机指纹确认超时", { details: { hop } }));
            verify(false);
          }, dialer.d.decisionTimeoutMs ?? 120_000);
          attempt.pending = {
            prompt,
            answer: (accept, remember) => {
              clearTimeout(timer);
              if (!accept) {
                finish(new HuhuError("SSH_DISCONNECTED", "已拒绝主机指纹，连接已取消", { details: { hop } }));
                verify(false);
                return;
              }
              const status = { hostId, attemptId, state: "connecting" } as const;
              if (attempt.report) attempt.report(status);
              else dialer.update(status);
              void dialer.known
                .approve(h.host, h.port, keyType, key, remember, signal, trustScope)
                .then((result) => {
                  if (done) return;
                  if (result.state === "blocked") return blockTrust(result.reason, verify);
                  if (result.state === "mismatch")
                    return blockChanged(
                      { ...prompt, promptId: newId("cap").replace("cap", "prompt"), recorded: result.recorded },
                      verify,
                    );
                  if (!currentTarget()) return verify(false);
                  resumeTimer();
                  acceptTrust(key, undefined, verify);
                })
                .catch(() => {
                  if (done) return;
                  finish(new HuhuError("INTERNAL", "保存 SSH 主机信任失败", { details: { hop } }));
                  verify(false);
                });
            },
          };
          const status = {
            hostId,
            attemptId,
            state: "waiting",
            prompt,
            ...(dialer.connecting.get(attempt.slot ?? hostId)?.workspaces && { workspace: true as const }),
          } as const;
          dialer.trace(attempt, hop, "trust");
          if (attempt.report) attempt.report(status);
          else dialer.update(status);
          publishKey(prompt, "first");
        },
      } as never);
    } catch (error) {
      if (error instanceof HuhuError)
        finish(new HuhuError(error.code, error.message, { details: { ...error.details, hop } }));
      else finish(new HuhuError("SSH_AUTH_FAILED", "SSH 连接设置无法使用", { details: { hop } }));
    }
  });
}
