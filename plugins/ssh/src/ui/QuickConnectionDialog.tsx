import { DialogPresence, type DialogPresentation, Select, Badge, Button, Dialog, PageHead } from "@huhu/ui";
import {
  terminalToken,
  randomUuidV4,
  useCapability,
  useEngine,
  useEngineEvents,
  useDiscoveredCapabilities,
} from "@huhu/workbench";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { parseQuickEndpoint } from "../shared/quick-connection.js";
import type { ConnectionStatus, HostKeyPrompt } from "../shared/trust.js";
import { AuthenticationDialog } from "./AuthenticationDialog.js";
import { HostKeyDialog } from "./HostKeyDialog.js";
import { SshTerminal } from "./SshTerminal.js";

export type QuickStatus = { status: ConnectionStatus; shellId?: string } | null;
export type QuickSession = { id: string; hostId: string; endpoint: string };

export function QuickConnectionDialog({
  presentation,
  initial,
  onClose,
  onStarted,
}: { initial: string; onClose(): void; onStarted(session: QuickSession): void } & {
  presentation?: DialogPresentation;
}) {
  const engine = useEngine();
  const capabilities = useDiscoveredCapabilities();
  const allowed =
    !capabilities.isError && capabilities.data?.some(({ name }) => name === "ssh.quickConnections.start") === true;
  const form = useId();
  const hint = useId();
  const request = useRef<string>(undefined);
  const [endpoint, setEndpoint] = useState(initial);
  const [authKind, setAuthKind] = useState<"password" | "agent">("password");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  function cancel() {
    const id = request.current;
    request.current = undefined;
    if (id) void engine.call("ssh.quickConnections.close", { id }, { write: true }).catch(() => undefined);
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current || !allowed) return;
    const target = endpoint.trim();
    if (!parseQuickEndpoint(target)) {
      setError("请输入 user@host[:port] 格式的 SSH 目标。");
      return;
    }
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    const id = randomUuidV4();
    request.current = id;
    setBusy(true);
    setError(undefined);
    try {
      const { hostId } = await engine.call<{ hostId: string }>(
        "ssh.quickConnections.start",
        { id, endpoint: target, authKind, ...(authKind === "password" && password && { password }) },
        { write: true },
      );
      if (request.current === id) onStarted({ id, hostId, endpoint: target });
      else await engine.call("ssh.quickConnections.close", { id }, { write: true });
    } catch (cause) {
      await engine.call("ssh.quickConnections.close", { id }, { write: true }).catch(() => undefined);
      if (request.current === id) setError(cause instanceof Error ? cause.message : "无法启动临时连接。");
    } finally {
      if (request.current === id) request.current = undefined;
      setBusy(false);
    }
  }

  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title="快速连接"
      onClose={cancel}
      error={error ?? null}
      actions={
        <>
          <Button onClick={cancel}>取消</Button>
          <Button type="submit" form={form} variant="primary" loading={busy} disabled={!allowed}>
            连接
          </Button>
        </>
      }
    >
      {!allowed ? (
        <p role="status">
          {capabilities.isPending
            ? "正在读取可用能力…"
            : capabilities.isError
              ? "无法读取当前连接的能力。"
              : "当前连接无权临时连接，请使用已授权的 SSH 主机。"}
        </p>
      ) : null}
      <form id={form} method="post" className="hu-stack" onSubmit={(event) => void submit(event)}>
        <label className="hu-field">
          SSH 目标
          <input
            name="endpoint"
            value={endpoint}
            maxLength={400}
            required
            aria-describedby={hint}
            onChange={(event) => setEndpoint(event.currentTarget.value)}
            disabled={busy}
          />
        </label>
        <p id={hint}>格式为 user@host[:port]，IPv6 地址用方括号。目标和密码仅用于本次连接。</p>
        <label className="hu-field">
          认证方式
          <Select
            value={authKind}
            disabled={busy}
            onChange={(event) => setAuthKind(event.currentTarget.value === "agent" ? "agent" : "password")}
          >
            <option value="password">密码</option>
            <option value="agent">SSH Agent</option>
          </Select>
        </label>
        {authKind === "password" && (
          <label className="hu-field">
            密码（可选）
            <input name="password" type="password" autoComplete="current-password" maxLength={4096} disabled={busy} />
          </label>
        )}
      </form>
    </Dialog>
  );
}

export function QuickConnectionView({
  session,
  active,
  onEnd,
  onRetry,
  onReview,
}: {
  session: QuickSession;
  active: boolean;
  onEnd(): void;
  onRetry(): void;
  onReview(prompt: HostKeyPrompt): void;
}) {
  const engine = useEngine();
  const request = useCapability<QuickStatus>("ssh.quickConnections.status", { id: session.id });
  const { refetch } = request;
  const [dismissed, setDismissed] = useState<string>();
  const status = request.data?.status;
  const shellId = request.data?.shellId;
  const prompt = status?.state === "waiting" || status?.state === "key-changed" ? status.prompt : undefined;
  const auth = status?.state === "auth-waiting" ? status.authPrompt : undefined;
  const ended = request.data === null || status?.state === "disconnected";
  const opening =
    request.data === undefined || status?.state === "connecting" || (status?.state === "connected" && !shellId);
  const failed =
    status?.state === "failed"
      ? status.message
      : status?.state === "key-changed"
        ? "主机指纹已变更，连接已阻断。"
        : undefined;
  useEngineEvents((event) => {
    if (event.type === "ssh.connectionChanged" && "hostId" in event.payload && event.payload.hostId === session.hostId)
      void refetch();
  });
  useEffect(() => {
    if (!opening || request.isError) return;
    const timer = window.setInterval(() => void refetch({ cancelRefetch: false }), 500);
    return () => window.clearInterval(timer);
  }, [opening, refetch, request.isError]);
  useEffect(
    () => () => {
      void engine.call("ssh.quickConnections.close", { id: session.id }, { write: true }).catch(() => undefined);
    },
    [engine, session.id],
  );
  return (
    <section className="ssh-tab-pane">
      <PageHead
        title={session.endpoint}
        actions={
          <>
            {(failed || ended) && <Button onClick={onRetry}>重新输入</Button>}
            <Button onClick={onEnd}>{opening ? "取消连接" : "结束临时连接"}</Button>
          </>
        }
      >
        <Badge tone={failed ? "danger" : shellId && !ended ? "success" : "neutral"}>
          {failed ? "连接失败" : ended ? "已断开" : shellId ? "已连接" : "临时连接"}
        </Badge>
      </PageHead>
      {shellId && !ended ? (
        <div className="ssh-quick-terminal">
          <SshTerminal
            baseUrl={engine.endpoint.baseUrl}
            token={terminalToken(engine.endpoint)}
            sessionId={shellId}
            ariaLabel="临时 SSH 终端"
          />
        </div>
      ) : (
        <div className="ssh-module-notice hu-stack">
          {request.isError && <p role="alert">无法读取临时连接状态。</p>}
          {failed && <p role="alert">{failed}</p>}
          {opening && !request.isError && <p role="status">正在连接…</p>}
          {status?.route?.length ? (
            <ol aria-label="逐跳进度">
              {status.route.map((hop) => (
                <li key={hop.id}>
                  {hop.name} ·{" "}
                  {hop.stage === "connected"
                    ? "已就绪"
                    : hop.stage === "trust"
                      ? "核对指纹"
                      : hop.stage === "answering"
                        ? "等待回答"
                        : "连接中"}
                </li>
              ))}
            </ol>
          ) : null}
          {prompt && dismissed === prompt.promptId && (
            <Button onClick={() => setDismissed(undefined)}>核对主机指纹</Button>
          )}
          {auth && dismissed === auth.promptId && <Button onClick={() => setDismissed(undefined)}>回答认证提示</Button>}
        </div>
      )}
      {active && prompt && (
        <DialogPresence key={prompt.promptId}>
          {(presentation) =>
            dismissed !== prompt.promptId && (
              <HostKeyDialog
                presentation={presentation}
                key={prompt.promptId}
                prompt={prompt}
                changed={status?.state === "key-changed"}
                onClose={() => setDismissed(prompt.promptId)}
                onReview={() => onReview(prompt)}
                onRefresh={refetch}
                onCancel={onEnd}
              />
            )
          }
        </DialogPresence>
      )}
      {active && auth && (
        <DialogPresence key={auth.promptId}>
          {(presentation) =>
            dismissed !== auth.promptId && (
              <AuthenticationDialog
                presentation={presentation}
                key={auth.promptId}
                prompt={auth}
                onClose={() => setDismissed(auth.promptId)}
                onAnswered={refetch}
              />
            )
          }
        </DialogPresence>
      )}
    </section>
  );
}
