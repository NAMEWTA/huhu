import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  ActionListItem,
  Badge,
  Button,
  EmptyState,
  controlMotion,
  Dialog,
  DialogPresence,
  IconButton,
  Select,
} from "@huhu/ui";
import { useWorkbenchTimeZone, useEngine, useEngineEvents } from "@huhu/workbench";
import { History, Pin, PinOff } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type UIEvent } from "react";
import { agentById, type AgentId } from "../../shared/catalog.js";
import {
  leaves,
  type SplitDirection,
  type WorkspaceTarget,
  type WorkspaceView,
} from "../../shared/workspace-layout.js";
import { AgentIcon } from "../AgentIcon.js";
import { dropDirection } from "../WorkspaceCanvas.js";
import { HistoryFilters, hasHistoryFilters } from "./HistoryFilters.js";
import { HistoryDetail } from "./HistoryDetail.js";
import {
  verifyLocal,
  collect,
  defaults,
  localInput,
  ordered,
  readTranscript,
  type Catalog,
  type Context,
  type HistoryAction,
  type HistorySelection,
  type Options,
  type Row,
  type Source,
} from "./catalog.js";

export type { HistoryAction, HistorySelection } from "./catalog.js";
type LaunchPlan = {
  tab: () => Promise<void>;
  pane?: () => Promise<void>;
  split?(direction: SplitDirection): Promise<void>;
};
export function historyLaunchPlan(
  view: WorkspaceView,
  leaf: string | undefined,
  start: (target: WorkspaceTarget) => Promise<void>,
): LaunchPlan {
  const plan: LaunchPlan = { tab: () => start({ kind: "tab" }) };
  if (!leaf) return plan;
  for (const tab of view.layout.tabs) {
    const pane = leaves(tab.pane).find((item) => item.id === leaf);
    if (!pane) continue;
    const target = { kind: "leaf" as const, tab: tab.id, leaf };
    if (pane.sessionId) plan.split = (direction) => start({ ...target, direction });
    else plan.pane = () => start(target);
    break;
  }
  return plan;
}
export type HistoryMemory = {
  options: Options;
  scroll: number;
  detail?: string | undefined;
  pane?: string | undefined;
};
export type Preferences = {
  memory?: Map<string, HistoryMemory>;
  paneKey?: string;
  directoryKey?: string;
  onNew?(button: HTMLButtonElement): void;
};
type Props = Context &
  Preferences & {
    machine?: string;
    writable: boolean;
    canLaunch: boolean;
    planLaunch(row: Row, action: HistoryAction, leaf?: string): LaunchPlan | null;
    onLocate?(selection: HistorySelection, owner: Source, signal: AbortSignal): Promise<void>;
  };
type Confirmation = { row: Row; action: HistoryAction; plan: LaunchPlan; checked: boolean };
type Destination = "tab" | "pane" | SplitDirection;

function heading(row: Row, group: Options["group"], sort: Options["sort"], zone: string | null | undefined) {
  if (row.pinned) return "已固定";
  if (group === "project") return row.owner.space.name;
  if (group === "folder") return row.cwd;
  if (group === "agent") return agentById(row.provider)?.displayName;
  if (group === "none") return "";
  const stamp = sort === "first" ? row.sample?.first : row.updatedAt;
  return stamp ? formatVaultInstant(stamp, zone).split(" ")[0] : "日期未知";
}

export function HistoryPanel(props: Props) {
  const engine = useEngine();
  const { space, spaces, checkoutRoot, coreId, desktop, remote, worktrees, directoryKey, memory } = props;
  // The bookmark is not an authorization grant. Rebuild rows and actions for every new scope.
  const scope = JSON.stringify([
    engine.vaultId,
    engine.connectionGeneration,
    { space, spaces, checkoutRoot, coreId, desktop, remote, worktrees },
  ]);
  const saved = directoryKey ? memory?.get(directoryKey) : undefined;
  return <Browser key={scope} {...props} initial={saved ?? { options: defaults, scroll: 0 }} />;
}

function groupedRows(
  catalog: Catalog | undefined,
  filters: Options,
  category: AgentId | "",
  zone: string | null | undefined,
) {
  const sorted = ordered(catalog?.rows ?? [], filters, category);
  const groups = new Map<string, Row[]>();
  for (const row of sorted) {
    const label = heading(row, filters.group, filters.sort, zone);
    const groupKey = row.pinned ? "pinned" : filters.group === "project" ? row.owner.space.id : (label ?? "");
    const bucket = groups.get(groupKey) ?? [];
    bucket.push(row);
    groups.set(groupKey, bucket);
  }
  return [...groups.values()].flat();
}

function detailIdentity(row: Row) {
  const revision = "historyRevision" in row.source ? row.source.historyRevision : row.source.sourceRevision;
  return JSON.stringify([
    row.owner.space.id,
    row.owner.space.revision,
    row.owner.root,
    row.key,
    row.nativeSessionId,
    row.cwd,
    revision,
  ]);
}

function Browser(props: Props & { initial: HistoryMemory }) {
  const { machine = "本机", writable, canLaunch, onLocate, initial, memory, directoryKey, remote } = props;
  const engine = useEngine();
  const { zone } = useWorkbenchTimeZone();
  const [options, setOptions] = useState(initial.options);
  const [reload, setReload] = useState(0);
  const [catalog, setCatalog] = useState<Catalog>();
  const [chosen, setChosen] = useState(initial.pane === props.paneKey ? initial.detail : undefined);
  const [returning, setReturning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const [destination, setDestination] = useState<Destination>("tab");
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const dragging = useRef<Row | null>(null);
  const operation = useRef<AbortController | null>(null);
  const { range, provider, hideEmpty, sort, dialogue, query } = options;
  const search = dialogue ? query.trim() : "";
  const currentRows = groupedRows(catalog, options, provider, zone);
  const entry = chosen ? currentRows.find((row) => detailIdentity(row) === chosen) : undefined;
  const context = useRef<Context>(props);
  const lastScroll = useRef(initial.scroll);
  const restoreList = useRef(true);
  useLayoutEffect(() => {
    if (!catalog) return;
    if (chosen && !entry) setChosen(undefined);
    if (directoryKey)
      memory?.set(directoryKey, { options, scroll: lastScroll.current, detail: entry && chosen, pane: props.paneKey });
    if (!entry && restoreList.current) {
      const viewport = panel.current?.querySelector<HTMLElement>(".homecli-history-results");
      if (viewport) viewport.scrollTop = lastScroll.current;
    }
    restoreList.current = false;
  }, [catalog, entry, chosen, directoryKey, memory, options, props.paneKey]);
  useLayoutEffect(() => () => operation.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const load = () =>
      void collect(
        engine,
        context.current,
        { ...defaults, range, provider, hideEmpty, sort, dialogue, query: search },
        signal,
      )
        .then((page) => {
          if (signal.aborted) return;
          setCatalog(page);
        })
        .catch((failure: unknown) => {
          if (signal.aborted) return;
          setError(failure instanceof Error ? failure.message : String(failure));
        });
    const timer = search ? window.setTimeout(load, 300) : undefined;
    if (!search) load();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [engine, range, provider, reload, hideEmpty, sort, dialogue, search]);

  useEngineEvents((event) => {
    if (remote || event.type !== "entity.changed" || operation.current) return;
    const { kind } = event.payload as { kind?: string };
    if (kind === "homecli-session" || kind === "homecli-catalog") refresh();
  });

  function update(next: Options) {
    if (directoryKey) memory?.set(directoryKey, { options: next, scroll: lastScroll.current });
    setOptions(next);
  }
  function reset() {
    lastScroll.current = 0;
    setChosen(undefined);
    setConfirmation(undefined);
    setError(undefined);
    dragging.current = null;
  }
  function change(value: Partial<Options>) {
    if (operation.current) return;
    const next = { ...options, ...value, limit: 12 };
    reset();
    if (
      next.range !== range ||
      next.provider !== provider ||
      next.sort !== sort ||
      next.hideEmpty !== hideEmpty ||
      next.dialogue !== dialogue ||
      (dialogue && next.query.trim() !== search)
    ) {
      setCatalog(undefined);
    }
    update(next);
  }
  function refresh() {
    if (operation.current) return;
    reset();
    setCatalog(undefined);
    setReload((value) => value + 1);
  }

  async function perform(action: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setError(undefined);
    setBusy(true);
    try {
      await action(controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof Error ? failure.message : String(failure));
        setCatalog(undefined);
        setChosen(undefined);
      }
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        setBusy(false);
      }
    }
  }
  function pin(row: Row) {
    void perform(async (signal) => {
      await verifyLocal(engine, row, signal);
      signal.throwIfAborted();
      const pinned = !row.pinned;
      const local = "historyId" in row.source;
      await engine.call(
        local ? "homecli.history.local.pin" : "homecli.history.pin",
        local ? { ...localInput(row), pinned } : { source: row.source, pinned },
        { write: true, signal },
      );
      if (signal.aborted) return;
      setCatalog(
        (page) => page && { ...page, rows: page.rows.map((item) => (item === row ? { ...item, pinned } : item)) },
      );
      if (!pinned && options.pinned) setChosen(undefined);
    });
  }
  function selectLaunch(row: Row, action: HistoryAction, leaf?: string, direction?: SplitDirection) {
    if (!canLaunch || busy || row.local?.active || row.local?.possiblyActive) return;
    if (row.local && !(action === "resume" ? row.local.canResume : row.local.canFork)) return;
    const plan = props.planLaunch(row, action, leaf);
    if (!plan) {
      setError("无法核对打开位置，请刷新工作区。");
      return;
    }
    if (direction && !plan.split) {
      setError("无法在此处分栏，请拖到标签栏或窗格中心打开新标签页。");
      return;
    }
    setError(undefined);
    setDestination(direction ?? "tab");
    setConfirmation({ row, action, plan, checked: !remote });
  }
  useEffect(() => {
    const workspace = panel.current?.closest<HTMLElement>(".homecli-space-body");
    if (!workspace || !canLaunch) return;
    const drop = (event: DragEvent) => {
      const row = dragging.current;
      if (
        !row ||
        !catalog?.rows.includes(row) ||
        !(event.target instanceof Element) ||
        event.target.closest("[hidden], [inert]")
      )
        return;
      const pane = event.target.closest<HTMLElement>("[data-pane-id]:not([hidden])");
      if (!pane && !event.target.closest('[data-testid="homecli-workspace-tabstrip"]')) return;
      event.preventDefault();
      if (event.type !== "drop") return;
      dragging.current = null;
      const edge = pane && dropDirection(pane.getBoundingClientRect(), event.clientX, event.clientY);
      selectLaunch(row, "resume", pane?.dataset.paneId, edge && edge !== "center" ? edge : undefined);
    };
    workspace.addEventListener("dragover", drop);
    workspace.addEventListener("drop", drop);
    return () => {
      workspace.removeEventListener("dragover", drop);
      workspace.removeEventListener("drop", drop);
    };
  });

  function close() {
    const button = trigger.current;
    // Newer records can push the original button beyond the saved page.
    const index = entry ? currentRows.indexOf(entry) : -1;
    if (index >= options.limit) update({ ...options, limit: Math.ceil((index + 1) / 12) * 12 });
    restoreList.current = true;
    setChosen(undefined);
    setReturning(true);
    requestAnimationFrame(() => {
      if (!button?.isConnected) return;
      button.focus({ preventScroll: true });
      button.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    });
  }
  function renderPanel() {
    const pending = !catalog;
    const filters = options;
    const rows = currentRows;
    const visible = rows.slice(0, filters.limit);
    let group: string | undefined;
    return (
      <>
        <div className="homecli-history-notices">
          {error && <p role="alert">{error}</p>}
          {catalog?.errors.map((failure, index) => (
            <p key={index} role="alert">
              {failure}
            </p>
          ))}
          {!pending && rows.length > 0 && !entry && (
            <small role="status">
              已显示 {visible.length} 条{visible.length < rows.length ? "，可继续加载" : ""}
            </small>
          )}
          {range !== "directory" && <small>仅显示当前机器已授权且可核对的目录。</small>}
          {catalog?.limited && <p role="status">来源已达读取上限，仅列出本次返回的记录。</p>}
          {!!catalog?.skipped && <p data-testid="history-skipped">已跳过 {catalog.skipped} 个不可读取的记录。</p>}
          {pending && !error && <p role="status">正在扫描会话历史…</p>}
        </div>
        {catalog && !rows.length && (
          <div role="status">
            <EmptyState
              icon={History}
              title="当前范围没有匹配的会话。"
              action={
                <div className="homecli-history-actions">
                  {(options.provider || options.query || hasHistoryFilters(options)) && (
                    <Button onClick={() => change({ ...defaults, range })}>清空筛选</Button>
                  )}
                  {props.onNew && canLaunch && (
                    <Button onClick={(event) => props.onNew?.(event.currentTarget)}>新建会话</Button>
                  )}
                </div>
              }
            />
          </div>
        )}
        <ul
          className={returning ? `homecli-history-rows ${controlMotion.detailReturn}` : "homecli-history-rows"}
          aria-busy={pending}
          inert={pending}
        >
          {(entry ? [entry] : visible).map((row) => {
            const selected = row === entry;
            const title = heading(row, filters.group, filters.sort, zone);
            const showHeading = title && group !== title;
            group = title;

            return (
              <ActionListItem key={row.key} data-testid="history-item">
                <Button
                  ref={selected ? trigger : undefined}
                  variant="ghost"
                  type="button"
                  layout="history"
                  aria-expanded={selected}
                  aria-label={`查看记录 ${row.title}`}
                  data-testid="history-view"
                  draggable={
                    canLaunch &&
                    !busy &&
                    !pending &&
                    !row.local?.active &&
                    !row.local?.possiblyActive &&
                    (!row.local || row.local.canResume)
                  }
                  onDragStart={(event) => {
                    dragging.current = row;
                    event.dataTransfer.setData("application/x-huhu-history", "resume");
                  }}
                  onDragEnd={() => {
                    dragging.current = null;
                  }}
                  onClick={(event) => {
                    if (pending) return;
                    if (selected) close();
                    else {
                      lastScroll.current = event.currentTarget.closest(".homecli-history-results")?.scrollTop ?? 0;
                      setReturning(false);
                      setChosen(detailIdentity(row));
                    }
                  }}
                >
                  <AgentIcon id={row.provider} />
                  <strong data-testid="history-title">{row.title || "未命名会话"}</strong>
                  <Badge tone={row.partial ? "warning" : "success"}>
                    {row.local?.active ? "运行中" : row.partial ? "部分" : "完整"}
                  </Badge>
                  <small className="homecli-history-meta">
                    <span title={row.cwd}>
                      {showHeading ? `${title} · ` : ""}
                      {machine} · {agentById(row.provider)?.displayName} · {row.owner.branch ?? row.cwd}
                    </span>
                    <time
                      dateTime={row.updatedAt}
                      title={formatVaultInstant(row.updatedAt, zone, { includeYear: true, seconds: true })}
                    >
                      {formatVaultInstant(row.updatedAt, zone)}
                    </time>
                  </small>
                  {row.sample?.match && <small className="homecli-history-sample">{row.sample.match}</small>}
                </Button>
                <IconButton
                  icon={row.pinned ? PinOff : Pin}
                  label={row.pinned ? `取消固定 ${row.title}` : `固定会话 ${row.title}`}
                  aria-pressed={row.pinned}
                  controlSize="compact"
                  rowAction="on-interaction"
                  data-testid="history-pin"
                  disabled={!writable || busy || pending}
                  onClick={() => pin(row)}
                />
              </ActionListItem>
            );
          })}
        </ul>
        {!entry && visible.length < rows.length && (
          <Button onClick={() => update({ ...options, limit: options.limit + 12 })}>加载更多</Button>
        )}
        {entry && (
          <HistoryDetail
            key={entry.key}
            row={entry}
            machine={machine}
            busy={busy}
            canLaunch={canLaunch}
            canPin={writable}
            close={close}
            pin={() => pin(entry)}
            locate={() => {
              const { source, owner } = entry;
              if ("historyId" in source && onLocate) void perform((signal) => onLocate(source, owner, signal));
            }}
            launch={(action) => selectLaunch(entry, action)}
          />
        )}
      </>
    );
  }

  function rememberScroll(event: UIEvent<HTMLElement>) {
    const target = event.target;
    if (!catalog || entry || !(target instanceof HTMLElement) || !target.classList.contains("homecli-history-results"))
      return;
    lastScroll.current = target.scrollTop;
    const saved = directoryKey && memory?.get(directoryKey);
    if (saved) saved.scroll = target.scrollTop;
  }

  return (
    <section
      ref={panel}
      onScrollCapture={rememberScroll}
      className="homecli-history-section"
      aria-label={remote ? "目标机会话历史" : "本机会话历史"}
      data-testid="homecli-history"
    >
      <HistoryFilters options={options} change={change} refresh={refresh}>
        {renderPanel()}
      </HistoryFilters>
      <DialogPresence>
        {(presentation) => {
          if (!confirmation) return null;
          const { row, action, plan, checked } = confirmation;
          return (
            <Dialog
              {...presentation}
              title={action === "resume" ? "恢复原会话" : "创建会话分支"}
              description={row.title}
              testId="history-launch"
              onClose={() => setConfirmation(undefined)}
              actions={
                <Button
                  variant="primary"
                  disabled={busy || !canLaunch || !checked}
                  onClick={() => {
                    setConfirmation(undefined);
                    void perform(async (signal) => {
                      await verifyLocal(engine, row, signal, action);
                      const data = await readTranscript(engine, row, signal);
                      signal.throwIfAborted();
                      if (data.unavailable) throw new Error("原生来源已变化，请刷新历史。");
                      if (destination === "tab") await plan.tab();
                      else if (destination === "pane") await plan.pane?.();
                      else await plan.split?.(destination);
                    });
                  }}
                >
                  {action === "resume" ? "恢复会话" : "创建分支"}
                </Button>
              }
            >
              <p>
                {machine} · {row.owner.space.name} · {row.nativeSessionId}
              </p>
              <code>{action === "fork" && row.provider === "pi" && !remote ? row.owner.root : row.cwd}</code>
              {remote && (
                <Button aria-pressed={checked} onClick={() => setConfirmation({ ...confirmation, checked: !checked })}>
                  {checked ? "已核对，原会话未运行" : "确认已核对目标机，原会话未运行"}
                </Button>
              )}
              <label>
                打开位置
                <Select
                  value={destination}
                  onChange={(event) => setDestination(event.currentTarget.value as Destination)}
                >
                  <option value="tab">打开新标签页</option>
                  {plan.pane && <option value="pane">在当前空分栏打开</option>}
                  {plan.split && (
                    <>
                      <option value="left">向左分栏</option>
                      <option value="right">向右分栏</option>
                      <option value="up">向上分栏</option>
                      <option value="down">向下分栏</option>
                    </>
                  )}
                </Select>
              </label>
            </Dialog>
          );
        }}
      </DialogPresence>
    </section>
  );
}
