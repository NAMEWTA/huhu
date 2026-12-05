import { Button, Dialog, Field } from "@huhu/ui";
import { clearBrowserDrafts, hasPreviousBrowserDrafts } from "@huhu/workbench";
import { useEffect, useState } from "react";

const mark = new URL("../../../assets/brand/huhu-mark-mono.svg", import.meta.url).href;

export function WebLogin({ busy, message, retryAt, login }: { busy: boolean; message: string; retryAt: number; login(key: string): void }) {
  const [visible, setVisible] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  const remaining = Math.max(0, Math.ceil((retryAt - now) / 1000));
  useEffect(() => {
    if (!retryAt || retryAt <= Date.now()) return;
    const interval = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= retryAt) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [retryAt]);
  return (
    <main className="web-access">
      <section className="web-access-card" aria-labelledby="login-title">
        <img src={mark} alt="" width="48" height="48" />
        <h1 id="login-title">访问 HUHU 工作台</h1>
        <p id="login-help">使用 Host 管理员提供的 Web Key 登录。</p>
        {message && <p role="alert">{message}</p>}
        {remaining > 0 && <p>剩余 {remaining} 秒可重试</p>}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (busy || remaining) return;
            const field = event.currentTarget.elements.namedItem("key") as HTMLInputElement;
            const value = field.value.trim();
            field.value = "";
            setVisible(false);
            login(value);
          }}
        >
          <Field label="Web Key" htmlFor="web-key">
            <input
              className="hu-input"
              id="web-key"
              name="key"
              type={visible ? "text" : "password"}
              placeholder="输入 Web Key"
              required
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
              aria-describedby="login-help"
              disabled={busy}
            />
          </Field>
          <Button type="button" variant="ghost" aria-pressed={visible} onClick={() => setVisible(!visible)}>
            {visible ? "隐藏 Key" : "显示 Key"}
          </Button>
          <Button type="submit" variant="primary" loading={busy} disabled={remaining > 0}>
            登录
          </Button>
        </form>
        {hasPreviousBrowserDrafts() && (
          <Button type="button" variant="ghost" onClick={() => setClearOpen(true)}>
            清除上一会话的本机草稿
          </Button>
        )}
      </section>
      <Dialog
        open={clearOpen}
        title="清除上一会话的本机草稿？"
        onClose={() => setClearOpen(false)}
        actions={
          <>
            <Button onClick={() => setClearOpen(false)}>取消</Button>
            <Button
              variant="danger"
              onClick={() => {
                clearBrowserDrafts();
                setClearOpen(false);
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

export function PreviousDrafts({ keep, discard }: { keep(): void; discard(): void }) {
  return (
    <Dialog
      open
      title="处理上一会话的草稿"
      onClose={keep}
      actions={
        <>
          <Button onClick={keep}>保留草稿并继续</Button>
          <Button variant="danger" onClick={discard}>
            放弃上一会话草稿
          </Button>
        </>
      }
    >
      <p>当前 Web Key 与上一会话不同。上一会话的草稿仍受保护。</p>
    </Dialog>
  );
}

export function WebLogout({ count, busy, error, close, logout }: { count: number; busy: boolean; error: string; close(): void; logout(policy: LogoutDraftPolicy): void }) {
  const [policy, setPolicy] = useState<LogoutDraftPolicy>("keep");
  return (
    <Dialog
      open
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
      <p>退出此浏览器后，其他会话和 Host 上运行的任务会继续。</p>
      {count ? (
        <fieldset className="web-draft-policy">
          <legend>未保存到服务器的草稿 · {count}</legend>
          {(
            [
              ["keep", "保留在此浏览器"],
              ["export", "导出草稿后退出"],
              ["clear", "清除此浏览器中的草稿"],
            ] as const
          ).map(([value, label]) => (
            <label key={value}>
              <input type="radio" name="logout-policy" value={value} checked={policy === value} disabled={busy} onChange={() => setPolicy(value)} /> {label}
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
