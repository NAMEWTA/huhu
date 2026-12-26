import {
  SshManagementGrantSchema,
  sshManagementGrantActive,
  type WorkbenchAccessKey,
  type ToolAccessResources,
  type GatewayMcpStatus,
  type SshManagementGrant,
  type ToolAccessSnapshot,
} from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { DialogPresence, Select, Button, Dialog } from "@huhu/ui";
import { CalendarDateField } from "@huhu/ui/date-controls";
import { DataTable } from "@huhu/ui/data-table";
import {
  useWorkbenchTimeZone,
  CapabilityError,
  host as desktopHost,
  useCapability,
  useEngine,
  useQueryClient,
} from "@huhu/workbench";
import { useState } from "react";
import type { Host } from "./host-record.js";
import { SshSharedTools } from "./SshSharedTools.js";

type GrantDraft =
  | { kind: "hosts"; revision: number; ids: string[] }
  | { kind: "manage"; revision: number; subject: string; expiresOn: string | null }
  | { kind: "revoke"; revision: number; subject: string };

// sshManagementGrantActive 包含所选整日，首个无权时刻是次日零时。只换算显示，回传仍为原日期。
function grantExpiry(date: string | null, zone: string | null) {
  return date ? formatVaultInstant(Date.parse(date + "T00:00:00Z") + 86_400_000, zone, { includeYear: true }) : "长期";
}

export function Authorizations({ hosts }: { hosts: readonly Host[] }) {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const query = useQueryClient();
  const desktop = Boolean(desktopHost());
  const vault = useCapability<{ readOnly: boolean }>("vault.info", { view: "metadata" });
  const [draft, setDraft] = useState<GrantDraft>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refresh = () => query.invalidateQueries({ queryKey: [engine.vaultId, "gateway.get"] });
  const gateway = useCapability<{ toolAccess: ToolAccessSnapshot; mcp: GatewayMcpStatus }>("gateway.get", {});
  const tokens = useCapability<WorkbenchAccessKey[]>("access.keys.list", {});
  const toolKeys = tokens.data?.filter(({ purpose }) => purpose === "tool") ?? [];
  const policy = gateway.data?.toolAccess;
  if (gateway.isPending) return <p role="status">正在读取 SSH 授权…</p>;
  if (policy?.state !== "ready") return <p role="alert">无法读取 SSH 授权。</p>;
  const writable = vault.data?.readOnly === false;
  const hostIds = policy.resources?.["ssh.hosts"] ?? [];
  const grants = policy.resources?.["ssh.management"] ?? [];
  const applicable = (grant: SshManagementGrant) =>
    sshManagementGrantActive(grant) &&
    (grant.subject === "cli" || toolKeys.some(({ id }) => grant.subject === `mcp:${id}`));
  const rows = [
    { id: "cli", name: "CLI", enabled: true },
    ...toolKeys.map(({ id, name }) => ({ id: `mcp:${id}`, name, enabled: gateway.data?.mcp.enabled === true })),
  ];
  const subjectName = (id: string) => rows.find((row) => row.id === id)?.name ?? id;

  const revision = policy.revision;
  const stale = draft !== undefined && draft.revision !== revision;
  const missingZone = draft?.kind === "manage" && !zone;
  function open(next: GrantDraft) {
    setError("");
    setDraft(next);
  }

  async function save() {
    if (!draft || !writable || stale || missingZone || busy || (draft.kind !== "hosts" && !desktop)) return;
    let resources: ToolAccessResources;
    if (draft.kind === "hosts") {
      resources = { "ssh.hosts": [...draft.ids].sort() };
    } else {
      const others = grants.filter(({ subject }) => subject !== draft.subject);
      if (draft.kind === "revoke") resources = { "ssh.management": others };
      else {
        const parsed = SshManagementGrantSchema.safeParse({ subject: draft.subject, expiresOn: draft.expiresOn });
        if (!parsed.success) {
          setError("请选择有效的主体和到期日。");
          return;
        }
        resources = { "ssh.management": [...others, parsed.data] };
      }
    }
    setBusy(true);
    setError("");
    try {
      const preview = await engine.call<{ revision: number; catalogRevision: string }>("gateway.policy.preview", {
        resources,
        expectedRevision: draft.revision,
      });
      await engine.call(
        "gateway.policy.update",
        { resources, expectedRevision: preview.revision, catalogRevision: preview.catalogRevision },
        { write: true },
      );
      await query.refetchQueries({ queryKey: [engine.vaultId, "gateway.get"] });
      setDraft(undefined);
    } catch (cause) {
      await refresh();
      setError(
        cause instanceof CapabilityError && cause.code === "VERSION_CONFLICT"
          ? "授权策略已更新，请关闭后重新核对。"
          : cause instanceof Error
            ? cause.message
            : String(cause),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="hu-stack">
      <h2>授权</h2>
      <section className="hu-card hu-stack">
        <h3>使用选定主机</h3>
        <DataTable
          label="使用选定主机"
          toolbar={
            <Button disabled={!writable} onClick={() => open({ kind: "hosts", revision, ids: hostIds })}>
              选择授权主机
            </Button>
          }
          rows={hostIds.map((id) => ({ id, host: hosts.find((host) => host.id === id) }))}
          rowKey={({ id }) => id}
          empty="未授权任何主机。"
          columns={[
            { id: "host", header: "主机", cell: ({ host, id }) => host?.name ?? id },
            { id: "endpoint", header: "地址", cell: ({ host }) => (host ? `${host.user}@${host.host}` : "主机不可用") },
          ]}
        />
      </section>
      <section className="hu-card hu-stack">
        <h3>Vault SSH 配置管理权</h3>
        <DataTable
          label="Vault SSH 配置管理权"
          toolbar={
            desktop && (
              <Button
                disabled={!writable}
                onClick={() =>
                  open({
                    kind: "manage",
                    revision,
                    subject: "cli",
                    expiresOn: grants.find(({ subject }) => subject === "cli")?.expiresOn ?? null,
                  })
                }
              >
                授予管理权
              </Button>
            )
          }
          rows={grants}
          rowKey={({ subject }) => subject}
          empty="没有配置管理授权。"
          columns={[
            { id: "subject", header: "主体", cell: ({ subject }) => subjectName(subject) },
            { id: "expiry", header: "失效时间", cell: ({ expiresOn }) => grantExpiry(expiresOn, zone) },
            {
              id: "state",
              header: "状态",
              cell: (grant) =>
                !sshManagementGrantActive(grant)
                  ? "已到期"
                  : applicable(grant)
                    ? "有效"
                    : tokens.isPending
                      ? "读取凭据中"
                      : "凭据不可用",
            },
            ...(desktop
              ? [
                  {
                    id: "actions",
                    header: "操作",
                    cell: (grant: SshManagementGrant) => (
                      <Button
                        variant="ghost"
                        disabled={!writable}
                        onClick={() => open({ kind: "revoke", revision, subject: grant.subject })}
                      >
                        撤销 {subjectName(grant.subject)} 的管理权
                      </Button>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </section>
      <section className="hu-card hu-stack">
        <h3>主体权限总览</h3>
        {tokens.isError && <p role="alert">无法读取 MCP 凭据。</p>}
        <DataTable
          label="主体权限总览"
          rows={rows}
          rowKey={({ id }) => id}
          columns={[
            { id: "subject", header: "主体", cell: ({ name }) => name },
            { id: "entry", header: "入口", cell: ({ enabled }) => (enabled ? "可用" : "MCP 已关闭") },
            {
              id: "hosts",
              header: "主机范围",
              cell: ({ enabled }) => (enabled ? `${hostIds.length} 台已选主机` : "暂停使用"),
            },
            {
              id: "config",
              header: "配置管理",
              cell: ({ id, enabled }) =>
                enabled && grants.some((grant) => grant.subject === id && applicable(grant))
                  ? "已授权"
                  : "无可用管理授权",
            },
          ]}
        />
        <p className="muted">实际调用还需满足工具开放、路由、主机信任和当前任务委派。</p>
      </section>
      <SshSharedTools />
      <DialogPresence>
        {(presentation) =>
          draft && (
            <Dialog
              {...presentation}
              title={
                draft.kind === "hosts"
                  ? "使用选定主机"
                  : draft.kind === "manage"
                    ? "授予 Vault SSH 配置管理权"
                    : "撤销 Vault SSH 配置管理权"
              }
              error={stale ? "授权策略已更新，请关闭后重新核对。" : error}
              onClose={() => {
                if (!busy) setDraft(undefined);
              }}
              actions={
                <>
                  <Button disabled={busy} autoFocus onClick={() => setDraft(undefined)}>
                    取消
                  </Button>
                  <Button
                    variant={draft.kind === "revoke" ? "danger" : "primary"}
                    loading={busy}
                    disabled={stale || !writable || missingZone}
                    onClick={() => void save()}
                  >
                    {draft.kind === "revoke" ? "确认撤销" : "保存授权"}
                  </Button>
                </>
              }
            >
              {draft.kind === "hosts" && (
                <fieldset className="hu-stack" disabled={busy || stale}>
                  <legend>允许外部工具使用的主机</legend>
                  {[...new Set([...hosts.map(({ id }) => id), ...hostIds])].map((id) => (
                    <label key={id} className="row">
                      <input
                        type="checkbox"
                        checked={draft.ids.includes(id)}
                        onChange={(event) => {
                          setDraft({
                            ...draft,
                            ids: event.currentTarget.checked
                              ? [...draft.ids, id]
                              : draft.ids.filter((saved) => saved !== id),
                          });
                        }}
                      />
                      {hosts.find((host) => host.id === id)?.name ?? id}
                    </label>
                  ))}
                </fieldset>
              )}
              {draft.kind === "manage" && (
                <div className="hu-stack">
                  <label className="hu-field">
                    授权主体
                    <Select
                      value={draft.subject}
                      disabled={busy || stale}
                      onChange={(event) => {
                        const subject = event.currentTarget.value;
                        setDraft({
                          ...draft,
                          subject,
                          expiresOn: grants.find((grant) => grant.subject === subject)?.expiresOn ?? null,
                        });
                      }}
                    >
                      {rows.map(({ id, name }) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </Select>
                  </label>
                  {zone ? (
                    <>
                      <CalendarDateField
                        label="授权截止日"
                        timeZone={zone}
                        value={draft.expiresOn}
                        disabled={busy || stale}
                        onChange={(expiresOn) => setDraft({ ...draft, expiresOn })}
                        showLabel
                      />
                      {draft.expiresOn && <p role="status">本库失效时间为 {grantExpiry(draft.expiresOn, zone)}</p>}
                    </>
                  ) : (
                    <p role="alert">时间暂不可用，请在全局设置中核对资料库时区。</p>
                  )}
                  <p className="muted">
                    截止日留空表示长期有效。请核对实际失效时间。工具开放、主机信任和当前任务委派仍适用。
                  </p>
                </div>
              )}
              {draft.kind === "revoke" && (
                <p>{subjectName(draft.subject)} 将失去修改 Vault SSH 配置的权限。选定主机的授权继续由主机范围决定。</p>
              )}
            </Dialog>
          )
        }
      </DialogPresence>
    </div>
  );
}
