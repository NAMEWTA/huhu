import type { DialogPresentation } from "@huhu/ui";
import { Badge, Button, Dialog } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { useRef, useState } from "react";
import type { HostKeyPrompt } from "../shared/trust.js";

export const hostEndpoint = ({ host, port }: { host: string; port: number }) =>
  `${host.includes(":") ? `[${host}]` : host}:${port}`;

export function HostKeyDialog({
  presentation,
  prompt,
  targetUser,
  resolveReturnFocus,
  changed,
  onClose,
  onReview,
  onRefresh,
  onCancel,
}: {
  presentation?: DialogPresentation;
  prompt: HostKeyPrompt;
  targetUser?: string | undefined;
  resolveReturnFocus?(): HTMLElement | null;
  changed: boolean;
  onClose(): void;
  onReview(): void;
  onRefresh(): Promise<unknown>;
  onCancel?: () => void;
}) {
  const engine = useEngine();
  const answering = useRef(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function answer(accept: boolean, remember: boolean) {
    if (answering.current) return;
    answering.current = true;
    setBusy(true);
    setError(null);
    try {
      const { applied } = await engine.call<{ applied: boolean }>(
        "ssh.hostKey.decide",
        { attemptId: prompt.attemptId, hop: prompt.hop, promptId: prompt.promptId, accept, remember },
        { write: true },
      );
      await onRefresh();
      if (applied) onClose();
      else setError("这次指纹提示已失效，请查看当前连接状态。");
    } catch (e) {
      setError(e instanceof Error ? e.message : "无法发送指纹决定，请核对当前连接状态。");
    } finally {
      answering.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog
      {...(presentation ?? { open: true })}
      compact
      layout="large-form"
      title={changed ? "主机密钥发生变化" : "首次连接：确认主机身份"}
      description={
        changed
          ? "已阻断本次连接。请通过独立渠道核对该跳的主机身份。"
          : "请通过独立渠道核对服务器指纹，再决定是否信任。"
      }
      testId="hostkey-dialog"
      initialFocusRef={cancelRef}
      resolveReturnFocus={resolveReturnFocus}
      busy={busy}
      onClose={() => {
        if (!answering.current) (onCancel ?? onClose)();
      }}
      error={error}
      actions={
        changed ? (
          <>
            <Button ref={cancelRef} onClick={onClose}>
              关闭提示
            </Button>
            <Button variant="primary" onClick={onReview}>
              到已知主机复核
            </Button>
          </>
        ) : (
          <>
            {onCancel && (
              <Button ref={cancelRef} disabled={busy} onClick={onCancel}>
                取消连接
              </Button>
            )}
            <Button disabled={busy} onClick={onClose}>
              稍后核对
            </Button>
            <Button {...(!onCancel && { ref: cancelRef })} disabled={busy} onClick={() => void answer(false, false)}>
              拒绝并取消
            </Button>
            <Button disabled={busy} onClick={() => void answer(true, false)}>
              仅本次信任
            </Button>
            <Button variant="primary" loading={busy} onClick={() => void answer(true, true)}>
              信任并连接
            </Button>
          </>
        )
      }
    >
      <div className="hu-stack ssh-host-key">
        <Badge tone={changed ? "danger" : "warning"}>{changed ? "连接已阻断" : "等待核对"}</Badge>
        <dl className="ssh-key-details">
          <dt>连接目标</dt>
          <dd>
            {prompt.target.name} · {targetUser && `${targetUser}@`}
            {hostEndpoint(prompt.target)}
          </dd>
          <dt>第 {prompt.hop + 1} 跳</dt>
          <dd>
            {prompt.server.name} · {hostEndpoint(prompt.server)}
          </dd>
          {changed ? null : (
            <>
              <dt>服务器指纹</dt>
              <dd>
                <code>{prompt.fingerprint}</code> <span className="muted">{prompt.keyType}</span>
              </dd>
            </>
          )}
        </dl>
        {changed ? (
          <div className="ssh-key-compare">
            <section className="ssh-key-card" aria-label="已保存指纹（原）" data-kind="recorded">
              <span>已保存指纹（原）</span>
              {prompt.recorded.map((fingerprint) => (
                <code key={fingerprint}>{fingerprint}</code>
              ))}
            </section>
            <section className="ssh-key-card" aria-label="服务器指纹（新）" data-kind="new">
              <span>服务器指纹（新）· {prompt.keyType}</span>
              <code>{prompt.fingerprint}</code>
            </section>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
