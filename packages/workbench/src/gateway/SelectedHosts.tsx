import { type ToolAccessSnapshot } from "@huhu/contracts";
import { Badge, Banner, Button } from "@huhu/ui";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { CapabilityError } from "../engine-client/client.js";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { selectedHostGrantOperation } from "./ssh-host-grant-operation.js";

type Host = { id: string; name: string; host: string; port: number; user: string; auth: { source: string } };
type Draft = { revision: number; ids: ReadonlySet<string> };
export function SelectedHosts({
  policy,
  writable,
  authorizationPending,
}: {
  policy: ToolAccessSnapshot | undefined;
  writable: boolean;
  authorizationPending: boolean;
}) {
  const engine = useEngine();
  const query = useQueryClient();
  const title = useId();
  const hosts = useCapability<Host[]>("ssh.hosts.list");
  const [draft, setDraft] = useState<Draft | null>(null);
  const operation = selectedHostGrantOperation(engine);
  const snapshot = useSyncExternalStore(operation.subscribe, operation.get, operation.get);
  const view = useRef({ engine, policy, writable });
  view.current = { engine, policy, writable };
  const mounted = useRef<typeof engine | null>(null);
  useLayoutEffect(() => {
    mounted.current = engine;
    return () => {
      if (mounted.current === engine) mounted.current = null;
    };
  }, [engine]);
  useLayoutEffect(
    () => operation.observe(policy, writable, authorizationPending),
    [operation, policy, writable, authorizationPending],
  );
  useEffect(() => setDraft(null), [engine.connectionGeneration]);
  useEffect(() => {
    if (snapshot.clearDraft) setDraft(null);
  }, [snapshot.clearDraft]);
  const result = operation.result(policy, writable);
  const message = result?.kind === "verified" ? "已保存 SSH 主机授权。" : "";
  const error = result?.kind === "error" ? result.text : "";
  const saved = policy?.state === "ready" ? (policy.resources?.["ssh.hosts"] ?? []) : [];
  const selected = draft?.ids ?? new Set(saved);
  const currentHosts = hosts.isSuccess ? hosts.data : [];
  const rows = new Map(
    currentHosts
      .filter(({ auth }) => auth.source === "ssh")
      .map(({ id, name, host, port, user }) => [
        id,
        `${name} · ${user}@${host.includes(":") ? `[${host}]` : host}:${port}`,
      ]),
  );
  for (const id of saved) if (!rows.has(id)) rows.set(id, `主机不可用 · …${id.slice(-6)}`);
  const changed = selected.size !== saved.length || saved.some((id) => !selected.has(id));
  const stale = draft !== null && policy?.state === "ready" && draft.revision !== policy.revision;
  const editingBlocked = snapshot.busy || !writable || policy?.state !== "ready";
  const sshDisabled = hosts.error instanceof CapabilityError && hosts.error.code === "PLUGIN_DISABLED";
  const refresh = () => query.invalidateQueries({ queryKey: [engine.vaultId, "gateway.get"] });

  function choose(id: string, checked: boolean) {
    if (editingBlocked || policy?.state !== "ready") return;
    operation.clear();
    setDraft((previous) => {
      const ids = new Set(previous?.ids ?? saved);
      if (checked) ids.add(id);
      else ids.delete(id);
      return { ids, revision: previous?.revision ?? policy.revision };
    });
  }

  function save() {
    if (!draft || !changed || editingBlocked || stale) return;
    const target = { revision: draft.revision, before: [...saved], ids: [...draft.ids].sort() };
    void operation.save(
      target,
      () => {
        const current = view.current;
        return (
          mounted.current === engine &&
          current.engine === engine &&
          current.writable &&
          current.policy?.state === "ready" &&
          current.policy.revision === target.revision
        );
      },
      refresh,
      () => view.current.engine === engine,
    );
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
        {policy?.state === "ready" && (
          <Badge tone={saved.length ? "success" : "neutral"}>已授权 {saved.length} 台</Badge>
        )}
        {draft && <Badge>选中 {selected.size} 台</Badge>}
      </header>
      <fieldset className="hu-gateway-grants" aria-labelledby={title} disabled={editingBlocked}>
        {sshDisabled ? (
          <Banner>SSH 模块已停用。</Banner>
        ) : hosts.isError ? (
          <Banner tone="danger">无法读取已保存的 SSH 主机。</Banner>
        ) : null}
        {rows.size === 0 && !hosts.isError ? (
          <p>{hosts.isPending ? "正在读取 SSH 主机…" : "没有已保存的 SSH 主机。"}</p>
        ) : null}
        {[...rows].map(([id, label]) => (
          <label className="hu-gateway-grant-host" key={id}>
            <input
              type="checkbox"
              name="ssh.hosts"
              value={id}
              checked={selected.has(id)}
              disabled={stale}
              onChange={(event) => choose(id, event.target.checked)}
            />
            <span>{label}</span>
          </label>
        ))}
        {rows.size > 0 ? (
          <div className="hu-gateway-grant-actions">
            <Button type="submit" variant="primary" disabled={editingBlocked || !changed || stale}>
              保存主机授权
            </Button>
            {draft && (
              <Button
                type="button"
                onClick={() => {
                  setDraft(null);
                  operation.clear();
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
