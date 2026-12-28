import "./vault-summary.css";
import { SettingsGroup, SettingsRow, Button, CopyFeedbackButton, Field } from "@huhu/ui";
import { Folder, FolderOpen } from "lucide-react";
import { useContext, useRef, useState } from "react";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { t } from "../i18n/zh-CN.js";
import { VaultSwitchContext } from "../shell/vault-switch-context.js";
import { host } from "./host.js";

interface Info {
  id: string;
  name: string;
  readOnly: boolean;
  counts: Record<string, number>;
  indexing: boolean;
}
interface Summary {
  tasksOpen: number;
  notes: number;
}

/** 设置 → 当前 Vault：名称与描述可改（不移动目录）；根目录只读，可在文件管理器中显示；标识可复制；概况。 */
export function VaultPage() {
  const engine = useEngine();
  const qc = useQueryClient();
  const info = useCapability<Info>("vault.info", {});
  const loc = useCapability<{ root: string; readOnly: boolean; description: string }>("vault.location", {});
  const summary = useCapability<Summary>("home.summary", {});
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const saveInFlight = useRef(false);
  if (info.isError)
    return (
      <div role="alert" className="shell-vault-status-danger">
        {info.error instanceof Error ? info.error.message : String(info.error)}
      </div>
    );
  if (!info.data || !loc.data) return <p>{t.loading}</p>;
  const vaultInfo = info.data;
  return (
    <VaultForm
      key={`${info.data.name}\n${loc.data.description}`}
      info={info.data}
      description={loc.data.description}
      root={loc.data.root}
      summary={summary.data ?? null}
      error={error}
      note={note}
      saving={saving}
      onSave={async (name, description) => {
        if (saveInFlight.current || vaultInfo.readOnly) return;
        saveInFlight.current = true;
        setSaving(true);
        setError(null);
        setNote(null);
        try {
          await engine.call("vault.update", { name, description }, { write: true });
          await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
          setNote(t.settings.vault.saved);
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
        } finally {
          saveInFlight.current = false;
          setSaving(false);
        }
      }}
    />
  );
}

function VaultForm({
  info,
  description,
  root,
  summary,
  error,
  note,
  saving,
  onSave,
}: {
  info: Info;
  description: string;
  root: string;
  summary: Summary | null;
  error: string | null;
  note: string | null;
  saving: boolean;
  onSave(n: string, d: string): Promise<void>;
}) {
  const [name, setName] = useState(info.name);
  const [desc, setDesc] = useState(description);
  const requestVaultSwitch = useContext(VaultSwitchContext);
  const dirty = name !== info.name || desc !== description;
  const valid = name.trim().length > 0 && name.trim().length <= 80 && desc.trim().length <= 500;
  const c = t.settings.vault;
  return (
    <div className="hu-settings-stack" data-testid="settings-vault">
      {info.readOnly ? (
        <div role="status" className="hu-callout">
          <p>{c.readOnly}</p>
        </div>
      ) : null}
      <SettingsGroup title="资料库信息">
        <form
          className="hu-form-body"
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty && valid && !saving) void onSave(name.trim(), desc.trim());
          }}
        >
          <Field label={c.name}>
            <input
              data-testid="svault-name"
              aria-label={c.name}
              value={name}
              maxLength={80}
              disabled={info.readOnly || saving}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label={c.description}>
            <textarea
              data-testid="svault-description"
              aria-label={c.description}
              rows={2}
              maxLength={500}
              value={desc}
              disabled={info.readOnly || saving}
              onChange={(e) => setDesc(e.target.value)}
            />
          </Field>
          <div className="row">
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              disabled={!dirty || !valid || info.readOnly}
              data-testid="svault-save"
            >
              {c.save}
            </Button>
          </div>
        </form>
        {note ? (
          <div role="status" data-testid="svault-note" className="hu-hint-text">
            {note}
          </div>
        ) : null}
        {error ? (
          <div role="alert" className="hu-field-error">
            {error}
          </div>
        ) : null}
        <Field label={c.root} description="修改名称或描述后，目录位置保持原样。">
          <div className="row">
            <textarea
              className="hu-code-field"
              rows={2}
              readOnly
              aria-label={c.root}
              data-testid="svault-root"
              value={root || "…"}
            />
            {host()?.revealVault ? (
              <Button icon={Folder} onClick={() => void host()?.revealVault()} data-testid="svault-reveal">
                {c.reveal}
              </Button>
            ) : null}
          </div>
        </Field>
        {requestVaultSwitch ? (
          <SettingsRow title="切换资料库" description="有未保存的文档时，可以先保存或保留草稿。">
            <Button icon={FolderOpen} data-testid="svault-switch" onClick={() => requestVaultSwitch()}>
              切换资料库…
            </Button>
          </SettingsRow>
        ) : null}
        <SettingsRow
          title={c.id}
          description={
            <p className="mono" data-testid="svault-id">
              {info.id}
            </p>
          }
        >
          <div data-testid="svault-copy">
            <CopyFeedbackButton
              label={c.copy}
              text={c.copy}
              value={info.id}
              writeText={host()?.copyText}
              successMessage={c.copied}
            />
          </div>
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup title={c.overview}>
        <div className="shell-metric-grid" data-testid="svault-counts">
          <div>
            <strong>{info.counts["files"] ?? 0}</strong>
            <span>文件</span>
          </div>
          <div>
            <strong>{info.counts["notes"] ?? 0}</strong>
            <span>Markdown 笔记</span>
          </div>
          <div>
            <strong>{summary?.tasksOpen ?? 0}</strong>
            <span>未完成任务</span>
          </div>
        </div>
        {info.indexing ? <p className="hu-hint-text">{c.indexing}</p> : null}
      </SettingsGroup>
    </div>
  );
}
