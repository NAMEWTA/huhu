import { useState } from "react";
import type { NativeHistoryProvider, NativeHistoryRow, NativeHistoryWindow } from "@huhu/contracts";
import { Button } from "@huhu/ui";
import { createRequestId, useEngine } from "@huhu/workbench";
import type { MachineTerminalView } from "../shared/machines.js";

const scopeOf = ({ title: _title, cwd: _cwd, updatedAt: _at, pinned: _pinned, ...source }: NativeHistoryRow & { pinned: boolean }) => source;

export function TargetHistory({ target, onTerminal }: { target: { machineId: string; spaceId: string; spaceRevision: number }; onTerminal(view: MachineTerminalView): void }) {
  const engine = useEngine();
  const [provider, setProvider] = useState<NativeHistoryProvider>("codex");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<(NativeHistoryRow & { pinned: boolean })[]>();
  const [limited, setLimited] = useState(false);
  const [selected, setSelected] = useState<NativeHistoryRow & { pinned: boolean }>();
  const [window, setWindow] = useState<NativeHistoryWindow>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function load(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  }

  async function page(row: NonNullable<typeof selected>, cursor?: string) {
    const result = await engine.call<NativeHistoryWindow>("homecli.history.read", { source: scopeOf(row), ...(cursor && { cursor }) });
    setWindow(result);
  }

  const needle = query.trim().toLocaleLowerCase();
  const visible = rows?.filter((row) => `${row.title} ${row.nativeSessionId}`.toLocaleLowerCase().includes(needle));
  return (
    <section aria-label="目标机会话历史" className="homecli-tools-panel-section">
      <form
        className="homecli-hc-machine-form"
        onSubmit={(event) => {
          event.preventDefault();
          void load(async () => {
            setSelected(undefined);
            setWindow(undefined);
            const result = await engine.call<{ entries: NonNullable<typeof rows>; limited: boolean }>("homecli.history.list", { ...target, provider });
            setRows(result.entries);
            setLimited(result.limited);
          });
        }}
      >
        <label className="hu-field">
          历史提供方
          <select className="hu-input" value={provider} onChange={(event) => setProvider(event.target.value as NativeHistoryProvider)}>
            <option value="codex">Codex</option>
            <option value="claude">Claude</option>
            <option value="pi">Pi</option>
          </select>
        </label>
        <Button type="submit" disabled={busy}>
          查询历史
        </Button>
      </form>
      {error ? <p role="alert">{error}</p> : null}
      {limited ? <p role="status">目标资料目录超过此次查询上限。</p> : null}
      {rows && (
        <label>
          筛选历史 <input type="search" className="hu-input" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
      )}
      {visible?.length === 0 ? <p role="status">目标工作区没有找到原生会话。</p> : null}
      {visible?.length ? (
        <ul aria-label="原生会话" className="homecli-tools-tree">
          {visible.map((row) => (
            <li key={row.sourceId}>
              <Button
                disabled={busy}
                aria-pressed={selected?.sourceId === row.sourceId}
                onClick={() =>
                  void load(async () => {
                    setSelected(row);
                    setWindow(undefined);
                    await page(row);
                  })
                }
              >
                {row.pinned ? "已固定 · " : ""}
                {row.title} · {row.nativeSessionId}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {selected ? (
        <section aria-label="原生会话原句">
          <p>
            {selected.cwd} · <time dateTime={selected.updatedAt}>{new Date(selected.updatedAt).toLocaleString("zh-CN")}</time>
          </p>
          <div className="row">
            <Button
              disabled={busy}
              onClick={() =>
                void load(async () => {
                  const pinned = !selected.pinned;
                  await engine.call("homecli.history.pin", { source: scopeOf(selected), pinned }, { write: true });
                  setRows((prior) => prior?.map((row) => (row.sourceId === selected.sourceId ? { ...row, pinned } : row)));
                  setSelected({ ...selected, pinned });
                })
              }
            >
              {selected.pinned ? "取消固定" : "固定会话"}
            </Button>
            {(["resume", "fork"] as const).map((action) => (
              <Button
                key={action}
                disabled={busy || !window || window.state === "missing" || window.state === "changed"}
                onClick={() =>
                  void load(async () => {
                    onTerminal(await engine.call<MachineTerminalView>("homecli.history.launch", { source: scopeOf(selected), action, id: `hc-terminal-${createRequestId()}` }, { write: true }));
                  })
                }
              >
                {action === "resume" ? "在原目录恢复" : "分支为新会话"}
              </Button>
            ))}
          </div>
          {window?.state === "changed" || window?.state === "missing" ? <p role="status">来源已变化，请重新查询历史。</p> : null}
          {window?.state === "partial" ? <p role="status">超出上限或无法解读的记录已省略。</p> : null}
          {window?.fragments.map(({ eventId, quote, role }) => (
            <div key={eventId}>
              <strong>{role === "user" ? "你" : role === "tool" ? "工具回执" : "助手"}</strong>
              <pre>{quote}</pre>
            </div>
          ))}
          {window?.cursor ? (
            <Button disabled={busy} onClick={() => void load(() => page(selected, window.cursor!))}>
              下一页原句
            </Button>
          ) : null}
        </section>
      ) : null}
    </section>
  );
}
