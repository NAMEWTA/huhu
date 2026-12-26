import {
  sshManagementGrantActive,
  type SshManagementGrant,
  type ToolAccessResources,
  type ToolAccessSnapshot,
} from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button, Dialog, Field, Select, useRetainedValue } from "@huhu/ui";
import { CalendarDateField } from "@huhu/ui/date-controls";
import { DataTable } from "@huhu/ui/data-table";
import { SwipeActionRow } from "@huhu/ui/swipe-row";
import { useEffect, useId, useRef, useState } from "react";
import { CapabilityError } from "../engine-client/client.js";
import { useEngine, useQueryClient } from "../engine-client/react.js";
import { useWorkbenchTimeZone, WorkbenchTimeZoneStatus } from "../settings/WorkbenchTimeZone.js";
import { SelectedHosts } from "./SelectedHosts.js";

import "./ssh-host-grants.css";

type Token = { id: string; name: string };
type Tokens = readonly Token[] | null | undefined;

export function SshHostGrants({
  policy,
  writable,
  authorizationPending = false,
  desktop,
  tokens,
}: {
  policy: ToolAccessSnapshot | undefined;
  writable: boolean;
  authorizationPending?: boolean;
  desktop: boolean;
  tokens: Tokens;
}) {
  const writeAllowed = writable && !authorizationPending;
  return (
    <>
      <SelectedHosts policy={policy} writable={writeAllowed} authorizationPending={authorizationPending} />
      {desktop && policy?.state === "ready" && (
        <ManagementGrants policy={policy} writable={writeAllowed} tokens={tokens} />
      )}
    </>
  );
}

type ManagementDraft = { action: "grant" | "revoke"; revision: number; grant: SshManagementGrant };

// sshManagementGrantActive includes the whole selected UTC day. Only project its exclusive end.
function expiryLabel(grant: SshManagementGrant, zone: string | null) {
  if (!grant.expiresOn) return "长期";
  const end = Date.parse(grant.expiresOn + "T00:00:00Z") + 86_400_000;
  return zone ? `本库时间 ${formatVaultInstant(end, zone, { includeYear: true })} 失效` : "失效时间暂不可用";
}

function ManagementGrants({
  policy,
  writable,
  tokens,
}: {
  policy: Extract<ToolAccessSnapshot, { state: "ready" }>;
  writable: boolean;
  tokens: Tokens;
}) {
  const engine = useEngine();
  const timeZone = useWorkbenchTimeZone();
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
  useEffect(() => {
    const refresh = () => setPolicyTime(new Date());
    const next = new Date(policyTime);
    next.setUTCHours(24, 0, 0, 0);
    const timer = window.setTimeout(refresh, Math.max(0, next.getTime() - Date.now()));
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [policyTime]);
  const grants = policy.resources?.["ssh.management"] ?? [];
  const [exit, setExit] = useState<{ grant: SshManagementGrant; index: number; done: boolean }>();
  const grantRows = grants.filter(({ subject }) => subject !== exit?.grant.subject);
  if (exit && !exit.done) grantRows.splice(exit.index, 0, exit.grant);
  if (exit?.done && grantRows.length === grants.length) setExit(undefined);
  const subjects = new Map<SshManagementGrant["subject"], string>([["cli", "CLI（本机）"]]);
  for (const { id, name } of tokens ?? []) subjects.set(`mcp:${id}`, `MCP · ${name} · …${id.slice(-6)}`);
  const subjectLabel = (subject: SshManagementGrant["subject"]) =>
    subjects.get(subject) ?? `MCP · …${subject.slice(-6)}`;
  const selectedCount = policy.resources?.["ssh.hosts"]?.length ?? 0;
  const active = (grant: SshManagementGrant) =>
    subjects.has(grant.subject) && sshManagementGrantActive(grant, policyTime);
  const credentialIssue =
    tokens === undefined ? "正在读取凭据" : tokens === null ? "无法核实凭据" : "凭据已撤销或不可用";
  const bySubject = new Map(grants.map((grant) => [grant.subject, grant]));
  if (exit) bySubject.delete(exit.grant.subject);
  const permissions = [...new Set([...subjects.keys(), ...bySubject.keys()])].map((subject) => {
    const grant = bySubject.get(subject);
    const available = subjects.has(subject);
    const managed = grant && active(grant);
    return {
      subject,
      hosts: !available
        ? tokens
          ? "不可用"
          : "待核实"
        : managed
          ? "Vault 中的 SSH 主机"
          : selectedCount
            ? `${selectedCount} 台已选主机`
            : "未授权主机",
      manage: !available ? credentialIssue : managed ? "可管理" : grant ? "不可管理，授权已到期" : "不可管理，尚未授权",
    };
  });
  const stale = draft !== null && draft.revision !== policy.revision;
  const conflict = "授权策略已变化。请核对当前授权后重新操作。";
  const expired = draft?.action === "grant" && !sshManagementGrantActive(draft.grant, policyTime);
  const missingSubject = draft?.action === "grant" && !subjects.has(draft.grant.subject);
  const missingZone = draft?.action === "grant" && !!draft.grant.expiresOn && !timeZone.zone;

  function open(action: ManagementDraft["action"], grant: SshManagementGrant) {
    setError("");
    setDraft({ action, grant, revision: policy.revision });
  }

  async function save({ action, grant, revision }: ManagementDraft) {
    if (busy || !writable) return;
    if (
      action === "grant" &&
      (!subjects.has(grant.subject) || (grant.expiresOn && !timeZone.zone) || !sshManagementGrantActive(grant))
    ) {
      setPolicyTime(new Date());
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    setUndo(null);
    try {
      const others = grants.filter(({ subject }) => subject !== grant.subject);
      const resources: ToolAccessResources = { "ssh.management": action === "revoke" ? others : [...others, grant] };
      const preview = await engine.call<{ revision: number; catalogRevision: string }>("gateway.policy.preview", {
        resources,
        expectedRevision: revision,
      });
      const saved = await engine.call<{ revision: number }>(
        "gateway.policy.update",
        { resources, expectedRevision: preview.revision, catalogRevision: preview.catalogRevision },
        { write: true },
      );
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
      setError(
        failure instanceof CapabilityError && failure.code === "VERSION_CONFLICT"
          ? conflict
          : failure instanceof Error
            ? failure.message
            : String(failure),
      );
    } finally {
      await query.invalidateQueries({ queryKey: [engine.vaultId, "gateway.get"] });
      setBusy(false);
    }
  }

  return (
    <section className="hu-card" aria-labelledby={title}>
      <h3 id={title}>Vault SSH 配置管理权</h3>
      <p>可创建 SSH 主机并修改端点和路由。工具开放、任务委派、主机信任和设备权限仍适用。</p>
      <WorkbenchTimeZoneStatus status={timeZone} />
      {!tokens && <p role="status">{credentialIssue}，暂不能授予 MCP 管理权。</p>}
      <Button
        type="button"
        variant="primary"
        disabled={!writable || busy}
        onClick={() =>
          open("grant", grants.find(({ subject }) => subject === "cli") ?? { subject: "cli", expiresOn: null })
        }
      >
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
                <span>{expiryLabel(grant, timeZone.zone)}</span>
                <span>
                  {exit?.grant.subject === grant.subject
                    ? "已撤销"
                    : active(grant)
                      ? "有效"
                      : !sshManagementGrantActive(grant, policyTime)
                        ? "已到期"
                        : credentialIssue}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={!writable || busy || Boolean(exit && !exit.done)}
                  aria-label={`撤销 ${subjectLabel(grant.subject)} 的管理权`}
                  onClick={() => open("revoke", grant)}
                >
                  撤销
                </Button>
              </div>
            </SwipeActionRow>
          ))}
        </div>
      ) : (
        <p>没有配置管理授权。受限主体仅能使用已选主机。</p>
      )}
      <h4>各主体的实际权限</h4>
      <DataTable
        label="各主体的实际权限"
        rows={permissions}
        rowKey={({ subject }) => subject}
        columns={[
          { id: "subject", header: "主体", cell: ({ subject }) => subjectLabel(subject) },
          { id: "hosts", header: "使用的主机", cell: ({ hosts }) => hosts },
          { id: "manage", header: "配置管理", cell: ({ manage }) => manage },
        ]}
      />
      {error && !draft && <p role="alert">{error}</p>}
      <p role="status">{message}</p>
      {undo && (
        <Button
          type="button"
          disabled={
            busy ||
            !writable ||
            Boolean(exit && !exit.done) ||
            !active(undo.grant) ||
            (!!undo.grant.expiresOn && !timeZone.zone)
          }
          onClick={() => void save({ action: "grant", ...undo })}
        >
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
          error={
            error ||
            (stale
              ? conflict
              : missingSubject
                ? credentialIssue
                : expired
                  ? "此授权已到期，请选择更晚的到期日。"
                  : undefined)
          }
          actions={
            <>
              <Button type="button" ref={cancelRevoke} disabled={busy} onClick={() => setDraft(null)}>
                取消
              </Button>
              <Button
                type="submit"
                form={form}
                variant={retainedDraft.action === "grant" ? "primary" : "danger"}
                disabled={busy || stale || expired || missingSubject || missingZone || !writable}
                loading={busy}
              >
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
                      if (next)
                        setDraft({
                          ...retainedDraft,
                          grant: grants.find(({ subject }) => subject === next) ?? { subject: next, expiresOn: null },
                        });
                    }}
                  >
                    {[...subjects].map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <CalendarDateField
                  label="到期日"
                  showLabel
                  timeZone="UTC"
                  value={retainedDraft.grant.expiresOn}
                  disabled={busy || !timeZone.zone}
                  onChange={(expiresOn) => setDraft({ ...retainedDraft, grant: { ...retainedDraft.grant, expiresOn } })}
                />
                <WorkbenchTimeZoneStatus status={timeZone} />
                <p role="status">
                  {retainedDraft.grant.expiresOn
                    ? expiryLabel(retainedDraft.grant, timeZone.zone)
                    : "留空为长期授权。选择到期日后可核对本库失效时间。"}
                </p>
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
