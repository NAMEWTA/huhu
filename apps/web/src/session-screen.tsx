import { Button, Dialog, Field, SecretVisibilityButton, useRetainedValue } from "@huhu/ui";
import { BrandMark, preparePreviousDraftClear, hasPreviousBrowserDrafts } from "@huhu/workbench";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export function WebLogin({
  busy,
  message,
  retryAt,
  keyRejected,
  login,
}: {
  busy: boolean;
  message: string;
  retryAt: number;
  keyRejected: number;
  login(key: string): void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [key, setKey] = useState("");
  const [visible, setVisible] = useState(false);
  const [discard, setDiscard] = useState<() => void>();
  const [clearFailed, setClearFailed] = useState(false);
  const [now, setNow] = useState(Date.now);
  const remaining = Math.max(0, Math.ceil((retryAt - now) / 1000));
  useLayoutEffect(() => {
    setKey("");
    setVisible(false);
  }, [keyRejected]);
  useLayoutEffect(() => {
    if (!busy && message && (document.activeElement === document.body || document.activeElement === input.current)) {
      input.current?.focus();
      input.current?.scrollIntoView({ block: "nearest" });
    }
  }, [busy, message]);
  useEffect(() => {
    setNow(Date.now());
    if (!retryAt || retryAt <= Date.now()) return;
    const interval = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= retryAt) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [retryAt]);
  return (
    <main className="shell-web-access">
      <section className="shell-web-access-card" aria-labelledby="login-title">
        <BrandMark className="shell-web-access-mark" />
        <h1 id="login-title">访问 HUHU 工作台</h1>
        <p id="login-help">使用管理员提供的网页访问密钥登录。</p>
        {message && (
          <p id="login-error" role="alert">
            {message}
          </p>
        )}
        {remaining > 0 && (
          <p className="shell-web-access-retry" role="status">
            剩余 {remaining} 秒可重试
          </p>
        )}
        {location.pathname !== "/" && <p>登录后将返回链接指定的页面。</p>}
        <form
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            if (busy || remaining) return;
            if (key.trim()) login(key.trim());
          }}
        >
          <Field label="网页访问密钥" htmlFor="web-key">
            <div className="shell-web-access-key">
              <input
                ref={input}
                className="hu-input"
                id="web-key"
                name="key"
                type={visible ? "text" : "password"}
                placeholder="输入密钥"
                value={key}
                onChange={(event) => setKey(event.target.value)}
                required
                autoFocus
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
                aria-describedby={message ? "login-help login-error" : "login-help"}
                disabled={busy}
              />
              <SecretVisibilityButton visible={visible} onChange={setVisible} />
            </div>
          </Field>
          <Button type="submit" variant="primary" loading={busy} disabled={remaining > 0}>
            登录
          </Button>
        </form>
        {hasPreviousBrowserDrafts() && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              try {
                const action = preparePreviousDraftClear();
                setDiscard(() => action);
                setClearFailed(false);
              } catch {
                setClearFailed(true);
              }
            }}
          >
            清除上一会话的本机草稿
          </Button>
        )}
        {clearFailed && <p role="alert">无法清除草稿，请检查本机存储后重试。</p>}
      </section>
      <Dialog
        open={!!discard}
        title="清除上一会话的本机草稿？"
        onClose={() => setDiscard(undefined)}
        actions={
          <>
            <Button onClick={() => setDiscard(undefined)}>取消</Button>
            <Button
              variant="danger"
              onClick={() => {
                try {
                  discard?.();
                } catch {
                  setClearFailed(true);
                }
                setDiscard(undefined);
              }}
            >
              清除草稿
            </Button>
          </>
        }
      >
        <p>这会永久移除此浏览器保留的上一会话草稿。</p>
      </Dialog>
    </main>
  );
}

export type LogoutDraftPolicy = "keep" | "export" | "clear";

export function PreviousDrafts({ open, keep, discard }: { open: boolean; keep(): void; discard(): void }) {
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    if (!open) setFailed(false);
  }, [open]);
  function remove() {
    try {
      discard();
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  return (
    <Dialog
      open={open}
      title="处理上一会话的草稿"
      error={failed ? "无法清除上一会话的全部草稿，请检查本机存储后重试。" : ""}
      onClose={keep}
      actions={
        <>
          <Button onClick={keep}>保留草稿并继续</Button>
          <Button variant="danger" onClick={remove}>
            放弃上一会话草稿
          </Button>
        </>
      }
    >
      <p>当前网页访问密钥与上一会话不同。上一会话的草稿仍受保护。</p>
    </Dialog>
  );
}

export function WebLogout({
  count,
  busy,
  error,
  close,
  logout,
}: {
  count: number | "unknown" | null;
  busy: boolean;
  error: string;
  close(): void;
  logout(policy: LogoutDraftPolicy): void;
}) {
  const [policy, setPolicy] = useState<LogoutDraftPolicy>("keep");
  const visibleCount = useRetainedValue(count);
  useLayoutEffect(() => {
    if (count !== null) setPolicy("keep");
  }, [count]);
  return (
    <Dialog
      open={count !== null}
      title="退出 Web 工作台？"
      onClose={close}
      busy={busy}
      actions={
        <>
          <Button disabled={busy} onClick={close}>
            取消
          </Button>
          <Button variant="danger" loading={busy} onClick={() => logout(policy)}>
            确认退出
          </Button>
        </>
      }
    >
      <p>退出此浏览器后，其他会话和正在运行的任务会继续。</p>
      {visibleCount === "unknown" ? (
        <p>未能确认本机草稿数量。请检查其他页面是否有未保存的草稿，存储恢复后可在本页重试。</p>
      ) : visibleCount ? (
        <fieldset className="shell-web-draft-policy">
          <legend>未保存到服务器的草稿 · {visibleCount}</legend>
          {(
            [
              ["keep", "保留在此浏览器"],
              ["export", "导出草稿后退出"],
              ["clear", "清除此浏览器中的草稿"],
            ] as const
          ).map(([value, label]) => (
            <label key={value}>
              <input
                type="radio"
                name="logout-policy"
                value={value}
                checked={policy === value}
                disabled={busy}
                onChange={() => setPolicy(value)}
              />{" "}
              {label}
            </label>
          ))}
        </fieldset>
      ) : (
        <p>当前没有尚未保存的草稿。</p>
      )}
      {error && <p role="alert">{error}</p>}
    </Dialog>
  );
}

export function WebConnectionNotice({
  retry,
  signIn,
}: {
  retry(): Promise<"same" | "changed" | "offline" | undefined>;
  signIn(): boolean | undefined;
}) {
  const checking = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function connect() {
    if (checking.current) return;
    checking.current = true;
    setPending(true);
    setError("");
    try {
      const result = await retry();
      if (result === "offline") setError("暂时无法连接，请检查网络后重试。");
    } finally {
      checking.current = false;
      setPending(false);
    }
  }
  return (
    <section className="shell-web-connection" aria-label="工作台连接">
      <div role="status">
        <strong>与工作台的连接已中断</strong>
        <span>{error || "正在自动重连。重新登录前会先将未保存的草稿保留在此浏览器中。"}</span>
      </div>
      <div className="row">
        <Button variant="primary" loading={pending} onClick={() => void connect()}>
          重新连接
        </Button>
        <Button
          disabled={pending}
          onClick={() => {
            if (signIn() === false) setError("无法保留当前草稿，请检查本机存储后重试。");
          }}
        >
          重新登录
        </Button>
      </div>
    </section>
  );
}
