import { Badge, Banner, Button, ChangeFileTree, CommitGraph, GitFileComparison, Segmented, type LoadGitHistory } from "@huhu/ui";
import type { GitHistoryResponse } from "@huhu/ui/git-history";
import { useCapability, useEngine } from "@huhu/workbench";
import { useCallback, useState } from "react";
import { t } from "../i18n.js";
import { useCall } from "../useCall.js";
import type { SyncComparison } from "../../engine/sync.js";
import type { Cfg, SyncStatus } from "./types.js";
interface Preview {
  comparison: SyncComparison;
  push: string[];
  skipped: { path: string; reason: string }[];
  pull: string[];
  ahead: number;
  behind: number;
}
interface RunResult {
  pulled: boolean;
  pushed: boolean;
  committed: boolean;
}

export function SyncPage({ onResolve, onOpenSettings }: { onResolve: () => void; onOpenSettings: () => void }) {
  const engine = useEngine();
  const location = useCapability<{ root: string }>("vault.location", {});
  const cfg = useCapability<Cfg>("sync.get", {});
  const status = useCapability<SyncStatus>("sync.status", {});
  if (cfg.isError)
    return (
      <div role="alert" className="hu-overdue" data-testid="sync-load-error">
        {cfg.error instanceof Error ? cfg.error.message : String(cfg.error)}
      </div>
    );
  if (!cfg.data) return <p>…</p>;
  return (
    <SyncActions
      key={JSON.stringify([engine.connectionGeneration, cfg.data.remote, cfg.data.branch])}
      branch={cfg.data.branch}
      root={location.data?.root ?? ""}
      configured={cfg.data.remote.trim() !== ""}
      status={status.data ?? { name: "unknown", detail: "", pausedReason: null }}
      onResolve={onResolve}
      onOpenSettings={onOpenSettings}
    />
  );
}

function SyncActions({ configured, status, onResolve, onOpenSettings, branch, root }: { configured: boolean; status: SyncStatus; onResolve: () => void; onOpenSettings: () => void; branch: string; root: string }) {
  const engine = useEngine();
  const [graphOpen, setGraphOpen] = useState(false);
  const loadGraph = useCallback<LoadGitHistory>((request, signal) => engine.call("git.history", { request }, { signal }), [engine]);
  const call = useCall();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const conflictCount = status.name === "conflict" ? status.detail.split("、").filter(Boolean).length : 0;

  async function doPreview() {
    setBusy(true);
    setMsg(null);
    const r = await call<Preview>("sync.preview", {});
    setBusy(false);
    if (r.ok) setPreview(r.data);
    else setMsg({ tone: "error", text: describe(r.code, r.message) });
  }

  async function doRun(m: "pull" | "push" | "sync") {
    setBusy(true);
    setMsg(null);
    setPreview(null);
    const r = await call<RunResult>("sync.run", { mode: m });
    setBusy(false);
    if (r.ok) setMsg({ tone: "ok", text: `${t.sync.done}：${t.sync.pulledPushed(r.data.pulled, r.data.pushed)}` });
    else if (r.code !== "GIT_CONFLICT") setMsg({ tone: "error", text: describe(r.code, r.message) });
  }

  return (
    <div data-testid="sync-page">
      <h1>
        {t.nav.sync}{" "}
        <span data-testid="sync-state">
          <Badge tone={status.name === "idle" ? "success" : status.name === "conflict" || status.name === "auth-failed" ? "danger" : "neutral"}>{t.sync.state[status.name] ?? status.name}</Badge>
        </span>
      </h1>

      {status.name === "conflict" ? (
        <Banner
          tone="danger"
          action={
            <Button variant="primary" onClick={onResolve} data-testid="sync-resolve">
              {t.sync.resolveNow}
            </Button>
          }
        >
          <span data-testid="sync-conflict-banner">{t.sync.conflictBanner(conflictCount)}</span>
        </Banner>
      ) : null}
      {status.name === "auth-failed" ? (
        <Banner
          tone="danger"
          action={
            <Button onClick={onOpenSettings} data-testid="sync-reconfigure">
              {t.sync.reconfigure}
            </Button>
          }
        >
          <span data-testid="sync-auth-failed">{t.sync.authFailed}</span>
        </Banner>
      ) : null}
      {status.name === "offline" ? (
        <Banner tone="warning">
          <span data-testid="sync-offline">{t.sync.offline}</span>
        </Banner>
      ) : null}

      <div className="hu-row" role="group" aria-label={t.nav.sync}>
        <Button disabled={!configured || busy} onClick={() => void doPreview()} data-testid="sync-preview">
          {t.sync.preview}
        </Button>
        <Button disabled={!configured || busy} onClick={() => void doRun("pull")} data-testid="sync-pull">
          {t.sync.pull}
        </Button>
        <Button disabled={!configured || busy} onClick={() => void doRun("push")} data-testid="sync-push">
          {t.sync.push}
        </Button>
        <Button variant="primary" disabled={!configured || busy} onClick={() => void doRun("sync")} data-testid="sync-run">
          {t.sync.run}
        </Button>
        {!configured ? (
          <>
            <span>{t.sync.needRemote}</span>
            <Button variant="ghost" onClick={onOpenSettings} data-testid="sync-open-settings">
              {t.sync.settings}
            </Button>
          </>
        ) : null}
      </div>

      {msg ? (
        <div role={msg.tone === "error" ? "alert" : "status"} className={msg.tone === "error" ? "hu-overdue" : undefined} data-testid="sync-message">
          {msg.text}
        </div>
      ) : null}

      <div className="hu-row">
        <code title={root}>{root}</code>
        {configured ? <span>origin/{branch}</span> : <span>未配置远端引用</span>}
        <Button onClick={() => setGraphOpen(true)}>打开图谱</Button>
      </div>
      {preview ? <SyncComparisonView preview={preview} conflictCount={conflictCount} onResolve={onResolve} /> : null}
      {graphOpen ? <CommitGraph root={root} source="Vault 同步对比" returnLabel="返回同步对比" load={loadGraph} onClose={() => setGraphOpen(false)} /> : null}
    </div>
  );
}

type Group = "push" | "pull" | "skip" | "conflict";

function SyncComparisonView({ preview, conflictCount, onResolve }: { preview: Preview; conflictCount: number; onResolve(): void }) {
  const [group, setGroup] = useState<Group>("push");
  const [paths, setPaths] = useState<Partial<Record<Group, string>>>({});
  const skipped = preview.skipped.map(({ path, reason }) => ({ id: path, path, detail: reason }));
  const entries = group === "skip" ? skipped : group === "conflict" ? [] : preview[group].map((path) => ({ id: path, path }));
  const selected = entries.find(({ id }) => id === paths[group]) ?? entries[0];
  const skipReason = group === "skip" && skipped.find(({ id }) => id === selected?.id)?.detail;
  const read = useCapability<Extract<GitHistoryResponse, { kind: "file" }>>("sync.preview.file", { comparison: preview.comparison, direction: group, path: selected?.path }, { enabled: !!selected && (group === "push" || group === "pull") });
  return (
    <section data-testid="sync-preview-result" aria-label="Vault 同步对比">
      <p>
        {t.sync.ahead} {preview.ahead} · {t.sync.behind} {preview.behind}
      </p>
      <Segmented<Group>
        label="同步预览范围"
        value={group}
        onChange={setGroup}
        options={[
          { value: "push", label: `${t.sync.willPush} · ${preview.push.length}` },
          { value: "pull", label: `${t.sync.willPull} · ${preview.pull.length}` },
          { value: "skip", label: `${t.sync.skipped} · ${preview.skipped.length}` },
          { value: "conflict", label: `冲突 · ${conflictCount}` },
        ]}
      />
      {group === "conflict" ? (
        conflictCount > 0 ? (
          <Button onClick={onResolve}>{t.sync.resolveNow}</Button>
        ) : (
          <p>当前没有冲突。</p>
        )
      ) : (
        <ChangeFileTree
          title={group === "push" ? t.sync.willPush : group === "pull" ? t.sync.willPull : t.sync.skipped}
          files={entries}
          selected={selected?.id}
          onSelect={(path) => setPaths((current) => ({ ...current, [group]: path }))}
          itemTestId={group === "skip" ? "preview-skipped" : `preview-${group}`}
          empty={t.sync.nothing}
        />
      )}
      {skipReason ? <p>{skipReason}</p> : null}
      {(group === "push" || group === "pull") && selected ? (
        read.isError ? (
          <p role="alert">{read.error.message}</p>
        ) : read.data ? (
          <GitFileComparison path={selected.path} before={read.data.before} after={read.data.after} labels={group === "push" ? ["本地 HEAD", "待同步文件"] : ["共同基线", "远端"]} />
        ) : (
          <p role="status">正在读取文件版本…</p>
        )
      ) : null}
    </section>
  );
}

function describe(code: string, message: string): string {
  if (code === "GIT_OFFLINE") return t.sync.offline;
  if (code === "GIT_AUTH_FAILED") return t.sync.authFailed;
  return message;
}
