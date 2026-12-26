import { Button, Dialog } from "@huhu/ui";
import { host, useCapability } from "@huhu/workbench";
import { useRef, useState } from "react";
import type { ConfigureGitAuth, GitAuthSummary } from "../../engine/remote-auth.js";
import { canSendAuthentication } from "../../shared/git-auth.js";
import { t } from "../i18n.js";
import { useCall } from "../useCall.js";

export function canConfigureAuth(remote: string): boolean {
  try {
    return canSendAuthentication(remote);
  } catch {
    return false;
  }
}

export function GitAuthStatus({ remote }: { remote: string }) {
  const desktop = Boolean(host());
  const auth = useCapability<GitAuthSummary>("sync.auth.get", { remote }, { enabled: desktop });
  if (!desktop) return <span>{t.sync.credentialDesktop}</span>;
  if (auth.isError) return <span role="alert">{t.sync.credentialLoadError}</span>;
  if (!auth.data || auth.isFetching) return <span>正在读取认证状态…</span>;
  return <span>{t.sync.credentialState[auth.data.state]}</span>;
}

export function GitCredentialFields({
  username,
  token,
  onUsername,
  onToken,
}: {
  username: string;
  token: string;
  onUsername(value: string): void;
  onToken(value: string): void;
}) {
  return (
    <>
      <label>
        {t.sync.credentialUser}
        <input
          className="hu-input"
          value={username}
          autoComplete="off"
          maxLength={128}
          onChange={(event) => onUsername(event.currentTarget.value)}
        />
      </label>
      <label>
        {t.sync.credentialToken}
        <input
          className="hu-input"
          type="password"
          value={token}
          autoComplete="off"
          maxLength={4096}
          onChange={(event) => onToken(event.currentTarget.value)}
        />
      </label>
    </>
  );
}

export function GitAuthPanel({ remote, readOnly }: { remote: string; readOnly: boolean }) {
  const auth = useCapability<GitAuthSummary>("sync.auth.get", {});
  const call = useCall();
  const [username, setUsername] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const cancelClear = useRef<HTMLButtonElement>(null);
  const [clearing, setClearing] = useState<{
    remote: string;
    revision: GitAuthSummary["revision"];
    invalid: boolean;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string }>();
  const current = auth.isFetching ? undefined : auth.data;
  const changed =
    clearing !== null &&
    (clearing.remote !== remote || (auth.data !== undefined && auth.data.revision !== clearing.revision));
  if (clearing && changed && !clearing.invalid) setClearing({ ...clearing, invalid: true });

  function closeClear() {
    if (pending.current) return;
    setClearing(null);
    setFeedback(undefined);
  }

  async function save(
    target: { remote: string; revision: GitAuthSummary["revision"] },
    credential: ConfigureGitAuth["credential"],
  ) {
    if (pending.current || readOnly) return;
    pending.current = true;
    setBusy(true);
    setFeedback(undefined);
    const result = await call<GitAuthSummary>("sync.auth.configure", {
      remote: target.remote,
      expectedRevision: target.revision,
      credential,
    });
    pending.current = false;
    setBusy(false);
    if (result.ok) {
      setClearing(null);
      setUsername("");
      setToken("");
      setFeedback({
        ok: true,
        text: credential.action === "clear" ? t.sync.credentialCleared : t.sync.credentialSaved,
      });
    } else {
      if (credential.action === "clear" && result.code === "VERSION_CONFLICT")
        setClearing((value) => value && { ...value, invalid: true });
      setFeedback({
        ok: false,
        text: result.code === "VERSION_CONFLICT" ? t.sync.credentialConflict : t.sync.credentialSaveError,
      });
    }
  }

  return (
    <form
      aria-label={t.sync.credential}
      className="hu-form"
      data-testid="sync-auth-panel"
      onSubmit={(event) => {
        event.preventDefault();
        if (!current || !username.trim() || !token) return;
        void save(
          { remote, revision: current.revision },
          {
            action: "replace",
            username: username.trim(),
            token,
            ...(current.state === "needs-reconfiguration" && { reconfigure: true }),
          },
        );
      }}
    >
      <fieldset disabled={!current || auth.isError || busy || readOnly}>
        <legend>{t.sync.credential}</legend>
        <code>{remote}</code>
        <p role="status" data-testid="sync-auth-state">
          {current && t.sync.credentialState[current.state]}
        </p>
        <GitCredentialFields username={username} token={token} onUsername={setUsername} onToken={setToken} />
        <div className="hu-row">
          <Button
            type="submit"
            variant="primary"
            loading={busy && clearing === null}
            disabled={!username.trim() || !token}
          >
            {t.sync.credentialSave}
          </Button>
          {current?.state === "configured" ? (
            <Button
              type="button"
              onClick={() => {
                setFeedback(undefined);
                setClearing({ remote, revision: current.revision, invalid: false });
              }}
            >
              {t.sync.credentialClear}
            </Button>
          ) : null}
        </div>
      </fieldset>
      {auth.isError ? (
        <div role="alert">
          {t.sync.credentialLoadError}{" "}
          <Button type="button" onClick={() => void auth.refetch()}>
            {t.sync.credentialRetry}
          </Button>
        </div>
      ) : null}
      {feedback && !clearing ? <p role={feedback.ok ? "status" : "alert"}>{feedback.text}</p> : null}
      <Dialog
        open={clearing !== null}
        title={`${t.sync.credentialClear}？`}
        initialFocusRef={cancelClear}
        busy={busy}
        error={
          clearing?.invalid
            ? "认证配置已变化。请关闭此对话框，核对远端和凭据状态后重新确认。"
            : feedback?.ok === false
              ? feedback.text
              : null
        }
        onClose={closeClear}
        actions={
          <>
            <Button ref={cancelClear} disabled={busy} onClick={closeClear}>
              取消
            </Button>
            <Button
              variant="danger"
              loading={busy}
              disabled={!current || readOnly || auth.isError || clearing?.invalid}
              onClick={() => clearing && !clearing.invalid && void save(clearing, { action: "clear" })}
            >
              {t.sync.credentialClear}
            </Button>
          </>
        }
      >
        <p>
          将删除当前资料库中为 <code>{clearing?.remote}</code> 保存的 Git 凭据。已有备份仍保留这些凭据。
        </p>
      </Dialog>
    </form>
  );
}
