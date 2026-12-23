import type { DialogPresentation } from "@huhu/ui";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button, Dialog, Select } from "@huhu/ui";
import { useWorkbenchTimeZone, useEngine } from "@huhu/workbench";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { SshAuthenticationPrompt } from "../shared/trust.js";
import { hostEndpoint } from "./HostKeyDialog.js";

export function AuthenticationDialog({
  presentation,
  prompt,
  onClose,
  onAnswered,
  round,
}: {
  presentation?: DialogPresentation;
  prompt: SshAuthenticationPrompt;
  onClose(): void;
  onAnswered(): void | Promise<unknown>;
  round?: number | undefined;
}) {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const formId = useId();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now);
  const remaining = prompt.expiresAt ? Math.max(0, Math.ceil((Date.parse(prompt.expiresAt) - now) / 1000)) : undefined;
  const expired = remaining === 0;
  useEffect(() => {
    if (!prompt.expiresAt || expired) return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [prompt.expiresAt, expired]);
  const [alternate, setAlternate] = useState<"password" | "keyboard-interactive">("password");

  async function answer(answers: string[] | null, cancel = false) {
    if (inFlight.current || (expired && !cancel)) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const { attemptId, hop, promptId } = prompt;
      const result = await engine.call<{ applied: boolean }>(
        "ssh.authentication.answer",
        { attemptId, hop, promptId, answers, ...(cancel && { cancel: true }) },
        { write: true },
      );
      if (!result.applied) setError("此认证提示已失效。");
      await onAnswered();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法提交认证回答。");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (prompt.recovery) {
      void answer(alternate === "password" ? [alternate, String(form.get("password") ?? "")] : [alternate]);
      return;
    }
    void answer(prompt.questions.map((_, index) => String(form.get(String(index)) ?? "")));
  }
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title={prompt.recovery ? "恢复本机 SSH 身份" : prompt.method === "password" ? "输入密码" : "SSH 交互认证"}
      description={`目标 ${prompt.target.name} · 第 ${prompt.hop + 1} 跳 ${hostEndpoint(prompt.server)}`}
      onClose={() => {
        if (!inFlight.current) void answer(null, true);
      }}
      actions={
        <>
          <Button disabled={busy} onClick={() => void answer(null, true)}>
            取消连接
          </Button>
          <Button form={formId} type="submit" loading={busy} disabled={expired} variant="primary">
            提交回答
          </Button>
        </>
      }
    >
      <form id={formId} method="post" className="hu-form-body" onSubmit={submit}>
        {prompt.name && <p>{prompt.name}</p>}
        {prompt.instructions && <p>{prompt.instructions}</p>}
        {prompt.recovery ? (
          <>
            <label className="hu-field">
              替代凭据
              <Select
                value={alternate}
                disabled={busy}
                onChange={(event) =>
                  setAlternate(event.currentTarget.value === "password" ? "password" : "keyboard-interactive")
                }
              >
                <option value="password">一次性密码</option>
                <option value="keyboard-interactive">服务器交互认证</option>
              </Select>
            </label>
            {alternate === "password" && (
              <label className="hu-field">
                一次性密码
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  maxLength={4096}
                  required
                  disabled={busy}
                />
              </label>
            )}
          </>
        ) : (
          prompt.questions.map(({ text, echo }, index) => (
            <label key={index} className="hu-field">
              <span>{text || `认证问题 ${index + 1}`}</span>
              <input
                name={String(index)}
                type={echo ? "text" : "password"}
                autoComplete={
                  prompt.method === "password"
                    ? "current-password"
                    : /\bOTP\b|验证码|动态口令/iu.test(text)
                      ? "one-time-code"
                      : "off"
                }
                required={prompt.method === "password"}
                maxLength={4096}
                autoFocus={index === 0}
                disabled={busy}
              />
            </label>
          ))
        )}
        {prompt.expiresAt && (
          <p className="ssh-auth-time">
            <span aria-hidden="true">{expired ? "认证提示已过期" : `剩余 ${remaining} 秒`}</span>
            <time dateTime={prompt.expiresAt} className="ssh-auth-deadline">
              {formatVaultInstant(prompt.expiresAt, zone, { includeYear: true, seconds: true })} 截止
            </time>
          </p>
        )}
        <div className="ssh-workspace-controls">
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            稍后回答
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => void answer(null)}>
            拒绝回答
          </Button>
        </div>
        {round && prompt.method !== "password" && <p>第 {round} 轮认证</p>}
        {expired && <p role="status">认证提示已过期。</p>}
        {error && <p role="alert">{error}</p>}
      </form>
    </Dialog>
  );
}
