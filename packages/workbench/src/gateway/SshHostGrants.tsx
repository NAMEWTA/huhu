import { sshManagementGrantActive, type SshManagementGrant, type ToolAccessResources, type ToolAccessSnapshot } from "@huhu/contracts";
import { Badge, Banner, Button, CalendarDateField, DataTable, Dialog, Field, Select, SwipeActionRow, useRetainedValue } from "@huhu/ui";
import { useId, useRef, useState } from "react";
import { CapabilityError } from "../engine-client/client.js";
import { useCapability, useEngine, useEngineEvents, useQueryClient } from "../engine-client/react.js";

type Host = { id: string; name: string; host: string; port: number; user: string; auth: { source: string } };
type Draft = { revision: number; ids: ReadonlySet<string> };
type Token = { id: string; name: string };

export function SshHostGrants({ policy, writable, desktop, tokens }: { policy: ToolAccessSnapshot | undefined; writable: boolean; desktop: boolean; tokens: readonly Token[] | undefined }) {
  return (
    <>
      <SelectedHosts policy={policy} writable={writable} />
      {desktop && policy?.state === "ready" && <ManagementGrants policy={policy} writable={writable} tokens={tokens} />}
    </>
  );
}

function SelectedHosts({ policy, writable }: { policy: ToolAccessSnapshot | undefined; writable: boolean }) {
  const engine = useEngine();
  const query = useQueryClient();
  const title = useId();
  const hosts = useCapability<Host[]>("ssh.hosts.list");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const saved = policy?.state === "ready" ? (policy.resources?.["ssh.hosts"] ?? []) : [];
  const selected = draft?.ids ?? new Set(saved);
  const currentHosts = hosts.isSuccess ? hosts.data : [];
  const rows = new Map(currentHosts.filter(({ auth }) => auth.source === "ssh").map(({ id, name, host, port, user }) => [id, `${name} · ${user}@${host.includes(":") ? `[${host}]` : host}:${port}`]));
  for (const id of saved) if (!rows.has(id)) rows.set(id, `主机不可用 · ${id}`);
  const changed = selected.size !== saved.length || saved.some((id) => !selected.has(id));
  const stale = draft !== null && policy?.state === "ready" && draft.revision !== policy.revision;
  const editingBlocked = busy || !writable || policy?.state !== "ready";
  const sshDisabled = hosts.error instanceof CapabilityError && hosts.error.code === "PLUGIN_DISABLED";
  const refresh = () => query.invalidateQueries({ queryKey: [engine.vaultId, "gateway.get"] });

  function choose(id: string, checked: boolean) {
    if (!writable || policy?.state !== "ready") return;
    setError("");
    setMessage("");
    setDraft((previous) => {
      const ids = new Set(previous?.ids ?? saved);
      if (checked) ids.add(id);
      else ids.delete(id);
      return { ids, revision: previous?.revision ?? policy.revision };
    });
  }

  async function save() {
    if (!draft || !changed || editingBlocked || stale) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const resources: ToolAccessResources = { "ssh.hosts": [...draft.ids].sort() };
      const preview = await engine.call<{ revision: number; catalogRevision: string }>("gateway.policy.preview", { resources, expectedRevision: draft.revision });
      await engine.call("gateway.policy.update", { resources, expectedRevision: preview.revision, catalogRevision: preview.catalogRevision }, { write: true });
      setDraft(null);
      await refresh();
      setMessage("已保存 SSH 主机授权。");
    } catch (failure) {
      setError(failure instanceof CapabilityError && failure.code === "VERSION_CONFLICT" ? "授权策略已变化。请核对当前授权后重新选择。" : failure instanceof Error ? failure.message : String(failure));
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="hu-card hu-gateway-host-grants"
      aria-labelledby={title}
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <header className="hu-card-head">
        <h2 id={title}>允许外部工具访问的 SSH 主机</h2>
        {policy?.state === "ready" && <Badge tone={saved.length ? "success" : "neutral"}>已授权 {saved.length} 台</Badge>}
        {draft && <Badge>选中 {selected.size} 台</Badge>}
      </header>
      <fieldset className="hu-gateway-grants" aria-labelledby={title} disabled={editingBlocked}>
        {sshDisabled ? <Banner>SSH 模块已停用。</Banner> : hosts.isError ? <Banner tone="danger">无法读取已保存的 SSH 主机。</Banner> : null}
        {rows.size === 0 && !hosts.isError ? <p>{hosts.isPending ? "正在读取 SSH 主机…" : "没有已保存的 SSH 主机。"}</p> : null}
        {[...rows].map(([id, label]) => (
          <label className="hu-gateway-grant-host" key={id}>
            <input type="checkbox" name="ssh.hosts" value={id} checked={selected.has(id)} disabled={stale} onChange={(event) => choose(id, event.target.checked)} />
            <span>{label}</span>
          </label>
        ))}
        {rows.size > 0 ? (
          <div className="hu-gateway-grant-actions">
            <Button type="submit" variant="primary" disabled={!changed || stale}>
              保存主机授权
            </Button>
            {draft && (
              <Button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setError("");
                }}
              >
                放弃修改
              </Button>
            )}
          </div>
        ) : null}
      </fieldset>
      {error || stale ? <Banner tone="danger">{error || "授权策略已变化。请核对当前授权后重新选择。"}</Banner> : null}
      {message && <Banner tone="blue">{message}</Banner>}
    </form>
  );
}

type ManagementDraft = { action: "grant" | "revoke"; revision: number; grant: SshManagementGrant };

function ManagementGrants({ policy, writable, tokens }: { policy: Extract<ToolAccessSnapshot, { state: "ready" }>; writable: boolean; tokens: readonly Token[] | undefined }) {
  const engine = useEngine();
  const query = useQueryClient();
  const title = useId();
  const form = useId();
  const subjectField = useId();
  const cancelRevoke = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<ManagementDraft | null>(null);
  const retainedDraft = useRetainedValue(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [undo, setUndo] = useState<{ revision: number; grant: SshManagementGrant } | null>(null);
  const [policyTime, setPolicyTime] = useState(() => new Date());
  useEngineEvents((event) => {
    if (event.type === "entity.changed" && "kind" in event.payload && event.payload.kind === "tool-access") setPolicyTime(new Date(event.at));
  });
  const grants = policy.resources?.["ssh.management"] ?? [];
  const [exit, setExit] = useState<{ grant: SshManagementGrant; index: number; done: boolean }>();
  const grantRows = grants.filter(({ subject }) => subject !== exit?.grant.subject);
  if (exit && !exit.done) grantRows.splice(exit.index, 0, exit.grant);
  if (exit?.done && grantRows.length === grants.length) setExit(undefined);
  const subjects = new Map<SshManagementGrant["subject"], string>([["cli", "CLI（本机）"]]);
  for (const { id, name } of tokens ?? []) subjects.set(`mcp:${id}`, `MCP · ${name} · ${id}`);
  const subjectLabel = (subject: SshManagementGrant["subject"]) => subjects.get(subject) ?? `MCP · ${subject.slice(4)}`;
  const selectedCount = policy.resources?.["ssh.hosts"]?.length ?? 0;
  const active = (grant: SshManagementGrant) => subjects.has(grant.subject) && sshManagementGrantActive(grant, policyTime);
  const stale = draft !== null && draft.revision !== policy.revision;
  const conflict = "授权策略已变化。请核对当前授权后重新操作。";
  const expired = draft?.action === "grant" && !sshManagementGrantActive(draft.grant, policyTime);

  function open(action: ManagementDraft["action"], grant: SshManagementGrant) {
    setError("");
    setDraft({ action, grant, revision: policy.revision });
  }

  async function save({ action, grant, revision }: ManagementDraft) {
    if (busy || !writable) return;
    setBusy(true);
    setError("");
    setMessage("");
    setUndo(null);
    try {
      const others = grants.filter(({ subject }) => subject !== grant.subject);
      const resources: ToolAccessResources = { "ssh.management": action === "revoke" ? others : [...others, grant] };
      const preview = await engine.call<{ revision: number; catalogRevision: string }>("gateway.policy.preview", { resources, expectedRevision: revision });
      const saved = await engine.call<{ revision: number }>("gateway.policy.update", { resources, expectedRevision: preview.revision, catalogRevision: preview.catalogRevision }, { write: true });
      setDraft(null);
      if (action === "grant" && exit?.grant.subject === grant.subject) setExit(undefined);
      if (action === "revoke") {
        setExit({
          grant,
          index: Math.max(
            0,
            grants.findIndex(({ subject }) => subject === grant.subject),
          ),
          done: false,
        });
        if (active(grant)) setUndo({ revision: saved.revision, grant });
      }
      setMessage(action === "revoke" ? "已撤销 SSH 配置管理权。" : "已保存 SSH 配置管理权。");
    } catch (failure) {
      setError(failure instanceof CapabilityError && failure.code === "VERSION_CONFLICT" ? conflict : failure instanceof Error ? failure.message : String(failure));
    } finally {
      await query.invalidateQueries({ queryKey: [engine.vaultId, "gateway.get"] });
      setBusy(false);
    }
  }

  return (
    <section className="hu-card" aria-labelledby={title}>
      <h3 id={title}>Vault SSH 配置管理权</h3>
      <p>可创建 SSH 主机并修改端点和路由。工具开放、任务委派、主机信任和设备权限仍适用。</p>
      <Button type="button" variant="primary" disabled={!writable || busy} onClick={() => open("grant", grants.find(({ subject }) => subject === "cli") ?? { subject: "cli", expiresOn: null })}>
        授予管理权
      </Button>
      {grantRows.length ? (
        <div className="hu-stack" role="list" aria-label="Vault SSH 配置管理权">
          {grantRows.map((grant) => (
            <SwipeActionRow
              key={grant.subject}
              role="listitem"
              label={subjectLabel(grant.subject)}
              disabled={!writable || busy || Boolean(exit && !exit.done)}
              collapsing={exit?.grant.subject === grant.subject}
              onCollapsed={() => setExit((current) => current && { ...current, done: true })}
              onDelete={() => open("revoke", grant)}
            >
              <div className="row">
                <strong>{subjectLabel(grant.subject)}</strong>
                <span>{grant.expiresOn ?? "长期"}</span>
                <span>{active(grant) ? "有效" : !sshManagementGrantActive(grant, policyTime) ? "已到期" : tokens ? "凭据不可用" : "正在读取凭据"}</span>
                <Button type="button" variant="ghost" disabled={!writable || busy || Boolean(exit && !exit.done)} aria-label={`撤销 ${subjectLabel(grant.subject)} 的管理权`} onClick={() => open("revoke", grant)}>
                  撤销
                </Button>
              </div>
            </SwipeActionRow>
          ))}
        </div>
      ) : (
        <p>没有配置管理授权。受限主体仅能使用已选主机。</p>
      )}
      <details>
        <summary>各主体的实际权限</summary>
        <DataTable
          label="各主体的实际权限"
          rows={[...subjects].map(([subject, name]) => ({ name, subject }))}
          rowKey={({ subject }) => subject}
          columns={[
            { id: "subject", header: "主体", cell: ({ name }) => name },
            { id: "hosts", header: "使用的主机", cell: ({ subject }) => (grants.some((grant) => grant.subject === subject && active(grant)) ? "Vault 中的 SSH 主机" : `${selectedCount} 台已选主机`) },
            { id: "manage", header: "配置管理", cell: ({ subject }) => (grants.some((grant) => grant.subject === subject && active(grant)) ? "可管理" : "不可创建主机或修改端点") },
          ]}
        />
      </details>
      {error && !draft && <p role="alert">{error}</p>}
      <p role="status">{message}</p>
      {undo && (
        <Button type="button" disabled={busy || !writable || Boolean(exit && !exit.done) || !active(undo.grant)} onClick={() => void save({ action: "grant", ...undo })}>
          恢复管理权
        </Button>
      )}
      {retainedDraft && (
        <Dialog
          open={draft !== null}
          busy={busy}
          title={retainedDraft.action === "grant" ? "授予 SSH 配置管理权" : "撤销 SSH 配置管理权"}
          {...(retainedDraft.action === "revoke" && { initialFocusRef: cancelRevoke })}
          onClose={() => {
            if (!busy) setDraft(null);
          }}
          error={error || (stale ? conflict : expired ? "到期日不能早于今天（UTC）。" : undefined)}
          actions={
            <>
              <Button type="button" ref={cancelRevoke} disabled={busy} onClick={() => setDraft(null)}>
                取消
              </Button>
              <Button type="submit" form={form} variant={retainedDraft.action === "grant" ? "primary" : "danger"} disabled={busy || stale || expired || !writable} loading={busy}>
                {retainedDraft.action === "grant" ? "保存管理授权" : "确认撤销"}
              </Button>
            </>
          }
        >
          <form
            id={form}
            method="post"
            onSubmit={(event) => {
              event.preventDefault();
              if (draft && !stale && !expired) void save(draft);
            }}
          >
            {retainedDraft.action === "grant" ? (
              <>
                <Field label="主体" htmlFor={subjectField}>
                  <Select
                    id={subjectField}
                    value={retainedDraft.grant.subject}
                    disabled={busy}
                    onChange={(event) => {
                      const next = [...subjects.keys()].find((subject) => subject === event.target.value);
                      if (next) setDraft({ ...retainedDraft, grant: grants.find(({ subject }) => subject === next) ?? { subject: next, expiresOn: null } });
                    }}
                  >
                    {[...subjects].map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <CalendarDateField label="到期日" showLabel timeZone="UTC" value={retainedDraft.grant.expiresOn} disabled={busy} onChange={(expiresOn) => setDraft({ ...retainedDraft, grant: { ...retainedDraft.grant, expiresOn } })} />
                <p>授权在到期日结束时失效（UTC）。留空为长期。</p>
              </>
            ) : (
              <p>{subjectLabel(retainedDraft.grant.subject)} 将失去配置管理权。已选主机仍可按当前工具授权使用。</p>
            )}
          </form>
        </Dialog>
      )}
    </section>
  );
}
