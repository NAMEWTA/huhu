import {
  FileInput,
  DialogPresence,
  type DialogPresentation,
  useTextCopy,
  Button,
  Dialog,
  EmptyState,
  PageHead,
} from "@huhu/ui";
import { SwipeActionRow } from "@huhu/ui/swipe-row";
import { host as desktopHost, useCapability, useEngine } from "@huhu/workbench";
import { KeyRound } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { useRemovedRows } from "./useRemovedRows.js";
import type { AddSshKey, SshKeySummary } from "../shared/key-library.js";

function AddKeyDialog({
  presentation,
  action,
  onClose,
  save,
}: { action: AddSshKey["action"]; onClose(): void; save(input: AddSshKey): Promise<void> } & {
  presentation?: DialogPresentation;
}) {
  const formId = useId();
  const [privateKey, setPrivateKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const pending = useRef(false);

  async function importFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setError("私钥文件不能超过 1 MiB。");
      return;
    }
    setReading(true);
    setError("");
    try {
      setPrivateKey(await file.text());
    } catch {
      setError("无法读取私钥文件。");
    } finally {
      setReading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || reading) return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const passphrase = String(form.get("passphrase") ?? "") || undefined;
    const draft = { name, ...(passphrase && { passphrase }) };
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await save(action === "generate" ? { action, ...draft } : { action, ...draft, privateKey });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法保存密钥。");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title={action === "generate" ? "生成 Ed25519 密钥" : "导入 SSH 私钥"}
      onClose={() => {
        if (!busy && !reading) onClose();
      }}
      actions={
        <>
          <Button disabled={busy || reading} onClick={onClose}>
            取消
          </Button>
          <Button type="submit" form={formId} loading={busy} disabled={reading} variant="primary">
            保存密钥
          </Button>
        </>
      }
    >
      <form id={formId} method="post" className="hu-form-body" onSubmit={(event) => void submit(event)}>
        <label className="hu-field">
          名称
          <input name="name" required maxLength={120} disabled={busy} />
        </label>
        {action === "import" && (
          <>
            <label className="hu-field">
              选择私钥文件
              <FileInput
                disabled={busy || reading}
                onChange={(event) => void importFile(event.currentTarget.files?.[0])}
              />
            </label>
            <label className="hu-field">
              私钥内容
              <textarea
                name="privateKey"
                required
                maxLength={1024 * 1024}
                rows={5}
                spellCheck={false}
                value={privateKey}
                disabled={busy || reading}
                onChange={(event) => setPrivateKey(event.currentTarget.value)}
              />
            </label>
          </>
        )}
        <label className="hu-field">
          私钥口令（可选）
          <input name="passphrase" type="password" autoComplete="new-password" disabled={busy} maxLength={1024} />
        </label>
        {error && (
          <p className="hu-field-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}

export function KeyLibraryPanel() {
  const engine = useEngine();
  const keys = useCapability<SshKeySummary[]>("ssh.keys.list", {});
  const [add, setAdd] = useState<AddSshKey["action"]>();
  const cancelRemove = useRef<HTMLButtonElement>(null);
  const [remove, setRemove] = useState<SshKeySummary>();
  const removingRows = useRemovedRows(keys.data ?? [], (key) => key.id);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const clipboard = useTextCopy(desktopHost()?.copyText);

  async function copy(key: SshKeySummary) {
    setError("");
    setStatus("");
    if ((await clipboard.copy(key.publicKey)) === "copied") setStatus(`已复制「${key.name}」的公钥`);
  }

  async function removeKey(key: SshKeySummary) {
    setBusy(true);
    setError("");
    try {
      await engine.call("ssh.keys.remove", { id: key.id, revision: key.revision }, { write: true });
      removingRows.remove(key);
      setRemove(undefined);
      await keys.refetch();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法删除密钥。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="hu-view-content">
      <PageHead
        title="SSH 密钥"
        description="私钥随资料库同步和完整备份，持有完整副本的人可使用私钥。身份文件和 SSH Agent 在主机配置中选择。"
      />
      <div className="ssh-workspace-controls">
        <Button onClick={() => setAdd("import")}>导入私钥</Button>
        <Button onClick={() => setAdd("generate")}>生成 Ed25519</Button>
      </div>
      <p role="status">{status}</p>
      {(keys.error || (error && !remove)) && <p role="alert">{error || keys.error?.message}</p>}
      {keys.isPending && <p role="status">正在读取已保存的 SSH 密钥…</p>}
      {keys.data && removingRows.rows.length === 0 && (
        <EmptyState
          icon={KeyRound}
          title="尚无已保存的 SSH 密钥"
          hint="导入已有私钥或生成新的 Ed25519 密钥后，可以在主机配置的认证方式里选择。"
        />
      )}
      <ul className="hu-stack">
        {removingRows.rows.map((key) => (
          <li key={key.id}>
            <SwipeActionRow
              label={key.name}
              disabled={busy || key.referenced}
              collapsing={removingRows.isCollapsing(key)}
              onCollapsed={() => removingRows.finish(key)}
              onDelete={() => {
                setError("");
                setRemove(key);
              }}
            >
              <div className="hu-stack">
                <strong>{key.name}</strong>
                <code>
                  {key.keyType} {key.fingerprint}
                </code>
                <p>
                  {key.encrypted ? "需要私钥口令" : "无私钥口令"} · {key.available ? "可用" : "不可用"}
                  {key.referenced ? " · 已被主机引用" : ""}
                </p>
                <div className="ssh-workspace-controls">
                  <Button onClick={() => void copy(key)} aria-label={`复制「${key.name}」公钥`}>
                    复制公钥
                  </Button>
                </div>
              </div>
            </SwipeActionRow>
          </li>
        ))}
      </ul>
      <DialogPresence>
        {(presentation) =>
          add && (
            <AddKeyDialog
              presentation={presentation}
              action={add}
              onClose={() => setAdd(undefined)}
              save={async (input) => {
                await engine.call("ssh.keys.add", input, { write: true });
                setAdd(undefined);
                await keys.refetch();
              }}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          remove && (
            <Dialog
              {...presentation}
              title={`删除「${remove.name}」`}
              initialFocusRef={cancelRemove}
              busy={busy}
              onClose={() => {
                if (!busy) setRemove(undefined);
              }}
              actions={
                <>
                  <Button ref={cancelRemove} disabled={busy} onClick={() => setRemove(undefined)}>
                    取消
                  </Button>
                  <Button variant="danger" loading={busy} onClick={() => void removeKey(remove)}>
                    删除密钥
                  </Button>
                </>
              }
            >
              <p>此操作会删除资料库中保存的私钥。</p>
              {error && <p role="alert">{error}</p>}
            </Dialog>
          )
        }
      </DialogPresence>
      {clipboard.dialog}
    </section>
  );
}
