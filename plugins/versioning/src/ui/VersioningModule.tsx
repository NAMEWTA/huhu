import { EntryInput } from "@huhu/ui/controls";
import { useWebSelection } from "@huhu/workbench/web-location";
import {
  Badge,
  Button,
  CollapsibleRow,
  Combobox,
  controlMotion,
  CrossfadeSwitch,
  Dialog,
  EmptyState,
  FileIcon,
  FileTree,
  MasterDetailPane,
  ReviewDiff,
  ReviewPatch,
  Segmented,
  buildDiffRows,
  useNarrowNavigation,
  useWorkbenchFeedback,
} from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import { Cloud, FileText, GitBranch, History, Pencil, Plus, RotateCcw, Search } from "lucide-react";
import { CapabilityError, host, queryKey, requestOpenPath, useCapability, useEngine, useQueryClient, type ModuleProps } from "@huhu/workbench";
import { useId, useRef, useState } from "react";
import { VersioningLoading } from "./VersioningLoading.js";
import { ConflictView } from "./conflicts/ConflictView.js";
import { t } from "./i18n.js";
import { SyncPage } from "./sync/SyncPage.js";

interface Entry {
  id: string;
  at: string;
  source: string;
  title: string | null;
  path: string;
}
interface NoteRef {
  path: string;
  title: string;
}
interface GitStatus {
  isRepo: boolean;
  installed?: boolean;
  branch: string | null;
  files: { path: string; index: string; worktree: string; from?: string }[];
}
interface Commit {
  id: string;
  short: string;
  author: string;
  at: string;
  subject: string;
}

type Tab = "history" | "git" | "sync" | "conflicts";
const TAB_ICON = { history: History, git: GitBranch, sync: Cloud } as const;
type VersionLocation = { tab: Tab; history: string | null; git: string | null };
const lastLocation = new WeakMap<ReturnType<typeof useEngine>, { generation: number; location: VersionLocation }>();

/** 版本历史（原型 version-v9）：顶部三个功能（文件历史 / Git / 同步）+ 左侧资源栏 + 主区。 */
export function VersioningModule(props: ModuleProps) {
  const engine = useEngine();
  return <VersioningView key={engine.connectionGeneration} {...props} />;
}

function VersioningView({ onNavigate }: ModuleProps) {
  const engine = useEngine();
  const [{ tab, history: historyTarget, git: gitTarget }, setLocation] = useState<VersionLocation>(() => {
    const previous = lastLocation.get(engine);
    return previous?.generation === engine.connectionGeneration ? previous.location : { tab: "history", history: null, git: null };
  });
  function select(update: Partial<VersionLocation>) {
    const location = { tab, history: historyTarget, git: gitTarget, ...update };
    lastLocation.set(engine, { generation: engine.connectionGeneration, location });
    setLocation(location);
  }
  const [visited, setVisited] = useState<ReadonlySet<Tab>>(() => new Set([tab]));
  if (!visited.has(tab)) setVisited(new Set([...visited, tab]));
  const selectTab = (next: Tab) => select({ tab: next });
  const location = tab === "history" ? historyTarget : tab === "git" ? (gitTarget ?? "git") : tab;
  useWebSelection("versioning", location, (id) => {
    const page = id?.split("/")[0];
    if (page === "git") select({ tab: "git", git: id });
    else if (page === "sync" || page === "conflicts") select({ tab: page });
    else select({ tab: "history", history: id });
  });
  const syncStatus = useCapability<{ name: string; detail: string }>("sync.status", {});
  const state = syncStatus.data?.name ?? "idle";
  return (
    <div className="hu-module-layout version-v9" data-testid="versioning-module">
      <header className="version-top">
        <div className="version-title">
          <History size={18} aria-hidden />
          <strong>{t.heading}</strong>
        </div>
        <nav aria-label="版本功能">
          {(["history", "git", "sync"] as const).map((k) => {
            const Icon = TAB_ICON[k];
            return (
              <Button key={k} variant="ghost" controlSize="compact" icon={Icon} aria-pressed={tab === k || (k === "sync" && tab === "conflicts")} data-testid={`versioning-nav-${k}`} onClick={() => selectTab(k)}>
                {t.nav[k]}
                {k === "sync" && state !== "idle" && state !== "not-configured" ? <Badge tone={state === "conflict" || state === "auth-failed" ? "danger" : "warning"}>{t.sync.state[state] ?? state}</Badge> : null}
              </Button>
            );
          })}
        </nav>
      </header>
      <CrossfadeSwitch
        className="version-surface"
        activeKey={tab}
        panes={[...visited].map((key) => ({
          key,
          node:
            key === "history" ? (
              <FileHistory pathTarget={historyTarget} onTarget={(history) => select({ history })} onNavigate={onNavigate} />
            ) : key === "git" ? (
              <GitPage pathTarget={gitTarget} onTarget={(git) => select({ git })} />
            ) : (
              <div className="version-body">
                <main className="version-main">
                  <div className="version-sync-main">
                    {key === "sync" ? <SyncPage onResolve={() => selectTab("conflicts")} onOpenSettings={() => onNavigate?.("settings", "versioning")} /> : <ConflictView onBack={() => selectTab("sync")} />}
                  </div>
                </main>
              </div>
            ),
        }))}
      />
    </div>
  );
}

function useAct() {
  const engine = useEngine();
  const qc = useQueryClient();
  const feedback = useWorkbenchFeedback("reminders");
  const inFlight = useRef<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
  const act = async <T,>(cap: string, input: unknown, options?: { key?: string; success?: string; refresh?: () => Promise<unknown> }): Promise<T | null> => {
    if (inFlight.current) return null;
    const key = options?.key ?? cap;
    inFlight.current = key;
    setPending(key);
    setError(null);
    try {
      const r = await engine.call<T>(cap, input, { write: true });
      await (options?.refresh ?? refresh)();
      if (options?.success) feedback(options.success);
      return r;
    } catch (e) {
      setError(e instanceof CapabilityError && e.code === "VERSION_CONFLICT" ? t.conflict : e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      inFlight.current = null;
      setPending(null);
    }
  };
  return { engine, qc, act, pending, error, clearError: () => setError(null) };
}

type VersionSelection = { pathTarget: string | null; onTarget(path: string): void };

function FileHistory({ onNavigate, pathTarget, onTarget }: VersionSelection & { onNavigate?: ModuleProps["onNavigate"] }) {
  const { engine, act, error, pending, clearError } = useAct();
  const narrow = useNarrowNavigation();
  const [returnedFrom, setReturnedFrom] = useState<string | null>(null);
  const notes = useCapability<NoteRef[]>("notes.list", { filter: "all" });
  const parts = pathTarget?.split("/") ?? [];
  const sel = parts[1] === "revision" ? parts[2] : null;
  const path = parts.slice(sel ? 3 : 2).join("/");
  const [name, setName] = useState("");
  const [ok, setOk] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const keepVersion = useRef<HTMLButtonElement>(null);
  const restoreTrigger = useRef<HTMLButtonElement>(null);
  const diffHeading = useRef<HTMLDivElement>(null);
  const chosenRow = useRef<HTMLButtonElement>(null);
  const file = path ? (notes.data?.find((note) => note.path === path)?.path ?? null) : (notes.data?.[0]?.path ?? null);
  const timeline = useCapability<Entry[]>("history.timeline", { path: file ?? "" }, { enabled: file !== null });
  const entries = file ? (timeline.data ?? []) : [];
  const chosen = entries.find((e) => e.id === sel) ?? entries[0] ?? null;
  const content = useCapability<{ text: string }>("history.read", { path: chosen?.path, entryId: chosen?.id }, { enabled: chosen !== null });
  const current = useCapability<{ text: string }>("notes.read", { path: file }, { enabled: file !== null });
  // 对比基准（规格：与前一版 / 与当前内容）：前一版 = 时间线里比所选版本更早的那一项；最早的一版与空文件比
  const [base, setBase] = useState<"current" | "previous">("current");
  const chosenIndex = chosen ? entries.findIndex((e) => e.id === chosen.id) : -1;
  const previous = chosenIndex >= 0 ? (entries[chosenIndex + 1] ?? null) : null;
  const previousContent = useCapability<{ text: string }>("history.read", { path: previous?.path, entryId: previous?.id }, { enabled: previous !== null && base === "previous" });
  const comparison = base === "current" ? current : previous ? previousContent : null;
  const failedRead = content.isError ? content : comparison?.isError ? comparison : null;
  const baseText = base === "current" ? (current.data?.text ?? null) : previous ? (previousContent.data?.text ?? null) : "";
  // 与当前比：历史版本 → 当前内容；与前一版比：前一版 → 所选版本（这一版改了什么）。头部的 +n −m 与下面的差异视图同一份数据
  const diffBefore = base === "current" ? (content.data?.text ?? null) : baseText;
  const diffAfter = base === "current" ? baseText : (content.data?.text ?? null);
  const stats = chosen && diffBefore !== null && diffAfter !== null ? buildDiffRows(diffBefore, diffAfter) : null;

  async function restore() {
    if (!file || !chosen || restoring) return;
    setRestoring(true);
    setRestoreError(null);
    try {
      const cur = await engine.call<{ version: string }>("notes.read", { path: file });
      const result = await act("history.restore", { path: file, entryId: chosen.id, expectedCurrentVersion: cur.version });
      setOk(result !== null);
      if (result !== null) setConfirmRestore(false);
    } catch (failure) {
      setRestoreError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setRestoring(false);
    }
  }
  return (
    <div className="version-body" data-testid="file-history">
      <MasterDetailPane
        breakpoint={narrow ? 820 : 600}
        masterWidth="250px"
        open={sel !== null && pathTarget !== returnedFrom}
        backLabel="文件历史"
        onBack={() => setReturnedFrom(pathTarget)}
        resolveReturnFocus={() => chosenRow.current}
        master={
          <aside className="version-sidebar">
            <div className="version-sidebar-title">{t.nav.history}</div>
            <label className="version-file-picker">
              {t.pickFile}
              <Combobox
                label={t.pickFile}
                value={file ?? ""}
                onChange={(v) => {
                  onTarget("history/file/" + v);
                  setReturnedFrom(null);
                  setOk(false);
                }}
                options={(notes.data ?? []).map((n) => ({ value: n.path }))}
                emptyText="没有匹配的笔记"
                testId="history-file"
              />
            </label>
            <form
              className="version-sidebar-actions"
              onSubmit={(e) => {
                e.preventDefault();
                if (file && name.trim()) void act("history.checkpoint", { path: file, title: name.trim() }, { success: "版本已保存" }).then((r) => r !== null && setName(""));
              }}
            >
              <input aria-label={t.checkpointName} placeholder={t.checkpointName} value={name} onChange={(e) => setName(e.target.value)} />
              <Button type="submit" icon={Plus} controlSize="compact" loading={pending === "history.checkpoint"} disabled={!file || !name.trim() || pending !== null}>
                {t.checkpoint}
              </Button>
            </form>
            <div className="version-entry-list">
              {entries.map((e) => (
                <div key={e.id} className={`version-entry ${controlMotion.highlight}`}>
                  <ContentButton
                    variant="row"
                    ref={chosen?.id === e.id ? chosenRow : undefined}
                    aria-current={chosen?.id === e.id}
                    data-testid="history-entry"
                    onClick={() => {
                      onTarget(["history", "revision", e.id, e.path].join("/"));
                      setReturnedFrom(null);
                      setOk(false);
                    }}
                  >
                    <span className="version-entry-content">
                      <History size={14} aria-hidden />
                      <span className="version-entry-label">
                        <strong>{e.title ?? new Date(e.at).toLocaleString("zh-CN")}</strong>
                        <small>
                          {new Date(e.at).toLocaleString("zh-CN")} · {(t.source as Record<string, string>)[e.source] ?? e.source}
                        </small>
                      </span>
                    </span>
                  </ContentButton>
                </div>
              ))}
              {notes.isError || (file && timeline.isError) ? (
                <div role="alert">
                  <EmptyState
                    icon={History}
                    title="无法读取版本历史"
                    action={
                      <Button controlSize="compact" onClick={() => void (notes.isError ? notes.refetch() : timeline.refetch())}>
                        重试读取
                      </Button>
                    }
                  />
                </div>
              ) : notes.isPending || (file && timeline.isPending) ? (
                <VersioningLoading label="正在读取版本历史" />
              ) : null}
              {file && timeline.isSuccess && entries.length === 0 ? <EmptyState icon={History} title={t.noHistory} /> : null}
            </div>
            <p className="version-note">每条历史属于一个文件。恢复前保留当前有效正文；查看差异不会改写内容。</p>
          </aside>
        }
        detail={
          <main className="version-main">
            {error ? (
              <p role="alert" className="version-error">
                {error}
              </p>
            ) : null}
            {ok ? (
              <div role="status" className="version-note">
                {t.restored}
              </div>
            ) : null}
            <div className="version-diff-heading">
              <div ref={diffHeading} data-detail-focus tabIndex={-1}>
                <FileText size={15} aria-hidden />
                <strong title={file ?? ""}>{file ?? "—"}</strong>
              </div>
              <div className="row" data-control-toolbar="">
                <Segmented<"current" | "previous">
                  label="对比基准"
                  value={base}
                  onChange={setBase}
                  options={[
                    { value: "current", label: "与当前内容" },
                    { value: "previous", label: "与前一版" },
                  ]}
                />
                {stats ? (
                  <span className="hu-version-v9-stats" data-testid="history-stats">
                    <span className="added">+{stats.added}</span> <span className="removed">−{stats.removed}</span>
                  </span>
                ) : null}
                {onNavigate ? (
                  <Button
                    variant="ghost"
                    icon={Pencil}
                    controlSize="compact"
                    data-testid="history-edit-current"
                    disabled={!file}
                    onClick={() => {
                      if (!file) return;
                      requestOpenPath(file, true);
                      onNavigate("notes");
                    }}
                  >
                    编辑当前文件
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  icon={RotateCcw}
                  controlSize="compact"
                  ref={restoreTrigger}
                  disabled={!chosen || pending !== null || !content.isSuccess || !current.isSuccess || content.data.text === current.data.text}
                  onClick={() => {
                    clearError();
                    setRestoreError(null);
                    setConfirmRestore(true);
                  }}
                >
                  {t.restore}
                </Button>
              </div>
            </div>
            {chosen ? (
              <div className="version-diff version-diff-surface" data-testid="history-content">
                <div className="version-diff-labels" data-testid="version-diff-labels">
                  {base === "current" ? (
                    <>
                      <span>所选历史版本</span>
                      <span>当前有效内容</span>
                    </>
                  ) : (
                    <>
                      <span>{previous ? "前一版本" : "（没有更早的版本）"}</span>
                      <span>所选历史版本</span>
                    </>
                  )}
                </div>
                {failedRead ? (
                  <div role="alert">
                    <EmptyState
                      icon={History}
                      title="无法读取版本差异"
                      action={
                        <Button controlSize="compact" onClick={() => void failedRead.refetch()}>
                          重试读取
                        </Button>
                      }
                    />
                  </div>
                ) : diffBefore !== null && diffAfter !== null ? (
                  <div className="version-panel-fill">
                    <ReviewDiff before={diffBefore} after={diffAfter} path={file ?? "document.md"} writeClipboard={host()?.copyText} />
                  </div>
                ) : (
                  <VersioningLoading label="正在读取版本差异" />
                )}
              </div>
            ) : notes.isPending ? (
              <VersioningLoading label="正在读取笔记" />
            ) : file ? null : (
              <div className="version-panel-fill">
                <EmptyState icon={History} variant="page" title="暂无可查看历史的笔记" />
              </div>
            )}
          </main>
        }
      />
      <Dialog
        open={confirmRestore}
        title={t.restore}
        description="恢复前会保留当前有效正文。"
        initialFocusRef={keepVersion}
        returnFocusRef={narrow ? restoreTrigger : chosenRow}
        resolveReturnFocus={() => diffHeading.current}
        onClose={() => setConfirmRestore(false)}
        busy={restoring}
        error={confirmRestore ? (restoreError ?? error) : null}
        actions={
          <>
            <Button ref={keepVersion} disabled={restoring} onClick={() => setConfirmRestore(false)}>
              取消
            </Button>
            <Button variant="primary" loading={restoring} onClick={() => void restore()}>
              确认恢复
            </Button>
          </>
        }
      >
        <p>{file}</p>
      </Dialog>
    </div>
  );
}

type GitArea = "worktree" | "staged" | "commits";
type GitFile = GitStatus["files"][number];
type IndexTransition = { area: "staged" | "worktree"; confirmed: boolean; rows: { file: GitFile; index: number }[] };
const isStaged = (file: GitFile) => file.index !== " " && file.index !== "?";
const hasChanges = (file: GitFile) => file.worktree !== " " || file.index === "?";

function GitPage({ pathTarget, onTarget }: VersionSelection) {
  const { engine, qc, act, error, pending } = useAct();
  const narrow = useNarrowNavigation();
  const status = useCapability<GitStatus>("git.status", {});
  const log = useCapability<Commit[]>("git.log", { limit: 50 });
  const [msg, setMsg] = useState("");
  const [returnedFrom, setReturnedFrom] = useState<string | null>(null);
  const [, group, ...identity] = pathTarget?.split("/") ?? [];
  const area: GitArea = group === "commits" || group === "staged" ? group : "worktree";
  const [fileQuery, setFileQuery] = useState("");
  const [commitQuery, setCommitQuery] = useState("");
  const [fileLayout, setFileLayout] = useState<"list" | "tree">("list");
  const [transition, setTransition] = useState<IndexTransition | null>(null);
  const selectedRow = useRef<HTMLButtonElement>(null);
  const listSearch = useRef<HTMLInputElement>(null);
  const selected = identity.join("/");
  const files = status.data?.files ?? [];
  const staged = files.filter(isStaged);
  const changes = files.filter(hasChanges);
  const areaFiles = area === "staged" ? staged : changes;
  const fileTerm = fileQuery.trim().toLowerCase();
  const shown = areaFiles.filter((f) => f.path.toLowerCase().includes(fileTerm));
  const commits = (log.data ?? []).filter((c) => [c.subject, c.short, c.id, c.author].some((field) => field.toLowerCase().includes(commitQuery.trim().toLowerCase())));
  const target = area === "commits" ? null : (shown.find((f) => f.path === selected) ?? shown[0] ?? null);
  const commit = area === "commits" ? (log.data?.find((c) => c.id === selected) ?? commits[0] ?? null) : null;
  const diffLabel = commit ? `提交差异 ${commit.subject}` : target ? `文件差异 ${target.path}` : "Git 差异";
  const diff = useCapability<{ diff: string }>("git.diff", commit ? { commit: commit.id } : target ? { path: target.path, staged: area === "staged" } : {}, { enabled: Boolean(commit || target) });

  function selectTarget(next: string) {
    setReturnedFrom(null);
    onTarget(next);
  }

  const indexAction = area === "staged" ? "git.unstage" : "git.stage";
  const indexLabel = area === "staged" ? t.git.unstage : t.git.stage;
  const countId = useId();
  async function refreshGit() {
    await status.refetch({ cancelRefetch: true, throwOnError: true });
    void qc.invalidateQueries({ predicate: ({ queryKey: [vaultId, capability] }) => vaultId === engine.vaultId && (capability === "git.log" || capability === "git.diff") });
  }

  async function moveIndex(chosen: GitFile[], key: string) {
    if (area === "commits" || !chosen.length || pending) return;
    const affected = new Set(chosen.map((file) => file.path));
    const paths = [...new Set(chosen.flatMap((file) => (area === "staged" && file.index === "R" && file.from ? [file.path, file.from] : [file.path])))];
    setTransition({ area, confirmed: false, rows: shown.flatMap((file, index) => (affected.has(file.path) ? [{ file, index }] : [])) });
    const receipt = await act(indexAction, { paths }, { key, success: `已${indexLabel} ${chosen.length} 个文件`, refresh: refreshGit });
    const currentFiles = qc.getQueryData<GitStatus>(queryKey(engine.vaultId, "git.status"))?.files;
    const remaining = new Set(currentFiles?.filter(area === "staged" ? isStaged : hasChanges).map((file) => file.path));
    setTransition((current) => (receipt && current && currentFiles ? { ...current, confirmed: true, rows: current.rows.filter(({ file }) => !remaining.has(file.path)) } : null));
  }

  function rowAction(file: GitFile) {
    const key = `file:${file.path}`;
    return (
      <Button controlSize="compact" disabled={pending !== null} loading={pending === key} onClick={() => void moveIndex([file], key)}>
        {indexLabel}
      </Button>
    );
  }

  const rows = shown.map((file) => ({ file, exiting: false }));
  if (transition?.area === area) {
    const remaining = new Set(areaFiles.map((f) => f.path));
    for (const { file, index } of transition.rows) {
      if (!remaining.has(file.path) && file.path.toLowerCase().includes(fileTerm)) rows.splice(index, 0, { file, exiting: transition.confirmed });
    }
  }

  if (status.isError)
    return (
      <div role="alert">
        <EmptyState
          icon={GitBranch}
          title="无法读取 Git 状态"
          action={
            <Button controlSize="compact" onClick={() => void status.refetch()}>
              重试读取
            </Button>
          }
        />
      </div>
    );
  if (!status.data) return <VersioningLoading label="正在读取 Git 状态" />;
  if (status.data.installed === false) {
    return (
      <div className="version-body" data-testid="git-missing">
        <main className="version-main">
          <EmptyState
            icon={GitBranch}
            title="需要安装 Git"
            hint="Git 页与同步需要本机安装 Git。Windows：安装 Git for Windows（git-scm.com）；macOS：在终端运行 xcode-select --install 或用 Homebrew 安装 git；Linux：用发行版的包管理器安装 git。装好后重新打开此页。"
          />
        </main>
      </div>
    );
  }
  if (!status.data.isRepo) {
    return (
      <div className="version-body" data-testid="git-not-repo">
        <main className="version-main">
          <EmptyState
            icon={GitBranch}
            title={t.git.notRepo}
            hint={t.git.initNote}
            action={
              <Button variant="primary" loading={pending === "git.init"} onClick={() => void act("git.init", {}, { success: "已初始化 Git 仓库", refresh: refreshGit })}>
                {t.git.init}
              </Button>
            }
          />
          {error ? (
            <p role="alert" className="version-error">
              {error}
            </p>
          ) : null}
        </main>
      </div>
    );
  }
  return (
    <div className="version-body version-git-body" data-testid="git-page">
      {error ? (
        <p role="alert" className="version-error">
          {error}
        </p>
      ) : null}
      <MasterDetailPane
        breakpoint={narrow ? 820 : 600}
        masterWidth="250px"
        open={Boolean(selected && pathTarget !== returnedFrom && (target || commit))}
        onBack={() => setReturnedFrom(pathTarget)}
        backLabel={area === "commits" ? "提交历史" : "变更列表"}
        resolveReturnFocus={() => selectedRow.current ?? listSearch.current}
        master={
          <aside className="version-sidebar">
            <div className="version-sidebar-title">
              <GitBranch size={14} aria-hidden /> {status.data.branch ?? "-"}
            </div>
            <div className="version-git-filters">
              {(
                [
                  ["worktree", "工作区"],
                  ["staged", "暂存区"],
                  ["commits", "提交历史"],
                ] as const
              ).map(([k, label]) => (
                <Button key={k} variant="ghost" controlSize="micro" aria-label={label} aria-describedby={`${countId}-${k}`} aria-pressed={area === k} onClick={() => selectTarget("git/" + k)}>
                  {label}
                  <span id={`${countId}-${k}`} className="version-tab-count">
                    {k === "worktree" ? changes.length : k === "staged" ? staged.length : (log.data?.length ?? 0)}
                  </span>
                </Button>
              ))}
            </div>
            <div className="version-search">
              <Search size={13} aria-hidden />
              <EntryInput
                ref={listSearch}
                type="search"
                aria-label={area === "commits" ? "搜索提交历史" : "搜索变更文件"}
                placeholder={area === "commits" ? "搜索提交…" : "搜索文件…"}
                value={area === "commits" ? commitQuery : fileQuery}
                onChange={(e) => (area === "commits" ? setCommitQuery : setFileQuery)(e.target.value)}
              />
            </div>
            {area === "commits" ? null : (
              <div className="version-index-actions">
                <Button controlSize="compact" disabled={areaFiles.length === 0 || pending !== null} loading={pending === "all-index"} onClick={() => void moveIndex(areaFiles, "all-index")}>
                  {area === "staged" ? t.git.unstageAll : t.git.stageAll}
                </Button>
                <Segmented<"list" | "tree">
                  label="文件显示方式"
                  value={fileLayout}
                  onChange={setFileLayout}
                  options={[
                    { value: "list", label: "列表" },
                    { value: "tree", label: "目录树" },
                  ]}
                />
              </div>
            )}
            <div className="version-entry-list">
              {area === "commits" ? (
                commits.map((c) => (
                  <div key={c.id} className={`version-entry ${controlMotion.highlight}`}>
                    <ContentButton variant="row" ref={commit?.id === c.id ? selectedRow : undefined} aria-current={commit?.id === c.id} data-testid="git-commit" onClick={() => selectTarget("git/commits/" + c.id)}>
                      <span className="version-entry-content">
                        <GitBranch size={14} aria-hidden />
                        <span className="version-entry-label">
                          <strong>{c.subject}</strong>
                          <small>
                            {new Date(c.at).toLocaleString("zh-CN")} · <code>{c.short}</code> · {c.author}
                          </small>
                        </span>
                      </span>
                    </ContentButton>
                  </div>
                ))
              ) : fileLayout === "tree" && shown.length ? (
                <>
                  <FileTree
                    key={area}
                    entries={shown.map((file) => {
                      const code = area === "staged" || file.index === "?" ? file.index : file.worktree;
                      return { path: file.path, kind: "file", title: file.from ? `${file.from} → ${file.path}` : file.path, detail: code, description: fileStatusLabels[code] ?? code };
                    })}
                    label={area === "staged" ? "暂存区文件" : "工作区文件"}
                    selected={target?.path}
                    initiallyOpen
                    onSelect={(file) => selectTarget(["git", area, file].join("/"))}
                    itemTestId={area === "staged" ? "git-staged" : "git-change"}
                  />
                  {target && !narrow ? rowAction(target) : null}
                </>
              ) : (
                <>
                  <ul className="hu-file-path-list version-path-list" aria-label={area === "staged" ? "暂存区文件" : "工作区文件"}>
                    {rows.map(({ file, exiting }) => {
                      const code = area === "staged" || file.index === "?" ? file.index : file.worktree;
                      const title = file.from ? `${file.from} → ${file.path}` : file.path;
                      return (
                        <CollapsibleRow
                          as="li"
                          key={file.path}
                          collapsing={exiting}
                          data-testid={exiting ? undefined : area === "staged" ? "git-staged" : "git-change"}
                          onCollapsed={() => setTransition((current) => current && { ...current, rows: current.rows.filter((row) => row.file.path !== file.path) })}
                        >
                          <ContentButton variant="row" ref={target?.path === file.path ? selectedRow : undefined} aria-pressed={target?.path === file.path} title={title} onClick={() => selectTarget(["git", area, file.path].join("/"))}>
                            <span className={`version-path-content ${controlMotion.highlight}`}>
                              <FileIcon name={file.path} />
                              <span className="hu-file-path-name">{title}</span>
                              <span className="hu-file-path-status" aria-label={fileStatusLabels[code] ?? code}>
                                {code}
                              </span>
                            </span>
                          </ContentButton>
                          {rowAction(file)}
                        </CollapsibleRow>
                      );
                    })}
                  </ul>
                  {rows.length ? null : <p className="muted small">{files.length === 0 ? t.git.clean : "此区域没有匹配的变更"}</p>}
                </>
              )}
              {area === "commits" &&
                (log.isPending ? (
                  <VersioningLoading label="正在读取提交历史" />
                ) : log.isError ? (
                  <div role="alert">
                    <EmptyState
                      icon={GitBranch}
                      title="无法读取提交历史"
                      action={
                        <Button controlSize="compact" onClick={() => void log.refetch()}>
                          重试读取
                        </Button>
                      }
                    />
                  </div>
                ) : commits.length === 0 ? (
                  <EmptyState icon={GitBranch} title={log.data?.length ? "没有匹配的提交" : "尚无提交"} />
                ) : null)}
            </div>
            {area === "staged" ? (
              <div className="hu-version-v9-manual">
                <form
                  className="version-sidebar-actions"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (msg.trim() && staged.length) void act("git.commit", { message: msg.trim() }, { success: "已创建提交", refresh: refreshGit }).then((r) => r !== null && setMsg(""));
                  }}
                >
                  <input aria-label={t.git.message} placeholder={t.git.message} value={msg} onChange={(e) => setMsg(e.target.value)} />
                  <Button type="submit" variant="primary" loading={pending === "git.commit"} disabled={!msg.trim() || staged.length === 0 || pending !== null}>
                    {t.git.commit}
                  </Button>
                </form>
              </div>
            ) : null}
          </aside>
        }
        detail={
          <main className="version-main">
            <div className="version-diff-heading">
              <div data-detail-focus tabIndex={-1}>
                <FileText size={15} aria-hidden />
                <strong>{commit?.subject ?? target?.path ?? "—"}</strong>
              </div>
              {target && fileLayout === "tree" && narrow ? rowAction(target) : null}
            </div>
            <div className="version-diff version-diff-surface">
              {diff.isError ? (
                <div role="alert">
                  <EmptyState icon={GitBranch} title="无法读取 Git 差异" action={<Button onClick={() => void diff.refetch()}>重试读取</Button>} />
                </div>
              ) : diff.data?.diff ? (
                <div className="version-panel-fill">
                  <ReviewPatch patch={diff.data.diff} label={diffLabel} />
                </div>
              ) : diff.isPending && (target || commit) ? (
                <VersioningLoading label="正在读取 Git 差异" />
              ) : (
                <EmptyState icon={GitBranch} title="当前没有可比较的变更" />
              )}
            </div>
          </main>
        }
      />
    </div>
  );
}

const fileStatusLabels: Record<string, string> = { A: "新增", M: "已修改", D: "已删除", R: "已重命名", "?": "未跟踪", "??": "未跟踪", C: "已复制", U: "冲突", T: "类型变更" };
