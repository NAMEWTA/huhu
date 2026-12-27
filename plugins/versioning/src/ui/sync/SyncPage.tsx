import "./sync-page.css";
import { Badge, Banner, Button, Card, useCrossfadePaneActive } from "@huhu/ui";
import { useCapability, useEngine } from "@huhu/workbench";
import { GitBranch } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { t } from "../i18n.js";
import { VaultCommitGraph } from "../VaultCommitGraph.js";
import { VersioningLoading } from "../VersioningLoading.js";
import { GitAuthStatus, canConfigureAuth } from "./GitAuthPanel.js";
import type { Cfg, SyncStatus } from "./types.js";
import { SyncScopeDraft } from "./SyncScopeDraft.js";
import { SyncComparisonView } from "./SyncComparisonView.js";
import { syncView } from "./sync-view.js";
import { useSyncOperations } from "./useSyncOperations.js";
import { useSyncStatus } from "./useSyncStatus.js";

function OutgoingHistory({ commits, paths }: { commits: string[]; paths: string[] }) {
  return (
    <div className="hu-sync-history" data-testid="sync-outgoing-history">
      <p>待推送提交 · {commits.length}</p>
      <ul>
        {commits.map((id) => (
          <li key={id} title={id}>
            {id.slice(0, 12)}
          </li>
        ))}
      </ul>
      <p>涉及路径 · {paths.length}</p>
      <ul>
        {paths.map((file) => (
          <li key={file} title={file}>
            {file}
          </li>
        ))}
      </ul>
    </div>
  );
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
  const status = useSyncStatus();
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
    <>
      {status.notice}
      <SyncActions
        key={scope}
        writable={writable && status.ready}
        scopeWritable={writable && status.writable}
        view={syncView(engine, scope)}
        revision={revision}
        branch={branch}
        root={location.data?.root ?? "当前资料库"}
        remote={remote.trim()}
        status={status.current ?? { name: "unknown", detail: "", pausedReason: null }}
        onResolve={onResolve}
        onOpenSettings={onOpenSettings}
      />
    </>
  );
}

function SyncActions({
  writable,
  scopeWritable,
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
  scopeWritable: boolean;
  remote: string;
  status: SyncStatus;
  onResolve: () => void;
  onOpenSettings: () => void;
  branch: string;
  root: string;
  view: ReturnType<typeof syncView>;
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
  const { doPreview, doRun, previewHead, confirmHead } = useSyncOperations(
    view,
    writable,
    revision,
    scopeOpenRef,
    active && !graphOpen && scopeWritable,
  );
  const trigger = useRef<HTMLButtonElement | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const { operation, msg, preview, headPreview, headUnknown, group, paths, graph } = useSyncExternalStore(
    view.subscribe,
    view.getSnapshot,
    view.getSnapshot,
  );
  const busy = operation !== null;
  const confirmation = preview?.confirmation;
  useLayoutEffect(() => {
    if (active && confirmation && !graphOpen) cancel.current?.focus();
  }, [active, confirmation, graphOpen]);
  function cancelReview() {
    if (view.getSnapshot().operation) return;
    view.update({ preview: null });
    trigger.current?.focus();
  }
  const conflictCount = status.name === "conflict" ? status.detail.split("、").filter(Boolean).length : 0;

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
                    view.update({ preview: null, headPreview: null });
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
              onClick={(event) => {
                trigger.current = event.currentTarget;
                void doPreview("pull");
              }}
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
              onClick={(event) => {
                trigger.current = event.currentTarget;
                void doPreview("push");
              }}
              data-testid="sync-push"
            >
              {t.sync.push}
            </Button>
            <Button
              variant="primary"
              loading={operation === "sync"}
              disabled={busy || scopeOpen || !writable || headUnknown}
              onClick={(event) => {
                trigger.current = event.currentTarget;
                void doPreview("sync");
              }}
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
            <small>{t.sync.credentialBoundary}</small>
          </div>
        ) : null}

        {scopeOpen && active ? (
          <SyncScopeDraft key={String(scopeWritable)} revision={revision} writable={writable} onCancel={closeScope} />
        ) : null}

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
              {headPreview.commits.length ? <OutgoingHistory {...headPreview} /> : <p>没有待推送的已提交内容。</p>}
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
        {!scopeOpen && confirmation ? (
          <Card title="核对目标与影响">
            <section aria-label="确认同步范围" data-testid="sync-confirmation">
              <p>
                本地分支 {confirmation.localBranch} · 远端 {confirmation.remote} / {confirmation.branch}
              </p>
              <p>
                {confirmation.mode === "pull"
                  ? "只拉取，不提交工作区更改，也不向远端推送。"
                  : confirmation.willCommitWorktree
                    ? "会将下方范围内的工作文件提交到本地，保留手工暂存。"
                    : "工作区没有需要提交的更改。"}
                {confirmation.mode === "push"
                  ? "不合并远端，直接推送本地提交。"
                  : confirmation.integration === "merge"
                    ? "本地与远端将出现分叉，成功合入本地后会创建合并提交。"
                    : confirmation.integration === "fast-forward"
                      ? "本地分支会快进至远端提交。"
                      : "当前无需合入远端更改。"}
                {confirmation.mode === "sync" ? "合入成功且无冲突后推送。" : null}
              </p>
              {confirmation.outgoing.commits.length ? <OutgoingHistory {...confirmation.outgoing} /> : null}
              <div className="hu-row">
                <Button ref={cancel} disabled={busy} data-testid="sync-cancel" onClick={cancelReview}>
                  取消
                </Button>
                <Button
                  variant="primary"
                  disabled={busy || !active || !writable}
                  data-testid="sync-confirm"
                  onClick={() => void doRun(confirmation.id)}
                >
                  {confirmation.mode === "pull"
                    ? "确认拉取"
                    : confirmation.mode === "push"
                      ? "确认按范围提交并推送"
                      : "确认同步"}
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
