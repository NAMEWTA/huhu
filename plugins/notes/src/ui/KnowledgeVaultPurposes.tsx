import {
  KnowledgePurpose,
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
  type KnowledgeVaultPurposeRule,
} from "@huhu/contracts";
import { DialogPresence, type DialogPresentation, Badge, Button, Dialog, Field, Select } from "@huhu/ui";
import { DataTable, type DataTableColumn } from "@huhu/ui/data-table";
import { useHasCapability, useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { useId, useRef, useState } from "react";

type Policy = KnowledgeCapabilityOutput<"knowledge.policy.read">;
type Purpose = (typeof KnowledgePurpose.options)[number];
export const knowledgePurposeLabels: Record<Purpose, string> = {
  recall: "召回",
  evidence: "证据读取",
  extract: "自动提取",
  wiki: "Wiki 编译",
  model: "提交给模型",
  export: "外部导出",
  "skill-derive": "生成技能草案",
};

const vaultRule: KnowledgeVaultPurposeRule = { path: null, permissions: {} };
const ruleLabel = (rule: KnowledgeVaultPurposeRule) => rule.path ?? "整个 Vault";
const columns: DataTableColumn<KnowledgeVaultPurposeRule>[] = [
  { id: "scope", header: "范围", cell: (rule) => ruleLabel(rule) },
  ...KnowledgePurpose.options.map((purpose) => ({
    id: purpose,
    header: knowledgePurposeLabels[purpose],
    cell: (rule: KnowledgeVaultPurposeRule) => (
      <Badge tone={rule.permissions[purpose] ? "success" : "neutral"}>
        {rule.permissions[purpose] === undefined
          ? rule.path === null
            ? "默认关闭"
            : "继承"
          : rule.permissions[purpose]
            ? "开启"
            : "关闭"}
      </Badge>
    ),
  })),
];

export function KnowledgeVaultPurposes({ writable }: { writable: boolean }) {
  const api = useEngine();
  const cache = useQueryClient();
  const allowed = useHasCapability("knowledge.policy.read");
  const policy = useCapability<Policy>("knowledge.policy.read", {}, { enabled: allowed });
  const [editing, setEditing] = useState<{ rule?: KnowledgeVaultPurposeRule; revision: string }>();
  const refresh = () => void cache.invalidateQueries({ queryKey: [api.vaultId, "knowledge.policy.read"] });
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged" && allowed) refresh();
  });
  if (!allowed) return null;
  const data = policy.error ? undefined : policy.data;
  const rules = data?.vaultRules;
  const rows = rules
    ? [rules.find((rule) => rule.path === null) ?? vaultRule, ...rules.filter((rule) => rule.path !== null)]
    : [];
  return (
    <section className="notes-knowledge-notes-section" aria-label="资料范围与用途">
      <div className="notes-kn-toolbar">
        <h3>资料范围与用途</h3>
        {writable && data && (
          <div className="notes-kn-toolbar-end">
            <Button onClick={() => setEditing({ revision: data.revision })}>添加目录用途…</Button>
          </div>
        )}
      </div>
      <p className="notes-kn-meta">
        范围只包含当前 Vault。文件明确设置的用途优先。关闭一项目录用途后，继承该用途的下级目录与文件会立即停止使用。
      </p>
      {policy.error && <p role="alert">{policy.error.message}</p>}
      <div className="notes-kn-table-card">
        <DataTable
          label="资料范围与用途"
          rows={rows}
          rowKey={(rule) => rule.path ?? ""}
          columns={columns}
          density="compact"
          loading={policy.isLoading}
          {...(writable &&
            data && { onSelect: (rule: KnowledgeVaultPurposeRule) => setEditing({ rule, revision: data.revision }) })}
        />
      </div>
      <DialogPresence>
        {(presentation) =>
          editing && (
            <VaultPurposeForm
              presentation={presentation}
              {...editing}
              close={() => setEditing(undefined)}
              saved={() => {
                setEditing(undefined);
                refresh();
              }}
            />
          )
        }
      </DialogPresence>
    </section>
  );
}

function VaultPurposeForm({
  presentation,
  rule,
  revision,
  close,
  saved,
}: { rule?: KnowledgeVaultPurposeRule; revision: string; close(): void; saved(): void } & {
  presentation?: DialogPresentation;
}) {
  const api = useEngine();
  const id = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  const model = useCapability<{ configured: boolean }>("knowledge.model.read", {});
  const [directory, setDirectory] = useState(rule?.path ?? "");
  const [scopeId, setScopeId] = useState(rule?.scope?.scopeId ?? "");
  const [permissions, setPermissions] = useState<KnowledgeVaultPurposeRule["permissions"]>(rule?.permissions ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (busy) return;
    const relative = rule ? rule.path : directory.trim();
    if (relative === "") {
      setError("请输入 Vault 内的目录路径。");
      return;
    }
    const { scopeId: _previous, ...scope } = rule?.scope ?? {};
    const nextScope = scopeId.trim() ? { ...scope, scopeId: scopeId.trim() } : scope;
    const input = {
      expectedRevision: revision,
      vaultRule: { path: relative, permissions, ...(Object.keys(nextScope).length && { scope: nextScope }) },
    } satisfies KnowledgeCapabilityInput<"knowledge.policy.update">;
    setBusy(true);
    setError("");
    try {
      await api.call("knowledge.policy.update", input, { write: true });
      saved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      compact
      {...(presentation ?? { open: true })}
      title={rule ? `编辑用途 · ${ruleLabel(rule)}` : "添加目录用途"}
      error={error || undefined}
      initialFocusRef={cancel}
      onClose={() => {
        if (!busy) close();
      }}
      actions={
        <>
          <Button ref={cancel} disabled={busy} onClick={close}>
            取消
          </Button>
          <Button form={id} type="submit" variant="primary" loading={busy}>
            保存范围用途
          </Button>
        </>
      }
    >
      <form
        id={id}
        className="notes-kn-stack"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {!rule && (
          <Field label="资料库内目录路径" htmlFor={id + "-directory"}>
            <input
              className="hu-input"
              id={id + "-directory"}
              required
              value={directory}
              onChange={(event) => setDirectory(event.target.value)}
            />
          </Field>
        )}
        <Field label="授权作用域 ID（可选）" htmlFor={id + "-scope"}>
          <input
            className="hu-input"
            id={id + "-scope"}
            value={scopeId}
            onChange={(event) => setScopeId(event.target.value)}
          />
        </Field>
        <fieldset className="notes-knowledge-fields">
          <legend>用途</legend>
          {KnowledgePurpose.options.map((purpose) => (
            <Field key={purpose} label={knowledgePurposeLabels[purpose]} htmlFor={id + "-" + purpose}>
              <Select
                id={id + "-" + purpose}
                value={String(permissions[purpose] ?? "inherit")}
                onChange={(event) => {
                  const value = event.target.value;
                  const next = { ...permissions };
                  if (value === "inherit") delete next[purpose];
                  else next[purpose] = value === "true";
                  setPermissions(next);
                }}
              >
                <option value="inherit">{rule?.path === null ? "默认" : "继承"}</option>
                <option value="true" disabled={purpose === "model" && !model.data?.configured}>
                  开启
                </option>
                <option value="false">关闭</option>
              </Select>
            </Field>
          ))}
        </fieldset>
      </form>
    </Dialog>
  );
}
