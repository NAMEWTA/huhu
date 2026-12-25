import {
  DASHBOARD_COLUMNS,
  defaultDashboardBoard,
  homeWidgetConfigSchema,
  homeWidgetType,
  type DashboardBoard,
  type DashboardRepairChange,
  type HomeWidgetDefinition,
} from "@huhu/contracts";
import {
  useCrossfadePaneActive,
  FileInput,
  Button,
  Dialog,
  IconButton,
  controlMotion,
  useEdgeLight,
  useRetainedValue,
} from "@huhu/ui";
import { ChevronDown, ChevronUp, Copy, Grip, Minus, Plus, RotateCcw, SlidersHorizontal, Trash2 } from "lucide-react";
import {
  Component,
  useLayoutEffect,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createRequestId } from "../engine-client/client.js";
import { DashboardCatalog } from "./DashboardCatalog.js";
import { DashboardGrid, DASHBOARD_NARROW_WIDTH } from "./DashboardGrid.js";
import {
  appendPlacement,
  movePlacement,
  orderPlacements,
  placementAnnouncement,
  reorderPlacements,
  resizePlacement,
  type Placement,
} from "./dashboard-layout.js";
import type { useDashboard } from "./useDashboard.js";
import "./dashboard.css";

type Instance = DashboardBoard["instances"][number];
type Controller = ReturnType<typeof useDashboard>;
const arrowSteps = new Map<string, readonly [-1 | 0 | 1, -1 | 0 | 1]>([
  ["ArrowLeft", [-1, 0]],
  ["ArrowRight", [1, 0]],
  ["ArrowUp", [0, -1]],
  ["ArrowDown", [0, 1]],
] as const);

function WidgetPlaceholder({ name, message, retry }: { name: string; message: string; retry?: () => void }) {
  return (
    <section className="hu-card">
      <header className="hu-card-head">
        <h2>{name}</h2>
      </header>
      <div className="hu-card-body">
        <p role={retry ? "alert" : "status"}>{message}</p>
      </div>
      {retry ? (
        <footer className="hu-card-foot">
          <Button onClick={retry}>重新加载卡片</Button>
        </footer>
      ) : null}
    </section>
  );
}

class WidgetBoundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? (
      <WidgetPlaceholder name={this.props.name} message="卡片显示失败" retry={() => this.setState({ failed: false })} />
    ) : (
      this.props.children
    );
  }
}

function WidgetContent({
  instance,
  name,
  definition,
  renderWidget,
  unavailableReason,
}: {
  instance: Instance;
  name: string;
  definition: HomeWidgetDefinition | undefined;
  renderWidget: DashboardProps["renderWidget"];
  unavailableReason: DashboardProps["unavailableReason"];
}) {
  if (definition && !homeWidgetConfigSchema(definition).safeParse(instance.config).success) {
    return <WidgetPlaceholder name={name} message="卡片配置待修复" />;
  }
  return renderWidget(instance) ?? <WidgetPlaceholder name={name} message={unavailableReason(instance.widgetType)} />;
}

const repairReasons: Record<DashboardRepairChange["reasons"][number], string> = {
  orphan: "移除未关联卡片的位置记录",
  missing: "为卡片补上位置",
  "size-reset": "恢复推荐尺寸",
  "position-clamped": "移回看板范围",
  collision: "避开其他卡片",
};

interface DashboardProps {
  state: Controller;
  definitions: ReadonlyMap<string, HomeWidgetDefinition>;
  definitionsReady: boolean;
  allowed(type: string): boolean;
  unavailableReason(type: string): string;
  sourceName(owner: string): string;
  renderWidget(instance: Instance): ReactNode;
  configureWidget?(instance: Instance, onChange: (config: Instance["config"]) => void, disabled: boolean): ReactNode;
}

export function Dashboard({
  state,
  definitions,
  definitionsReady,
  allowed,
  unavailableReason,
  sourceName,
  renderWidget,
  configureWidget,
}: DashboardProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [cardSettings, setCardSettings] = useState<string>();
  // Native dialogs restore the invoker. Only removal or loss of write permission needs a fallback.
  const removedSettingsFocus = useRef<string | null | undefined>(undefined);
  const backupPicker = useId();
  const layoutHelp = useId();
  const [feedback, setFeedback] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const initialWidth = Number.parseFloat(getComputedStyle(container).width);
    setWidth(Math.round(Number.isFinite(initialWidth) ? initialWidth : container.clientWidth));
    if (typeof ResizeObserver === "undefined") return;
    let frame: number | undefined;
    const observer = new ResizeObserver(([entry]) => {
      const measured = Math.round(entry?.contentRect.width ?? 0);
      // A hidden dashboard has no box. Keep its last real track width until layout reports a new one.
      if (measured <= 0) return;
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setWidth(measured));
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, []);
  const narrow = width <= DASHBOARD_NARROW_WIDTH;
  const view = state.snapshot.data;
  const editing = state.draft !== undefined;
  const active = useCrossfadePaneActive();
  const wasActive = useRef(active);
  useLayoutEffect(() => {
    const returning = active && !wasActive.current;
    wasActive.current = active;
    if (!returning || !state.resetVisit()) return;
    setAddOpen(false);
    setResetOpen(false);
    setBackupOpen(false);
    setCardSettings(undefined);
    setFeedback("");
  }, [active, state]);
  const locked = state.locked;
  const board = state.draft?.board ?? view?.board;
  const recovery = useRetainedValue(state.recovery);
  const restoring = recovery?.intent.action === "restore";
  const byId = new Map(board?.instances.map((item) => [item.instanceId, item]));
  const layout = orderPlacements(board?.layout ?? []);
  useEdgeLight(containerRef, Boolean(board) && !editing && !backupOpen);
  const items = layout.filter((p) => editing || byId.get(p.instanceId)?.hidden === false);
  const settingsOpen = editing && Boolean(cardSettings && byId.has(cardSettings));
  const settingsCard = useRetainedValue(settingsOpen && cardSettings ? byId.get(cardSettings) : null);
  const settingsPlacement = useRetainedValue(
    settingsOpen ? layout.find((item) => item.instanceId === cardSettings) : null,
  );
  const settingsDefinition = settingsCard && definitions.get(settingsCard.widgetType);
  const settingsLocked = locked || view?.writable !== true;
  const settingsCanCopy = Boolean(
    settingsCard && settingsDefinition?.maxInstances === null && allowed(settingsCard.widgetType),
  );
  const settingsCanEdit = settingsOpen && !settingsLocked;
  const changeSettingsInstance = (patch: Partial<Instance>) => {
    if (settingsCanEdit && settingsCard) changeInstance(settingsCard.instanceId, patch);
  };
  function resizeSettings(size: Pick<Placement, "w" | "h">) {
    if (!settingsCanEdit || !board || !settingsCard || !settingsPlacement || !settingsDefinition) return;
    const candidate = {
      ...settingsPlacement,
      ...size,
      x: Math.min(settingsPlacement.x, DASHBOARD_COLUMNS - size.w),
    };
    changeLayout(resizePlacement(board.layout, candidate, settingsDefinition, narrow), settingsCard.instanceId);
  }
  function openCardSettings(id: string) {
    removedSettingsFocus.current = undefined;
    setCardSettings(id);
  }
  function removeSettingsInstance() {
    if (!settingsCanEdit || !board || !settingsCard) return;
    const id = settingsCard.instanceId;
    const at = layout.findIndex((item) => item.instanceId === id);
    removedSettingsFocus.current = layout[at + 1]?.instanceId ?? layout[at - 1]?.instanceId ?? null;
    state.update({
      ...board,
      instances: board.instances.filter((item) => item.instanceId !== id),
      layout: board.layout.filter((item) => item.instanceId !== id),
    });
    setCardSettings(undefined);
  }
  function resolveSettingsFocus() {
    const root = containerRef.current;
    const id = removedSettingsFocus.current;
    if (!root || (id === undefined && !settingsLocked)) return null;
    if (id) {
      const adjacent = [...root.querySelectorAll<HTMLElement>("[data-instance-id]")].find(
        (tile) => tile.dataset["instanceId"] === id,
      );
      const control = adjacent?.querySelector<HTMLElement>("[data-dashboard-settings-trigger]:not(:disabled)");
      if (control) return control;
    }
    return (
      root.querySelector<HTMLElement>('[data-testid="home-dashboard-add"]:not(:disabled)') ??
      root.querySelector<HTMLElement>('[data-testid="home-dashboard-cancel"]:not(:disabled)')
    );
  }

  const label = (instance: Instance) =>
    instance.title || definitions.get(instance.widgetType)?.title || instance.widgetType;
  const changeLayout = (next: Placement[] | undefined, id: string) => {
    if (!board || !editing || locked) return;
    if (!next) {
      setFeedback("已到达看板的位置或尺寸边界。");
      return;
    }
    const placed = next.find(({ instanceId }) => instanceId === id);
    const instance = byId.get(id);
    if (placed && instance) setFeedback(placementAnnouncement(label(instance), placed));
    state.update({ ...board, layout: next });
  };
  function adjustCard(
    event: KeyboardEvent<HTMLButtonElement>,
    placement: Placement,
    definition: HomeWidgetDefinition | undefined,
  ) {
    const step = arrowSteps.get(event.key);
    if (!board || !step || event.altKey || event.ctrlKey || event.metaKey) return;
    const [dx, dy] = step;
    // Plain arrows in the single column reorder through the sortable handle, which owns that key path.
    if (event.shiftKey ? !definition : narrow) return;
    event.preventDefault();
    const next =
      event.shiftKey && definition
        ? resizePlacement(board.layout, { ...placement, w: placement.w + dx, h: placement.h + dy }, definition, narrow)
        : movePlacement(board.layout, { ...placement, x: placement.x + dx, y: placement.y + dy });
    changeLayout(next, placement.instanceId);
    const tile = event.currentTarget.closest(".hu-dashboard-tile");
    if (next && tile)
      requestAnimationFrame(() => {
        if (tile.contains(tile.ownerDocument.activeElement))
          tile.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
  }
  const sorting = {
    labelFor: (id: string) => {
      const instance = byId.get(id);
      return instance ? label(instance) : id;
    },
    onReorder: (ids: string[]) => {
      if (!board || !editing || locked) return;
      const next = reorderPlacements(board.layout, ids);
      if (next) state.update({ ...board, layout: next });
    },
    onAnnounce: setFeedback,
    announcements: {
      moved: (name: string, position: number, count: number, move: { id: string }, ids: readonly string[]) => {
        const placed = board && reorderPlacements(board.layout, ids)?.find(({ instanceId }) => instanceId === move.id);
        return placed ? placementAnnouncement(name, placed) : `${name}，第 ${position} 项，共 ${count} 项。`;
      },
    },
  };
  const changeInstance = (id: string, patch: Partial<Instance>) => {
    if (!board) return;
    state.update({
      ...board,
      instances: board.instances.map((item) => (item.instanceId === id ? { ...item, ...patch } : item)),
    });
  };
  function insert(instance: Instance, size: { w: number; h: number }) {
    if (!board || locked) return;
    const placement = appendPlacement(board.layout, { instanceId: instance.instanceId, w: size.w, h: size.h });
    state.update({ ...board, instances: [...board.instances, instance], layout: [...board.layout, placement] });
    setAddOpen(false);
  }
  function add(definition: HomeWidgetDefinition) {
    const widgetType = homeWidgetType(definition.owner, definition.id);
    if (!allowed(widgetType)) return;
    const instanceId = createRequestId();
    insert({ instanceId, widgetType, config: definition.defaultConfig, hidden: false }, definition.defaultSize);
  }
  function openCatalog() {
    if (locked || !definitionsReady || !view?.writable) return;
    if (!editing) state.start();
    setAddOpen(true);
  }
  function resetDraft() {
    if (!state.draft || locked || !definitionsReady) return;
    const defaults = defaultDashboardBoard();
    const instances = defaults.instances.filter((item) => allowed(item.widgetType));
    const ids = new Set(instances.map((item) => item.instanceId));
    state.update({
      ...state.draft.board,
      instances,
      layout: defaults.layout.filter((item) => ids.has(item.instanceId)),
    });
    setFeedback("草稿已恢复为默认布局。");
    setResetOpen(false);
  }
  const list = (current: DashboardBoard) => {
    const instances = new Map(current.instances.map((item) => [item.instanceId, item]));
    return (
      <ul>
        {orderPlacements(current.layout).map((item) => (
          <li key={item.instanceId}>
            {label(instances.get(item.instanceId)!)} · 第 {item.x + 1} 列，第 {item.y + 1} 行 · {item.w} × {item.h}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div ref={containerRef} className="hu-dashboard" data-testid="home-dashboard">
      <div className="hu-dashboard-feedback" role="status">
        {state.notice?.text ?? feedback}
        {state.notice?.action ? (
          <Button disabled={state.busy} onClick={() => void state.checkLatest()}>
            {state.notice.action === "compare" ? "对照最新版本" : "核对已提交布局"}
          </Button>
        ) : null}
      </div>
      {state.snapshot.isError ? (
        <p role="alert">
          无法读取首页布局。<Button onClick={() => void state.snapshot.refetch()}>重试</Button>
        </p>
      ) : null}
      {view && !view.writable ? (
        <div className="row">
          <p className="hu-hint-text">
            {view.source === "stored" || view.source === "default"
              ? "当前资料库为只读。"
              : view.source === "unrecognized"
                ? "当前版本无法识别布局格式。正在显示默认布局，布局原件已保留。"
                : "无法读取现有布局，正在显示默认布局。布局原件已保留。"}
          </p>
          {view.source === "invalid" ? (
            <Button onClick={() => void state.previewRecovery({ action: "repair" })} disabled={locked || editing}>
              预览布局修复
            </Button>
          ) : null}
        </div>
      ) : null}
      {view?.source === "invalid" && !editing ? (
        <div className="row hu-dashboard-toolbar">
          <Button onClick={() => setBackupOpen(true)} disabled={locked}>
            恢复布局备份
          </Button>
        </div>
      ) : null}
      {editing ? (
        <>
          <div className="row hu-dashboard-toolbar">
            <Button
              icon={Plus}
              data-testid="home-dashboard-add"
              onClick={openCatalog}
              disabled={locked || !definitionsReady || !view?.writable}
            >
              添加卡片
            </Button>
            {view?.source === "stored" ? (
              <Button onClick={() => void state.saveBackup()} disabled={locked}>
                备份布局
              </Button>
            ) : null}
            <Button onClick={() => setBackupOpen(true)} disabled={locked}>
              恢复布局备份
            </Button>
            <Button onClick={() => setResetOpen(true)} disabled={locked || !definitionsReady}>
              恢复默认布局
            </Button>
            <span className="hu-flex-fill" />
            <Button data-testid="home-dashboard-cancel" onClick={state.cancel} disabled={locked && !state.retry}>
              取消编辑
            </Button>
            <Button
              variant="primary"
              data-testid="home-dashboard-save"
              onClick={() => void state.save()}
              disabled={state.busy || (locked && !state.retry) || !state.dirty}
            >
              保存布局
            </Button>
          </div>
          <p id={layoutHelp} className="hu-hint-text hu-dashboard-layout-help">
            {narrow
              ? "触屏长按手柄、鼠标拖动手柄，或用上移、下移按钮和手柄上的上下方向键调整顺序。"
              : "拖动手柄移动，拖动右下角缩放。聚焦手柄后可按方向键移动。"}
            按 Shift 加方向键调整尺寸。
          </p>
        </>
      ) : null}
      {width > 0 && board && (
        <DashboardGrid
          width={width}
          narrow={narrow}
          items={items}
          editable={editing && !locked}
          definitionFor={(id) => {
            const instance = byId.get(id);
            return instance ? definitions.get(instance.widgetType) : undefined;
          }}
          onChange={changeLayout}
          onCancel={() => setFeedback("已取消卡片调整。")}
          sorting={sorting}
          renderTile={(p, sort) => {
            const instance = byId.get(p.instanceId)!;
            const definition = definitions.get(instance.widgetType);
            const name = label(instance);
            const controls = editing ? (
              <div className="hu-dashboard-card-controls">
                <IconButton
                  icon={Grip}
                  controlSize="micro"
                  {...sort?.handleProps}
                  variant="drag"
                  data-dashboard-drag=""
                  disabled={locked}
                  label={`移动 ${name}`}
                  aria-describedby={layoutHelp}
                  aria-keyshortcuts={`${narrow ? "" : "ArrowLeft ArrowRight "}ArrowUp ArrowDown${definition ? " Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown" : ""}`}
                  onKeyDown={(event) => {
                    adjustCard(event, p, definition);
                    if (!event.defaultPrevented) sort?.handleProps.onKeyDown(event);
                  }}
                />
                {sort ? (
                  <>
                    <IconButton
                      controlSize="micro"
                      icon={ChevronUp}
                      {...sort.moveUpProps}
                      disabled={locked || sort.moveUpProps.disabled}
                      label={`上移 ${name}`}
                    />
                    <IconButton
                      controlSize="micro"
                      icon={ChevronDown}
                      {...sort.moveDownProps}
                      disabled={locked || sort.moveDownProps.disabled}
                      label={`下移 ${name}`}
                    />
                  </>
                ) : null}
                {instance.hidden ? <span className="hu-dashboard-hidden-name">{name}</span> : null}
                <label className="row">
                  <input
                    type="checkbox"
                    checked={instance.hidden}
                    disabled={locked}
                    onChange={(event) => changeInstance(p.instanceId, { hidden: event.target.checked })}
                  />
                  隐藏
                </label>
                <IconButton
                  controlSize="micro"
                  icon={SlidersHorizontal}
                  data-dashboard-settings-trigger=""
                  disabled={settingsLocked}
                  label={`设置 ${name}`}
                  onClick={() => openCardSettings(p.instanceId)}
                />
              </div>
            ) : null;
            return (
              <div
                key={p.instanceId}
                className={`hu-dashboard-tile ${controlMotion.transform}`}
                data-edge-light=""
                data-instance-id={p.instanceId}
                {...sort?.itemProps}
              >
                {controls}
                {!instance.hidden ? (
                  <div className="hu-dashboard-widget" inert={editing}>
                    <WidgetBoundary key={instance.widgetType} name={name}>
                      <WidgetContent
                        instance={instance}
                        name={name}
                        definition={definition}
                        renderWidget={renderWidget}
                        unavailableReason={unavailableReason}
                      />
                    </WidgetBoundary>
                  </div>
                ) : null}
              </div>
            );
          }}
        />
      )}
      {view && items.length === 0 ? (
        <div className="row">
          <p className="hu-hint-text">
            首页尚未显示任何卡片。{view.writable && !definitionsReady && "小组件目录尚未就绪，暂时无法编辑。"}
          </p>
          {view.writable && !editing ? (
            <Button onClick={openCatalog} disabled={locked || !definitionsReady}>
              添加首个小组件
            </Button>
          ) : null}
        </div>
      ) : null}
      <Dialog
        open={settingsOpen}
        title={settingsCard ? `设置 ${label(settingsCard)}` : "卡片设置"}
        description="设置仅更新看板草稿；关闭后可继续编辑，保存布局才会提交。"
        testId="home-dashboard-card-settings"
        layout="form"
        resolveReturnFocus={resolveSettingsFocus}
        onClose={() => setCardSettings(undefined)}
        actions={
          <Button variant="primary" onClick={() => setCardSettings(undefined)}>
            完成
          </Button>
        }
      >
        {settingsCard && settingsPlacement ? (
          <div className="hu-dashboard-card-settings-groups">
            <fieldset className="hu-dashboard-card-settings-group">
              <legend>标题</legend>
              <label className="hu-field">
                <span className="hu-field-label">卡片标题</span>
                <input
                  aria-label="卡片标题"
                  placeholder={settingsDefinition?.title ?? "卡片标题"}
                  value={settingsCard.title ?? ""}
                  disabled={!settingsCanEdit}
                  onChange={(event) => changeSettingsInstance({ title: event.target.value })}
                />
              </label>
            </fieldset>
            <fieldset className="hu-dashboard-card-settings-group">
              <legend>插件配置</legend>
              {allowed(settingsCard.widgetType) ? (
                (configureWidget?.(settingsCard, (config) => changeSettingsInstance({ config }), !settingsCanEdit) ?? (
                  <p className="hu-hint-text">此卡片没有额外的插件设置。</p>
                ))
              ) : (
                <p className="hu-hint-text">{unavailableReason(settingsCard.widgetType)}</p>
              )}
            </fieldset>
            <fieldset className="hu-dashboard-card-settings-group">
              <legend>卡片尺寸</legend>
              <div className="hu-dashboard-card-settings-body">
                <p className="hu-hint-text">
                  当前尺寸：
                  <output data-testid="home-dashboard-card-size">
                    {settingsPlacement.w} × {settingsPlacement.h}
                  </output>
                  {narrow ? "（窄屏仍以单列显示）" : ""}
                </p>
                {settingsDefinition ? (
                  <div className="hu-dashboard-card-settings-row">
                    <Button
                      icon={Minus}
                      disabled={!settingsCanEdit || settingsPlacement.w <= settingsDefinition.minSize.w}
                      onClick={() => resizeSettings({ w: settingsPlacement.w - 1, h: settingsPlacement.h })}
                    >
                      缩小宽度
                    </Button>
                    <Button
                      icon={Plus}
                      disabled={
                        !settingsCanEdit ||
                        settingsPlacement.w >= Math.min(settingsDefinition.maxSize.w, DASHBOARD_COLUMNS)
                      }
                      onClick={() => resizeSettings({ w: settingsPlacement.w + 1, h: settingsPlacement.h })}
                    >
                      增大宽度
                    </Button>
                    <Button
                      icon={RotateCcw}
                      disabled={!settingsCanEdit}
                      onClick={() => resizeSettings(settingsDefinition.defaultSize)}
                    >
                      恢复推荐尺寸
                    </Button>
                  </div>
                ) : null}
              </div>
            </fieldset>
            <fieldset className="hu-dashboard-card-settings-group" data-testid="home-dashboard-card-common">
              <legend>常用操作</legend>
              {settingsCanCopy ? (
                <div className="hu-dashboard-card-settings-row">
                  <Button
                    icon={Copy}
                    disabled={!settingsCanEdit}
                    onClick={() => {
                      if (!settingsCanEdit || !settingsCanCopy) return;
                      insert(
                        {
                          ...settingsCard,
                          instanceId: createRequestId(),
                          config: structuredClone(settingsCard.config),
                        },
                        settingsPlacement,
                      );
                      setCardSettings(undefined);
                    }}
                  >
                    复制卡片
                  </Button>
                </div>
              ) : (
                <p className="hu-hint-text">此卡片当前不可复制。</p>
              )}
            </fieldset>
            <fieldset
              className="hu-dashboard-card-settings-group hu-dashboard-card-settings-danger"
              data-testid="home-dashboard-card-danger"
            >
              <legend>移除实例</legend>
              <div className="hu-dashboard-card-settings-body">
                <p className="hu-hint-text">只移除这张卡片，不删除原来的业务对象；取消编辑可恢复整板。</p>
                <div className="hu-dashboard-card-settings-row">
                  <Button icon={Trash2} variant="danger" disabled={!settingsCanEdit} onClick={removeSettingsInstance}>
                    移除卡片
                  </Button>
                </div>
              </div>
            </fieldset>
          </div>
        ) : null}
      </Dialog>
      {board && (
        <DashboardCatalog
          open={addOpen && editing}
          definitions={definitions}
          instances={board.instances}
          allowed={allowed}
          unavailableReason={unavailableReason}
          sourceName={sourceName}
          onAdd={add}
          onRestore={(instance) => {
            if (locked || !allowed(instance.widgetType)) return;
            changeInstance(instance.instanceId, { hidden: false });
            setAddOpen(false);
          }}
          onClose={() => setAddOpen(false)}
        />
      )}
      <Dialog
        open={backupOpen && (editing || view?.source === "invalid")}
        title="选择布局备份"
        onClose={() => setBackupOpen(false)}
      >
        <label htmlFor={backupPicker}>布局备份文件（JSON）</label>
        <FileInput
          id={backupPicker}
          accept="application/json,.json"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (!file) return;
            setBackupOpen(false);
            void state.previewBackup(file);
          }}
        />
      </Dialog>
      <Dialog
        open={state.recovery !== undefined}
        wide
        title={restoring ? "预览备份布局" : "预览布局修复"}
        onClose={state.closeRecovery}
        actions={
          <>
            <Button autoFocus disabled={state.busy} onClick={state.closeRecovery}>
              保留原样
            </Button>
            <Button
              variant="primary"
              loading={state.busy}
              disabled={!state.recovery?.preview.writable}
              onClick={state.confirmRecovery}
            >
              {restoring ? "确认恢复" : "确认修复"}
            </Button>
          </>
        }
        busy={state.busy}
      >
        {recovery ? (
          <>
            <p>
              {recovery.preview.writable
                ? restoring
                  ? "确认后会保存这份布局，并替换当前布局草稿。"
                  : "确认后将另存布局原件，再保存以下调整。"
                : "当前资料库为只读，可以查看预计布局。"}
            </p>
            {recovery.preview.changes.length ? (
              <ul>
                {recovery.preview.changes.map((change) => {
                  const instance =
                    recovery.preview.board.instances.find(({ instanceId }) => instanceId === change.instanceId) ??
                    byId.get(change.instanceId);
                  return (
                    <li key={change.instanceId}>
                      <strong>{instance ? label(instance) : "已移除的卡片"}</strong> ·{" "}
                      {change.reasons.map((reason) => repairReasons[reason]).join("、")}
                      {change.after
                        ? `（第 ${change.after.x + 1} 列，第 ${change.after.y + 1} 行 · ${change.after.w} × ${change.after.h}）`
                        : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <h3>{restoring ? "备份中的布局" : "修复后的布局"}</h3>
            {list(recovery.preview.board)}
          </>
        ) : null}
      </Dialog>
      <Dialog
        open={resetOpen && editing}
        title="恢复默认布局"
        onClose={() => setResetOpen(false)}
        actions={
          <>
            <Button autoFocus onClick={() => setResetOpen(false)}>
              返回草稿
            </Button>
            <Button variant="primary" onClick={resetDraft} disabled={locked || !definitionsReady}>
              恢复草稿默认布局
            </Button>
          </>
        }
      >
        <p>当前草稿中的自定义卡片和布局将被替换。保存布局后才会提交变更。</p>
      </Dialog>
      <Dialog
        open={Boolean(state.latest && state.draft)}
        wide
        title="对照最新布局"
        description="保留草稿后，下一次保存会提交当前草稿的完整布局。"
        onClose={state.closeCompare}
        actions={
          <>
            <Button onClick={state.closeCompare}>返回草稿</Button>
            <Button onClick={() => state.resolveCompare(true)}>采用最新布局</Button>
            <Button
              variant="primary"
              disabled={state.locked || !state.latest?.writable}
              onClick={() => state.resolveCompare(false)}
            >
              以此版本为基准保留草稿
            </Button>
          </>
        }
      >
        {state.latest && state.draft ? (
          <div className="hu-dashboard-compare">
            <section>
              <h3>最新布局</h3>
              {list(state.latest.board)}
            </section>
            <section>
              <h3>当前草稿</h3>
              {list(state.draft.board)}
            </section>
          </div>
        ) : null}
      </Dialog>
      <Dialog
        open={Boolean(state.leaving)}
        title={state.leaving?.request.reason === "window" ? "关闭窗口前处理看板草稿" : "离开前处理看板草稿"}
        onClose={() => void state.chooseLeave("stay")}
        actions={
          <>
            <Button disabled={state.busy} onClick={() => void state.chooseLeave("stay")}>
              继续编辑
            </Button>
            <Button disabled={state.busy} onClick={() => void state.chooseLeave("discard")}>
              放弃并离开
            </Button>
            <Button
              variant="primary"
              disabled={state.busy}
              data-testid="home-dashboard-save-leave"
              onClick={() => void state.chooseLeave("save")}
            >
              保存并离开
            </Button>
          </>
        }
      >
        <p>{state.busy ? "正在保存布局…" : "当前资料库的布局还未保存。"}</p>
      </Dialog>
    </div>
  );
}
