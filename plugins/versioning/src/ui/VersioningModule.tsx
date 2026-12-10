import { useWebSelection } from "@huhu/workbench/web-location";
import { Badge, Button, ChangeFileTree, Combobox, CrossfadeSwitch, Dialog, EmptyState, ReviewDiff, ReviewPatch, Segmented, buildDiffRows } from "@huhu/ui";
import { Cloud, FileText, GitBranch, History, Pencil, Plus, RotateCcw, Search } from "lucide-react";
import { CapabilityError, host, useCapability, useEngine, useQueryClient, type ModuleProps } from "@huhu/workbench";
import { useRef, useState } from "react";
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
const lastTabByEngine = new WeakMap<ReturnType<typeof useEngine>, Tab>();

/** 版本历史（原型 version-v9）：顶部三个功能（文件历史 / Git / 同步）+ 左侧资源栏 + 主区。 */
export function VersioningModule(props: ModuleProps) {
  const engine = useEngine();
  return <VersioningView key={engine.connectionGeneration} {...props} />;
}

function VersioningView({ onNavigate }: ModuleProps) {
  const engine = useEngine();
  const [tab, setTab] = useState<Tab>(() => lastTabByEngine.get(engine) ?? "history");
  const [visited, setVisited] = useState<ReadonlySet<Tab>>(() => new Set([tab]));
  if (!visited.has(tab)) setVisited(new Set([...visited, tab]));
  const selectTab = (next: Tab) => {
    lastTabByEngine.set(engine, next);
    setTab(next);
  };
  const [historyTarget, setHistoryTarget] = useState<string | null>(null);
  const [gitTarget, setGitTarget] = useState<string | null>(null);
  const location = tab === "history" ? historyTarget : tab === "git" ? (gitTarget ?? "git") : tab;
  useWebSelection("versioning", location, (id) => {
    const page = id?.split("/")[0];
    if (page === "git") setGitTarget(id);
    if (!page || page === "history") setHistoryTarget(id);
    selectTab(page === "git" || page === "sync" || page === "conflicts" ? page : "history");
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
              <button key={k} type="button" aria-pressed={tab === k || (k === "sync" && tab === "conflicts")} data-testid={`versioning-nav-${k}`} onClick={() => selectTab(k)}>
                <Icon size={14} aria-hidden /> {t.nav[k]}
                {k === "sync" && state !== "idle" && state !== "not-configured" ? <Badge tone={state === "conflict" || state === "auth-failed" ? "danger" : "warning"}>{t.sync.state[state] ?? state}</Badge> : null}
              </button>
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
              <FileHistory pathTarget={historyTarget} onTarget={setHistoryTarget} onNavigate={onNavigate} />
            ) : key === "git" ? (
              <GitPage pathTarget={gitTarget} onTarget={setGitTarget} />
            ) : (
              <div className="version-body">
                <main className="hu-version-v9-main">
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
  const [error, setError] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
  const act = async <T,>(cap: string, input: unknown): Promise<T | null> => {
    setError(null);
    try {
      const r = await engine.call<T>(cap, input, { write: true });
      await refresh();
      return r;
    } catch (e) {
      setError(e instanceof CapabilityError && e.code === "VERSION_CONFLICT" ? t.conflict : e instanceof Error ? e.message : String(e));
      return null;
    }
  };
  return { engine, act, error, clearError: () => setError(null) };
}

type VersionSelection = { pathTarget: string | null; onTarget(path: string): void };

function FileHistory({ onNavigate, pathTarget, onTarget }: VersionSelection & { onNavigate?: ModuleProps["onNavigate"] }) {
  const { engine, act, error, clearError } = useAct();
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
      <aside className="version-sidebar">
        <div className="hu-version-v9-sidebar-title">{t.nav.history}</div>
        <label className="version-file-picker">
          {t.pickFile}
          <Combobox
            label={t.pickFile}
            value={file ?? ""}
            onChange={(v) => {
              onTarget("history/file/" + v);
              setOk(false);
            }}
            options={(notes.data ?? []).map((n) => ({ value: n.path }))}
            emptyText="没有匹配的笔记"
            testId="history-file"
          />
        </label>
        <form
          className="hu-version-v9-sidebar-actions"
          onSubmit={(e) => {
            e.preventDefault();
            if (file && name.trim()) void act("history.checkpoint", { path: file, title: name.trim() }).then((r) => r !== null && setName(""));
          }}
        >
          <input aria-label={t.checkpointName} placeholder={t.checkpointName} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" icon={Plus} controlSize="compact" disabled={!file || !name.trim()}>
            {t.checkpoint}
          </Button>
        </form>
        <div className="version-entry-list">
          {entries.map((e) => (
            <button
              key={e.id}
              ref={chosen?.id === e.id ? chosenRow : undefined}
              type="button"
              className={chosen?.id === e.id ? "active" : ""}
              aria-current={chosen?.id === e.id}
              data-testid="history-entry"
              onClick={() => {
                onTarget(["history", "revision", e.id, e.path].join("/"));
                setOk(false);
              }}
            >
              <History size={14} aria-hidden />
              <span>
                <strong>{e.title ?? new Date(e.at).toLocaleString("zh-CN")}</strong>
                <small>
                  {new Date(e.at).toLocaleString("zh-CN")} · {(t.source as Record<string, string>)[e.source] ?? e.source}
                </small>
              </span>
            </button>
          ))}
          {file && timeline.isPending ? <p role="status">正在读取版本历史…</p> : null}
          {file && timeline.isSuccess && entries.length === 0 ? <EmptyState icon={History} title={t.noHistory} /> : null}
        </div>
        <p className="version-note">每条历史属于一个文件。恢复前保留当前有效正文；查看差异不会改写内容。</p>
      </aside>
      <main className="hu-version-v9-main">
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
        <div className="hu-version-v9-diff-heading">
          <div>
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
              <Button variant="ghost" icon={Pencil} controlSize="compact" data-testid="history-edit-current" onClick={() => onNavigate("notes")}>
                编辑当前文件
              </Button>
            ) : null}
            <Button
              variant="ghost"
              icon={RotateCcw}
              controlSize="compact"
              disabled={!chosen || !content.isSuccess || !current.isSuccess || content.data.text === current.data.text}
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
        ) : chosen ? (
          <div className="hu-version-v9-diff" data-testid="history-content">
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
              <ReviewDiff before={diffBefore} after={diffAfter} path={file ?? "document.md"} writeClipboard={host()?.copyText} />
            ) : (
              <p role="status">正在读取版本差异…</p>
            )}
          </div>
        ) : notes.isPending ? (
          <p role="status">正在读取笔记…</p>
        ) : file ? null : (
          <EmptyState icon={History} variant="page" title="暂无可查看历史的笔记" />
        )}
      </main>
      <Dialog
        open={confirmRestore}
        title={t.restore}
        description="恢复前会保留当前有效正文。"
        initialFocusRef={keepVersion}
        returnFocusRef={chosenRow}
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

function GitPage({ pathTarget, onTarget }: VersionSelection) {
  const { act, error } = useAct();
  const status = useCapability<GitStatus>("git.status", {});
  const log = useCapability<Commit[]>("git.log", { limit: 50 });
  const [msg, setMsg] = useState("");
  const [, group, ...identity] = pathTarget?.split("/") ?? [];
  const area: GitArea = group === "commits" || group === "staged" ? group : "worktree";
  const [query, setQuery] = useState("");
  const selected = identity.join("/");
  const files = status.data?.files ?? [];
  const staged = files.filter((f) => f.index !== " " && f.index !== "?");
  const changes = files.filter((f) => f.worktree !== " " || f.index === "?");
  const shown = (area === "staged" ? staged : changes).filter((f) => f.path.toLowerCase().includes(query.toLowerCase()));
  const target = area === "commits" ? null : (shown.find((f) => f.path === selected) ?? shown[0] ?? null);
  const commit = (log.data ?? []).find((c) => c.id === selected) ?? (log.data ?? [])[0] ?? null;
  const diff = useCapability<{ diff: string }>("git.diff", area === "commits" ? (commit ? { commit: commit.id } : {}) : target ? { path: target.path, staged: area === "staged" } : {});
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
  if (!status.data) return <p role="status">正在读取 Git 状态…</p>;
  if (status.data.installed === false) {
    return (
      <div className="version-body" data-testid="git-missing">
        <main className="hu-version-v9-main">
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
        <main className="hu-version-v9-main">
          <EmptyState
            icon={GitBranch}
            title={t.git.notRepo}
            hint={t.git.initNote}
            action={
              <Button variant="primary" onClick={() => void act("git.init", {})}>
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
    <div className="version-body" data-testid="git-page">
      <aside className="version-sidebar">
        <div className="hu-version-v9-sidebar-title">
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
            <button key={k} type="button" aria-pressed={area === k} onClick={() => onTarget("git/" + k)}>
              {label}
            </button>
          ))}
        </div>
        <div className="version-search">
          <Search size={13} aria-hidden />
          <input aria-label="搜索变更文件" placeholder="搜索文件…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="version-entry-list">
          {area === "commits" ? (
            (log.data ?? []).map((c) => (
              <button key={c.id} type="button" className={commit?.id === c.id ? "active" : ""} data-testid="git-commit" onClick={() => onTarget("git/commits/" + c.id)}>
                <GitBranch size={14} aria-hidden />
                <span>
                  <strong>{c.subject}</strong>
                  <small>
                    {new Date(c.at).toLocaleString("zh-CN")} · <code>{c.short}</code> · {c.author}
                  </small>
                </span>
              </button>
            ))
          ) : (
            <ChangeFileTree
              key={area}
              files={shown.map((file) => ({
                id: file.path,
                path: file.path,
                oldPath: file.from,
                status: area === "staged" || file.index === "?" ? file.index : file.worktree,
              }))}
              title={area === "staged" ? "暂存区文件" : "工作区文件"}
              selected={target?.path}
              onSelect={(file) => onTarget(["git", area, file].join("/"))}
              empty={files.length === 0 ? t.git.clean : "此区域没有变更"}
              initialView="list"
              itemTestId={area === "staged" ? "git-staged" : "git-change"}
              renderAction={({ path }) =>
                area === "staged" ? <Button onClick={() => void act("git.unstage", { paths: [path] })}>{t.git.unstage}</Button> : <Button onClick={() => void act("git.stage", { paths: [path] })}>{t.git.stage}</Button>
              }
            />
          )}
          {area === "commits" &&
            (log.isPending ? (
              <p role="status">正在读取提交历史…</p>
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
            ) : log.data.length === 0 ? (
              <EmptyState icon={GitBranch} title="尚无提交" />
            ) : null)}
        </div>
        <p className="version-note">工作区、暂存区和提交分别保存。暂存后的新编辑仍留在工作区。</p>
      </aside>
      <main className="hu-version-v9-main">
        {error ? (
          <p role="alert" className="version-error">
            {error}
          </p>
        ) : null}
        <div className="hu-version-v9-diff-heading">
          <div>
            <FileText size={15} aria-hidden />
            <strong>{area === "commits" ? (commit?.subject ?? "—") : (target?.path ?? "—")}</strong>
          </div>
        </div>
        {diff.data?.diff ? <ReviewPatch patch={diff.data.diff} /> : <EmptyState icon={GitBranch} title="当前没有可比较的变更" hint="查看和预览不会改写文件。" />}
        <details className="hu-version-v9-manual" open={area === "staged"}>
          <summary>手动暂存与提交</summary>
          <form
            className="hu-version-v9-sidebar-actions"
            onSubmit={(e) => {
              e.preventDefault();
              if (msg.trim() && staged.length) void act("git.commit", { message: msg }).then((r) => r !== null && setMsg(""));
            }}
          >
            <input aria-label={t.git.message} placeholder={t.git.message} value={msg} onChange={(e) => setMsg(e.target.value)} />
            <Button type="submit" variant="primary" disabled={!msg.trim() || staged.length === 0}>
              {t.git.commit}
            </Button>
          </form>
        </details>
      </main>
    </div>
  );
}
