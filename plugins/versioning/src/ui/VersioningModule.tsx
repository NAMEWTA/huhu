import type { Settings } from "@huhu/contracts";
import { EntryInput } from "@huhu/ui/controls";
import { useWebSelection } from "@huhu/workbench/web-location";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  Badge,
  Button,
  ChoiceSegmented,
  CollapsibleRow,
  Combobox,
  CrossfadeSwitch,
  Dialog,
  EmptyState,
  FileIcon,
  Segmented,
  useCrossfadePaneActive,
  useNarrowNavigation,
  useWorkbenchFeedback,
} from "@huhu/ui";
import { MasterDetailPane } from "@huhu/ui/master-detail";
import { FileTree } from "@huhu/ui/file-tree";
import { ReviewDiff, ReviewPatch } from "@huhu/ui/review";
import { prepareTextReview } from "@huhu/ui/diff-model";
import { type CommitGraphSelection } from "@huhu/ui/git-history";
import { Cloud, FileText, GitBranch, History, Pencil, Plus, RotateCcw, Search } from "lucide-react";
import {
  CapabilityError,
  createPlanIntentId,
  host,
  queryKey,
  requestOpenPath,
  useCapability,
  useEngine,
  useQueryClient,
  type ModuleProps,
} from "@huhu/workbench";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useApprovedGitMutation, type GitReadback } from "./approved-unstage.js";
import { VaultCommitGraph } from "./VaultCommitGraph.js";
import { VersioningLoading } from "./VersioningLoading.js";
import { ConflictView } from "./conflicts/ConflictView.js";
import { t } from "./i18n.js";
import { SyncPage } from "./sync/SyncPage.js";
import type { WorkbenchRepositoryBaseline } from "../shared/workbench-baseline.js";
import { useGitDiscardAction } from "./useGitDiscardAction.js";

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
  workbenchRepository?: WorkbenchRepositoryBaseline | null;
  files: { path: string; index: string; worktree: string; from?: string }[];
}

type Tab = "history" | "git" | "sync" | "conflicts";
const TAB_ICON = { history: History, git: GitBranch, sync: Cloud } as const;
type VersionLocation = {
  tab: Tab;
  history: string | null;
  git: string | null;
  graph?: CommitGraphSelection;
  gitReturn?: string;
};
const lastLocation = new WeakMap<
  ReturnType<typeof useEngine>,
  { generation: number; vault: string; location: VersionLocation }
>();

/** 版本历史（原型 version-v9）：顶部三个功能（文件历史 / Git / 同步）+ 左侧资源栏 + 主区。 */
export function VersioningModule(props: ModuleProps) {
  const engine = useEngine();
  return <VersioningView key={JSON.stringify([engine.vaultId, engine.connectionGeneration])} {...props} />;
}

function versioningSectionTarget(section: string): Partial<VersionLocation> | null {
  const parts = section.split("/");
  if (section === "history") return { tab: "history", history: null };
  if (parts[0] === "history") {
    const revision = parts[1] === "revision";
    if ((!revision && parts[1] !== "file") || (revision && !parts[2]) || !parts.slice(revision ? 3 : 2).join("/"))
      return null;
    return { tab: "history", history: section };
  }
  if (section === "git") return { tab: "git", git: "git/worktree" };
  if (parts[0] === "git" && ["worktree", "staged", "commits"].includes(parts[1] ?? ""))
    return { tab: "git", git: section };
  if (section === "sync" || section === "conflicts") return { tab: section };
  return null;
}

function VersioningView({ onNavigate, section, onSection, active }: ModuleProps) {
  const engine = useEngine();
  const vault = useCapability<{ readOnly: boolean }>("vault.info");
  const [initial] = useState(() => {
    const previous = lastLocation.get(engine);
    const saved =
      previous?.generation === engine.connectionGeneration && previous.vault === engine.vaultId
        ? previous.location
        : null;
    const incoming = active === false ? null : versioningSectionTarget(section);
    const fallback: VersionLocation = { tab: "history", history: null, git: null };
    const location: VersionLocation = { ...(saved ?? fallback), ...incoming };
    return { location, pending: !saved && !incoming };
  });
  const [current, setLocation] = useState(initial.location);
  const [awaitingDefault, setAwaitingDefault] = useState(initial.pending);
  const [defaultFallback, setDefaultFallback] = useState(false);
  const defaultIntent = useRef(initial.pending);
  const defaultGit = useCapability<GitStatus>("git.status", {}, { enabled: awaitingDefault && active !== false });
  const { tab, history: historyTarget, git: gitTarget } = current;
  const select = useCallback(
    (update: Partial<VersionLocation>) => {
      // An explicit user or route choice cancels the default synchronously,
      // even while Git status is in flight.
      defaultIntent.current = false;
      setAwaitingDefault(false);
      const location = { ...current, ...update };
      lastLocation.set(engine, { generation: engine.connectionGeneration, vault: engine.vaultId, location });
      setLocation(location);
    },
    [current, engine],
  );
  const [visited, setVisited] = useState<ReadonlySet<Tab>>(() => new Set(awaitingDefault ? [] : [tab]));
  if (!awaitingDefault && !visited.has(tab)) setVisited(new Set([...visited, tab]));
  const selectTab = (next: Tab) => select({ tab: next });
  const location = tab === "history" ? historyTarget : tab === "git" ? (gitTarget ?? "git") : tab;
  useWebSelection("versioning", location, (id) => {
    // Absence of a locator is not an instruction to discard the saved
    // same-vault position or to beat the initial repository-status decision.
    if (!id) return;
    const page = id.split("/")[0];
    if (page === "git") {
      const commit = id.split("/")[2];
      const graph = current.graph;
      select({
        tab: "git",
        git: id,
        ...(graph && id.startsWith("git/commits")
          ? { graph: { ...graph, commit, expanded: commit ? true : undefined, file: undefined } }
          : {}),
      });
    } else if (page === "sync" || page === "conflicts") select({ tab: page });
    else select({ tab: "history", history: id === "history" ? null : id });
  });
  // Explicit domain navigation is a one-shot UI locator, not a permission.
  // FileHistory retains its existing path and entry checks.
  const consumedSection = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!section) {
      consumedSection.current = null;
      return;
    }
    if (active === false || consumedSection.current === section) return;
    const target = versioningSectionTarget(section);
    if (!target) return;
    consumedSection.current = section;
    select(target);
    onSection("");
  }, [active, onSection, section, select]);
  useLayoutEffect(() => {
    if (
      !defaultIntent.current ||
      active === false ||
      defaultGit.isError ||
      defaultGit.isFetching ||
      !defaultGit.isSuccess ||
      !defaultGit.data
    )
      return;
    // Do not mount any file-history body until the actual fresh-repo default
    // is settled. An initialized project starts at the real Git graph.
    if (defaultGit.data.installed !== false && defaultGit.data.isRepo) {
      select({ tab: "git", git: "git/commits", gitReturn: "git/worktree" });
    } else {
      setDefaultFallback(true);
      select({ tab: "history", history: null });
    }
  }, [active, defaultGit.data, defaultGit.isError, defaultGit.isFetching, defaultGit.isSuccess, select]);
  const syncStatus = useCapability<{ name: string; detail: string }>("sync.status", {});
  const state = syncStatus.data?.name ?? "idle";
  const writable = vault.isSuccess && vault.data?.readOnly === false && !vault.isError && state !== "read-only";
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
              <Button
                key={k}
                variant="ghost"
                controlSize="compact"
                icon={Icon}
                aria-pressed={tab === k || (k === "sync" && tab === "conflicts")}
                data-testid={`versioning-nav-${k}`}
                onClick={() => selectTab(k)}
              >
                {t.nav[k]}
                {k === "sync" && state !== "idle" && state !== "not-configured" ? (
                  <Badge tone={state === "conflict" || state === "auth-failed" ? "danger" : "warning"}>
                    {t.sync.state[state] ?? state}
                  </Badge>
                ) : null}
              </Button>
            );
          })}
        </nav>
      </header>
      {vault.isError ? (
        <p role="alert" className="version-error">
          无法确认资料库写入权限
          <Button onClick={() => void vault.refetch()}>重试读取</Button>
        </p>
      ) : vault.data?.readOnly || state === "read-only" ? (
        <p role="status" className="version-note">
          资料库以只读方式打开，可查看历史和差异，无法保存、恢复或同步。
        </p>
      ) : null}
      {tab === "history" &&
      defaultFallback &&
      defaultGit.isSuccess &&
      !defaultGit.isFetching &&
      !defaultGit.isError &&
      defaultGit.data &&
      !defaultGit.data.isRepo ? (
        <div className="version-note">
          {defaultGit.data.installed === false ? "尚未安装 Git，可查看文件历史。" : "此资料库尚未初始化 Git。"}
          <Button variant="ghost" onClick={() => select({ tab: "git", git: "git/worktree" })}>
            前往 Git
          </Button>
        </div>
      ) : null}
      {awaitingDefault ? (
        defaultGit.isError ? (
          <div role="alert" className="version-error">
            无法读取 Git 状态。
            <Button onClick={() => void defaultGit.refetch()}>重试读取</Button>
            <Button variant="ghost" onClick={() => select({ tab: "history", history: null })}>
              查看文件历史
            </Button>
          </div>
        ) : (
          <VersioningLoading label="正在读取 Git 状态" />
        )
      ) : (
        <CrossfadeSwitch
          className="version-surface"
          activeKey={tab}
          panes={[...visited].map((key) => ({
            key,
            node:
              key === "history" ? (
                <FileHistory
                  writable={writable}
                  pathTarget={historyTarget}
                  onTarget={(history) => select({ history })}
                  onNavigate={onNavigate}
                />
              ) : key === "git" ? (
                <GitPage writable={writable} viewActive={active !== false} location={current} select={select} />
              ) : (
                <div className="version-body">
                  <main className="version-main">
                    <div className="version-sync-main">
                      {key === "sync" ? (
                        <SyncPage
                          writable={writable}
                          onResolve={() => selectTab("conflicts")}
                          onOpenSettings={() => onNavigate?.("settings", "versioning")}
                        />
                      ) : (
                        <ConflictView onBack={() => selectTab("sync")} />
                      )}
                    </div>
                  </main>
                </div>
              ),
          }))}
        />
      )}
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
  const act = async <T,>(
    cap: string,
    input: unknown,
    options?: {
      key?: string;
      success?: string;
      refresh?: () => Promise<unknown>;
    },
  ): Promise<T | null> => {
    if (inFlight.current) return null;
    const key = options?.key ?? cap;
    inFlight.current = key;
    setPending(key);
    setError(null);
    try {
      const r = await engine.call<T>(cap, input, { write: true });
      await (options?.refresh ?? refresh)();
      if (cap === "history.checkpoint" && r === null) setError("未能保存当前版本，请重新读取文件后再试。");
      else if (options?.success) feedback(options.success);
      return r;
    } catch (e) {
      if (e instanceof CapabilityError && e.code === "VERSION_CONFLICT") {
        setError(t.conflict);
        await (options?.refresh ?? refresh)();
      } else setError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      inFlight.current = null;
      setPending(null);
    }
  };
  return { engine, qc, act, pending, error, clearError: () => setError(null) };
}

type VersionSelection = { writable: boolean; pathTarget: string | null; onTarget(path: string): void };

function FileHistory({
  writable,
  onNavigate,
  pathTarget,
  onTarget,
}: VersionSelection & { onNavigate?: ModuleProps["onNavigate"] }) {
  const settings = useCapability<Settings>("settings.get");
  const zone = settings.isError || settings.isFetching ? null : settings.data?.dateTime?.zone;
  const entryName = (entry: Entry) => entry.title || formatVaultInstant(entry.at, zone);
  const { act, error, pending, clearError } = useAct();
  const active = useCrossfadePaneActive();
  const narrow = useNarrowNavigation();
  const [returnedFrom, setReturnedFrom] = useState<string | null>(null);
  const notes = useCapability<NoteRef[]>("notes.list", { filter: "all" });
  const parts = pathTarget?.split("/") ?? [];
  const sel = parts[1] === "revision" ? parts[2] : null;
  const path = parts.slice(sel ? 3 : 2).join("/");
  const [name, setName] = useState("");
  const [ok, setOk] = useState(false);
  const [confirmation, setConfirmation] = useState<{ file: string; entry: Entry; version: string } | null>(null);
  const keepVersion = useRef<HTMLButtonElement>(null);
  const restoreTrigger = useRef<HTMLButtonElement>(null);
  const diffHeading = useRef<HTMLDivElement>(null);
  const chosenRow = useRef<HTMLButtonElement>(null);
  const file = path ? (notes.data?.find((note) => note.path === path)?.path ?? null) : (notes.data?.[0]?.path ?? null);
  const timeline = useCapability<Entry[]>("history.timeline", { path: file ?? "" }, { enabled: file !== null });
  const entries = file ? (timeline.data ?? []) : [];
  const chosen = (sel ? entries.find((e) => e.id === sel) : entries[0]) ?? null;
  const content = useCapability<{ text: string }>(
    "history.read",
    { path: chosen?.path, entryId: chosen?.id },
    { enabled: chosen !== null },
  );
  const current = useCapability<{ text: string; version: string }>(
    "notes.read",
    { path: file },
    { enabled: file !== null },
  );
  const [comparePrevious, setComparePrevious] = useState(false);
  const chosenIndex = chosen ? entries.findIndex((e) => e.id === chosen.id) : -1;
  const previous = chosenIndex >= 0 ? (entries[chosenIndex + 1] ?? null) : null;
  const base = comparePrevious && previous ? "previous" : "current";
  const previousContent = useCapability<{ text: string }>(
    "history.read",
    { path: previous?.path, entryId: previous?.id },
    { enabled: !!previous && active },
  );
  const comparison = base === "current" ? current : previousContent;
  const failedRead = notes.isError
    ? notes
    : timeline.isError
      ? timeline
      : content.isError
        ? content
        : comparison.isError
          ? comparison
          : null;
  const baseText = comparison.data?.text ?? null;
  // 与当前比：历史版本 → 当前内容；与前一版比：前一版 → 所选版本（这一版改了什么）。头部的 +n −m 与下面的差异视图同一份数据
  const diffBefore = base === "current" ? (content.data?.text ?? null) : baseText;
  const diffAfter = base === "current" ? baseText : (content.data?.text ?? null);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const readyForReview =
    !!chosen && notes.isSuccess && timeline.isSuccess && content.isSuccess && comparison.isSuccess && !failedRead;
  const exactReview = useMemo(
    () =>
      readyForReview && diffBefore !== null && diffAfter !== null ? prepareTextReview(diffBefore, diffAfter) : null,
    [readyForReview, diffBefore, diffAfter],
  );
  const prepared = useMemo(
    () =>
      exactReview && ignoreWhitespace ? prepareTextReview(exactReview.before, exactReview.after, true) : exactReview,
    [exactReview, ignoreWhitespace],
  );
  const stats = prepared && !("error" in prepared.result) ? prepared.result : null;
  // A whitespace view is presentation only. It cannot make a real comparison
  // that failed the exact review budget eligible for a restoration.
  const exactStats = exactReview && !("error" in exactReview.result) ? exactReview.result : null;
  const diffPanel = useRef<HTMLDivElement>(null);
  const scroll = useRef<{ top: number; left: number; entry: string } | null>(null);
  function changeBase(id: string) {
    if (base === id) return;
    const body = diffPanel.current?.querySelector<HTMLElement>(".hu-review-body");
    if (body && chosen) scroll.current = { top: body.scrollTop, left: body.scrollLeft, entry: chosen.id };
    setComparePrevious(id === "previous");
  }
  useLayoutEffect(() => {
    const saved = scroll.current;
    if (!saved || !stats) return;
    const body = diffPanel.current?.querySelector<HTMLElement>(".hu-review-body");
    if (body && saved.entry === chosen?.id) {
      body.scrollTop = saved.top;
      body.scrollLeft = saved.left;
    }
    scroll.current = null;
  }, [chosen?.id, stats, base]);

  const selection = useRef({ file, pathTarget, name, active });
  useLayoutEffect(() => {
    selection.current = { file, pathTarget, name, active };
    return () => {
      selection.current.active = false;
    };
  });
  const canSave =
    writable && !!file && !!name.trim() && current.isSuccess && !!current.data.version && !pending && !notes.isError;
  async function save() {
    if (!canSave || !file || !current.data) return;
    const before = selection.current;
    const entry = await act<Entry | null>(
      "history.checkpoint",
      { path: file, title: name.trim(), expectedVersion: current.data.version },
      { success: "版本已保存" },
    );
    const now = selection.current;
    if (!entry || !entry.id || before.file !== now.file || before.pathTarget !== now.pathTarget) return;
    if (before.name === now.name) setName("");
    if (!now.active) return;
    setOk(false);
    setComparePrevious(false);
    setReturnedFrom(null);
    onTarget(["history", "revision", entry.id, file].join("/"));
  }

  const restoring = pending === "history.restore";
  const canRestore =
    writable &&
    !!chosen &&
    !notes.isError &&
    !timeline.isError &&
    !!exactStats &&
    current.isSuccess &&
    !current.isError &&
    !!current.data.version &&
    content.data?.text !== current.data.text;
  const changed =
    confirmation &&
    (confirmation.file !== file ||
      confirmation.entry.id !== chosen?.id ||
      confirmation.version !== current.data?.version);
  async function restore() {
    if (!confirmation || changed || !canRestore || pending) return;
    const result = await act<{ restored: boolean }>("history.restore", {
      path: confirmation.file,
      entryId: confirmation.entry.id,
      expectedCurrentVersion: confirmation.version,
    });
    if (result) {
      setOk(result.restored);
      setConfirmation(null);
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
                  clearError();
                  setComparePrevious(false);
                  setName("");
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
                void save();
              }}
            >
              <EntryInput
                maxLength={80}
                disabled={!writable}
                aria-label={t.checkpointName}
                placeholder={t.checkpointName}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Button
                type="submit"
                icon={Plus}
                controlSize="compact"
                loading={pending === "history.checkpoint"}
                disabled={!canSave}
              >
                {t.checkpoint}
              </Button>
            </form>
            {error && !confirmation && narrow ? (
              <p role="alert" className="version-error">
                {error}
              </p>
            ) : null}
            <div className="version-entry-list">
              {entries.map((e) => (
                <Button
                  key={e.id}
                  variant="ghost"
                  layout="history"
                  icon={History}
                  ref={chosen?.id === e.id ? chosenRow : undefined}
                  aria-current={chosen?.id === e.id}
                  data-testid="history-entry"
                  onClick={() => {
                    clearError();
                    if (file) onTarget(["history", "revision", e.id, file].join("/"));
                    setReturnedFrom(null);
                    setOk(false);
                  }}
                >
                  <strong title={entryName(e)}>{entryName(e)}</strong>
                  <small>
                    {e.title && `${formatVaultInstant(e.at, zone)} · `}
                    {(t.source as Record<string, string>)[e.source] ?? e.source}
                  </small>
                </Button>
              ))}
              {notes.isError || (file && timeline.isError) ? (
                <div role="alert">
                  <EmptyState
                    icon={History}
                    title="无法读取版本历史"
                    action={
                      <Button
                        controlSize="compact"
                        onClick={() => void (notes.isError ? notes.refetch() : timeline.refetch())}
                      >
                        重试读取
                      </Button>
                    }
                  />
                </div>
              ) : notes.isPending || (file && timeline.isPending) ? (
                <VersioningLoading label="正在读取版本历史" />
              ) : null}
              {file && timeline.isSuccess && entries.length === 0 ? (
                <EmptyState icon={History} title={t.noHistory} hint="输入名称后保存，之后可以比较和恢复正文。" />
              ) : null}
              {file && current.isError && !chosen ? (
                <p role="alert">
                  无法读取当前正文 <Button onClick={() => void current.refetch()}>重试读取</Button>
                </p>
              ) : null}
              {notes.isSuccess && !file ? (
                <EmptyState icon={History} title={path ? "当前文件已不可用" : "请先创建笔记"} />
              ) : null}
            </div>
            <p className="version-note">每条历史属于一个文件。恢复前保留当前有效正文；查看差异不会改写内容。</p>
          </aside>
        }
        detail={
          <main className="version-main">
            {error && !confirmation && !narrow ? (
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
                <ChoiceSegmented
                  label="对比基准"
                  value={base}
                  onChange={changeBase}
                  items={[
                    { id: "current", label: "与当前内容", disabled: !chosen },
                    { id: "previous", label: "与前一版", disabled: !previous },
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
                  disabled={!canRestore || pending !== null}
                  onClick={() => {
                    clearError();
                    if (file && chosen && current.data)
                      setConfirmation({ file, entry: chosen, version: current.data.version });
                  }}
                >
                  {t.restore}
                </Button>
              </div>
            </div>
            {chosen ? (
              <div ref={diffPanel} className="version-diff version-diff-surface" data-testid="history-content">
                <div className="version-diff-labels" data-testid="version-diff-labels">
                  {base === "previous" && previous ? (
                    <>
                      <span>前一版本 · {entryName(previous)}</span>
                      <span>所选历史版本 · {entryName(chosen)}</span>
                    </>
                  ) : (
                    <>
                      <span>
                        所选历史版本 · {entryName(chosen)}
                        {!previous && "（没有更早的版本）"}
                      </span>
                      <span>当前有效内容</span>
                    </>
                  )}
                </div>
                {stats && diffBefore === diffAfter ? (
                  <p role="status" className="version-note">
                    正文相同，没有内容差异。
                  </p>
                ) : null}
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
                ) : prepared ? (
                  <div className="version-panel-fill">
                    <ReviewDiff
                      prepared={prepared}
                      onIgnoreWhitespaceChange={setIgnoreWhitespace}
                      path={file ?? "document.md"}
                      writeClipboard={host()?.copyText}
                    />
                  </div>
                ) : (
                  <VersioningLoading label="正在读取版本差异" />
                )}
              </div>
            ) : notes.isPending ? (
              <VersioningLoading label="正在读取笔记" />
            ) : file ? (
              sel && timeline.isSuccess ? (
                <EmptyState icon={History} title="所选历史版本已不可用" hint="请在文件历史中重新选择版本。" />
              ) : null
            ) : (
              <div className="version-panel-fill">
                <EmptyState icon={History} variant="page" title="暂无可查看历史的笔记" />
              </div>
            )}
          </main>
        }
      />
      <Dialog
        open={confirmation !== null}
        title={t.restore}
        description="恢复前会保留当前有效正文。"
        initialFocusRef={keepVersion}
        returnFocusRef={narrow ? restoreTrigger : chosenRow}
        resolveReturnFocus={() => diffHeading.current}
        onClose={() => setConfirmation(null)}
        busy={restoring}
        error={confirmation ? (changed && !restoring ? t.conflict : error) : null}
        actions={
          <>
            <Button ref={keepVersion} disabled={restoring} onClick={() => setConfirmation(null)}>
              取消
            </Button>
            <Button
              variant="primary"
              disabled={!canRestore || !!changed}
              loading={restoring}
              onClick={() => void restore()}
            >
              确认恢复
            </Button>
          </>
        }
      >
        <p className="version-confirm-target">
          {confirmation?.file} · {confirmation && entryName(confirmation.entry)}
        </p>
      </Dialog>
    </div>
  );
}

type GitArea = "worktree" | "staged";
type GitFile = GitStatus["files"][number];
type IndexTransition = {
  area: "staged" | "worktree";
  confirmed: boolean;
  rows: { file: GitFile; index: number }[];
  intentKey?: string;
  listFilter?: string;
};
const isStaged = (file: GitFile) => file.index !== " " && file.index !== "?";
const hasChanges = (file: GitFile) => file.worktree !== " " || file.index === "?";
const unmergedStatuses = new Set(["DD", "AU", "UD", "UA", "DU", "AA", "UU"]);
const isUnmerged = (file: GitFile) => unmergedStatuses.has(file.index + file.worktree);

function stagedIdentity(status: GitStatus) {
  return JSON.stringify([
    status.branch,
    status.workbenchRepository,
    status.files.filter(isStaged).map(({ path, from, index }) => [path, from, index]),
  ]);
}

type CommitApproval = { expected: WorkbenchRepositoryBaseline; paths: string[]; pin: string };
type CommitReview = CommitApproval & { message: string; intentKey: string };
const commitDrafts = new WeakMap<ReturnType<typeof useEngine>, { message: string; intentKey?: string }>();
function approvedCommitStatus(status: GitStatus | undefined): CommitApproval | null {
  const expected = status?.workbenchRepository;
  if (
    !status?.isRepo ||
    !expected?.index ||
    !expected.head ||
    !status.branch ||
    expected.symbolicRef !== "refs/heads/" + status.branch ||
    !/^[0-9a-f]{64}$/u.test(expected.id) ||
    !/^[0-9a-f]{64}$/u.test(expected.index) ||
    !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u.test(expected.head) ||
    status.files.some(isUnmerged)
  )
    return null;
  const files = status.files.filter(isStaged).map((file) => ({ ...file }));
  if (files.some((file) => file.index === "R" && !file.from)) return null;
  // Native --no-renames staged names include both sides of a rename.
  // Search/layout never changes this complete approved collection.
  const paths = [
    ...new Set(files.flatMap((file) => (file.index === "R" && file.from ? [file.from, file.path] : [file.path]))),
  ].sort();
  if (!paths.length || paths.length > 10000) return null;
  return { expected: { ...expected }, paths, pin: stagedIdentity(status) };
}

function GitPage({
  writable,
  viewActive,
  location,
  select,
}: {
  writable: boolean;
  viewActive: boolean;
  location: VersionLocation;
  select(update: Partial<VersionLocation>): void;
}) {
  const { engine, qc, act, error, pending, clearError } = useAct();
  const graphOpen = location.git?.split("/")[1] === "commits";
  const pathTarget = graphOpen ? (location.gitReturn ?? "git/worktree") : location.git;
  const graphTrigger = useRef<HTMLButtonElement>(null);
  const returnArea = useRef<GitArea | null>(null);
  const areaTabs = useRef<Record<GitArea, HTMLButtonElement | null>>({ worktree: null, staged: null });
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    if (wasOpen.current && !graphOpen) {
      const area = returnArea.current;
      (area ? areaTabs.current[area] : graphTrigger.current)?.focus({ preventScroll: true });
      returnArea.current = null;
    }
    wasOpen.current = graphOpen;
  }, [graphOpen]);
  const narrow = useNarrowNavigation();
  const status = useCapability<GitStatus>("git.status", {});
  // External Git clients and ordinary filesystem writes need not pass through
  // our mutation hooks. Reconcile the exact read on each real presentation of
  // the changes surface; the graph, hidden tabs and repeated renders do not poll.
  const displayedStatus = useRef<
    { engine: typeof engine; vault: string; generation: typeof engine.connectionGeneration } | undefined
  >(undefined);
  useEffect(() => {
    if (!viewActive || location.tab !== "git" || graphOpen) {
      displayedStatus.current = undefined;
      return;
    }
    const last = displayedStatus.current;
    if (last?.engine === engine && last.vault === engine.vaultId && last.generation === engine.connectionGeneration)
      return;
    displayedStatus.current = { engine, vault: engine.vaultId, generation: engine.connectionGeneration };
    void qc.invalidateQueries({ queryKey: queryKey(engine.vaultId, "git.status"), exact: true, refetchType: "active" });
  }, [engine, engine.vaultId, engine.connectionGeneration, graphOpen, location.tab, qc, viewActive]);

  const vault = useCapability<{ root: string }>("vault.location", {});
  const [confirmation, setConfirmation] = useState<CommitReview | null>(null);
  const commitTrigger = useRef<HTMLButtonElement>(null);
  const cancelCommit = useRef<HTMLButtonElement>(null);
  const [msg, setMsg] = useState(() => commitDrafts.get(engine)?.message ?? "");
  const updateMessage = (message: string) => {
    commitDrafts.set(engine, { message });
    setMsg(message);
  };
  const [returnedFrom, setReturnedFrom] = useState<string | null>(null);
  const [, group, ...identity] = pathTarget?.split("/") ?? [];
  const area: GitArea = group === "staged" ? group : "worktree";
  const [fileQuery, setFileQuery] = useState("");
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
  const matchesFile = (file: GitFile) =>
    file.path.toLowerCase().includes(fileTerm) || !!file.from?.toLowerCase().includes(fileTerm);
  const shown = areaFiles.filter(matchesFile);
  const target = shown.find((f) => f.path === selected) ?? shown[0] ?? null;
  const diffLabel = target ? `文件差异 ${target.path}` : "Git 差异";
  const verifiedStaged = area === "staged" ? status.data?.workbenchRepository : null;
  const diff = useCapability<{ diff: string; workbenchRepository?: WorkbenchRepositoryBaseline }>(
    verifiedStaged ? "git.staged.preview" : "git.diff",
    target
      ? verifiedStaged
        ? { path: target.path, expected: verifiedStaged }
        : { path: target.path, staged: area === "staged" }
      : {},
    { enabled: !!target && !graphOpen },
  );
  const stagedPreviewMatches =
    !verifiedStaged || JSON.stringify(diff.data?.workbenchRepository) === JSON.stringify(verifiedStaged);
  const active = useCrossfadePaneActive() && viewActive;
  const mutation = useApprovedGitMutation(engine, active, refreshGit);
  const receipt = mutation.value;
  const checking = receipt.phase === "sending" && receipt.target.kind === "commit";
  const currentApproval =
    status.isSuccess && !status.isError && !status.isFetching ? approvedCommitStatus(status.data) : null;
  useLayoutEffect(() => {
    if (!active || receipt.phase === "idle" || receipt.target.kind !== "commit") return;
    const draft = commitDrafts.get(engine);
    if (
      receipt.phase === "completed" &&
      !receipt.needsRefresh &&
      receipt.postMatched &&
      draft?.intentKey === receipt.target.intentKey
    ) {
      commitDrafts.set(engine, { message: "" });
      setMsg("");
    }
  }, [active, engine, receipt]);
  const stagedListActive =
    active &&
    !graphOpen &&
    area === "staged" &&
    fileLayout === "list" &&
    !status.isError &&
    status.data?.isRepo === true;

  // Animation belongs to this visible list and original intent only. A
  // recovered receipt is equivalent to a direct one; neither alone proves
  // that the chosen rows disappeared from the refreshed staging area.
  useLayoutEffect(() => {
    setTransition((current) => {
      if (!current || current.area !== "staged") return current;
      if (
        !stagedListActive ||
        current.listFilter !== fileTerm ||
        receipt.phase === "idle" ||
        receipt.target.kind !== "unstage" ||
        current.intentKey !== receipt.target.intentKey ||
        receipt.phase === "failed" ||
        receipt.phase === "not-accepted"
      )
        return null;
      if (receipt.phase !== "completed" || receipt.needsRefresh) return current;
      const latest = qc.getQueryData<GitStatus>(queryKey(engine.vaultId, "git.status"));
      if (!latest?.isRepo) return null;
      const remaining = new Set(latest.files.filter(isStaged).map((file) => file.path));
      const gone = current.rows.filter(({ file }) => !remaining.has(file.path));
      if (!gone.length) return null;
      if (current.confirmed && gone.length === current.rows.length) return current;
      return { ...current, confirmed: true, rows: gone };
    });
  }, [stagedListActive, fileTerm, receipt, qc, engine, status.data]);
  const unmerged = files.some(isUnmerged);
  const blocked = !active || !writable || unmerged || pending !== null || mutation.blocked;
  const stale =
    confirmation &&
    (!currentApproval || currentApproval.pin !== confirmation.pin || !writable || msg !== confirmation.message);

  const discard = useGitDiscardAction({
    engine,
    target: area === "worktree" ? target : null,
    discardBaseline: status.data?.workbenchRepository,
    active: active && !graphOpen && area === "worktree",
    writable,
    statusReady: status.isSuccess && !status.isError && !status.isFetching,
    blocked: blocked || !!confirmation || graphOpen,
    isBlocked: mutation.isBlocked,
    submit: (approval, intentKey) => mutation.submit(approval, 1, "discard:" + approval.path, intentKey),
    resolveReturnFocus: () => selectedRow.current ?? listSearch.current ?? areaTabs.current.worktree,
  });

  function commit() {
    if (blocked || mutation.isBlocked() || !confirmation || stale) return;
    const { message, paths, expected, intentKey } = confirmation;
    // No optimistic write or second status refresh: native admission compares
    // the exact PIN and full path collection while holding its real locks.
    const submitted = mutation.submit({ message, paths, expected }, paths.length, "commit", intentKey);
    if (submitted) {
      commitDrafts.set(engine, { message, intentKey: submitted });
      setConfirmation(null);
    }
  }

  function selectTarget(git: string) {
    setReturnedFrom(null);
    select({ git });
  }

  const unstageAvailable = area !== "staged" || !!verifiedStaged?.index;
  const indexLabel = area === "staged" ? t.git.unstage : t.git.stage;
  const countId = useId();
  async function refreshPreview() {
    const latest = await status.refetch();
    if (!target || latest.isError || !latest.data) return;
    // A changed baseline changes the query key; only retry the same query when it still matches.
    if (!verifiedStaged || JSON.stringify(latest.data.workbenchRepository) === JSON.stringify(verifiedStaged))
      await diff.refetch();
  }
  async function refreshGit(): Promise<GitReadback | null> {
    const result = await status.refetch({ cancelRefetch: true, throwOnError: true });
    if (result?.isError) throw new Error("Git 状态未核验");
    void qc.invalidateQueries({
      predicate: ({ queryKey: [vaultId, capability] }) => vaultId === engine.vaultId && capability === "git.diff",
    });
    const latest = qc.getQueryData<GitStatus>(queryKey(engine.vaultId, "git.status"));
    return latest?.isRepo && latest.workbenchRepository
      ? {
          baseline: latest.workbenchRepository,
          staged: latest.files.filter(isStaged).length,
          unstaged: latest.files.filter(hasChanges).map((file) => file.path),
        }
      : null;
  }

  async function moveIndex(chosen: GitFile[], key: string) {
    if (blocked || mutation.isBlocked() || !chosen.length || !unstageAvailable) return;
    const affected = new Set(chosen.map((file) => file.path));
    const paths = [
      ...new Set(
        chosen.flatMap((file) =>
          area === "staged" && file.index === "R" && file.from ? [file.path, file.from] : [file.path],
        ),
      ),
    ];
    if (area === "staged") {
      if (!verifiedStaged) return;
      clearError();
      const intentKey = mutation.submit({ paths: [...paths].sort(), expected: verifiedStaged }, chosen.length, key);
      if (intentKey && stagedListActive) {
        setTransition({
          area,
          confirmed: false,
          intentKey,
          listFilter: fileTerm,
          rows: shown.flatMap((file, index) => (affected.has(file.path) ? [{ file, index }] : [])),
        });
      } else if (intentKey) setTransition(null);
      return;
    }
    setTransition({
      area,
      confirmed: false,
      rows: shown.flatMap((file, index) => (affected.has(file.path) ? [{ file, index }] : [])),
    });
    const receipt = await act(
      "git.stage",
      { paths },
      {
        key,
        success: `已${indexLabel} ${chosen.length} 个文件`,
        refresh: refreshGit,
      },
    );
    const currentFiles = qc.getQueryData<GitStatus>(queryKey(engine.vaultId, "git.status"))?.files;
    const remaining = new Set(currentFiles?.filter(hasChanges).map((file) => file.path));
    setTransition((current) =>
      receipt && current && currentFiles
        ? { ...current, confirmed: true, rows: current.rows.filter(({ file }) => !remaining.has(file.path)) }
        : null,
    );
  }

  function rowAction(file: GitFile) {
    const key = `file:${file.path}`;
    return (
      <Button
        controlSize="compact"
        disabled={blocked || !unstageAvailable}
        loading={pending === key || (mutation.value.phase === "sending" && mutation.value.key === key)}
        onClick={() => void moveIndex([file], key)}
      >
        {indexLabel}
      </Button>
    );
  }

  const rows = shown.map((file) => ({ file, exiting: false }));
  const currentStagedTransition =
    stagedListActive &&
    !!transition &&
    transition.listFilter === fileTerm &&
    receipt.phase !== "idle" &&
    receipt.target.kind === "unstage" &&
    transition.intentKey === receipt.target.intentKey &&
    receipt.phase !== "failed" &&
    receipt.phase !== "not-accepted";
  if (transition?.area === area && (area === "worktree" || currentStagedTransition)) {
    const remaining = new Set(areaFiles.map((f) => f.path));
    for (const { file, index } of transition.rows) {
      if (!remaining.has(file.path) && matchesFile(file))
        rows.splice(index, 0, { file, exiting: transition.confirmed });
    }
  }

  const value = mutation.value;
  const committing = value.phase !== "idle" && value.target.kind === "commit";
  const discarding = value.phase !== "idle" && value.target.kind === "discard";
  const operationLabel = committing ? "提交" : discarding ? "放弃未暂存更改" : "取消暂存";
  const testPrefix = committing ? "git-commit" : discarding ? "git-discard" : "git-unstage";
  const receiptNotice =
    active && value.phase !== "idle" ? (
      <section role="status" className="version-note version-unstage-receipt" data-testid={testPrefix + "-receipt"}>
        {value.phase === "sending" ? (
          "正在" + operationLabel + "…"
        ) : value.phase === "review" || value.phase === "checking" ? (
          value.reason === "accepted" ? (
            "原" + operationLabel + "已受理，回执未完成；请回查原操作。"
          ) : value.reason === "unavailable" ? (
            "暂时无法读取原" + operationLabel + "回执，不能确定是否执行；请回查原操作。"
          ) : (
            operationLabel + "回执尚未核验，请回查原操作。"
          )
        ) : value.phase === "completed" ? (
          committing ? (
            <>
              <span>已创建提交</span>
              <code>{value.target.commitId}</code>
              {!value.needsRefresh && value.postMatched === false
                ? "当前 Git 状态已变化，原提交说明仍保留，请重新核对。"
                : null}
            </>
          ) : discarding ? (
            <>
              <span>已放弃未暂存更改</span>
              <span>{value.target.discardPath}</span>
              {!value.needsRefresh && value.postMatched === false
                ? "当前工作文件或 Git 状态已变化，请重新核对。"
                : null}
            </>
          ) : (
            "已取消暂存 " + value.target.count + " 个文件"
          )
        ) : value.phase === "not-accepted" ? (
          "原" + operationLabel + "未受理，刷新状态后可重新确认。"
        ) : committing && value.target.failureCode === "INVALID_INPUT" ? (
          "当前仓库未通过原生提交条件（如签名、钩子或特殊 Git 配置）；未创建提交，说明保留。"
        ) : committing && value.target.failureCode === "VERSION_CONFLICT" ? (
          "分支、HEAD 或暂存内容已变化，原提交未创建；说明保留，请重新核对。"
        ) : discarding && value.target.failureCode === "VERSION_CONFLICT" ? (
          "工作文件或暂存基线已变化，原确认未执行；请重新核对。"
        ) : (
          "原" + operationLabel + "已失败，刷新状态后请重新确认。"
        )}
        {value.phase === "review" || value.phase === "checking" ? (
          <Button
            controlSize="compact"
            disabled={value.phase === "checking"}
            loading={value.phase === "checking"}
            data-testid={testPrefix + "-recheck"}
            onClick={() => void mutation.check()}
          >
            {"回查原" + operationLabel}
          </Button>
        ) : "needsRefresh" in value && value.needsRefresh ? (
          <>
            {value.refreshFailed ? "；刷新状态失败，请重新读取。" : "；正在刷新 Git 状态。"}
            <Button
              controlSize="compact"
              disabled={value.refreshing}
              loading={value.refreshing}
              data-testid={testPrefix + "-refresh"}
              onClick={() => void mutation.refresh()}
            >
              重新读取状态
            </Button>
          </>
        ) : null}
      </section>
    ) : null;

  if (status.isError)
    return (
      <div className="version-body version-git-body">
        {receiptNotice}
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
      </div>
    );
  if (!status.data || (graphOpen && vault.isPending))
    return (
      <div className="version-body version-git-body">
        {receiptNotice}
        <VersioningLoading label="正在读取 Git 状态" />
      </div>
    );
  if (status.data.installed === false) {
    return (
      <div className="version-body version-git-body" data-testid="git-missing">
        {receiptNotice}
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
      <div className="version-body version-git-body" data-testid="git-not-repo">
        {receiptNotice}
        <main className="version-main">
          <EmptyState
            icon={GitBranch}
            title={t.git.notRepo}
            hint={t.git.initNote}
            action={
              <Button
                variant="primary"
                disabled={blocked}
                loading={pending === "git.init"}
                onClick={() => {
                  if (!mutation.isBlocked())
                    void act("git.init", {}, { success: "已初始化 Git 仓库", refresh: refreshGit });
                }}
              >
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
      {receiptNotice}
      {graphOpen ? (
        <VaultCommitGraph
          root={vault.data?.root ?? "当前资料库"}
          source="资料库 Git"
          returnLabel="返回 Git 变更"
          worktree={{
            unstaged: status.isSuccess && !status.isFetching ? changes.length : null,
            staged: status.isSuccess && !status.isFetching ? staged.length : null,
            onOpen: () => {
              const nextArea =
                status.isSuccess && !status.isFetching && !changes.length && staged.length ? "staged" : "worktree";
              returnArea.current = nextArea;
              select({ git: "git/" + nextArea, gitReturn: "git/" + nextArea });
            },
          }}
          selection={location.graph}
          linkedCommit={location.git?.split("/")[2]}
          onSelectionChange={(graph) =>
            select({ graph, git: graph.commit ? "git/commits/" + graph.commit : "git/commits" })
          }
          onClose={() => select({ git: pathTarget })}
        />
      ) : null}
      <div className="version-git-changes" hidden={graphOpen}>
        {unmerged ? (
          <p role="status" className="version-note">
            暂存区存在未解决的 Git 冲突；仍可浏览变更，请先完成冲突解决再暂存或提交。
          </p>
        ) : null}
        {error && !confirmation ? (
          <p role="alert" className="version-error">
            {error}
          </p>
        ) : null}
        <MasterDetailPane
          breakpoint={narrow ? 820 : 600}
          masterWidth="250px"
          open={Boolean(selected && pathTarget !== returnedFrom && target)}
          onBack={() => setReturnedFrom(pathTarget)}
          backLabel="变更列表"
          resolveReturnFocus={(trigger) => selectedRow.current ?? trigger ?? listSearch.current}
          master={
            <aside className="version-sidebar">
              <div className="version-sidebar-title">
                <GitBranch size={14} aria-hidden />
                <span>{status.data.branch ?? "分离 HEAD"}</span>
                <Button
                  variant="ghost"
                  controlSize="compact"
                  disabled={pending !== null || mutation.blocked}
                  loading={status.isFetching}
                  onClick={() => void refreshPreview()}
                >
                  刷新变更
                </Button>
              </div>
              <div className="version-git-filters">
                {(
                  [
                    ["worktree", "工作区"],
                    ["staged", "暂存区"],
                  ] as const
                ).map(([k, label]) => (
                  <Button
                    key={k}
                    ref={(element) => {
                      areaTabs.current[k] = element;
                    }}
                    variant="ghost"
                    controlSize="compact"
                    aria-label={label}
                    aria-describedby={`${countId}-${k}`}
                    aria-pressed={area === k}
                    onClick={() => selectTarget("git/" + k)}
                  >
                    {label}
                    <span id={`${countId}-${k}`} className="version-tab-count">
                      {k === "worktree" ? changes.length : staged.length}
                    </span>
                  </Button>
                ))}
                <Button
                  ref={graphTrigger}
                  disabled={vault.isPending}
                  variant="ghost"
                  controlSize="compact"
                  onClick={() =>
                    select({
                      gitReturn: pathTarget ?? "git/worktree",
                      git: location.graph?.commit ? "git/commits/" + location.graph.commit : "git/commits",
                    })
                  }
                >
                  {t.git.log}
                </Button>
              </div>
              <div className="version-search">
                <Search size={13} aria-hidden />
                <EntryInput
                  ref={listSearch}
                  type="search"
                  aria-label="搜索变更文件"
                  placeholder="搜索文件…"
                  value={fileQuery}
                  onChange={(e) => setFileQuery(e.target.value)}
                />
              </div>
              <div className="version-index-actions">
                <Button
                  controlSize="compact"
                  disabled={areaFiles.length === 0 || blocked || !unstageAvailable}
                  loading={
                    pending === "all-index" ||
                    (mutation.value.phase === "sending" && mutation.value.key === "all-index")
                  }
                  onClick={() => void moveIndex(areaFiles, "all-index")}
                >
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
              <div className="version-entry-list">
                {fileLayout === "tree" && shown.length ? (
                  <>
                    <FileTree
                      key={area}
                      entries={shown.map((file) => {
                        const code = area === "staged" || file.index === "?" ? file.index : file.worktree;
                        return {
                          path: file.path,
                          kind: "file",
                          title: file.from ? `${file.from} → ${file.path}` : file.path,
                          detail: code,
                          description: fileStatusLabels[code] ?? code,
                        };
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
                    <ul
                      className="hu-file-path-list version-path-list"
                      aria-label={area === "staged" ? "暂存区文件" : "工作区文件"}
                    >
                      {rows.map(({ file, exiting }) => {
                        const code = area === "staged" || file.index === "?" ? file.index : file.worktree;
                        const title = file.from ? `${file.from} → ${file.path}` : file.path;
                        return (
                          <CollapsibleRow
                            as="li"
                            key={file.path}
                            collapsing={exiting}
                            data-testid={exiting ? undefined : area === "staged" ? "git-staged" : "git-change"}
                            onCollapsed={() =>
                              setTransition(
                                (current) =>
                                  current && {
                                    ...current,
                                    rows: current.rows.filter((row) => row.file.path !== file.path),
                                  },
                              )
                            }
                          >
                            <Button
                              variant="ghost"
                              layout="item"
                              controlSize="compact"
                              ref={target?.path === file.path ? selectedRow : undefined}
                              aria-pressed={target?.path === file.path}
                              title={title}
                              onClick={() => selectTarget(["git", area, file.path].join("/"))}
                            >
                              <FileIcon name={file.path} />
                              <span className="hu-file-path-name">{title}</span>
                              <span className="hu-file-path-status" aria-label={fileStatusLabels[code] ?? code}>
                                {code}
                              </span>
                            </Button>
                            {rowAction(file)}
                          </CollapsibleRow>
                        );
                      })}
                    </ul>
                    {rows.length ? null : (
                      <p className="muted small">{files.length === 0 ? t.git.clean : "此区域没有匹配的变更"}</p>
                    )}
                  </>
                )}
              </div>
              {area === "staged" ? (
                <div className="hu-version-v9-manual">
                  {!status.data.workbenchRepository ? (
                    <p role="status" className="muted small">
                      暂存基线尚未核验，仍可浏览文件；请刷新后再核对提交。
                    </p>
                  ) : null}
                  <form
                    className="version-sidebar-actions"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!blocked && !mutation.isBlocked() && msg.trim() && currentApproval) {
                        clearError();
                        setConfirmation({ ...currentApproval, message: msg, intentKey: createPlanIntentId() });
                      }
                    }}
                  >
                    <textarea
                      className="hu-input"
                      rows={3}
                      maxLength={1_000_000}
                      disabled={!writable || mutation.blocked}
                      aria-label={t.git.message}
                      placeholder={t.git.message}
                      value={msg}
                      onChange={(e) => updateMessage(e.target.value)}
                    />
                    <Button
                      ref={commitTrigger}
                      type="submit"
                      variant="primary"
                      disabled={!msg.trim() || blocked || !currentApproval}
                    >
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
                  <strong title={target?.path}>{target?.path ?? "—"}</strong>
                </div>
                {target && fileLayout === "tree" && narrow ? rowAction(target) : null}
                {discard.trigger}
              </div>
              {discard.notice}
              <div className="version-diff version-diff-surface">
                {area === "staged" && !verifiedStaged ? (
                  <p role="status" className="muted small">
                    此差异尚未绑定可核验的暂存基线；请刷新后核对。
                  </p>
                ) : null}
                {diff.isError ? (
                  <div role="alert">
                    <EmptyState
                      icon={GitBranch}
                      title="无法读取 Git 差异"
                      action={<Button onClick={() => void refreshPreview()}>重试读取</Button>}
                    />
                  </div>
                ) : diff.data && !stagedPreviewMatches ? (
                  <EmptyState
                    icon={GitBranch}
                    title="暂存基线已变化"
                    action={<Button onClick={() => void refreshPreview()}>刷新差异</Button>}
                  />
                ) : diff.data?.diff ? (
                  <div className="version-panel-fill">
                    <ReviewPatch patch={diff.data.diff} label={diffLabel} />
                  </div>
                ) : diff.isPending && target ? (
                  <VersioningLoading label="正在读取 Git 差异" />
                ) : (
                  <EmptyState icon={GitBranch} title="当前没有可比较的变更" />
                )}
              </div>
            </main>
          }
        />
      </div>
      {discard.dialog}
      <Dialog
        open={confirmation !== null}
        title="确认提交"
        description="将提交暂存区中的全部文件，包括搜索结果以外的文件。"
        initialFocusRef={cancelCommit}
        returnFocusRef={commitTrigger}
        resolveReturnFocus={() => listSearch.current}
        onClose={() => setConfirmation(null)}
        busy={checking}
        error={stale && !checking ? "分支、HEAD 或暂存内容已变化，请取消并重新核对。" : error}
        actions={
          <>
            <Button ref={cancelCommit} disabled={checking} onClick={() => setConfirmation(null)}>
              取消
            </Button>
            <Button variant="primary" disabled={blocked || !!stale} loading={checking} onClick={() => void commit()}>
              确认提交
            </Button>
          </>
        }
      >
        {confirmation ? (
          <div className="version-confirm-target">
            <p>{confirmation.expected.symbolicRef}</p>
            <p data-testid="git-commit-message-review" className="version-commit-message-review">
              {confirmation.message}
            </p>
            <dl data-testid="git-commit-pin">
              <dt>仓库标识</dt>
              <dd>
                <code>{confirmation.expected.id}</code>
              </dd>
              <dt>已核对分支</dt>
              <dd>{confirmation.expected.symbolicRef}</dd>
              <dt>HEAD</dt>
              <dd>
                <code>{confirmation.expected.head}</code>
              </dd>
              <dt>暂存版本</dt>
              <dd>
                <code>{confirmation.expected.index}</code>
              </dd>
              <dt>本次提交意图</dt>
              <dd>
                <code>{confirmation.intentKey}</code>
              </dd>
            </dl>
            <p>核对的实际暂存路径 {confirmation.paths.length} 项</p>
            <ul data-testid="git-commit-paths">
              {confirmation.paths.map((file) => (
                <li key={file}>{file}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

const fileStatusLabels: Record<string, string> = {
  A: "新增",
  M: "已修改",
  D: "已删除",
  R: "已重命名",
  "?": "未跟踪",
  "??": "未跟踪",
  C: "已复制",
  U: "冲突",
  T: "类型变更",
};
