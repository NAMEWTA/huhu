import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  controlMotion,
  IconButton,
  Button,
  ChoiceSwitch,
  Select,
  SettingsGroup,
  SettingsRow,
  useWorkbenchFeedback,
} from "@huhu/ui";
import { useWorkbenchTimeZone, host, useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { ChevronRight, ExternalLink, RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  AGENT_CATALOG,
  entryOf,
  isEnabled,
  renderCommandLine,
  type AgentCatalogEntry,
  type AgentSettingsEntry,
  type AgentSettingsFile,
} from "../shared/index.js";
import { HcMachinesDialog } from "./HcMachinesDialog.js";
import { HcRuntimeStatus } from "./HcRuntimeStatus.js";
import { AgentIcon } from "./AgentIcon.js";
import { TerminalPreferences } from "./TerminalPreferences.js";
import { AgentEnvironmentSettings } from "./AgentEnvironmentSettings.js";

interface Detected {
  id: string;
  displayName: string;
  installed: boolean;
  skipped?: true;
  path?: string;
  version?: string;
  via?: "path" | "installDir" | "override";
  detectedAt: string;
}
interface Resolved {
  command: string;
  argv: string[];
  env: Record<string, string>;
  warnings: string[];
  unsupported?: "headless";
}

const VIA: Record<string, string> = { path: "PATH", installDir: "安装目录", override: "命令覆盖" };

/** 智能体设置页（homecli 插件）：检测结果、每个智能体的启用 / 默认 / 命令 / 模型 / Effort / 参数 / 环境，以及完整命令行预览。复刻 Orca 的“已安装”区。 */
export function HomecliSettingsPage({ onNavigate }: { onNavigate?(module: string, section?: string): void }) {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const qc = useQueryClient();
  const feedback = useWorkbenchFeedback("homecli-settings");
  const loaded = useCapability<{ settings: AgentSettingsFile; warning?: string }>("homecli.runtime.settings.get", {});
  const detected = useCapability<Detected[]>("homecli.runtime.catalog.detect", {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const refetch = () =>
    qc.invalidateQueries({
      predicate: (q) => q.queryKey[0] === engine.vaultId && String(q.queryKey[1]).startsWith("homecli."),
    });

  async function call<T>(cap: string, input: unknown): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      const r = await engine.call<T>(cap, input, { write: true });
      await refetch();
      return r;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      await refetch(); // 版本冲突时重新读取
      return null;
    } finally {
      setBusy(false);
    }
  }
  if (loaded.isError)
    return (
      <div role="alert" className="hu-field-error">
        {loaded.error instanceof Error ? loaded.error.message : String(loaded.error)}
      </div>
    );
  if (!loaded.data)
    return (
      <div className="homecli-settings-loading" role="status" aria-label="正在读取智能体设置">
        <span className="hu-skeleton" />
        <span className="hu-skeleton" />
        <span className="hu-skeleton" />
      </div>
    );
  const settings = loaded.data.settings;
  const save = (next: Pick<AgentSettingsFile, "defaultAgent" | "agents">) =>
    call<AgentSettingsFile>("homecli.runtime.settings.update", { expectedRevision: settings.revision, ...next });
  const commit = (id: string, patch: AgentSettingsEntry) =>
    save({
      defaultAgent: settings.defaultAgent,
      agents: { ...settings.agents, [id]: { ...entryOf(settings, id), ...patch } },
    });
  async function removeWithUndo(id: string, patch: AgentSettingsEntry, undo: AgentSettingsEntry, label: string) {
    const saved = await commit(id, patch);
    if (!saved) return;
    feedback(label, "success", {
      duration: 5000,
      action: {
        label: "撤销",
        onClick: () =>
          void call("homecli.runtime.settings.update", {
            expectedRevision: saved.revision,
            defaultAgent: saved.defaultAgent,
            agents: { ...saved.agents, [id]: { ...entryOf(saved, id), ...undo } },
          }),
      },
    });
  }
  const found = (detected.data ?? []).filter((d) => d.installed);
  const checkedAt = detected.data?.[0]?.detectedAt;
  const enabledEntries = AGENT_CATALOG.filter((e) => isEnabled(settings, e.id));

  return (
    <div className="homecli-settings" data-testid="homecli-settings">
      {error ? (
        <div role="alert" className="hu-field-error">
          {error}
        </div>
      ) : null}
      {loaded.data.warning ? (
        <div role="status" className="hu-callout">
          {loaded.data.warning}
        </div>
      ) : null}
      <div className="hu-settings-stack">
        <SettingsGroup
          title="已安装智能体"
          description={
            <span data-testid="homecli-detect-summary">
              {found.length} 个已检测{checkedAt ? ` · 检测于 ${formatVaultInstant(checkedAt, zone)}` : ""}
            </span>
          }
          actions={
            <Button
              icon={RefreshCw}
              disabled={busy}
              data-testid="homecli-redetect"
              onClick={() => void call("homecli.runtime.catalog.refresh", {})}
            >
              刷新
            </Button>
          }
        >
          <SettingsRow label title="默认智能体" description="新建会话时优先选择。Ctrl+T 仍打开普通终端。">
            <Select
              aria-label="默认智能体"
              data-testid="homecli-default"
              value={settings.defaultAgent ?? ""}
              disabled={busy}
              onChange={(e) =>
                void save({
                  defaultAgent: (e.target.value || null) as AgentSettingsFile["defaultAgent"],
                  agents: settings.agents,
                })
              }
            >
              <option value="">未指定（普通终端）</option>
              {enabledEntries.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.displayName}
                </option>
              ))}
            </Select>
          </SettingsRow>
          <div className="homecli-rows">
            {AGENT_CATALOG.map((e) => (
              <AgentRow
                key={e.id}
                entry={e}
                det={detected.data?.find((d) => d.id === e.id)}
                user={entryOf(settings, e.id)}
                enabled={isEnabled(settings, e.id)}
                isDefault={settings.defaultAgent === e.id}
                open={open === e.id}
                busy={busy}
                onToggleOpen={() => setOpen(open === e.id ? null : e.id)}
                onCommit={(patch) => void commit(e.id, patch)}
                onRemove={(patch, undo, label) => void removeWithUndo(e.id, patch, undo, label)}
                preview={(draft, mode) =>
                  engine.call<Resolved>("homecli.sessions.resolveLaunch", { agentId: e.id, mode, draft, preview: true })
                }
              />
            ))}
          </div>
        </SettingsGroup>
        <TerminalPreferences {...(onNavigate && { onNavigate })} />
        <AgentEnvironmentSettings />
      </div>
      <HcMachinesDialog desktop={Boolean(host())} inline />
      <HcRuntimeStatus desktop={Boolean(host())} />
    </div>
  );
}

function AgentRow({
  entry,
  det,
  user,
  enabled,
  isDefault,
  open,
  busy,
  onToggleOpen,
  onCommit,
  onRemove,
  preview,
}: {
  entry: AgentCatalogEntry;
  det: Detected | undefined;
  user: AgentSettingsEntry;
  enabled: boolean;
  isDefault: boolean;
  open: boolean;
  busy: boolean;
  onToggleOpen(): void;
  onCommit(patch: AgentSettingsEntry): void;
  onRemove(patch: AgentSettingsEntry, undo: AgentSettingsEntry, label: string): void;
  preview(draft: AgentSettingsEntry, mode: "interactive" | "headless"): Promise<Resolved>;
}) {
  const [cmd, setCmd] = useState(user.command ?? "");
  useEffect(() => setCmd(user.command ?? ""), [user.command]);
  const [argInput, setArgInput] = useState("");
  const [envKey, setEnvKey] = useState("");
  const [envVal, setEnvVal] = useState("");
  const draft: AgentSettingsEntry = { ...user, enabled, ...(cmd.trim() ? { command: cmd } : { command: "" }) };
  const [line, setLine] = useState<{ interactive: Resolved | null; headless: Resolved | null }>({
    interactive: null,
    headless: null,
  });
  const key = JSON.stringify(draft);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      void Promise.all([
        preview(draft, "interactive").catch(() => null),
        preview(draft, "headless").catch(() => null),
      ]).then(([interactive, headless]) => live && setLine({ interactive, headless }));
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const models = entry.options.models ?? [];
  const model = models.find((m) => m.id === user.model);
  const efforts = model ? model.efforts : [...new Set(models.flatMap((m) => m.efforts))];
  const canFast = entry.options.fast !== undefined && (model ? model.fast : models.some((m) => m.fast));
  const args = user.args ?? entry.fullAccessArgs;
  const customArgs = JSON.stringify(args) !== JSON.stringify(entry.fullAccessArgs);
  const env = Object.entries(user.env ?? {});
  const status = !enabled
    ? "已停用"
    : det?.installed
      ? `${det.version ?? "已检测"}${det.via ? ` · ${VIA[det.via]}` : ""}`
      : "未检测到";
  const text = (r: Resolved | null) => (r ? renderCommandLine(r) : "…");

  return (
    <article
      className={`homecli-row${enabled ? "" : " off"}`}
      data-testid="homecli-provider-row"
      data-provider={entry.id}
    >
      <header className="homecli-row-head">
        <Button variant="ghost" type="button" layout="item" aria-expanded={open} onClick={onToggleOpen}>
          <ChevronRight className={controlMotion.chevron} size={14} aria-hidden />
          <AgentIcon id={entry.id} size={20} name={entry.displayName} />
          <span className="homecli-row-title">
            <strong>
              {entry.displayName}
              {isDefault ? <span className="homecli-launch-menu-tag">默认</span> : null}
            </strong>
            <code data-testid="homecli-command-preview">{text(line.interactive)}</code>
          </span>
        </Button>
        <span className="small muted" title={det?.path}>
          {status}
        </span>
        <a
          className="icon-link"
          href={entry.homepage}
          target="_blank"
          rel="noreferrer"
          aria-label={`${entry.displayName} 文档`}
        >
          <ExternalLink size={14} aria-hidden />
        </a>
        <ChoiceSwitch
          checked={enabled}
          disabled={busy}
          label={`${enabled ? "停用" : "启用"} ${entry.displayName}`}
          onChange={(on) => onCommit({ enabled: on })}
        />
      </header>
      {open ? (
        <div className="homecli-row-body hu-form-body">
          <label>
            命令
            <input
              aria-label={`${entry.displayName} 命令`}
              className="hu-input"
              placeholder={entry.launch.command}
              value={cmd}
              onChange={(e) => setCmd(e.target.value)}
              onBlur={() => cmd.trim() !== (user.command ?? "") && onCommit({ command: cmd.trim() })}
            />
            <span className="hu-hint-text">单个可执行文件（名字或绝对路径），不含参数。</span>
          </label>
          {models.length > 0 ? (
            <label>
              模型
              <Select
                aria-label={`${entry.displayName} 模型`}
                value={user.model ?? ""}
                disabled={busy}
                onChange={(e) => onCommit({ model: e.target.value })}
              >
                <option value="">智能体默认</option>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
          {entry.options.effort && efforts.length > 0 ? (
            <label>
              推理档位
              <Select
                aria-label={`${entry.displayName} 推理档位`}
                value={user.effort ?? ""}
                disabled={busy}
                onChange={(e) => onCommit({ effort: e.target.value })}
              >
                <option value="">智能体默认</option>
                {efforts.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
          {canFast ? (
            <label className="row">
              <input
                type="checkbox"
                checked={user.fast === true}
                disabled={busy}
                onChange={(e) => onCommit({ fast: e.target.checked })}
              />{" "}
              快速模式
            </label>
          ) : null}
          <div>
            <strong>权限</strong>{" "}
            <span data-testid="homecli-permission">
              {customArgs ? "自定义（参数已修改）" : entry.fullAccessArgs.length > 0 ? "完全访问" : "无额外权限参数"}
            </span>
          </div>
          <div>
            参数
            <div className="homecli-chips">
              {args.map((a, i) => (
                <span key={`${a}-${i}`} className="homecli-chip">
                  <code>{a}</code>
                  <IconButton
                    controlSize="micro"
                    disabled={busy}
                    icon={X}
                    label={`删除参数 ${a}`}
                    onClick={() =>
                      onRemove({ args: args.filter((_, j) => j !== i) }, { args: user.args }, "已删除参数")
                    }
                  />
                </span>
              ))}
              <input
                aria-label={`${entry.displayName} 添加参数`}
                className="hu-input homecli-chip-input"
                placeholder="添加参数，回车确认"
                value={argInput}
                onChange={(e) => setArgInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && argInput.trim()) {
                    e.preventDefault();
                    onCommit({ args: [...args, argInput.trim()] });
                    setArgInput("");
                  }
                }}
              />
            </div>
            {customArgs ? (
              <Button
                variant="ghost"
                data-testid="homecli-args-reset"
                onClick={() => onCommit({ args: undefined as unknown as string[] })}
              >
                恢复默认
              </Button>
            ) : null}
          </div>
          <div>
            环境
            {env.map(([k, v]) => (
              <div key={k} className="row">
                <code>{k}</code>=<code>{"•".repeat(Math.min(v.length, 8))}</code>
                <IconButton
                  controlSize="micro"
                  disabled={busy}
                  icon={X}
                  label={`删除环境变量 ${k}`}
                  onClick={() =>
                    onRemove(
                      { env: Object.fromEntries(env.filter(([x]) => x !== k)) },
                      { env: user.env },
                      "已删除环境变量",
                    )
                  }
                />
              </div>
            ))}
            <div className="row">
              <input
                aria-label="环境变量名"
                className="hu-input"
                placeholder="KEY"
                value={envKey}
                onChange={(e) => setEnvKey(e.target.value)}
              />
              <input
                aria-label="环境变量值"
                className="hu-input"
                placeholder="VALUE"
                value={envVal}
                onChange={(e) => setEnvVal(e.target.value)}
              />
              <Button
                disabled={!/^[A-Za-z_][A-Za-z0-9_]*$/.test(envKey)}
                onClick={() => {
                  onCommit({ env: { ...user.env, [envKey]: envVal } });
                  setEnvKey("");
                  setEnvVal("");
                }}
              >
                添加
              </Button>
            </div>
            <span className="hu-hint-text">明文保存在本机 Vault，不参与同步；密钥请放在保险箱。</span>
          </div>
          <div data-testid="homecli-effective">
            <strong>有效命令行</strong>
            <pre className="homecli-effective-line">交互：{text(line.interactive)}</pre>
            <pre className="homecli-effective-line">
              无界面：{line.headless?.unsupported ? "不支持" : text(line.headless)}
            </pre>
            {[...(line.interactive?.warnings ?? []), ...(line.headless?.warnings ?? [])].map((w, i) => (
              <p key={i} className="hu-field-error">
                {w}
              </p>
            ))}
          </div>
        </div>
      ) : null}
    </article>
  );
}
