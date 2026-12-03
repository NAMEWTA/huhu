import { Button, ChangeFileTree, CommitGraph, Dialog, Field, ReviewPatch, type LoadGitHistory } from "@huhu/ui";
import { useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { useCallback, useId, useMemo, useState } from "react";
import type { Space } from "../shared/space.js";

type Status = { files: { path: string; state: string }[]; revision: string; branch: string };
type Confirmation = { status: Status; message: string; paths: string[] };

export function WorkbenchChanges({ space, remote, writable }: { space: Space; remote: boolean; writable: boolean }) {
  const engine = useEngine();
  const qc = useQueryClient();
  const messageId = useId();
  const { id: spaceId, revision: spaceRevision } = space;
  const scope = { spaceId, spaceRevision };
  const [graphOpen, setGraphOpen] = useState(false);
  const loadGraph = useCallback<LoadGitHistory>(
    (request, signal) => engine.call(remote ? "homecli.workspaces.gitHistory" : "homecli.workspaces.local.gitHistory", { spaceId, spaceRevision, request }, { signal }),
    [engine, remote, spaceId, spaceRevision],
  );
  const keys = remote ? (["homecli.workspaces.changes", "homecli.workspaces.diff", "homecli.workspaces.commit"] as const) : (["homecli.workspaces.local.changes", "homecli.workspaces.local.diff", "homecli.workspaces.local.commit"] as const);
  const changes = useCapability<Status>(keys[0], scope);
  const files = useMemo(() => changes.data?.files.map(({ path, state }) => ({ id: path, path, status: state })) ?? [], [changes.data]);
  const [selected, select] = useState<string>();
  const file = changes.data?.files.find(({ path }) => path === selected);
  const diff = useCapability<string>(keys[1], { ...scope, path: selected, revision: changes.data?.revision }, { enabled: !!file });
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState<Confirmation>();
  const [error, setError] = useState<string>();
  const [receipt, setReceipt] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function commit(checked: Confirmation) {
    setBusy(true);
    setError(undefined);
    try {
      const result = await engine.call<{ commit: string }>(keys[2], { ...scope, paths: checked.paths, message: checked.message, revision: checked.status.revision }, { write: true });
      setConfirm(undefined);
      setMessage("");
      setReceipt(result.commit.slice(0, 10));
      await changes.refetch();
      void qc.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === engine.vaultId && (queryKey[1] === "homecli.workspaces.gitSummary" || queryKey[1] === "homecli.workspaces.local.gitSummary") });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="homecli-tools-panel-section">
      <div className="homecli-tools-section-head">
        <small>{changes.data?.branch || "Git"}</small>
        <code title={space.root}>{space.root}</code>
        <Button onClick={() => setGraphOpen(true)}>打开图谱</Button>
        <Button disabled={changes.isFetching} onClick={() => void changes.refetch()}>
          刷新
        </Button>
      </div>
      {changes.isError ? <p role="alert">{changes.error.message}</p> : null}
      {changes.isFetching && !changes.data ? <p role="status">正在读取变更…</p> : null}
      {receipt ? <p role="status">已提交 {receipt}</p> : null}
      {changes.data ? <ChangeFileTree files={files} selected={selected} onSelect={select} empty="没有未提交的变更。" /> : null}
      {file ? diff.isError ? <p role="alert">{diff.error.message}</p> : diff.data === undefined ? <p role="status">正在读取差异…</p> : <ReviewPatch label={`差异 ${file.path}`} patch={diff.data} /> : null}
      {writable && changes.data ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!changes.data?.files.length || !message.trim()) return;
            setError(undefined);
            setConfirm({ status: changes.data, message: message.trim(), paths: changes.data.files.map(({ path }) => path) });
          }}
        >
          <Field label="提交说明" htmlFor={messageId}>
            <input id={messageId} name="message" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={2048} required />
          </Field>
          <Button type="submit" disabled={!message.trim() || !changes.data.files.length || changes.isFetching}>
            提交…
          </Button>
        </form>
      ) : null}
      {graphOpen ? (
        <CommitGraph
          key={JSON.stringify([engine.connectionGeneration, space.machineId, spaceId, spaceRevision, space.root])}
          root={space.root}
          source="工作区变更"
          returnLabel="返回工作区变更"
          load={loadGraph}
          onClose={() => setGraphOpen(false)}
        />
      ) : null}
      {confirm ? (
        <Dialog
          open
          title="确认提交文件"
          onClose={() => {
            if (!busy) setConfirm(undefined);
          }}
          error={error}
          actions={
            <>
              <Button disabled={busy} onClick={() => setConfirm(undefined)}>
                取消
              </Button>
              <Button variant="primary" disabled={busy || !confirm.paths.length} onClick={() => void commit(confirm)}>
                提交所选 {confirm.paths.length} 个文件
              </Button>
            </>
          }
        >
          <p>
            {space.root} · {confirm.status.branch || "分离 HEAD"}
          </p>
          <ul className="homecli-tools-tree">
            {confirm.status.files.map(({ path, state }) => (
              <li key={path}>
                <label>
                  <input
                    type="checkbox"
                    checked={confirm.paths.includes(path)}
                    disabled={busy}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setConfirm((current) => current && { ...current, paths: checked ? [...current.paths, path] : current.paths.filter((name) => name !== path) });
                    }}
                  />{" "}
                  {state} {path}
                </label>
              </li>
            ))}
          </ul>
          <Field label="提交说明">
            <pre className="homecli-commit-message">{confirm.message}</pre>
          </Field>
        </Dialog>
      ) : null}
    </div>
  );
}
