import { Button, Field, SlideDrawer } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { useId, useRef, useState, type FormEvent } from "react";

export function PassphraseHint() {
  return (
    <p className="hu-hint-text">
      口令保存在资料库所在设备的 .huhu/local/ 下，仅当前副本自动解锁，换设备后需要重新输入。Huhu
      同步和导出会跳过此目录，直接复制整个文件夹会带上口令。请单独保管口令。
    </p>
  );
}

export function UnlockCredentials({ onClose, onUnlocked }: { onClose(): void; onUnlocked(): void }) {
  const id = useId();
  const engine = useEngine();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(true);
  const unlocked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!open || busy || !input.current) return;
    setBusy(true);
    setError("");
    try {
      await engine.call("ssh.hosts.unlock", { vaultPassphrase: input.current.value }, { write: true });
      unlocked.current = true;
      if (input.current) input.current.value = "";
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "解锁失败，密文未更改。");
      input.current?.select();
    } finally {
      setBusy(false);
    }
  }
  return (
    <SlideDrawer
      open={open}
      side="right"
      variant="panel"
      title="解锁 SSH 凭据"
      onClose={() => setOpen(false)}
      onClosed={() => (unlocked.current ? onUnlocked() : onClose())}
      busy={busy}
      initialFocusRef={input}
    >
      <form className="hu-stack" onSubmit={(event) => void submit(event)}>
        <p>此副本已收到密文，请输入原加密口令。忘记口令后无法恢复原密码。</p>
        <Field label="加密口令" htmlFor={id}>
          <input id={id} ref={input} type="password" required autoComplete="off" maxLength={4096} readOnly={busy} />
        </Field>
        <PassphraseHint />
        {error && (
          <p role="alert" className="hu-field-error">
            {error}
          </p>
        )}
        <div className="row">
          <Button type="button" disabled={busy} onClick={() => setOpen(false)}>
            取消
          </Button>
          <Button variant="primary" type="submit" disabled={busy}>
            解锁
          </Button>
        </div>
      </form>
    </SlideDrawer>
  );
}
