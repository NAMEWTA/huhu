import "../styles/git-history-entry.css";
import { ArrowLeft, Folder, GitBranch, ListFilter, RotateCw, type LucideIcon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { GitHistoryRequest, GitHistoryResponse } from "@huhu/contracts/git-history";
import { ChangeFileTree } from "./ChangeFileTree.js";
import { commitSelection, graphRefs, type GraphRow } from "./commit-graph-model.js";
import { useGitHistoryPages } from "./use-git-history-pages.js";
import { CommitGraphTable, commitTime, type CommitGraphWorktree } from "./CommitGraphTable.js";
import { GitFileComparison } from "./GitFileComparison.js";
import { MasterDetailPane } from "./MasterDetailPane.js";
import { Button, IconButton, SearchBox, Select } from "./ui.js";

export type { CommitGraphWorktree } from "./CommitGraphTable.js";
export type LoadGitHistory = (request: GitHistoryRequest, signal: AbortSignal) => Promise<GitHistoryResponse>;

function useGraphRead<T extends "commit" | "file">(
  request: (GitHistoryRequest & { kind: T }) | null,
  load: LoadGitHistory,
) {
  type Data = Extract<GitHistoryResponse, { kind: T }>;
  const [result, setResult] = useState<{
    request: typeof request;
    load: LoadGitHistory;
    data?: Data;
    error?: string;
  }>();
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    async function read(target: GitHistoryRequest) {
      try {
        const data = await load(target, controller.signal);
        if (
          data.kind !== target.kind ||
          (data.kind === "commit" &&
            target.kind === "commit" &&
            (data.commit.id !== target.id || data.parent !== (target.parent ?? data.commit.parents[0] ?? null))) ||
          (data.kind === "file" &&
            target.kind === "file" &&
            (data.id !== target.id || data.path !== target.path || data.parent !== (target.parent ?? null)))
        )
          throw new Error("提交图谱返回了不匹配的版本。");
        if (!controller.signal.aborted) {
          setResult((previous) => {
            if (controller.signal.aborted) return previous;
            return { request, load, data: data as Data };
          });
        }
      } catch (error) {
        if (!controller.signal.aborted)
          setResult({ request, load, error: error instanceof Error ? error.message : String(error) });
      }
    }
    void read(request);
    return () => controller.abort();
  }, [request, load]);
  // Loader identity also changes on reconnect or a switch between same-named checkouts.
  return result && result.request === request && result.load === load ? result : undefined;
}

const emptyGraphRows: readonly GraphRow[] = [];

type CommitData = Extract<GitHistoryResponse, { kind: "commit" }>;

function ChangePaths({
  data,
  path,
  onSelect,
}: {
  data: CommitData;
  path: string | undefined;
  onSelect(path: string): void;
}) {
  const files = useMemo(
    () =>
      data.changes.map((change) => ({
        ...change,
        id: change.path,
        detail: change.additions === null ? "二进制" : `+${change.additions} −${change.deletions}`,
      })),
    [data],
  );
  const additions = files.reduce((sum, file) => sum + (file.additions ?? 0), 0);
  const deletions = files.reduce((sum, file) => sum + (file.deletions ?? 0), 0);
  return (
    <>
      {data.truncated ? <p role="status">变更路径超过显示上限，仅统计已列出的文件。</p> : null}
      {data.restricted ? <p role="status">受保护的路径已隐藏，不计入统计。</p> : null}
      <ChangeFileTree
        title="变更文件"
        compactView
        files={files}
        selected={path}
        onSelect={onSelect}
        empty={data.restricted ? null : "这个提交相对比较基线没有文件变更。"}
        actions={
          files.length > 0 && (
            <span className="hu-graph-stats">
              <span>+{additions}</span> <span>−{deletions}</span>
            </span>
          )
        }
      />
    </>
  );
}

function CommitDetails({
  id,
  load,
  selected,
  parent,
  onCompareParent,
  onSelect,
  onParent,
}: {
  id: string;
  load: LoadGitHistory;
  selected?: string | undefined;
  parent?: string | undefined;
  onCompareParent(parent: string): void;
  onSelect(path: string): void;
  onParent(id: string): void;
}) {
  const request = useMemo(() => ({ kind: "commit", id, ...(parent ? { parent } : {}) }) as const, [id, parent]);
  const detail = useGraphRead<"commit">(request, load);
  const data = detail?.data;
  // Commit identities and direct-parent metadata are immutable. Retain only
  // that header during a parent read, never the previous parent's file data.
  const [knownCommit, setKnownCommit] = useState<{ load: LoadGitHistory; commit: CommitData["commit"] }>();
  useLayoutEffect(() => {
    if (data?.commit) setKnownCommit({ load, commit: data.commit });
  }, [data?.commit, load]);
  const commit = data?.commit ?? (knownCommit?.load === load ? knownCommit.commit : undefined);
  const confirmedParent = data?.parent;
  const file = data?.comparisonError
    ? undefined
    : (data?.changes.find(({ path }) => path === selected) ?? data?.changes[0]);
  const preview = useMemo(
    () =>
      file
        ? { kind: "file" as const, id, path: file.path, ...(confirmedParent ? { parent: confirmedParent } : {}) }
        : null,
    [file, id, confirmedParent],
  );
  const version = useGraphRead<"file">(preview, load);
  if (!commit)
    return detail?.error ? <p role="alert">读取提交失败。{detail.error}</p> : <p role="status">正在读取提交…</p>;
  return (
    <>
      <h2>{commit.subject || "无提交说明"}</h2>
      <p>
        {commit.author} · <time dateTime={commit.at}>{commitTime(commit.at)}</time>
      </p>
      <dl>
        <dt>提交</dt>
        <dd>
          <code title={commit.id} aria-label={commit.id}>
            {commit.id.slice(0, 12)}
          </code>
        </dd>
        <dt>父提交</dt>
        <dd>
          {commit.parents.length
            ? commit.parents.map((parent) => (
                <Button
                  key={parent}
                  variant="ghost"
                  controlSize="micro"
                  title={parent}
                  aria-label={`跳转到父提交 ${parent}`}
                  onClick={() => onParent(parent)}
                >
                  {parent.slice(0, 12)}
                </Button>
              ))
            : "初始提交"}
        </dd>
      </dl>
      {commit.parents.length > 1 ? (
        <label>
          比较基线{" "}
          <Select
            aria-label="比较父提交"
            value={parent ?? commit.parents[0]}
            onChange={(event) => onCompareParent(event.target.value)}
          >
            {commit.parents.map((item, index) => (
              <option key={item} value={item}>
                {(index === 0 ? "第一父提交 " : "第" + (index + 1) + "父提交 ") + item.slice(0, 12)}
              </option>
            ))}
          </Select>
        </label>
      ) : (
        <p className="small muted">
          比较基线：{commit.parents[0] ? "第一父提交 " + commit.parents[0].slice(0, 12) : "空树"}
        </p>
      )}
      {detail?.error ? (
        <p role="alert">读取提交失败。{detail.error}</p>
      ) : !data ? (
        <p role="status">正在读取比较基线…</p>
      ) : data.comparisonError ? (
        <p role="status">{data.comparisonError}</p>
      ) : (
        <ChangePaths data={data} path={file?.path} onSelect={onSelect} />
      )}
      {file && !version ? <p role="status">正在读取文件版本…</p> : null}
      {version?.error ? <p role="alert">读取文件失败。{version.error}</p> : null}
      {file && version?.data?.comparisonError ? <p role="status">{version.data.comparisonError}</p> : null}
      {file && version?.data ? (
        <GitFileComparison
          path={file.path}
          oldPath={version.data.oldPath}
          before={version.data.before}
          after={version.data.after}
          labels={[
            version.data.parent
              ? (version.data.parent === commit.parents[0] ? "第一父提交 " : "父提交 ") +
                version.data.parent.slice(0, 12)
              : "空树",
            commit.id.slice(0, 12),
          ]}
        />
      ) : null}
    </>
  );
}

export type CommitGraphSelection = {
  scope: string;
  ref: string;
  limit: number;
  query: string;
  commit?: string | undefined;
  file?: { commit: string; path: string } | undefined;
  comparisonParent?: { commit: string; parent: string } | undefined;
  width?: number;
  /** 未指定时宽栏预览 HEAD，窄栏先展示图谱。 */
  expanded?: boolean | undefined;
};
export type CommitGraphDevice = { name: string; icon: LucideIcon; connected: boolean; status: string };

export interface CommitGraphProps {
  /** Stable machine, workspace revision, checkout and repository identity. Never an authorization grant. */
  scopeKey?: string;
  root: string;
  source: string;
  context?: { name: string; device: CommitGraphDevice };
  worktree?: CommitGraphWorktree | undefined;
  returnLabel: string;
  load: LoadGitHistory;
  selection?: CommitGraphSelection | undefined;
  onSelectionChange?: (selection: CommitGraphSelection) => void;
  onClose(): void;
}

export function CommitGraph(props: CommitGraphProps) {
  const scope = JSON.stringify([
    props.scopeKey,
    props.root,
    props.source,
    props.context?.device.name,
    props.context?.name,
  ]);
  return <RepositoryGraph key={scope} {...props} scope={scope} />;
}

function RepositoryGraph({
  root,
  source,
  context,
  worktree,
  returnLabel,
  load,
  selection,
  onSelectionChange,
  onClose,
  scope,
}: CommitGraphProps & { scope: string }) {
  const [uncontrolled, setSelection] = useState<CommitGraphSelection>({ scope, ref: "*", limit: 100, query: "" });
  const current = selection?.scope === scope ? selection : uncontrolled;
  const { ref, limit, commit: requested, file } = current;
  function change(patch: Partial<CommitGraphSelection>) {
    const next = { ...current, ...patch };
    if (onSelectionChange) onSelectionChange(next);
    else setSelection(next);
  }
  const list = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLElement>(null);
  const previousRow = useRef<HTMLButtonElement | null>(null);
  const reopen = useRef(requested);
  const restore = useRef(false);
  const reveal = useRef(false);
  function select(commit: string) {
    if (requested === commit && current.expanded === true) return;
    previousRow.current =
      list.current?.querySelector<HTMLButtonElement>('[data-selected="true"] button') ?? previousRow.current;
    reveal.current = true;
    // The cursor series locates a not-yet-loaded parent in bounded, serial pages.
    if (data && !data.commits.some((item) => item.id === commit)) reopen.current = commit;
    change({ commit, file: file?.commit === commit ? file : undefined, expanded: true });
  }
  function returnToGraph() {
    restore.current = true;
    change({ expanded: false });
  }
  const heading = useId();
  const back = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => back.current?.focus({ preventScroll: true }), []);
  const [revision, setRevision] = useState(0);
  const result = useGitHistoryPages(ref, limit, revision, requested, load);
  const data = result?.data;
  const Device = context?.device.icon;
  const refs = useMemo(() => graphRefs(data?.refs ?? [], data?.branch ?? null), [data]);
  const refsByCommit = useMemo(() => {
    const lookup = new Map<string, typeof refs>();
    for (const ref of refs) {
      const same = lookup.get(ref.commit);
      if (same) same.push(ref);
      else lookup.set(ref.commit, [ref]);
    }
    return lookup;
  }, [refs]);
  const rows = result?.rows ?? emptyGraphRows;
  const selected = data && commitSelection(data.commits, data.head, requested);
  const query = current.query.trim().toLowerCase();
  const matches = useMemo(() => {
    const hits = new Set<string>();
    if (!query) return hits;
    for (const { commit } of rows) {
      const names = refsByCommit.get(commit.id)?.map((item) => item.name) ?? [];
      if ([commit.subject, commit.author, commit.id, ...names].some((value) => value.toLowerCase().includes(query)))
        hits.add(commit.id);
    }
    return hits;
  }, [rows, refsByCommit, query]);
  const expanded = current.expanded === true;
  const collapsed = current.expanded === false;
  useLayoutEffect(() => {
    if (!result) return;
    // Wait for the saved row to mount. Reopening leaves focus on the graph's back button.
    const visible = data?.commits.some(({ id }) => id === selected);
    const resuming = !!visible && reopen.current !== undefined && reopen.current === selected;
    if (resuming || (data && !data.next)) reopen.current = undefined;
    if (!resuming && !restore.current && !reveal.current) return;
    const button = list.current?.querySelector<HTMLButtonElement>('[data-selected="true"] button');
    if (restore.current) {
      const target = button ?? (previousRow.current?.isConnected ? previousRow.current : list.current);
      target?.focus({ preventScroll: true });
    }
    if (reveal.current && detail.current) {
      detail.current.scrollTop = 0;
      detail.current.focus({ preventScroll: true });
    }
    button?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    restore.current = false;
    reveal.current = false;
  });
  return (
    <section
      aria-labelledby={heading}
      data-testid="commit-graph"
      className="hu-commit-graph-page"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
        event.stopPropagation();
        event.preventDefault();
        if (expanded || detail.current?.contains(event.target as Node)) returnToGraph();
        else onClose();
      }}
    >
      <header className={`hu-graph-page-heading${context ? " hu-graph-context-heading" : ""}`}>
        <div className="hu-graph-crumb">
          <small>
            {context && Device ? (
              <>
                <Device size={14} aria-hidden />
                <span>{context.device.name}</span>
                <span aria-hidden>/</span>
              </>
            ) : null}
            <span>{source}</span>
          </small>
          {context ? (
            <small className="hu-graph-connection" role="status" data-connected={context.device.connected}>
              {context.device.status}
            </small>
          ) : null}
        </div>
        <h2 id={heading}>Git 提交图谱</h2>
        <Button ref={back} icon={ArrowLeft} onClick={onClose}>
          {returnLabel}
        </Button>
        <div className="hu-graph-source">
          {context ? (
            <span className="hu-graph-repository">
              <Folder size={14} aria-hidden />
              <strong>{context.name}</strong>
            </span>
          ) : (
            <GitBranch size={15} aria-hidden />
          )}
          <code title={root}>{root}</code>
          {data?.branch || data?.head ? (
            <span className="hu-graph-repository">
              {context && <GitBranch size={14} aria-hidden />}
              {data.branch ? <strong>{data.branch.replace(/^refs\/heads\//u, "")}</strong> : <span>分离 HEAD</span>}
            </span>
          ) : null}
        </div>
      </header>
      <div className="hu-commit-graph">
        <div className="hu-graph-toolbar">
          <label>
            <ListFilter size={14} aria-hidden />
            范围{" "}
            <Select
              value={ref}
              onChange={(event) =>
                change({ ref: event.target.value, commit: undefined, expanded: undefined, file: undefined, limit: 100 })
              }
            >
              <option value="*">全部分支</option>
              <option value="@head">当前分支</option>
              {refs.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
              {ref !== "*" && ref !== "@head" && !refs.some(({ id }) => id === ref) ? (
                <option value={ref}>{ref}</option>
              ) : null}
            </Select>
          </label>
          <SearchBox
            type="search"
            placeholder="查找提交、作者或哈希"
            value={current.query}
            onChange={(query) => change({ query })}
          />
          {data ? (
            <small role="status">{query ? `${matches.size} 条匹配` : `${data.commits.length} 个提交`}</small>
          ) : null}
          {matches.size > 0 ? (
            <Button
              variant="ghost"
              onClick={() => {
                const hits = [...matches];
                select(hits[(hits.indexOf(requested ?? "") + 1) % hits.length]!);
              }}
            >
              定位下一条
            </Button>
          ) : null}
          {data && !refs.some(({ kind }) => kind === "remote") ? <small>没有已获取的远端引用</small> : null}
          <IconButton icon={RotateCw} label="刷新提交" onClick={() => setRevision((value) => value + 1)} />
        </div>
        {result?.error ? <p role="alert">{result.error}</p> : null}
        {!data && (!result || result.pending) ? <p role="status">正在读取提交…</p> : null}
        <MasterDetailPane
          breakpoint={560}
          open={expanded && (!data || !!selected)}
          masterWidth={collapsed || !selected ? "100%" : "max(240px, 43%)"}
          className="hu-graph-layout"
          backLabel="图谱"
          onBack={returnToGraph}
          master={
            <div className="hu-graph-list" ref={list} role="region" aria-label="浏览提交" tabIndex={0}>
              {data || worktree ? (
                <>
                  <CommitGraphTable
                    rows={rows}
                    worktree={worktree}
                    refsByCommit={refsByCommit}
                    matches={matches}
                    selected={selected}
                    select={select}
                    columnWidth={current.width}
                    onWidthChange={(width) => change({ width })}
                  />
                  {data?.next ? (
                    <Button
                      variant="ghost"
                      disabled={result?.pending}
                      onClick={() => change({ limit: Math.max(limit, data.commits.length) + 100 })}
                    >
                      {result?.pending ? "正在加载后续提交…" : "加载更多"}
                    </Button>
                  ) : null}
                  {data?.continuationError ? <p role="status">{data.continuationError}</p> : null}
                  {requested && rows.length > 0 && !rows.some((row) => row.commit.id === requested) ? (
                    <p role="status">
                      {result?.pending
                        ? "正在定位所选提交…"
                        : data?.next
                          ? "所选提交尚未加载，可继续加载更多。"
                          : "所选提交不在当前图谱范围内。"}
                    </p>
                  ) : null}
                  {data && !rows.length ? <p>当前范围没有提交。</p> : null}
                </>
              ) : null}
            </div>
          }
          detail={
            selected && !collapsed ? (
              <aside
                className="hu-graph-details"
                aria-label="所选提交详情"
                ref={detail}
                tabIndex={-1}
                data-detail-focus=""
              >
                <div className="hu-graph-back">
                  <Button variant="ghost" icon={ArrowLeft} onClick={returnToGraph}>
                    返回图谱
                  </Button>
                </div>
                <CommitDetails
                  key={selected}
                  id={selected}
                  load={load}
                  selected={file?.commit === selected ? file.path : undefined}
                  parent={current.comparisonParent?.commit === selected ? current.comparisonParent.parent : undefined}
                  onCompareParent={(parent) =>
                    change({
                      commit: selected,
                      expanded: true,
                      comparisonParent: { commit: selected, parent },
                      file: undefined,
                    })
                  }
                  onSelect={(path) => change({ commit: selected, expanded: true, file: { commit: selected, path } })}
                  onParent={select}
                />
              </aside>
            ) : null
          }
        />
      </div>
    </section>
  );
}
