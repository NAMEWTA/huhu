import "../styles/git-history-entry.css";
import { ArrowLeft, Folder, GitBranch, ListFilter, RotateCw, type LucideIcon } from "lucide-react";
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { commitSelection, graphRefs, type GraphRow } from "./commit-graph-model.js";
import { useGitHistoryPages, type LoadGitHistory } from "./use-git-history-pages.js";
import { CommitGraphTable, type CommitGraphWorktree } from "./CommitGraphTable.js";
import { MasterDetailPane } from "../master-detail.js";
import { Button, IconButton, SearchBox, Select } from "./ui.js";
import { CommitDetails } from "./CommitDetails.js";
import type { ClipboardWriter } from "./clipboard.js";

export type { CommitGraphWorktree } from "./CommitGraphTable.js";
export type { LoadGitHistory } from "./use-git-history-pages.js";
const emptyGraphRows: readonly GraphRow[] = [];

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
  onOpenSync?: () => void;
  returnLabel: string;
  load: LoadGitHistory;
  writeClipboard?: ClipboardWriter | undefined;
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
  onOpenSync,
  returnLabel,
  load,
  writeClipboard,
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
              {data.branch ? (
                <strong title={data.branch}>{data.branch.replace(/^refs\/heads\//u, "")}</strong>
              ) : (
                <span>分离 HEAD</span>
              )}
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
          {onOpenSync ? (
            <Button variant="ghost" controlSize="compact" data-testid="graph-open-sync" onClick={onOpenSync}>
              推送与同步
            </Button>
          ) : null}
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
          <IconButton
            icon={RotateCw}
            label="刷新提交"
            onClick={() => {
              // A new series clears the virtual list. Reveal only the OID the fresh pages confirm.
              reopen.current = requested;
              setRevision((value) => value + 1);
            }}
          />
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
                  writeClipboard={writeClipboard}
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
