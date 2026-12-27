import { useEffect, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import type { GitHistoryRequest, GitHistoryResponse } from "@huhu/contracts/git-history";
import { ChangeFileTree } from "./ChangeFileTree.js";
import { commitTime } from "./CommitGraphTable.js";
import { GitFileComparison } from "./GitFileComparison.js";
import { CopyFeedbackButton } from "./feedback.js";
import type { ClipboardWriter } from "./clipboard.js";
import { Button, Select } from "./ui.js";
import type { LoadGitHistory } from "./use-git-history-pages.js";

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

type CommitData = Extract<GitHistoryResponse, { kind: "commit" }>;

function ChangePaths({
  data,
  path,
  focusSelectedRef,
  onSelect,
}: {
  data: CommitData;
  path: string | undefined;
  focusSelectedRef: Ref<() => void>;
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
        focusSelectedRef={focusSelectedRef}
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

export function CommitDetails({
  id,
  load,
  writeClipboard,
  selected,
  parent,
  onCompareParent,
  onSelect,
  onParent,
}: {
  id: string;
  load: LoadGitHistory;
  writeClipboard?: ClipboardWriter | undefined;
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
  const focusFile = useRef<(() => void) | null>(null);
  if (!commit)
    return detail?.error ? <p role="alert">读取提交失败。{detail.error}</p> : <p role="status">正在读取提交…</p>;
  const message = commit.message.replace(/^(?:[ \t]*\r?\n)+/u, "");
  const firstBreak = message.indexOf("\n");
  const title = (firstBreak < 0 ? message : message.slice(0, firstBreak)).trimEnd();
  const body = firstBreak < 0 ? "" : message.slice(firstBreak + 1).replace(/^\r?\n/u, "");
  return (
    <>
      <h2>{title || "无提交说明"}</h2>
      {body && <div className="hu-graph-message">{body}</div>}
      <dl>
        <dt>作者</dt>
        <dd>
          <span>{commit.author}</span>
          <CopyFeedbackButton label="复制作者" value={commit.author} writeText={writeClipboard} />
        </dd>
        <dt>时间</dt>
        <dd>
          <time dateTime={commit.at} title={commit.at}>
            {commitTime(commit.at)}
          </time>
          <CopyFeedbackButton label="复制提交时间" value={commit.at} writeText={writeClipboard} />
        </dd>
        <dt>提交</dt>
        <dd>
          <code title={commit.id} aria-label={commit.id}>
            {commit.id.slice(0, 12)}
          </code>
          <CopyFeedbackButton label="复制完整 OID" value={commit.id} writeText={writeClipboard} />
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
        <ChangePaths data={data} path={file?.path} focusSelectedRef={focusFile} onSelect={onSelect} />
      )}
      {file && !version ? <p role="status">正在读取文件版本…</p> : null}
      {version?.error ? <p role="alert">读取文件失败。{version.error}</p> : null}
      {file && version?.data?.comparisonError ? <p role="status">{version.data.comparisonError}</p> : null}
      {file && version?.data ? (
        <GitFileComparison
          path={file.path}
          onBackToFile={() => focusFile.current?.()}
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
