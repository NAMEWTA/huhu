import { ArrowLeft, Folder, GitBranch, ListFilter, RotateCw, type LucideIcon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { GitHistoryRequest, GitHistoryResponse, HistoryFileContent } from "../git-history/read.js";
import { ChangeFileTree } from "./ChangeFileTree.js";
import { commitSelection, graphRefs, graphRows } from "./commit-graph-model.js";
import { FileIcon } from "./FileIcon.js";
import { ReviewDiff } from "./ReviewDiff.js";
import { Button, IconButton } from "./ui.js";

export type LoadGitHistory = (request: GitHistoryRequest, signal: AbortSignal) => Promise<GitHistoryResponse>;

function useGraphRead<T extends GitHistoryRequest["kind"]>(request: (GitHistoryRequest & { kind: T }) | null, load: LoadGitHistory, refresh = 0) {
  type Data = Extract<GitHistoryResponse, { kind: T }>;
  const [result, setResult] = useState<{ key: string; data?: Data; error?: string }>();
  const key = request ? JSON.stringify(request) : "";
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const request = JSON.parse(key) as GitHistoryRequest & { kind: T };
    void load(request, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted && data.kind === request.kind) setResult({ key, data: data as Data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, error: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => controller.abort();
  }, [key, load, refresh]);
  return result?.key === key ? result : undefined;
}

const laneWidth = (lane: number) => 11 * (lane + 1);
const ink = (color: number) => `var(--lane-${color})`;

/** Orca 的 24px 行、11px 泳道和 5px 转弯半径。 */
function Lanes({ row }: { row: ReturnType<typeof graphRows>[number] }) {
  const { commit, incoming, outgoing, index, color, kind } = row;
  const cx = laneWidth(index);
  const paths: { d: string; color: number }[] = [];
  let next = 0;
  for (const [lane, node] of incoming.entries()) {
    const x = laneWidth(lane);
    if (node.id === commit.id) {
      if (lane === index && commit.parents.length) next++;
      if (lane !== index) paths.push({ color: node.color, d: `M ${x} 0 A 11 11 0 0 1 ${x - 11} 12 H ${cx}` });
      continue;
    }
    if (outgoing[next]?.id !== node.id) continue;
    const end = laneWidth(next++);
    paths.push({ color: node.color, d: x === end ? `M ${x} 0 V 24` : `M ${x} 0 V 6 A 5 5 0 0 1 ${x - 5} 12 H ${end + 5} A 5 5 0 0 0 ${end} 17 V 24` });
  }
  // 同一父提交可能已在其他泳道，最后的匹配才是本行新加的合并边。
  for (const id of commit.parents.slice(1)) {
    const lane = outgoing.findLastIndex((node) => node.id === id);
    const x = laneWidth(lane);
    if (lane >= 0) paths.push({ color: outgoing[lane]!.color, d: `M ${x - 11} 12 A 11 11 0 0 1 ${x} 24 M ${x - 11} 12 H ${cx}` });
  }
  const input = incoming[index];
  if (input) paths.push({ color: input.color, d: `M ${cx} 0 V 12` });
  if (commit.parents.length) paths.push({ color, d: `M ${cx} 12 V 24` });
  const width = laneWidth(Math.max(incoming.length, outgoing.length, 1));
  return (
    <svg width={width} height={24} viewBox={`0 0 ${width} 24`} aria-hidden="true" data-graph-node={kind}>
      {paths.map(({ d, color }) => (
        <path key={d} d={d} stroke={ink(color)} fill="none" strokeLinecap="round" />
      ))}
      <circle cx={cx} cy={12} r={kind === "head" ? 6.5 : kind === "merge" ? 4.5 : 3.5} fill={ink(color)} stroke={kind === "head" ? "var(--panel)" : undefined} />
      {kind !== "commit" ? <circle cx={cx} cy={12} r={kind === "head" ? 1.5 : 2} fill="var(--panel)" /> : null}
    </svg>
  );
}

const commitTime = (at: string) => at.slice(0, 16).replace("T", " ");

const states = { absent: "此版本无文件", binary: "二进制文件", truncated: "文件超过预览上限", unavailable: "版本不可用", restricted: "受保护文件，无法预览内容" };

export function GitFileComparison({ path, before, after, labels }: { path: string; before: HistoryFileContent; after: HistoryFileContent; labels: readonly [string, string] }) {
  const isText = (side: HistoryFileContent) => side.kind === "text" || side.kind === "absent";
  const missing = [before, after].flatMap((side, index) => (side.kind === "text" ? [] : [`${labels[index]} · ${states[side.kind]}`]));
  if (isText(before) && isText(after) && (before.kind === "text" || after.kind === "text")) {
    return <ReviewDiff before={before.kind === "text" ? before.text : ""} after={after.kind === "text" ? after.text : ""} path={path} mode="unified" comparison={{ labels, notes: missing }} />;
  }
  return (
    <section className="hu-review-diff hu-review-comparison" aria-label={`差异 ${path}`}>
      <header className="hu-review-header">
        <div className="hu-review-file">
          <FileIcon name={path} />
          <strong title={path}>{path}</strong>
        </div>
      </header>
      {missing.map((message) => (
        <p key={message} role="status">
          {message}
        </p>
      ))}
    </section>
  );
}

function CommitDetails({ id, load, selected, onSelect, onParent }: { id: string; load: LoadGitHistory; selected?: string | undefined; onSelect(path: string): void; onParent(id: string): void }) {
  const detail = useGraphRead<"commit">({ kind: "commit", id }, load);
  const data = detail?.data;
  const file = data?.changes.find(({ path }) => path === selected) ?? data?.changes[0];
  const version = useGraphRead<"file">(file ? { kind: "file", id, path: file.path, oldPath: file.oldPath } : null, load);
  if (detail?.error) return <p role="alert">{detail.error}</p>;
  if (!data) return <p role="status">正在读取提交…</p>;
  const { commit } = data;
  return (
    <>
      <h2>{commit.subject}</h2>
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
                <Button key={parent} variant="ghost" title={parent} aria-label={`跳转到父提交 ${parent}`} onClick={() => onParent(parent)}>
                  {parent.slice(0, 12)}
                </Button>
              ))
            : "初始提交"}
        </dd>
      </dl>
      {data.truncated ? <p role="status">变更路径超过显示上限。</p> : null}
      {data.comparisonError ? (
        <p role="status">{data.comparisonError}</p>
      ) : (
        <ChangeFileTree title="文件" compactView files={data.changes.map((change) => ({ ...change, id: change.path }))} selected={file?.path} onSelect={onSelect} empty="这个提交相对比较基线没有文件变更。" />
      )}
      {file && !version ? <p role="status">正在读取文件版本…</p> : null}
      {version?.error ? <p role="alert">{version.error}</p> : null}
      {file && version?.data ? (
        <GitFileComparison path={file.path} before={version.data.before} after={version.data.after} labels={[commit.parents[0] ? `第一父提交 ${commit.parents[0].slice(0, 12)}` : "空树", commit.id.slice(0, 12)]} />
      ) : null}
    </>
  );
}

export type CommitGraphSelection = { ref: string; limit: number; commit?: string | undefined; file?: { commit: string; path: string } | undefined; width: number };
export type CommitGraphDevice = { name: string; icon: LucideIcon; connected: boolean; status: string };
const initialSelection: CommitGraphSelection = { ref: "*", limit: 100, width: 132 };

export function CommitGraph({
  root,
  source,
  context,
  returnLabel,
  load,
  selection,
  onSelectionChange,
  onClose,
}: {
  root: string;
  source: string;
  context?: { name: string; device: CommitGraphDevice };
  returnLabel: string;
  load: LoadGitHistory;
  selection?: CommitGraphSelection | undefined;
  onSelectionChange?: (selection: CommitGraphSelection) => void;
  onClose(): void;
}) {
  const [uncontrolled, setSelection] = useState(initialSelection);
  const current = selection ?? uncontrolled;
  const { ref, limit, commit: requested, file, width } = current;
  function change(patch: Partial<CommitGraphSelection>) {
    const next = { ...current, ...patch };
    if (onSelectionChange) onSelectionChange(next);
    else setSelection(next);
  }
  const select = (commit: string) => change({ commit, file: undefined });
  const heading = useId();
  const back = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => back.current?.focus({ preventScroll: true }), []);
  const [revision, setRevision] = useState(0);
  const gesture = useRef<{ pointer: number; x: number; width: number } | null>(null);
  const result = useGraphRead<"history">({ kind: "history", ref, limit }, load, revision);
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
  const rows = useMemo(() => graphRows(data?.commits ?? [], refs, data?.head ?? null), [data, refs]);
  const selected = data && commitSelection(data.commits, data.head, requested);
  function resize(next: number) {
    change({ width: Math.max(44, Math.min(220, Math.round(next))) });
  }
  return (
    <section
      aria-labelledby={heading}
      data-testid="commit-graph"
      className="hu-commit-graph-page"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
        event.stopPropagation();
        onClose();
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
            <select value={ref} onChange={(event) => change({ ref: event.target.value, commit: undefined, file: undefined, limit: 100 })}>
              <option value="*">全部分支</option>
              <option value="@head">当前分支</option>
              {refs.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
              {ref !== "*" && ref !== "@head" && !refs.some(({ id }) => id === ref) ? <option value={ref}>{ref}</option> : null}
            </select>
          </label>
          {data ? <small role="status">{data.commits.length} 个提交</small> : null}
          {data && !refs.some(({ kind }) => kind === "remote") ? <small>没有已获取的远端引用</small> : null}
          <IconButton icon={RotateCw} label="刷新提交" onClick={() => setRevision((value) => value + 1)} />
        </div>
        {result?.error ? <p role="alert">{result.error}</p> : null}
        {!result ? <p role="status">正在读取提交…</p> : null}
        {data ? (
          <div className="hu-graph-layout">
            <div className="hu-graph-list">
              <table aria-label="Git 提交历史" className="hu-graph-table" style={{ "--graph-width": `${width}px` } as CSSProperties}>
                <colgroup>
                  <col className="hu-graph-col-refs" />
                  <col className="hu-graph-col-lanes" />
                  <col />
                  <col className="hu-graph-col-author" />
                  <col className="hu-graph-col-date" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">分支 / 标签</th>
                    <th scope="col">
                      <span className="hu-graph-lane-heading">
                        图谱
                        <span
                          className="hu-graph-resize"
                          role="separator"
                          tabIndex={0}
                          aria-label="调整图谱列宽"
                          aria-orientation="vertical"
                          aria-valuemin={44}
                          aria-valuemax={220}
                          aria-valuenow={width}
                          onPointerDown={(event) => {
                            if (gesture.current || event.button !== 0 || event.isPrimary === false) return;
                            event.currentTarget.focus({ preventScroll: true });
                            gesture.current = { pointer: event.pointerId, x: event.clientX, width };
                            event.currentTarget.setPointerCapture(event.pointerId);
                          }}
                          onPointerMove={(event) => {
                            if (gesture.current?.pointer === event.pointerId) resize(gesture.current.width + event.clientX - gesture.current.x);
                          }}
                          onLostPointerCapture={(event) => {
                            if (gesture.current?.pointer === event.pointerId) gesture.current = null;
                          }}
                          onDoubleClick={() => resize(132)}
                          onKeyDown={(event) => {
                            const step: Record<string, number> = { ArrowLeft: width - 11, ArrowRight: width + 11, Home: 132, End: 220 };
                            const next = step[event.key];
                            if (next === undefined) return;
                            event.preventDefault();
                            resize(next);
                          }}
                        />
                      </span>
                    </th>
                    <th scope="col">提交说明</th>
                    <th scope="col">作者</th>
                    <th scope="col">日期</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.commit.id} data-commit={row.commit.id} data-selected={row.commit.id === selected}>
                      <td>
                        {refsByCommit.get(row.commit.id)?.map((ref) => (
                          <span key={ref.id} className="hu-graph-ref" data-kind={ref.kind} title={ref.id}>
                            {ref.id === data.branch && row.kind === "head" ? "HEAD · " : ""}
                            {ref.name}
                          </span>
                        ))}
                      </td>
                      <td className="hu-graph-lanes">
                        <Lanes row={row} />
                      </td>
                      <td>
                        <button type="button" title={row.commit.subject} aria-pressed={row.commit.id === selected} onClick={() => select(row.commit.id)}>
                          {row.commit.subject || "无提交说明"}
                        </button>
                      </td>
                      <td title={row.commit.author}>{row.commit.author}</td>
                      <td>
                        <time dateTime={row.commit.at}>{commitTime(row.commit.at).slice(5)}</time>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.more && limit < 1000 ? (
                <Button variant="ghost" onClick={() => change({ limit: limit + 100 })}>
                  加载更多
                </Button>
              ) : null}
              {data.more && limit >= 1000 ? <p role="status">已显示前 1,000 个提交，可按引用缩小范围。</p> : null}
              {!rows.length ? <p>当前范围没有提交。</p> : null}
            </div>
            <aside className="hu-graph-details" aria-label="所选提交详情">
              {selected ? <CommitDetails key={selected} id={selected} load={load} selected={file?.commit === selected ? file.path : undefined} onSelect={(path) => change({ file: { commit: selected, path } })} onParent={select} /> : null}
            </aside>
          </div>
        ) : null}
      </div>
    </section>
  );
}
