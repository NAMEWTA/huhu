import { Button, SettingsGroup, SettingsRow } from "@huhu/ui";
import { AutomationPlanLink, host, useCapability, useEngine, type ModuleProps } from "@huhu/workbench";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { t } from "../i18n.js";
import { useCall } from "../useCall.js";
import { GitAuthPanel, GitCredentialFields, canConfigureAuth } from "./GitAuthPanel.js";
import { VersioningLoading } from "../VersioningLoading.js";
import type { Cfg } from "./types.js";
import { useSyncStatus } from "./useSyncStatus.js";
import type { GitPlanRevisions } from "../../engine/sync-plans.js";
import type { GitAuthSummary } from "../../engine/remote-auth.js";

type ScheduleDraft = {
  mode: Cfg["mode"];
  pullSec: string;
  pushSec: string;
  revisions: GitPlanRevisions;
  revision: string | undefined;
};
const intervalPresets = [1, 5, 10, 15, 30, 60];

/** 同步设置页（versioning 插件）：远端、分支、凭据、同步模式、间隔与排除规则。状态、预览与执行留在版本模块的同步页。 */
export function SyncSettingsPage({ onNavigate }: Pick<ModuleProps, "onNavigate">) {
  const cfg = useCapability<Cfg>("sync.get", {});
  const status = useSyncStatus();
  if (cfg.isError)
    return (
      <div role="alert" className="version-status-danger" data-testid="sync-load-error">
        {cfg.error instanceof Error ? cfg.error.message : String(cfg.error)}
      </div>
    );
  if (!cfg.data) return <VersioningLoading label="正在读取同步设置" />;
  // 不能用配置值做 key：保存后配置变化会让表单重挂载，把“已保存”提示一并清掉
  return <SyncSettingsForm cfg={cfg.data} status={status} onNavigate={onNavigate} />;
}

function SyncSettingsForm({
  cfg,
  status,
  onNavigate,
}: {
  cfg: Cfg;
  status: ReturnType<typeof useSyncStatus>;
  onNavigate: ModuleProps["onNavigate"];
}) {
  const engine = useEngine();
  const call = useCall();
  const [remote, setRemote] = useState(cfg.remote);
  const [branch, setBranch] = useState(cfg.branch);
  const [exclude, setExclude] = useState(cfg.exclude.join("\n"));
  const [schedule, setSchedule] = useState<ScheduleDraft>();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [username, setUsername] = useState("");
  const [token, setToken] = useState("");
  const [authRetry, setAuthRetry] = useState<Cfg | null>(null);
  const intervalHint = useId();
  const intervalOptions = useId();
  // The write receipt is available even while the "sync.get" observer is still rendering the old config.
  const currentConfig = authRetry ?? cfg;
  const base = {
    mode: currentConfig.mode,
    pullSec: String(currentConfig.pullIntervalSec),
    pushSec: String(currentConfig.pushIntervalSec),
  };
  const { mode, pullSec, pushSec } = schedule ?? base;
  const updateSchedule = (patch: Partial<typeof base>) =>
    setSchedule((previous) => ({
      ...base,
      revisions: { pull: cfg.periodics?.pull?.revision ?? null, sync: cfg.periodics?.sync?.revision ?? null },
      revision: cfg.revision,
      ...previous,
      ...patch,
    }));
  const okSec = (v: string) => /^\d+$/.test(v) && Number(v) >= 30 && Number(v) <= 3600;
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const dirty =
    remote !== currentConfig.remote ||
    branch !== currentConfig.branch ||
    mode !== currentConfig.mode ||
    exclude !== currentConfig.exclude.join("\n") ||
    pullSec !== String(currentConfig.pullIntervalSec) ||
    pushSec !== String(currentConfig.pushIntervalSec);
  const pausedReason = status.current?.pausedReason;
  const readOnly = !status.writable;
  const grant = useRef<object | null>(null);
  useLayoutEffect(() => {
    grant.current = readOnly ? null : {};
    return () => {
      grant.current = null;
    };
  }, [engine, readOnly]);
  const authenticates = canConfigureAuth(remote.trim());
  const desktop = Boolean(host());
  const combinedAuth =
    desktop &&
    authenticates &&
    (cfg.remote !== remote.trim() || authRetry !== null || (busy && Boolean(username || token)));
  const hasCredentials = combinedAuth && Boolean(username || token);
  const validCredentials = Boolean(username.trim() && token);
  const canSave =
    (dirty || hasCredentials) &&
    !busy &&
    status.ready &&
    Boolean(remote.trim() && branch.trim()) &&
    (mode === "off" || okSec(pullSec)) &&
    (mode !== "full" || okSec(pushSec)) &&
    (!hasCredentials || validCredentials);

  async function save() {
    const accepted = grant.current;
    if (!canSave || !accepted || pending.current) return;
    pending.current = true;
    setBusy(true);
    setMsg(null);
    const r = dirty
      ? await call<Cfg>("sync.update", {
          remote: remote.trim(),
          branch: branch.trim(),
          ...((schedule ? schedule.revision : cfg.revision) && {
            expectedRevision: schedule ? schedule.revision : cfg.revision,
          }),
          ...(schedule && {
            expectedPlans: schedule.revisions,
            ...(mode !== cfg.mode && { mode }),
            ...(okSec(pullSec) && Number(pullSec) !== cfg.pullIntervalSec && { pullIntervalSec: Number(pullSec) }),
            ...(okSec(pushSec) && Number(pushSec) !== cfg.pushIntervalSec && { pushIntervalSec: Number(pushSec) }),
          }),
          exclude: exclude
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean),
        })
      : { ok: true as const, data: currentConfig };
    if (!r.ok) {
      if (r.code === "VERSION_CONFLICT") setSchedule(undefined);
      setMsg({ tone: "error", text: r.message });
    } else {
      setRemote(r.data.remote);
      setBranch(r.data.branch);
      setExclude(r.data.exclude.join("\n"));
      setSchedule(undefined);
      if (hasCredentials) {
        try {
          if (accepted !== grant.current) throw new Error(t.sync.credentialSaveError);
          const current = await engine.call<GitAuthSummary>("sync.auth.get", { remote: r.data.remote });
          if (accepted !== grant.current) throw new Error(t.sync.credentialSaveError);
          const credential = {
            action: "replace",
            username: username.trim(),
            token,
            ...(current.state === "needs-reconfiguration" && { reconfigure: true }),
          };
          const saved = await call<GitAuthSummary>("sync.auth.configure", {
            remote: r.data.remote,
            expectedRevision: current.revision,
            credential,
          });
          if (!saved.ok) throw new Error(t.sync.credentialSaveError);
          setUsername("");
          setToken("");
          setAuthRetry(null);
          setMsg({ tone: "ok", text: `${t.sync.saved}，${t.sync.credentialSaved}` });
        } catch {
          setAuthRetry(r.data);
          setMsg({ tone: "error", text: t.sync.credentialRetrySave });
        }
      } else setMsg({ tone: "ok", text: t.sync.saved });
    }
    pending.current = false;
    setBusy(false);
  }

  return (
    <div className="hu-sync-settings" data-testid="sync-settings">
      {status.notice}
      <form
        className="hu-sync-settings-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        aria-label={t.sync.settings}
      >
        <div className="hu-sync-settings-grid">
          <SettingsGroup title="连接信息">
            <p className="hu-hint-text">{t.sync.credentialBoundary}</p>
            <SettingsRow label title={t.sync.remote}>
              <input
                className="hu-input"
                data-testid="sync-remote"
                disabled={busy || readOnly}
                value={remote}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next.trim() !== remote.trim()) {
                    setUsername("");
                    setToken("");
                    setAuthRetry(null);
                  }
                  setRemote(next);
                }}
                placeholder="https://… 或 /path/to/repo.git"
                required
              />
            </SettingsRow>
            <SettingsRow label title={t.sync.branch}>
              <input
                className="hu-input"
                data-testid="sync-branch"
                disabled={busy || readOnly}
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                required
              />
            </SettingsRow>
            {combinedAuth ? (
              <fieldset className="hu-sync-fields" disabled={busy || readOnly} data-testid="sync-auth-with-remote">
                <legend>{t.sync.credential}</legend>
                <p>{hasCredentials && !validCredentials ? t.sync.credentialRequired : t.sync.credentialOptional}</p>
                <GitCredentialFields username={username} token={token} onUsername={setUsername} onToken={setToken} />
              </fieldset>
            ) : null}
          </SettingsGroup>
          <SettingsGroup title="同步行为">
            <fieldset className="hu-sync-fields" disabled={busy || readOnly || !cfg.periodics}>
              <legend>{t.sync.mode}</legend>
              <div role="radiogroup" aria-label={t.sync.mode} className="hu-sync-actions">
                {(["off", "follow", "full"] as const).map((m) => (
                  <Button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={mode === m}
                    variant={mode === m ? "primary" : "secondary"}
                    data-testid={`sync-mode-${m}`}
                    onClick={() => updateSchedule({ mode: m })}
                  >
                    {t.sync.modes[m]}
                  </Button>
                ))}
              </div>
              <p>{t.sync.modeNote}</p>
              {mode !== "off" ? (
                <>
                  <label>
                    {t.sync.pullEvery}
                    <input
                      className="hu-input"
                      type="number"
                      min={30}
                      max={3600}
                      list={intervalOptions}
                      data-testid="sync-pull-sec"
                      aria-invalid={!okSec(pullSec)}
                      aria-describedby={intervalHint}
                      value={pullSec}
                      onChange={(e) => updateSchedule({ pullSec: e.target.value })}
                    />
                  </label>
                  {mode === "full" ? (
                    <label>
                      {t.sync.pushEvery}
                      <input
                        className="hu-input"
                        type="number"
                        min={30}
                        max={3600}
                        list={intervalOptions}
                        data-testid="sync-push-sec"
                        aria-invalid={!okSec(pushSec)}
                        aria-describedby={intervalHint}
                        value={pushSec}
                        onChange={(e) => updateSchedule({ pushSec: e.target.value })}
                      />
                    </label>
                  ) : null}
                  <small id={intervalHint}>{t.sync.intervalRange}</small>
                  <datalist id={intervalOptions}>
                    {intervalPresets.map((minutes) => (
                      <option key={minutes} value={minutes * 60} label={`${minutes} 分钟`} />
                    ))}
                  </datalist>
                </>
              ) : null}
            </fieldset>
            {pausedReason ? (
              <p role="status" className="version-status-danger" data-testid="sync-auto-paused">
                {t.sync.autoPaused[pausedReason]}
              </p>
            ) : null}
            {!cfg.periodics ? <p role="status">周期计划服务暂不可用。</p> : null}
            <div className="hu-sync-actions">
              {cfg.periodics?.pull && cfg.periodics.pull.state !== "retired" && (
                <AutomationPlanLink
                  planId={cfg.periodics.pull.planId}
                  onNavigate={onNavigate}
                  label="管理 Git 拉取计划"
                />
              )}
              {cfg.periodics?.sync && cfg.periodics.sync.state !== "retired" && (
                <AutomationPlanLink
                  planId={cfg.periodics.sync.planId}
                  onNavigate={onNavigate}
                  label="管理 Git 同步计划"
                />
              )}
            </div>
          </SettingsGroup>
        </div>
        <SettingsGroup
          title="排除规则"
          description="默认排除记忆、证据、核心索引和技能草案。去掉这些规则后，遗忘只能清理本机，无法撤回已经推送的远端副本。"
        >
          <SettingsRow label title={t.sync.exclude}>
            <textarea
              className="hu-input"
              data-testid="sync-exclude"
              rows={5}
              disabled={busy || readOnly}
              value={exclude}
              onChange={(e) => setExclude(e.target.value)}
            />
          </SettingsRow>
        </SettingsGroup>
        <div className="hu-sync-actions">
          <Button type="submit" variant="primary" disabled={!canSave} loading={busy} data-testid="sync-save">
            {t.sync.save}
          </Button>
          {msg ? (
            <div
              role={msg.tone === "error" ? "alert" : "status"}
              className={msg.tone === "error" ? "version-status-danger" : undefined}
              data-testid="sync-message"
            >
              {msg.text}
            </div>
          ) : null}
        </div>
      </form>
      {authenticates && !desktop ? <p role="status">{t.sync.credentialDesktop}</p> : null}
      {authenticates && desktop && !combinedAuth ? (
        <GitAuthPanel key={cfg.remote} remote={cfg.remote} readOnly={!status.ready} />
      ) : null}
    </div>
  );
}
