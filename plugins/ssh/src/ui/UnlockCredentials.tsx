import { Button, Field, SlideDrawer } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { useId, useRef, useState, type FormEvent } from "react";

export function PassphraseField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange(value: string): void;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <input
        id={id}
        aria-describedby={hint}
        type="password"
        autoComplete="off"
        maxLength={4096}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

export function PassphraseHint({ id }: { id: string }) {
  return (
    <p id={id} className="hu-hint-text">
      同步、复制资料库和完整备份会携带解锁密钥。持有完整副本的人可使用已保存的主机凭据。
      分享包不含解锁密钥。请单独保管加密口令，密钥缺失时需要重新输入。
    </p>
  );
}

export function UnlockCredentials({ onClose, onUnlocked }: { onClose(): void; onUnlocked(): void }) {
  const id = useId();
  const hint = useId();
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
        <p>此副本缺少解锁密钥，请输入原加密口令。口令本身不会保存。</p>
        <Field label="加密口令" htmlFor={id}>
          <input
            id={id}
            ref={input}
            type="password"
            required
            aria-describedby={hint}
            autoComplete="off"
            maxLength={4096}
            readOnly={busy}
          />
        </Field>
        <PassphraseHint id={hint} />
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
