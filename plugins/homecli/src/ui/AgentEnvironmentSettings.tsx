import { DialogPresence, type DialogPresentation, Select, Button, Dialog, SettingsGroup, SettingsRow } from "@huhu/ui";
import { SwipeActionRow } from "@huhu/ui/swipe-row";
import { host, useCapability, useEngine } from "@huhu/workbench";
import { Plus } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import type { AgentEnvironmentProfile } from "../engine/launch-environment.js";
import { AGENT_CATALOG } from "../shared/catalog.js";

const listCapability = "homecli.sessions.environments.list";
const providers = [
  ...AGENT_CATALOG.map(({ id, displayName }) => ({ id, label: displayName })),
  { id: "shell", label: "终端" },
] as const;
type Profile = AgentEnvironmentProfile;
type Variable = { id: number; name: string; value: string };
type EnvironmentDraft = { name: string; provider: Profile["provider"]; rows: Variable[] };

export function AgentEnvironmentSettings() {
  const engine = useEngine();
  const desktop = Boolean(host());
  const list = useCapability<{ profiles: Profile[] }>(listCapability, {}, { enabled: desktop });
  const [editing, setEditing] = useState<Profile | "new" | null>(null);
  const [draft, setDraft] = useState<EnvironmentDraft>();
  const [deleting, setDeleting] = useState<Profile | null>(null);
  const [deletingNow, setDeletingNow] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [exit, setExit] = useState<{ profile: Profile; index: number; done: boolean }>();
  const cancelRemove = useRef<HTMLButtonElement>(null);
  const profiles = list.data?.profiles ?? [];
  const rows = profiles.filter(({ id }) => id !== exit?.profile.id);
  if (exit && !exit.done) rows.splice(exit.index, 0, exit.profile);
  if (exit?.done && rows.length === profiles.length) setExit(undefined);
  if (!desktop) return null;

  async function remove() {
    if (!deleting || deletingNow) return;
    setDeletingNow(true);
    setRemoveError(null);
    try {
      await engine.call(
        "homecli.sessions.environments.remove",
        { id: deleting.id, expectedRevision: deleting.revision },
        { write: true },
      );
      setExit({
        profile: deleting,
        index: Math.max(
          0,
          rows.findIndex(({ id }) => id === deleting.id),
        ),
        done: false,
      });
      setDeleting(null);
      await list.refetch();
    } catch (error) {
      setRemoveError(error instanceof Error ? error.message : String(error));
    } finally {
      setDeletingNow(false);
    }
  }
  return (
    <SettingsGroup
      title="启动环境"
      data-testid="homecli-environment-settings"
      actions={
        <Button icon={Plus} disabled={!list.data} onClick={() => setEditing("new")}>
          新建启动环境
        </Button>
      }
    >
      {list.isError ? <p role="alert">{list.error.message}</p> : null}
      {rows.map((profile) => (
        <SwipeActionRow
          key={profile.id}
          label={`启动环境 ${profile.name}`}
          moreAction="delete"
          onEdit={() => setEditing(profile)}
          disabled={deletingNow || Boolean(exit && !exit.done)}
          collapsing={exit?.profile.id === profile.id}
          onCollapsed={() => setExit((current) => current && { ...current, done: true })}
          onDelete={() => {
            setRemoveError(null);
            setDeleting(profile);
          }}
        >
          <SettingsRow
            title={profile.name}
            description={providers.find(({ id }) => id === profile.provider)?.label ?? profile.provider}
            fullWidth
          />
        </SwipeActionRow>
      ))}
      <DialogPresence>
        {(presentation) =>
          editing ? (
            <EnvironmentForm
              presentation={presentation}
              key={editing === "new" ? "new" : editing.id}
              profile={editing === "new" ? null : editing}
              {...(editing === "new" && { draft })}
              close={(snapshot) => {
                if (editing === "new") setDraft(snapshot);
                setEditing(null);
              }}
              saved={() => {
                if (editing === "new") setDraft(undefined);
                setEditing(null);
                void list.refetch();
              }}
            />
          ) : null
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          deleting ? (
            <Dialog
              {...presentation}
              title={`删除“${deleting.name}”？`}
              error={removeError}
              initialFocusRef={cancelRemove}
              onClose={() => {
                if (!deletingNow) setDeleting(null);
              }}
              actions={
                <>
                  <Button ref={cancelRemove} disabled={deletingNow} onClick={() => setDeleting(null)}>
                    取消
                  </Button>
                  <Button variant="danger" loading={deletingNow} onClick={() => void remove()}>
                    删除启动环境
                  </Button>
                </>
              }
            >
              <p>删除此启动环境和其中的普通变量。</p>
            </Dialog>
          ) : null
        }
      </DialogPresence>
    </SettingsGroup>
  );
}

function EnvironmentForm({
  presentation,
  profile,
  draft,
  close,
  saved,
}: {
  profile: Profile | null;
  draft?: EnvironmentDraft | undefined;
  close(draft?: EnvironmentDraft): void;
  saved(): void;
} & { presentation?: DialogPresentation }) {
  const engine = useEngine();
  const form = useId();
  const [name, setName] = useState(draft?.name ?? profile?.name ?? "");
  const [provider, setProvider] = useState<Profile["provider"]>(draft?.provider ?? profile?.provider ?? "codex");
  const [sequence, setSequence] = useState(() => Math.max(255, ...(draft?.rows.map(({ id }) => id) ?? [])) + 1);
  const [rows, setRows] = useState<Variable[]>(
    () => draft?.rows ?? (profile?.ordinary ?? []).map((item, id) => ({ ...item, id })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edit = (id: number, changes: Partial<Variable>) =>
    setRows((previous) => previous.map((row) => (row.id === id ? { ...row, ...changes } : row)));
  const dismiss = () => {
    if (busy) return;
    close(profile ? undefined : { name, provider, rows });
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const ordinary = rows.map(({ name, value }) => ({ name, value }));
    setBusy(true);
    setError(null);
    try {
      await engine.call(
        "homecli.sessions.environments.save",
        {
          ...(profile && { id: profile.id }),
          expectedRevision: profile?.revision ?? null,
          name: name.trim(),
          provider,
          ordinary,
        },
        { write: true },
      );
      saved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title={profile ? "编辑启动环境" : "新建启动环境"}
      dismissOnBackdrop={!profile}
      busy={busy}
      wide
      error={error}
      onClose={dismiss}
      actions={
        <>
          <Button disabled={busy} onClick={dismiss}>
            取消
          </Button>
          <Button type="submit" form={form} variant="primary" loading={busy}>
            保存启动环境
          </Button>
        </>
      }
    >
      <form id={form} autoComplete="off" onSubmit={(event) => void submit(event)}>
        <label className="hu-field" htmlFor={`${form}-name`}>
          <span>环境名称</span>
          <input
            id={`${form}-name`}
            autoFocus
            required
            maxLength={160}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="hu-field">
          <label htmlFor={`${form}-provider`}>智能体</label>
          <Select
            id={`${form}-provider`}
            disabled={busy}
            value={provider}
            onChange={(event) => setProvider(event.target.value as Profile["provider"])}
          >
            {providers.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        {rows.map((row, index) => {
          const name = `${form}-name-${row.id}`;
          const value = `${form}-value-${row.id}`;
          return (
            <fieldset key={row.id} disabled={busy}>
              <legend>普通变量 {index + 1}</legend>
              <label className="hu-field" htmlFor={name}>
                <span>变量名</span>
                <input
                  id={name}
                  required
                  pattern="[A-Za-z_][A-Za-z0-9_]*"
                  maxLength={128}
                  value={row.name}
                  onChange={(event) => edit(row.id, { name: event.target.value })}
                />
              </label>
              <label className="hu-field" htmlFor={value}>
                <span>变量值</span>
                <input
                  id={value}
                  maxLength={16384}
                  value={row.value}
                  onChange={(event) => edit(row.id, { value: event.target.value })}
                />
              </label>
              <Button variant="ghost" onClick={() => setRows((previous) => previous.filter(({ id }) => id !== row.id))}>
                移除变量
              </Button>
            </fieldset>
          );
        })}
        <div className="row">
          <Button
            icon={Plus}
            disabled={busy || rows.length >= 64}
            onClick={() => {
              setSequence(sequence + 1);
              setRows((previous) => [...previous, { id: sequence, name: "", value: "" }]);
            }}
          >
            添加普通变量
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
