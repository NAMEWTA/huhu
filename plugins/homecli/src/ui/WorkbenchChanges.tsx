import { DialogPresence, Button, Dialog, Field, IconButton } from "@huhu/ui";
import { ChangeFileTree } from "@huhu/ui/file-tree";
import {
  CommitGraph,
  type CommitGraphDevice,
  type CommitGraphSelection,
  type LoadGitHistory,
} from "@huhu/ui/commit-graph-view";
import { ReviewDiff } from "@huhu/ui/review";
import { host, useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { useCallback, useEffect, useId, useMemo } from "react";
import { GitBranch, RotateCw } from "lucide-react";
import type { Space } from "../shared/space.js";

type Status = { files: { path: string; state: string }[]; revision: string; branch: string };
type GitScope = { spaceId: string; spaceRevision: number; checkoutRoot?: string | undefined };
type Confirmation = { scope: GitScope; root: string; status: Status; paths: string[] };
export type WorkspaceChangeBrowsing = {
  selected?: string | undefined;
  message?: string | undefined;
  confirm?: Confirmation | undefined;
  receipt?: string | undefined;
  busy?: boolean | undefined;
  error?: string | undefined;
};

export function WorkspaceChangeGraph({
  space,
  remote,
  device,
  scopeKey,
  review,
  checkoutRoot,
  selection,
  onSelectionChange,
  onClose,
}: {
  space: Space;
  remote: boolean;
  device: CommitGraphDevice;
  scopeKey: string;
  review: boolean;
  checkoutRoot: string | undefined;
  selection: CommitGraphSelection | undefined;
  onSelectionChange(selection: CommitGraphSelection): void;
  onClose(): void;
}) {
  const engine = useEngine();
  const { id: spaceId, revision: spaceRevision } = space;
  const load = useCallback<LoadGitHistory>(
    (request, signal) =>
      engine.call(
        remote ? "homecli.workspaces.gitHistory" : "homecli.workspaces.local.gitHistory",
        { spaceId, spaceRevision, checkoutRoot, request },
        { signal },
      ),
    [engine, remote, spaceId, spaceRevision, checkoutRoot],
  );
  return (
    <CommitGraph
      key={engine.connectionGeneration}
      root={checkoutRoot ?? space.root}
      scopeKey={scopeKey}
      source={review ? "Home CLI / 审阅" : "Home CLI / 工作区变更"}
      context={{ name: space.name, device }}
      returnLabel={review ? "返回审阅" : "返回工作区变更"}
      load={load}
      writeClipboard={host()?.copyText}
      selection={selection}
      onSelectionChange={onSelectionChange}
      onClose={onClose}
    />
  );
}

export function WorkbenchChanges({
  space,
  remote,
  writable,
  checkoutRoot,
  browsing,
  remember,
  onOpenGraph,
  onChangeCount,
}: {
  space: Space;
  remote: boolean;
  writable: boolean;
  checkoutRoot?: string | undefined;
  browsing?: WorkspaceChangeBrowsing | undefined;
  remember(patch: WorkspaceChangeBrowsing): void;
  onOpenGraph(trigger: HTMLButtonElement): void;
  onChangeCount?(count: number | undefined): void;
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const messageId = useId();
  const { id: spaceId, revision: spaceRevision } = space;
  const scope = { spaceId, spaceRevision, checkoutRoot };
  const root = checkoutRoot ?? space.root;
  const keys = remote
    ? (["homecli.workspaces.changes", "homecli.workspaces.diff", "homecli.workspaces.commit"] as const)
    : ([
        "homecli.workspaces.local.changes",
        "homecli.workspaces.local.diff",
        "homecli.workspaces.local.commit",
      ] as const);
  const changes = useCapability<Status>(keys[0], scope);
  useEffect(() => onChangeCount?.(changes.data?.files.length), [changes.data, onChangeCount]);
  const files = useMemo(
    () => changes.data?.files.map(({ path, state }) => ({ id: path, path, status: state })) ?? [],
    [changes.data],
  );
  const { selected, message = "", confirm, receipt, busy = false, error } = browsing ?? {};
  const file = changes.data?.files.find(({ path }) => path === selected);
  const diff = useCapability<string>(
    keys[1],
    { ...scope, path: selected, revision: changes.data?.revision },
    { enabled: !!file },
  );

  async function commit(checked: Confirmation) {
    if (busy) return;
    remember({ busy: true, error: undefined });
    try {
      const result = await engine.call<{ commit: string }>(
        keys[2],
        { ...checked.scope, paths: checked.paths, message: message.trim(), revision: checked.status.revision },
        { write: true },
      );
      remember({ confirm: undefined, message: "", receipt: result.commit.slice(0, 10) });
      await changes.refetch();
      void qc.invalidateQueries({
        predicate: ({ queryKey }) =>
          queryKey[0] === engine.vaultId &&
          (queryKey[1] === "homecli.workspaces.gitSummary" || queryKey[1] === "homecli.workspaces.local.gitSummary"),
      });
    } catch (cause) {
      remember({ error: cause instanceof Error ? cause.message : String(cause) });
    } finally {
      remember({ busy: false });
    }
  }

  return (
    <div className="homecli-tools-panel-section">
      <div className="homecli-tools-scope">
        <strong>工作区变更</strong>
        <code title={root}>{root}</code>
      </div>
      {changes.isError ? <p role="alert">{changes.error.message}</p> : null}
      {changes.isFetching && !changes.data ? <p role="status">正在读取变更…</p> : null}
      {receipt ? <p role="status">已提交 {receipt}</p> : null}
      {changes.data ? (
        <div className="homecli-change-branch">
          <GitBranch size={15} aria-hidden />
          <strong>{changes.data.branch || "分离 HEAD"}</strong>
          <div className="homecli-change-actions">
            {writable && changes.data.files.length > 0 ? (
              <Button
                variant="ghost"
                controlSize="compact"
                disabled={changes.isFetching || busy}
                onClick={() => {
                  if (!changes.data) return;
                  remember({
                    error: undefined,
                    confirm: { scope, root, status: changes.data, paths: changes.data.files.map(({ path }) => path) },
                  });
                }}
              >
                提交…
              </Button>
            ) : null}
            <IconButton
              controlSize="compact"
              icon={RotateCw}
              label="刷新"
              disabled={changes.isFetching}
              onClick={() => void changes.refetch()}
            />
          </div>
        </div>
      ) : null}
      <ChangeFileTree
        title="未提交变更"
        compactView
        files={files}
        selected={selected}
        onSelect={(path) => remember({ selected: path })}
        empty={changes.data ? "工作树干净，没有未提交的变更。" : null}
        actions={
          <Button controlSize="micro" icon={GitBranch} onClick={(event) => onOpenGraph(event.currentTarget)}>
            打开图谱
          </Button>
        }
      />
      {file ? (
        diff.isError ? (
          <p role="alert">{diff.error.message}</p>
        ) : diff.data === undefined ? (
          <p role="status">正在读取差异…</p>
        ) : (
          <ReviewDiff
            path={file.path}
            gitPatch={diff.data}
            comparison={{ labels: ["HEAD", "工作树"] }}
            mode="unified"
          />
        )
      ) : null}
      <DialogPresence key={String(writable)}>
        {(presentation) =>
          confirm && writable ? (
            <Dialog
              {...presentation}
              title="确认提交文件"
              onClose={() => {
                if (!busy) remember({ confirm: undefined });
              }}
              error={error}
              actions={
                <>
                  <Button disabled={busy} onClick={() => remember({ confirm: undefined })}>
                    取消
                  </Button>
                  <Button
                    variant="primary"
                    disabled={busy || !confirm.paths.length || !message.trim()}
                    onClick={() => void commit(confirm)}
                  >
                    提交所选 {confirm.paths.length} 个文件
                  </Button>
                </>
              }
            >
              <p>
                {confirm.root} · {confirm.status.branch || "分离 HEAD"}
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
                          remember({
                            confirm: {
                              ...confirm,
                              paths: checked ? [...confirm.paths, path] : confirm.paths.filter((name) => name !== path),
                            },
                          });
                        }}
                      />{" "}
                      {state} {path}
                    </label>
                  </li>
                ))}
              </ul>
              <Field label="提交说明" htmlFor={messageId}>
                <input
                  id={messageId}
                  name="message"
                  value={message}
                  disabled={busy}
                  onChange={(event) => remember({ message: event.target.value })}
                  maxLength={2048}
                  required
                />
              </Field>
            </Dialog>
          ) : null
        }
      </DialogPresence>
    </div>
  );
}
