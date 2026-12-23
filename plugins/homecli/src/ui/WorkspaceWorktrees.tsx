import { DialogPresence, Button, Dialog, EmptyState, Field } from "@huhu/ui";
import { host, queryKey, useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { ArrowLeft, FolderOpen, Plus, RefreshCw } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import type { Space } from "../shared/space.js";
import type { Worktree, WorktreeListing, WorktreeLocation } from "../engine/project-worktrees.js";

export function useProjectWorktrees(space: Space | null | undefined, remote: boolean, enabled: boolean) {
  return useCapability<WorktreeListing>(
    remote ? "homecli.workspaces.worktrees" : "homecli.workspaces.local.worktree.list",
    { spaceId: space?.id, spaceRevision: space?.revision },
    { enabled: !!space && enabled },
  );
}

export function worktreeLabel(worktree: Worktree) {
  return worktree.branch ?? (worktree.head ? `分离 HEAD · ${worktree.head.slice(0, 7)}` : "分离 HEAD");
}

export function CheckoutLaunch({
  worktree,
  compact,
  disabled,
  unavailable,
  onLaunch,
}: {
  worktree: Worktree;
  compact: boolean;
  disabled: boolean;
  unavailable?: boolean | undefined;
  onLaunch(trigger: HTMLButtonElement): void;
}) {
  const label = worktreeLabel(worktree);
  const action = (
    <Button icon={Plus} disabled={disabled || unavailable} onClick={(event) => onLaunch(event.currentTarget)}>
      在此工作树启动
    </Button>
  );
  return compact ? (
    <div className="homecli-checkout-landing">
      <strong>{label}</strong>
      <code>{worktree.root}</code>
      {unavailable && <span role="status">工作树目录待核对</span>}
      {action}
    </div>
  ) : (
    <div className="homecli-workspace-empty">
      <EmptyState
        icon={FolderOpen}
        title={unavailable ? "工作树目录待核对" : "这个工作树还没有活跃会话"}
        hint={`${label} · ${worktree.root}`}
        action={action}
      />
    </div>
  );
}

export function worktreeForDirectory<T extends { root: string }>(
  worktrees: readonly T[],
  directory: string | undefined,
) {
  if (!directory) return undefined;
  const pathKey = (value: string) => {
    const normalized = value.replaceAll("\\", "/").replace(/\/+$/u, "");
    return /^[a-z]:/iu.test(normalized) || normalized.startsWith("//") ? normalized.toLowerCase() : normalized;
  };
  const cwd = pathKey(directory);
  let selected: T | undefined;
  for (const worktree of worktrees) {
    const root = pathKey(worktree.root);
    if ((cwd === root || cwd.startsWith(root + "/")) && (!selected || worktree.root.length > selected.root.length))
      selected = worktree;
  }
  return selected;
}

type Removal = { root: string; revision: string; dirty: string[]; unpushed: string[] };

export function WorkspaceWorktrees({
  space,
  machine,
  remote,
  connected,
  writable,
  checkout,
  onOpen,
  onBack,
  onRemoved,
}: {
  space: Space;
  machine: string;
  remote: boolean;
  connected: boolean;
  writable: boolean;
  checkout?: Worktree | undefined;
  onOpen(location: WorktreeLocation): void;
  onBack(): void;
  onRemoved(root: string): void;
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const source = { spaceId: space.id, spaceRevision: space.revision };
  const list = useProjectWorktrees(space, remote, connected);
  const cap = `homecli.workspaces.${remote ? "" : "local."}worktree`;
  const [branch, setBranch] = useState("");
  const [destination, setDestination] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [removal, setRemoval] = useState<Removal>();
  const [ack, setAck] = useState(false);
  const [error, setError] = useState<string>();
  const cancel = useRef<HTMLButtonElement>(null);
  const needsAck = !!(remote && removal && (removal.dirty.length || removal.unpushed.length));

  async function perform(work: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const worktree = checkout?.root;
    void perform(async () => {
      const location = await engine.call<WorktreeLocation>(
        `${cap}.create`,
        {
          ...source,
          ...(remote ? { root: destination } : { dir: destination }),
          ...(worktree && worktree !== space.root && { checkoutRoot: worktree }),
          branch: branch.trim(),
        },
        { write: true },
      );
      qc.setQueryData<WorktreeListing>(
        queryKey(
          engine.vaultId,
          remote ? "homecli.workspaces.worktrees" : "homecli.workspaces.local.worktree.list",
          source,
        ),
        (previous) =>
          previous && {
            ...previous,
            worktrees: [...previous.worktrees.filter(({ root }) => root !== location.worktree.root), location.worktree],
          },
      );
      void list.refetch();
      onOpen(location);
    });
  }

  function closeRemoval() {
    setRemoval(undefined);
    setError(undefined);
  }

  return (
    <section className="homecli-tools-panel-section" aria-label="Git 工作树">
      <div className="row">
        <Button icon={ArrowLeft} disabled={busy} onClick={onBack}>
          返回文件
        </Button>
        <Button icon={RefreshCw} disabled={!connected || busy || list.isFetching} onClick={() => void list.refetch()}>
          刷新 worktree
        </Button>
      </div>
      <p>
        {machine} / <strong>{space.name}</strong> · {checkout ? worktreeLabel(checkout) : "项目工作树"}
        <br />
        <code>{checkout?.root ?? space.root}</code>
      </p>
      {!connected ? <p role="status">目标机离线，工作树待核对。</p> : null}
      {list.isError ? <p role="alert">{list.error.message}</p> : null}
      {!list.data && list.isFetching ? <p role="status">正在读取 Git worktree…</p> : null}
      {writable && list.data ? (
        <form className="hu-form" onSubmit={submit}>
          <Field label="新分支">
            <input aria-label="新分支" value={branch} required onChange={(e) => setBranch(e.currentTarget.value)} />
          </Field>
          {remote ? (
            <Field label="目标绝对目录">
              <input
                aria-label="目标绝对目录"
                value={destination}
                required
                onChange={(e) => setDestination(e.currentTarget.value)}
              />
            </Field>
          ) : (
            <div className="row">
              <Button
                icon={FolderOpen}
                disabled={busy}
                onClick={() =>
                  void perform(async () => {
                    const selected = await host()?.pickOpenPath("directory");
                    if (selected) setDestination(selected);
                  })
                }
              >
                选择空目录
              </Button>
              {destination && <code>{destination}</code>}
            </div>
          )}
          <Button type="submit" icon={Plus} disabled={busy || !destination || !branch.trim()}>
            建立 worktree
          </Button>
        </form>
      ) : null}
      {list.data?.worktrees.map((tree) => (
        <div className="homecli-tools-worktree" key={tree.root}>
          <strong>{worktreeLabel(tree)}</strong>
          <code>{tree.root}</code>
          {tree.availability === "missing" && <span>目录不可用</span>}
          <div className="row">
            <Button
              disabled={!connected || busy || tree.availability !== "available"}
              onClick={() =>
                void perform(async () => {
                  onOpen(
                    await engine.call<WorktreeLocation>(
                      `${cap}.open`,
                      { ...source, root: tree.root },
                      { write: !remote },
                    ),
                  );
                })
              }
            >
              打开工作树
            </Button>
            {writable && !tree.primary && tree.root !== space.root && tree.availability === "available" ? (
              <Button
                disabled={busy}
                onClick={() =>
                  void perform(async () => {
                    setAck(false);
                    setRemoval(await engine.call<Removal>(`${cap}.previewRemove`, { ...source, root: tree.root }));
                  })
                }
              >
                移除…
              </Button>
            ) : null}
          </div>
        </div>
      ))}
      {error && !removal ? <p role="alert">{error}</p> : null}
      <DialogPresence>
        {(presentation) =>
          removal ? (
            <Dialog
              {...presentation}
              title={remote ? "移除 worktree？" : "移除本机 worktree？"}
              error={error}
              busy={busy}
              initialFocusRef={cancel}
              onClose={closeRemoval}
              actions={
                <>
                  <Button ref={cancel} disabled={busy} onClick={closeRemoval}>
                    取消
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busy || (needsAck && !ack) || (!remote && removal.dirty.length > 0)}
                    onClick={() =>
                      void perform(async () => {
                        await engine.call(
                          `${cap}.remove`,
                          { ...source, root: removal.root, revision: removal.revision },
                          { write: true },
                        );
                        onRemoved(removal.root);
                        closeRemoval();
                        await list.refetch();
                      })
                    }
                  >
                    移除 worktree
                  </Button>
                </>
              }
            >
              <p>{removal.root} · 分支保留</p>
              {removal.dirty.length > 0 ? (
                <>
                  <strong>{remote ? "待删除的未提交文件" : "请先提交或移走下列文件"}</strong>
                  <ul>
                    {removal.dirty.map((file) => (
                      <li key={file}>{file}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {removal.unpushed.length > 0 ? (
                <>
                  <strong>未推送提交</strong>
                  <ul>
                    {removal.unpushed.map((commit) => (
                      <li key={commit}>{commit}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {needsAck && (
                <label>
                  <input type="checkbox" checked={ack} onChange={(e) => setAck(e.currentTarget.checked)} />
                  确认以上影响
                </label>
              )}
            </Dialog>
          ) : null
        }
      </DialogPresence>
    </section>
  );
}
