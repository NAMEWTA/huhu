import "./sync-page.css";
import { Badge, Banner, Button, Card, Segmented, useCrossfadePaneActive } from "@huhu/ui";
import { ChangeFileTree } from "@huhu/ui/file-tree";
import { GitFileComparison, type CommitGraphSelection } from "@huhu/ui/commit-graph-view";
import type { GitFileVersionsResponse } from "@huhu/contracts/git-history";
import { useCapability, useEngine } from "@huhu/workbench";
import { GitBranch } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { t } from "../i18n.js";
import { useCall } from "../useCall.js";
import { VaultCommitGraph } from "../VaultCommitGraph.js";
import { VersioningLoading } from "../VersioningLoading.js";
import type { PushHeadPreview, PushHeadResult, SyncPreview } from "../../engine/sync.js";
import { GitAuthStatus, canConfigureAuth } from "./GitAuthPanel.js";
import type { Cfg, SyncStatus } from "./types.js";
import { SyncScopeDraft } from "./SyncScopeDraft.js";

type Group = "push" | "pull" | "skip" | "conflict";
type SyncSelection = { group: Group; paths: Partial<Record<Group, string>> };
type SyncOperation = "preview" | "pull" | "push" | "sync" | "push-head-preview" | "push-head";
type SyncView = SyncSelection & {
  graph?: CommitGraphSelection;
  preview: SyncPreview | null;
  headPreview: PushHeadPreview | null;
  headUnknown: boolean;
  operation: SyncOperation | null;
  msg: { tone: "ok" | "error"; text: string } | null;
};

interface RunResult {
  pulled: boolean;
  pushed: boolean;
  committed: boolean;
}

function createSyncView() {
  let snapshot: SyncView = {
    group: "push",
    paths: {},
    preview: null,
    headPreview: null,
    headUnknown: false,
    operation: null,
    msg: null,
  };
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    update(patch: Partial<SyncView>) {
      snapshot = { ...snapshot, ...patch };
      for (const listener of listeners) listener();
    },
  };
}

// A workbench page may unmount while the same Vault connection and its write are still active.
const syncViews = new WeakMap<ReturnType<typeof useEngine>, Map<string, ReturnType<typeof createSyncView>>>();

function syncView(engine: ReturnType<typeof useEngine>, scope: string) {
  const views = syncViews.get(engine) ?? new Map<string, ReturnType<typeof createSyncView>>();
  syncViews.set(engine, views);
  const view = views.get(scope) ?? createSyncView();
  views.set(scope, view);
  return view;
}

export function SyncPage({
  writable,
  onResolve,
  onOpenSettings,
}: {
  writable: boolean;
  onResolve: () => void;
  onOpenSettings: () => void;
}) {
  const engine = useEngine();
  const location = useCapability<{ root: string }>("vault.location", {});
  const cfg = useCapability<Cfg>("sync.get", {});
  const status = useCapability<SyncStatus>("sync.status", {});
  if (cfg.isError)
    return (
      <div role="alert" className="version-status-danger" data-testid="sync-load-error">
        {cfg.error instanceof Error ? cfg.error.message : String(cfg.error)}
        <Button onClick={() => void cfg.refetch()}>重试读取</Button>
      </div>
    );
  if (!cfg.data) return <VersioningLoading label="正在读取同步配置" />;
  const { remote, branch, revision } = cfg.data;
  const scope = JSON.stringify([engine.vaultId, engine.connectionGeneration, remote, branch, revision]);
  return (
    <SyncActions
      key={scope}
      writable={writable && status.data?.name !== "read-only"}
      view={syncView(engine, scope)}
      revision={revision}
      branch={branch}
      root={location.data?.root ?? "当前资料库"}
      remote={remote.trim()}
      status={status.data ?? { name: "unknown", detail: "", pausedReason: null }}
      onResolve={onResolve}
      onOpenSettings={onOpenSettings}
    />
  );
}

function SyncActions({
  writable,
  remote,
  status,
  onResolve,
  onOpenSettings,
  branch,
  root,
  view,
  revision,
}: {
  writable: boolean;
  remote: string;
  status: SyncStatus;
  onResolve: () => void;
  onOpenSettings: () => void;
  branch: string;
  root: string;
  view: ReturnType<typeof createSyncView>;
  revision: string | undefined;
}) {
  const configured = remote !== "";
  const active = useCrossfadePaneActive();
  const engine = useEngine();
  const desktopScope = engine.endpoint?.host.kind === "desktop";
  const scopeOpenRef = useRef(false);
  const [scopeOpen, setScopeOpen] = useState(false);
  const closeScope = useCallback(() => {
    scopeOpenRef.current = false;
    setScopeOpen(false);
  }, []);
  useLayoutEffect(() => {
    if (!active) closeScope();
  }, [active, closeScope]);
  const [graphOpen, setGraphOpen] = useState(false);
  const graphTrigger = useRef<HTMLButtonElement>(null);
  const setupTrigger = useRef<HTMLButtonElement>(null);
  const returning = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (!active || graphOpen) return;
    const target = returning.current;
    returning.current = null;
    if (target?.isConnected) target.focus({ preventScroll: true });
    else if (!configured) setupTrigger.current?.focus({ preventScroll: true });
  }, [active, configured, graphOpen]);
  function resolve() {
    returning.current = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    onResolve();
  }
  const call = useCall();
  const { operation, msg, preview, headPreview, headUnknown, group, paths, graph } = useSyncExternalStore(
    view.subscribe,
    view.getSnapshot,
    view.getSnapshot,
  );
  const busy = operation !== null;
  const conflictCount = status.name === "conflict" ? status.detail.split("、").filter(Boolean).length : 0;

  async function doPreview() {
    if (!writable || scopeOpenRef.current || view.getSnapshot().operation || view.getSnapshot().headUnknown) return;
    view.update({ operation: "preview", msg: null, headPreview: null });
    const r = await call<SyncPreview>("sync.preview", {});
    if (!r.ok) view.update({ operation: null, msg: { tone: "error", text: describe(r.code, r.message) } });
    else if (revision && r.data.comparison.revision !== revision)
      view.update({ operation: null, msg: { tone: "error", text: "同步配置已变化，请重新预览。" } });
    else view.update({ operation: null, preview: r.data });
  }

  async function doRun(m: "pull" | "push" | "sync") {
    if (!writable || scopeOpenRef.current || view.getSnapshot().operation || view.getSnapshot().headUnknown) return;
    view.update({ operation: m, msg: null, preview: null, headPreview: null, group: "push", paths: {} });
    const r = await call<RunResult>("sync.run", { mode: m });
    if (r.ok)
      view.update({
        operation: null,
        msg: { tone: "ok", text: `${t.sync.done}：${t.sync.pulledPushed(r.data.pulled, r.data.pushed)}` },
      });
    else
      view.update({
        operation: null,
        msg: r.code === "GIT_CONFLICT" ? null : { tone: "error", text: describe(r.code, r.message) },
      });
  }

  async function previewHead() {
    if (!writable || scopeOpenRef.current || view.getSnapshot().operation || view.getSnapshot().headUnknown) return;
    view.update({ operation: "push-head-preview", msg: null, headPreview: null, preview: null });
    const result = await call<PushHeadPreview>("sync.pushHead.preview");
    if (!result.ok)
      view.update({ operation: null, msg: { tone: "error", text: describe(result.code, result.message) } });
    else if (revision && result.data.approval.revision !== revision)
      view.update({ operation: null, msg: { tone: "error", text: "同步配置已变化，请重新预览。" } });
    else view.update({ operation: null, headPreview: result.data });
  }

  async function confirmHead() {
    const current = view.getSnapshot();
    if (!writable || scopeOpenRef.current || current.operation || !current.headPreview?.commits.length) return;
    view.update({ operation: "push-head", msg: null });
    const result = await call<PushHeadResult>("sync.pushHead", { approval: current.headPreview.approval });
    if (result.ok)
      view.update({
        operation: null,
        headPreview: null,
        headUnknown: false,
        msg: { tone: "ok", text: "已只推送核准的提交；远端已回读 " + result.data.remoteHead.slice(0, 12) },
      });
    else {
      // Lost transport responses are also unknown. Never offer a new send for that intent.
      const unknown =
        result.details?.outcome !== "not-sent" &&
        (current.headUnknown ||
          result.details?.outcome === "unknown" ||
          result.code === "INTERNAL" ||
          result.code === "GIT_OFFLINE");
      view.update({
        operation: null,
        headUnknown: unknown,
        headPreview: unknown ? current.headPreview : null,
        msg: {
          tone: "error",
          text: unknown ? "推送结果尚未确认，请回查原推送。" : describe(result.code, result.message),
        },
      });
    }
  }

  return (
    <div data-testid="sync-page" className="hu-sync-page">
      {graphOpen ? (
        <VaultCommitGraph
          root={root}
          source="资料库同步对比"
          returnLabel="返回同步对比"
          selection={graph}
          onSelectionChange={(selection) => view.update({ graph: selection })}
          onClose={() => {
            returning.current = graphTrigger.current;
            setGraphOpen(false);
          }}
        />
      ) : null}
      <div className="version-sync-content" hidden={graphOpen}>
        <h1>
          {t.nav.sync}{" "}
          <span data-testid="sync-state">
            <Badge
              tone={
                status.name === "idle"
                  ? "success"
                  : status.name === "conflict" || status.name === "auth-failed"
                    ? "danger"
                    : "neutral"
              }
            >
              {t.sync.state[status.name] ?? status.name}
            </Badge>
          </span>
        </h1>

        {status.name === "conflict" ? (
          <Banner
            tone="danger"
            action={
              <Button variant="primary" onClick={resolve} data-testid="sync-resolve">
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

        {configured ? (
          <div className="hu-row" role="group" aria-label={t.nav.sync}>
            <Button
              loading={operation === "preview"}
              disabled={busy || scopeOpen || !writable || headUnknown}
              onClick={() => void doPreview()}
              data-testid="sync-preview"
            >
              {t.sync.preview}
            </Button>
            {desktopScope ? (
              <Button
                data-testid="sync-scope-open"
                disabled={busy || scopeOpen || headUnknown}
                onClick={() => {
                  if (!view.getSnapshot().operation && !view.getSnapshot().headUnknown) {
                    scopeOpenRef.current = true;
                    setScopeOpen(true);
                  }
                }}
              >
                显式同步范围
              </Button>
            ) : null}
            <Button
              loading={operation === "pull"}
              disabled={busy || scopeOpen || !writable || headUnknown}
              onClick={() => void doRun("pull")}
              data-testid="sync-pull"
            >
              {t.sync.pull}
            </Button>
            <Button
              loading={operation === "push-head-preview"}
              disabled={busy || scopeOpen || !writable || headUnknown || status.name === "conflict"}
              onClick={() => void previewHead()}
              data-testid="sync-push-head"
            >
              只推送已提交内容
            </Button>
            <Button
              loading={operation === "push"}
              disabled={busy || scopeOpen || !writable || headUnknown}
              onClick={() => void doRun("push")}
              data-testid="sync-push"
            >
              {t.sync.push}
            </Button>
            <Button
              variant="primary"
              loading={operation === "sync"}
              disabled={busy || scopeOpen || !writable || headUnknown}
              onClick={() => void doRun("sync")}
              data-testid="sync-run"
            >
              {t.sync.run}
            </Button>
          </div>
        ) : (
          <Card
            title="配置同步远端"
            actions={
              <Button ref={setupTrigger} variant="primary" onClick={onOpenSettings} data-testid="sync-open-settings">
                {t.sync.settings}
              </Button>
            }
          >
            <p>设置要同步的 Git 远端地址和分支。</p>
          </Card>
        )}

        {configured ? (
          <div className="hu-sync-target">
            {canConfigureAuth(remote) ? <GitAuthStatus remote={remote} /> : null}
            <Button variant="ghost" controlSize="compact" onClick={onOpenSettings}>
              {t.sync.settings}
            </Button>
            <small>预览会获取最新远端引用。打开图谱只查看本地已有记录。</small>
          </div>
        ) : null}

        {scopeOpen && active ? <SyncScopeDraft revision={revision} writable={writable} onCancel={closeScope} /> : null}

        {msg ? (
          <div
            role={msg.tone === "error" ? "alert" : "status"}
            className={msg.tone === "error" ? "version-status-danger" : undefined}
            data-testid="sync-message"
          >
            {msg.text}
          </div>
        ) : null}

        <div className="hu-sync-source">
          <code title={root}>{root}</code>
          {configured ? <span>origin/{branch}</span> : <span>未配置远端引用</span>}
          <Button ref={graphTrigger} icon={GitBranch} disabled={scopeOpen} onClick={() => setGraphOpen(true)}>
            打开图谱
          </Button>
        </div>
        {!scopeOpen && headPreview ? (
          <Card title={headUnknown ? "回查纯推送结果" : "确认只推送已提交内容"}>
            <section data-testid="push-head-preview" aria-label="纯推送预览">
              <p>
                当前分支：{headPreview.approval.localBranch} · 目标：{headPreview.approval.remote} /{" "}
                {headPreview.approval.branch}
              </p>
              <p>只发送 HEAD {headPreview.approval.head.slice(0, 12)}。未提交和暂存内容均不纳入，不拉取或合并。</p>
              <p>远端当前提交：{headPreview.approval.upstream?.slice(0, 12) ?? "尚无提交"}</p>
              {headPreview.commits.length ? (
                <>
                  <p>待推送提交 · {headPreview.commits.length}</p>
                  <ul>
                    {headPreview.commits.map((id) => (
                      <li key={id} title={id}>
                        {id.slice(0, 12)}
                      </li>
                    ))}
                  </ul>
                  <p>涉及路径 · {headPreview.paths.length}</p>
                  <ul>
                    {headPreview.paths.map((file) => (
                      <li key={file} title={file}>
                        {file}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>没有待推送的已提交内容。</p>
              )}
              <div className="hu-row">
                {!headUnknown ? (
                  <Button
                    disabled={busy}
                    onClick={() => view.update({ headPreview: null })}
                    data-testid="push-head-cancel"
                  >
                    取消
                  </Button>
                ) : null}
                <Button
                  variant="primary"
                  loading={operation === "push-head"}
                  disabled={busy || !writable || !headPreview.commits.length}
                  onClick={() => void confirmHead()}
                  data-testid="push-head-confirm"
                >
                  {headUnknown ? "回查原推送" : "确认只推送"}
                </Button>
              </div>
            </section>
          </Card>
        ) : null}
        {!scopeOpen && preview ? (
          <SyncComparisonView
            preview={preview}
            group={group}
            selectedPath={paths[group]}
            conflictCount={conflictCount}
            onGroup={(next) => view.update({ group: next })}
            onPath={(path) => view.update({ paths: { ...view.getSnapshot().paths, [group]: path } })}
            onResolve={resolve}
          />
        ) : null}
      </div>
    </div>
  );
}

function SyncComparisonView({
  preview,
  group,
  selectedPath,
  conflictCount,
  onGroup,
  onPath,
  onResolve,
}: {
  preview: SyncPreview;
  group: Group;
  selectedPath: string | undefined;
  conflictCount: number;
  onGroup(group: Group): void;
  onPath(path: string): void;
  onResolve(): void;
}) {
  const skipped = preview.skipped.map(({ path, reason }) => ({ id: path, path, detail: reason }));
  const entries =
    group === "skip" ? skipped : group === "conflict" ? [] : preview[group].map((path) => ({ id: path, path }));
  const selected = entries.find(({ id }) => id === selectedPath) ?? entries[0];
  const skipReason = group === "skip" && skipped.find(({ id }) => id === selected?.id)?.detail;
  const read = useCapability<GitFileVersionsResponse>(
    "sync.preview.file",
    { comparison: preview.comparison, direction: group, path: selected?.path },
    { enabled: !!selected && (group === "push" || group === "pull") },
  );
  return (
    <section
      className="hu-sync-comparison version-diff-surface"
      data-testid="sync-preview-result"
      aria-label="资料库同步对比"
    >
      <p>
        {t.sync.ahead} {preview.ahead} · {t.sync.behind} {preview.behind}
      </p>
      <Segmented<Group>
        label="同步预览范围"
        value={group}
        onChange={onGroup}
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
          compactView
          files={entries}
          selected={selected?.id}
          onSelect={onPath}
          itemTestId={group === "skip" ? "preview-skipped" : `preview-${group}`}
          empty={t.sync.nothing}
        />
      )}
      {skipReason ? <p>{skipReason}</p> : null}
      {(group === "push" || group === "pull") && selected ? (
        read.isError ? (
          <p role="alert">
            {read.error.message}
            <Button onClick={() => void read.refetch()}>重试读取</Button>
          </p>
        ) : read.data ? (
          <GitFileComparison
            path={selected.path}
            before={read.data.before}
            after={read.data.after}
            labels={group === "push" ? ["本地 HEAD", "待同步文件"] : [t.conflicts.base, "远端"]}
          />
        ) : (
          <VersioningLoading label="正在读取文件版本" />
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
