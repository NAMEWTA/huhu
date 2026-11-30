import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Dialog } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import type { MachineStatus, MachineTerminalView } from "../shared/machines.js";
import type { Space } from "../shared/space.js";
import type { WorkspaceView } from "../shared/workspace-layout.js";
import { TargetWorkspaceCanvas } from "./TargetWorkspaceCanvas.js";
import { TargetHistory } from "./TargetHistory.js";

type Files = { directory: string; entries: { name: string; path: string; directory: boolean }[]; truncated: boolean };
type Changes = { files: { path: string; state: string }[]; branch: string; revision: string };
type Tree = { root: string; branch: string | null; primary: boolean };
type Removal = { root: string; dirty: string[]; unpushed: string[]; revision: string };

export function TargetWorkspacePanel({ machine, onTerminal }: { machine: MachineStatus; onTerminal(view: MachineTerminalView): void }) {
  const engine = useEngine();
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [rebind, setRebind] = useState<Space>();
  const [active, setActive] = useState<Space>();
  const [view, setView] = useState<WorkspaceView>();
  const [cli, setCli] = useState<{ provider: string; path: string | null }[]>([]);
  const [files, setFiles] = useState<Files>();
  const [changes, setChanges] = useState<Changes>();
  const [trees, setTrees] = useState<Tree[]>();
  const [selected, setSelected] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [preview, setPreview] = useState<{ title: string; text: string }>();
  const [removal, setRemoval] = useState<Removal>();
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const inflight = useRef(false);
  const selectedScope = useRef<{ id: string; revision: number } | null>(null);
  const lastConnection = useRef(machine.state);
  const activeId = active?.id;
  const activeRevision = active?.revision;
  const scope = active ? { spaceId: active.id, spaceRevision: active.revision } : undefined;

  useEffect(() => {
    const signal = new AbortController();
    void engine
      .call<Space[]>("homecli.workspaces.list", { machineId: machine.id }, { signal: signal.signal })
      .then(setSpaces)
      .catch((cause: unknown) => {
        if (!signal.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause));
      });
    return () => signal.abort();
  }, [engine, machine.id]);

  useEffect(() => {
    const reconnect = lastConnection.current !== "connected" && machine.state === "connected";
    lastConnection.current = machine.state;
    if (!reconnect || !activeId || !activeRevision) return;
    const controller = new AbortController();
    const input = { spaceId: activeId, spaceRevision: activeRevision };
    void engine
      .call<WorkspaceView>("homecli.layout.get", input, { signal: controller.signal })
      .then((latest) => {
        if (!controller.signal.aborted) setView((previous) => (previous?.spaceId === latest.spaceId && previous.version > latest.version ? previous : latest));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [activeId, activeRevision, engine, machine.state]);

  async function action(work: () => Promise<void>) {
    if (inflight.current) return;
    inflight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  }

  async function selectSpace(space: Space) {
    selectedScope.current = space;
    setActive(space);
    setView(undefined);
    setCli([]);
    setFiles(undefined);
    setChanges(undefined);
    setTrees(undefined);
    setSelected([]);
    setPreview(undefined);
    setShowHistory(false);
    const input = { spaceId: space.id, spaceRevision: space.revision };
    setView(await engine.call<WorkspaceView>("homecli.layout.get", input));
    setCli(await engine.call<typeof cli>("homecli.workspaces.cli", input));
  }

  async function acceptSpace(space: Space) {
    setSpaces((previous) => [...previous.filter((item) => item.id !== space.id), space]);
    setRebind(undefined);
    await selectSpace(space);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void action(async () =>
      acceptSpace(await engine.call<Space>("homecli.workspaces.save", { machineId: machine.id, ...(rebind && { id: rebind.id, revision: rebind.revision }), name: data.get("name"), directory: data.get("directory") }, { write: true })),
    );
  }

  function acceptView(next: WorkspaceView) {
    if (!scope || selectedScope.current?.id !== scope.spaceId || selectedScope.current.revision !== scope.spaceRevision) return;
    setView(next);
  }

  function hideView() {
    if (!scope || selectedScope.current?.id !== scope.spaceId || selectedScope.current.revision !== scope.spaceRevision) return;
    selectedScope.current = null;
    setActive(undefined);
    setView(undefined);
  }

  function openFiles(directory: string) {
    if (scope) void action(async () => setFiles(await engine.call<Files>("homecli.workspaces.files", { ...scope, directory })));
  }

  function file(path: string) {
    if (!scope) return;
    void action(async () => {
      const response = await engine.call<{ kind: "text"; text: string } | { kind: "unsupported"; reason: string }>("homecli.workspaces.file", { ...scope, path });
      setPreview({ title: path, text: response.kind === "text" ? response.text : response.reason === "size" ? "文件超过预览上限。" : "二进制或编码不受支持。" });
    });
  }

  async function loadChanges() {
    if (!scope) return;
    setChanges(await engine.call<Changes>("homecli.workspaces.changes", scope));
    setSelected([]);
  }

  function commit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!scope || !changes?.revision || !selected.length) return;
    void action(async () => {
      await engine.call("homecli.workspaces.commit", { ...scope, paths: selected, message: data.get("message"), revision: changes.revision }, { write: true });
      await loadChanges();
    });
  }

  async function loadTrees() {
    if (scope) setTrees(await engine.call<Tree[]>("homecli.workspaces.worktrees", scope));
  }

  function createTree(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scope) return;
    const data = new FormData(event.currentTarget);
    void action(async () => acceptSpace(await engine.call<Space>("homecli.workspaces.worktree.create", { ...scope, root: data.get("root"), branch: data.get("branch") }, { write: true })));
  }

  return (
    <section aria-label={`${machine.name} 工作区`}>
      <h3>{machine.name} 工作区</h3>
      {error ? <p role="alert">{error}</p> : null}
      <form aria-label="新建目标工作区" className="homecli-hc-machine-form" onSubmit={save}>
        <label className="hu-field">
          工作区名称
          <input key={rebind?.id} className="hu-input" name="name" defaultValue={rebind?.name} required />
        </label>
        <label className="hu-field">
          目标绝对目录
          <input className="hu-input" name="directory" required />
        </label>
        <Button disabled={busy || machine.state !== "connected"} type="submit">
          {rebind ? "重新绑定工作区" : "新建工作区"}
        </Button>
      </form>
      <ul aria-label="已绑定的目录">
        {spaces.map((space) => (
          <li key={space.id}>
            <Button disabled={busy} aria-pressed={space.id === active?.id} onClick={() => (space.binding?.status === "needs-binding" ? setRebind(space) : void action(() => selectSpace(space)))}>
              {space.name} · {space.root || "待绑定"}
            </Button>
          </li>
        ))}
      </ul>
      {scope ? (
        <>
          <div className="row">
            <Button disabled={busy} onClick={() => openFiles("")}>
              文件
            </Button>
            <Button disabled={busy} onClick={() => void action(loadChanges)}>
              更改
            </Button>
            <Button disabled={busy} onClick={() => void action(loadTrees)}>
              Worktree
            </Button>
            <Button aria-expanded={showHistory} onClick={() => setShowHistory(!showHistory)}>
              会话历史
            </Button>
          </div>
          {view && <TargetWorkspaceCanvas key={`${scope.spaceId}:${scope.spaceRevision}`} scope={scope} view={view} onView={acceptView} onHide={hideView} cli={cli} connected={machine.state === "connected"} />}
        </>
      ) : null}
      {scope && showHistory ? <TargetHistory key={scope.spaceId} target={{ machineId: machine.id, ...scope }} onTerminal={onTerminal} /> : null}
      {files ? (
        <section aria-label="目标文件">
          {files.directory ? (
            <Button disabled={busy} onClick={() => openFiles(files.directory.split("/").slice(0, -1).join("/"))}>
              上一层
            </Button>
          ) : null}
          <ul>
            {files.entries.map((entry) => (
              <li key={entry.path}>
                <Button disabled={busy} onClick={() => (entry.directory ? openFiles(entry.path) : file(entry.path))}>
                  {entry.name}
                  {entry.directory ? "/" : ""}
                </Button>
              </li>
            ))}
          </ul>
          {files.truncated ? <p role="status">目录条目超过显示上限。</p> : null}
        </section>
      ) : null}
      {changes && scope ? (
        <form aria-label="提交 Git 变更" className="homecli-hc-machine-form" onSubmit={commit}>
          <p>
            {machine.name} · {active?.root} · {changes.branch || "分离 HEAD"}
          </p>
          <ul>
            {changes.files.map(({ path, state }) => (
              <li key={path}>
                <label>
                  <input type="checkbox" checked={selected.includes(path)} onChange={({ target }) => setSelected((items) => (target.checked ? [...items, path] : items.filter((value) => value !== path)))} /> {state} {path}
                </label>
                <Button disabled={busy} onClick={() => void action(async () => setPreview({ title: path, text: await engine.call<string>("homecli.workspaces.diff", { ...scope, path, revision: changes.revision }) }))}>
                  查看差异
                </Button>
              </li>
            ))}
          </ul>
          <label className="hu-field">
            提交说明
            <input className="hu-input" name="message" required />
          </label>
          <Button disabled={busy || selected.length === 0} type="submit">
            提交所选 {selected.length} 个文件
          </Button>
        </form>
      ) : null}
      {trees && scope ? (
        <section aria-label="目标 Worktree">
          <ul>
            {trees.map((tree) => (
              <li key={tree.root}>
                {tree.root} · {tree.branch}
                <Button disabled={busy} onClick={() => void action(async () => acceptSpace(await engine.call<Space>("homecli.workspaces.worktree.open", { ...scope, root: tree.root }, { write: true })))}>
                  打开
                </Button>
                {!tree.primary ? (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void action(async () => {
                        setConfirmRemoval(false);
                        setRemoval(await engine.call<Removal>("homecli.workspaces.worktree.previewRemove", { ...scope, root: tree.root }));
                      })
                    }
                  >
                    移除
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          <form className="homecli-hc-machine-form" aria-label="创建目标 Worktree" onSubmit={createTree}>
            <label className="hu-field">
              Worktree 目标目录
              <input className="hu-input" name="root" required />
            </label>
            <label className="hu-field">
              新建分支
              <input className="hu-input" name="branch" required />
            </label>
            <Button disabled={busy} type="submit">
              创建 Worktree
            </Button>
          </form>
        </section>
      ) : null}
      {preview ? (
        <section aria-label={preview.title}>
          <Button onClick={() => setPreview(undefined)}>关闭预览</Button>
          <pre>{preview.text}</pre>
        </section>
      ) : null}
      <Dialog open={removal !== undefined} title="移除目标 Worktree" error={error} onClose={() => setRemoval(undefined)}>
        {removal && scope ? (
          <>
            <p>
              {machine.name} · {removal.root}
            </p>
            <p>未提交文件</p>
            <ul>
              {removal.dirty.map((path) => (
                <li key={path}>{path}</li>
              ))}
            </ul>
            <p>未推送提交</p>
            <ul>
              {removal.unpushed.map((commit) => (
                <li key={commit}>{commit}</li>
              ))}
            </ul>
            <label>
              <input type="checkbox" checked={confirmRemoval} onChange={(event) => setConfirmRemoval(event.target.checked)} /> 确认移除该目录及其中的未提交文件
            </label>
            <Button onClick={() => setRemoval(undefined)}>取消</Button>
            <Button
              disabled={busy || !confirmRemoval}
              onClick={() =>
                void action(async () => {
                  await engine.call("homecli.workspaces.worktree.remove", { ...scope, root: removal.root, revision: removal.revision }, { write: true });
                  setRemoval(undefined);
                  setSpaces(await engine.call<Space[]>("homecli.workspaces.list", { machineId: machine.id }));
                  if (active?.root === removal.root) {
                    hideView();
                    setTrees(undefined);
                    setFiles(undefined);
                    setPreview(undefined);
                  } else await loadTrees();
                })
              }
            >
              确认移除
            </Button>
          </>
        ) : null}
      </Dialog>
    </section>
  );
}
