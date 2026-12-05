import * as Popover from "@radix-ui/react-popover";
import * as RovingFocus from "@radix-ui/react-roving-focus";
import { ChevronDown, List, X } from "lucide-react";
import { createContext, Fragment, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Dialog } from "./Dialog.js";
import { invokerOverlayContainer } from "./host-ui.js";
import { Button, IconButton } from "./ui.js";

export type TabLayout = "single" | "multi";
export const TabLayoutContext = createContext<{ layout: TabLayout; setLayout(layout: TabLayout): void } | null>(null);

export interface StripTab {
  id: string;
  label: string;
  title?: string;
  icon?: ReactNode;
  status?: ReactNode;
  kind?: string;
  groupHeading?: ReactNode;
  /** Omitted from navigation while its group is collapsed. Bulk operations still include it. */
  collapsed?: boolean;
  /** Only set running when closing the tab will stop the underlying process. */
  running?: boolean;
  dirty?: boolean;
}

export interface TabMenuAction {
  label: string;
  disabled?: boolean;
  run(): void;
}

interface TabStripProps {
  label: string;
  tabs: readonly StripTab[];
  activeId: string | null;
  onActivate(id: string): void | boolean | Promise<boolean>;
  onClose?: ((ids: readonly string[]) => void | boolean | Promise<boolean>) | undefined;
  orientation?: "horizontal" | "vertical";
  activateOnFocus?: boolean;
  /** Evaluated at the moment of closing. Return the consequence shown in the shared confirmation. */
  closeImpact?(tab: StripTab): string | undefined | Promise<string | undefined>;
  extraActions?: ((tab: StripTab) => readonly TabMenuAction[]) | undefined;
  actions?: ReactNode;
  className?: string;
  testId?: string;
  tabTestId?: string;
  closeLabel?(tab: StripTab): string;
  /** Base for the tab IDs used by the owner's visible tabpanel. */
  idBase?: string;
}

export function stripTabId(base: string, id: string): string {
  return `${base}-tab-${encodeURIComponent(id)}`;
}

type Popup = { kind: "context" | "layout" | "overflow"; trigger: HTMLButtonElement; tabId?: string; point?: DOMRect };
interface CloseRequest {
  ids: string[];
  impacts: { id: string; label: string; message: string }[];
  label: string;
  status: "confirming" | "cancelled" | "confirmed";
}

interface CloseFocus {
  trigger: HTMLElement;
  focused: Element | null;
  neighbours: string[];
}

function moveMenuFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
  if (!items.length) return;
  const current = items.indexOf(event.currentTarget.ownerDocument.activeElement as HTMLButtonElement);
  const direction = event.key === "ArrowDown" ? 1 : -1;
  const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (current + direction + items.length) % items.length;
  event.preventDefault();
  items[next]?.focus();
}

export function TabStrip({ label, tabs, activeId, onActivate, onClose, orientation = "horizontal", activateOnFocus = false, closeImpact, extraActions, actions, className = "", testId, tabTestId, closeLabel, idBase }: TabStripProps) {
  const vertical = orientation === "vertical";
  const preference = useContext(TabLayoutContext);
  const [localLayout, setLocalLayout] = useState<TabLayout>("single");
  const layout = preference?.layout ?? localLayout;
  const setLayout = preference?.setLayout ?? setLocalLayout;
  const list = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const layoutButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [leadingFade, setLeadingFade] = useState(0);
  const [popup, setPopup] = useState<Popup | null>(null);
  const [query, setQuery] = useState("");
  const [option, setOption] = useState(0);
  const latestTabs = useRef(tabs);
  latestTabs.current = tabs;
  const [closeError, setCloseError] = useState<string | null>(null);
  const [pending, setPending] = useState<CloseRequest | null>(null);
  const closing = useRef(false);
  const closeFocus = useRef<CloseFocus | null>(null);
  const activation = useRef(0);
  const resultsId = useId();
  const generatedTabBase = useId();
  const tabBase = idBase ?? generatedTabBase;

  const tabElement = (id: string) => list.current?.querySelector<HTMLButtonElement>(`[data-strip-tab="${CSS.escape(id)}"]`);

  useLayoutEffect(() => {
    const request = closeFocus.current;
    if (!request || request.trigger.isConnected) return;
    closeFocus.current = null;
    const { activeElement, body, documentElement } = request.trigger.ownerDocument;
    if (activeElement !== request.focused && activeElement !== body && activeElement !== documentElement) return;
    for (const id of request.neighbours) {
      const neighbour = tabElement(id);
      if (!neighbour) continue;
      neighbour.focus();
      return;
    }
    const selected = list.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    (selected ?? layoutButton.current ?? list.current?.querySelector<HTMLButtonElement>("[data-strip-tab]"))?.focus();
  });

  function reveal(id: string) {
    const scroll = list.current;
    const tab = tabElement(id)?.parentElement;
    if (!scroll || !tab) return;
    if (vertical) {
      const viewport = scroll.getBoundingClientRect();
      const bounds = tab.getBoundingClientRect();
      if (bounds.top < viewport.top) scroll.scrollTop += bounds.top - viewport.top;
      else if (bounds.bottom > viewport.bottom) scroll.scrollTop += bounds.bottom - viewport.bottom;
      return;
    }
    if (layout === "multi") return;
    const viewport = scroll.getBoundingClientRect();
    const bounds = tab.getBoundingClientRect();
    if (bounds.left < viewport.left) scroll.scrollLeft += bounds.left - viewport.left;
    else if (bounds.right > viewport.right) scroll.scrollLeft += bounds.right - viewport.right;
  }

  function measure() {
    const scroll = list.current;
    if (!scroll) return;
    const viewport = scroll.getBoundingClientRect();
    const more = moreButton.current;
    const reserved = more && more.parentElement ? more.offsetWidth + (parseFloat(getComputedStyle(more.parentElement).columnGap) || 0) : 0;
    const next: string[] = [];
    let fade = 0;
    if (!vertical && layout === "single" && scroll.clientWidth && scroll.scrollWidth > scroll.clientWidth + reserved) {
      for (const button of scroll.querySelectorAll<HTMLButtonElement>("[data-strip-tab]")) {
        const bounds = button.parentElement!.getBoundingClientRect();
        const id = button.dataset.stripTab!;
        if (bounds.left < viewport.left - 1 || bounds.right > viewport.right + 1) next.push(id);
        if (bounds.left < viewport.left - 1 && bounds.right > viewport.left) fade = Math.min(14, Math.floor(bounds.right - viewport.left));
      }
    }
    setLeadingFade(fade);
    setHidden((previous) => (previous.length === next.length && previous.every((id, index) => id === next[index]) ? previous : next));
  }

  const overflowing = hidden.length > 0;
  useLayoutEffect(() => {
    const scroll = list.current;
    if (!scroll) return;
    if (layout === "multi") scroll.scrollLeft = 0;
    const update = () => {
      const focused = scroll.querySelector<HTMLButtonElement>("[data-strip-tab]:focus")?.dataset.stripTab;
      const visible = focused ?? activeId;
      if (visible !== null) reveal(visible);
      measure();
    };
    if (typeof ResizeObserver === "undefined") {
      update();
      return;
    }
    // A new observer reports every observed box once after the next layout, before paint. Reading geometry there
    // keeps the active tab revealed in the same frame without forcing style and layout inside the input task that
    // switched tabs (a newly shown workspace can be thousands of elements).
    const observer = new ResizeObserver(update);
    observer.observe(scroll);
    for (const tab of scroll.children) observer.observe(tab);
    return () => observer.disconnect();
  }, [layout, tabs, activeId, overflowing, vertical]);

  useEffect(() => {
    const scroll = list.current;
    if (!scroll || layout !== "single" || vertical) return;
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || scroll.scrollWidth <= scroll.clientWidth) return;
      const dominant = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroll.clientWidth : 1;
      event.preventDefault();
      scroll.scrollLeft += dominant * scale;
    };
    scroll.addEventListener("wheel", wheel, { passive: false });
    return () => scroll.removeEventListener("wheel", wheel);
  }, [layout, vertical]);

  function activate(id: string) {
    const request = ++activation.current;
    const result = onActivate(id);
    void Promise.resolve(result).then(
      (allowed) => {
        if (allowed === false || request !== activation.current) return;
        // A newly activated tab is revealed by the layout observer after the next layout. Measuring here would force
        // style and layout for the workspace the activation has just shown, inside the input task.
        if (id === activeId) reveal(id);
        const tab = tabElement(id);
        if (tab && tab.ownerDocument.activeElement !== tab) tab.focus({ preventScroll: true });
      },
      () => undefined,
    );
  }

  async function commitClose(ids: readonly string[], trigger: HTMLElement) {
    if (closing.current) return;
    closing.current = true;
    const triggerId = trigger.dataset.stripTab ?? trigger.dataset.closeTab;
    const index = tabs.findIndex(({ id }) => id === triggerId);
    const focus =
      index >= 0 && triggerId && ids.includes(triggerId)
        ? {
            trigger,
            focused: trigger.ownerDocument.activeElement,
            neighbours: [...tabs.slice(index + 1), ...tabs.slice(0, index).reverse()].map(({ id }) => id).filter((id) => !ids.includes(id)),
          }
        : null;
    // 父组件可以晚于下一帧提交标签删除，归焦要等触发点实际离开 DOM。
    closeFocus.current = focus;
    let accepted = false;
    try {
      accepted = (await onClose?.(ids)) !== false;
    } catch (error) {
      setCloseError(error instanceof Error ? error.message : String(error));
    } finally {
      if (!accepted && closeFocus.current === focus) closeFocus.current = null;
      closing.current = false;
    }
  }

  async function requestClose(candidates: readonly string[], trigger: HTMLElement) {
    if (!onClose || pending || closing.current) return;
    const ids = new Set(candidates);
    const targets = tabs.filter((tab) => ids.has(tab.id));
    const ordered = targets.map((tab) => tab.id);
    const first = targets[0];
    if (!first) return;
    closing.current = true;
    let impacts: CloseRequest["impacts"];
    try {
      const messages = await Promise.all(
        targets.map(async (tab) => {
          const custom = await closeImpact?.(tab);
          const message = custom ?? (tab.running ? "关闭会结束运行" : tab.dirty ? "有未保存的更改，关闭后会丢失" : undefined);
          return message ? { id: tab.id, label: tab.label, message } : null;
        }),
      );
      impacts = messages.filter((message) => message !== null);
    } catch (error) {
      setCloseError(error instanceof Error ? error.message : String(error));
      return;
    } finally {
      closing.current = false;
    }
    if (!trigger.isConnected || !ordered.every((id) => latestTabs.current.some((tab) => tab.id === id))) return;
    if (!impacts.length) {
      await commitClose(ordered, trigger);
      return;
    }
    returnFocus.current = trigger;
    setPending({ ids: ordered, impacts, label: first.label, status: "confirming" });
  }

  function openPopup(next: Popup) {
    setQuery("");
    setOption(0);
    setPopup((current) => (current?.kind === next.kind && current.trigger === next.trigger && next.kind !== "context" ? null : next));
  }

  const targetIndex = tabs.findIndex((tab) => tab.id === popup?.tabId);
  const target = tabs[targetIndex];
  const visibleTabs = tabs.filter((tab) => !tab.collapsed);
  const results = visibleTabs.filter((tab) => hidden.includes(tab.id) && tab.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const selectedOption = results[Math.min(option, results.length - 1)];
  const anchor = {
    current: popup ? { getBoundingClientRect: () => popup.point ?? popup.trigger.getBoundingClientRect() } : null,
  };
  const panel = popup && invokerOverlayContainer(popup.trigger);
  const closeActions =
    popup && target && onClose
      ? [
          { label: "关闭", tabs: [target] },
          { label: "关闭其他", tabs: tabs.filter((tab) => tab.id !== target.id) },
          { label: "关闭左侧", tabs: tabs.slice(0, targetIndex) },
          { label: "关闭右侧", tabs: tabs.slice(targetIndex + 1) },
          { label: "全部关闭", tabs },
        ].map<TabMenuAction>((item) => ({
          label: item.label,
          disabled: item.tabs.length === 0,
          run: () =>
            void requestClose(
              item.tabs.map((tab) => tab.id),
              popup.trigger,
            ),
        }))
      : [];
  const extra = target ? (extraActions?.(target) ?? []) : [];
  const stillPending = pending && pending.ids.every((id) => tabs.some((tab) => tab.id === id));
  useEffect(() => {
    if (pending && !stillPending) setPending(null);
  }, [pending, stillPending]);

  return (
    <div className={`hu-tabstrip ${className}`.trimEnd()} data-layout={layout} data-orientation={orientation} data-testid={testId}>
      <RovingFocus.Root asChild orientation={orientation} loop>
        <div className="hu-tabstrip-list" ref={list} onScroll={measure} data-fade-start={leadingFade > 0 || undefined} style={leadingFade > 0 ? ({ "--tab-leading-fade": `${leadingFade}px` } as CSSProperties) : undefined}>
          {/* The visual rows also contain the separate close buttons. */}
          {visibleTabs.length > 0 ? <div className="hu-tabstrip-semantics" role="tablist" aria-label={label} aria-orientation={orientation} aria-owns={visibleTabs.map(({ id }) => stripTabId(tabBase, id)).join(" ")} /> : null}
          {visibleTabs.map((tab) => {
            const selected = tab.id === activeId;
            const contextOpen = popup?.kind === "context" && popup.tabId === tab.id;
            const hasMenu = Boolean(onClose || extraActions?.(tab).length);
            return (
              <Fragment key={tab.id}>
                {vertical && tab.groupHeading && (
                  <div className="hu-tabstrip-group" aria-hidden="true">
                    {tab.groupHeading}
                  </div>
                )}
                <div
                  className="hu-tabstrip-item"
                  role="presentation"
                  data-selected={selected || undefined}
                  data-tab-kind={tab.kind}
                  onMouseDown={(event) => {
                    if (event.button === 1) event.preventDefault();
                  }}
                  onAuxClick={(event) => {
                    if (event.button !== 1) return;
                    event.preventDefault();
                    const trigger = tabElement(tab.id);
                    if (trigger) void requestClose([tab.id], trigger);
                  }}
                >
                  <RovingFocus.Item asChild active={selected}>
                    <button
                      id={stripTabId(tabBase, tab.id)}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-label={tab.label}
                      aria-keyshortcuts={onClose ? "Delete Shift+F10" : hasMenu ? "Shift+F10" : undefined}
                      aria-haspopup={hasMenu ? "menu" : undefined}
                      aria-expanded={hasMenu ? contextOpen : undefined}
                      title={tab.title ?? tab.label}
                      data-strip-tab={tab.id}
                      data-testid={tabTestId}
                      onClick={() => {
                        if (!selected) activate(tab.id);
                      }}
                      onFocus={() => {
                        reveal(tab.id);
                        if (activateOnFocus && !selected) activate(tab.id);
                      }}
                      onContextMenu={(event) => {
                        if (!hasMenu) return;
                        event.preventDefault();
                        openPopup({ kind: "context", trigger: event.currentTarget, tabId: tab.id, point: new DOMRect(event.clientX, event.clientY) });
                      }}
                      onKeyDown={(event) => {
                        if (onClose && event.key === "Delete") {
                          event.preventDefault();
                          void requestClose([tab.id], event.currentTarget);
                        }
                        if (hasMenu && (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey))) {
                          event.preventDefault();
                          openPopup({ kind: "context", trigger: event.currentTarget, tabId: tab.id });
                        }
                      }}
                    >
                      {tab.icon}
                      <span className="hu-tabstrip-label">{tab.label}</span>
                      {tab.status}
                      {tab.running || tab.dirty ? <span className="hu-tabstrip-status" role="img" aria-label={tab.running ? "运行中" : "有未保存的更改"} /> : null}
                    </button>
                  </RovingFocus.Item>
                  {onClose && (
                    <IconButton icon={X} size={12} className="hu-tabstrip-close" label={closeLabel?.(tab) ?? `关闭 ${tab.label}`} tabIndex={-1} data-close-tab={tab.id} onClick={(event) => void requestClose([tab.id], event.currentTarget)} />
                  )}
                </div>
              </Fragment>
            );
          })}
        </div>
      </RovingFocus.Root>
      <div className="hu-tabstrip-tools">
        {layout === "single" && overflowing ? (
          <Button
            ref={moreButton}
            variant="ghost"
            controlSize="compact"
            icon={ChevronDown}
            className="hu-tabstrip-more"
            aria-label={`另有 ${hidden.length} 个标签被收起`}
            aria-haspopup="dialog"
            aria-expanded={popup?.kind === "overflow"}
            onClick={(event) => openPopup({ kind: "overflow", trigger: event.currentTarget })}
          >
            {hidden.length}
          </Button>
        ) : null}
        {!vertical && <IconButton ref={layoutButton} icon={List} label="标签排列" aria-haspopup="menu" aria-expanded={popup?.kind === "layout"} onClick={(event) => openPopup({ kind: "layout", trigger: event.currentTarget })} />}
        {actions}
      </div>
      {popup && panel ? (
        <Popover.Root
          open
          onOpenChange={(open) => {
            if (!open) setPopup(null);
          }}
        >
          <Popover.Anchor virtualRef={anchor} />
          <Popover.Portal container={panel}>
            <Popover.Content
              className="hu-tabstrip-popup"
              role={popup.kind === "overflow" ? "dialog" : "menu"}
              aria-label={popup.kind === "context" ? "标签页操作" : popup.kind === "layout" ? "标签排列" : "被收起的标签"}
              align={popup.kind === "context" ? "start" : "end"}
              sideOffset={4}
              collisionPadding={8}
              onInteractOutside={(event) => {
                if (event.target instanceof Node && popup.trigger.contains(event.target)) event.preventDefault();
              }}
              onCloseAutoFocus={(event) => event.preventDefault()}
              onEscapeKeyDown={(event) => {
                event.preventDefault();
                setPopup(null);
                popup.trigger.focus({ preventScroll: true });
              }}
              onKeyDown={
                popup.kind === "overflow"
                  ? undefined
                  : (event) => {
                      if (event.key === "Tab") {
                        event.preventDefault();
                        setPopup(null);
                        popup.trigger.focus({ preventScroll: true });
                      } else moveMenuFocus(event);
                    }
              }
            >
              {popup.kind === "overflow" ? (
                <>
                  <input
                    role="combobox"
                    aria-label="过滤被收起的标签"
                    aria-expanded="true"
                    aria-controls={resultsId}
                    aria-activedescendant={selectedOption ? stripTabId(resultsId, selectedOption.id) : undefined}
                    placeholder="过滤标签…"
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setOption(0);
                    }}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing) return;
                      if (event.key === "Enter" && selectedOption) {
                        event.preventDefault();
                        setPopup(null);
                        popup.trigger.focus({ preventScroll: true });
                        activate(selectedOption.id);
                      }
                      if ((event.key === "ArrowDown" || event.key === "ArrowUp") && results.length) {
                        event.preventDefault();
                        const current = results.findIndex((tab) => tab.id === selectedOption?.id);
                        const next = (current + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
                        setOption(next);
                        panel.ownerDocument.getElementById(stripTabId(resultsId, results[next]!.id))?.scrollIntoView({ block: "nearest" });
                      }
                    }}
                  />
                  <div id={resultsId} className="hu-tabstrip-results" role="listbox" aria-label="被收起的标签">
                    {results.map((tab) => (
                      <div
                        key={tab.id}
                        id={stripTabId(resultsId, tab.id)}
                        role="option"
                        aria-selected={tab.id === selectedOption?.id}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setPopup(null);
                          popup.trigger.focus({ preventScroll: true });
                          activate(tab.id);
                        }}
                      >
                        {tab.icon}
                        {tab.label}
                      </div>
                    ))}
                  </div>
                  {!results.length ? <p role="status">没有匹配的标签</p> : null}
                </>
              ) : popup.kind === "layout" ? (
                (["single", "multi"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={value === layout}
                    onClick={() => {
                      setPopup(null);
                      setLayout(value);
                      popup.trigger.focus();
                    }}
                  >
                    {value === "single" ? "单行（放不下的标签收起）" : "多行（换行显示全部标签）"}
                  </button>
                ))
              ) : (
                <>
                  {closeActions.map(renderAction)}
                  {extra.length ? <div role="separator" /> : null}
                  {extra.map(renderAction)}
                </>
              )}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      ) : null}
      {closeError ? (
        <Dialog open title="无法关闭标签" error={closeError} onClose={() => setCloseError(null)} actions={<Button onClick={() => setCloseError(null)}>关闭</Button>}>
          <p>标签仍然打开，可关闭提示后重试。</p>
        </Dialog>
      ) : null}
      {pending && stillPending ? (
        <Dialog
          open={pending.status === "confirming"}
          title={pending.ids.length > 1 ? `关闭 ${pending.ids.length} 个标签？` : `关闭「${pending.label}」？`}
          initialFocusRef={cancelButton}
          returnFocusRef={returnFocus}
          onClose={() => setPending({ ...pending, status: "cancelled" })}
          onClosed={() => {
            setPending(null);
            const trigger = returnFocus.current;
            if (pending.status === "confirmed" && trigger) void commitClose(pending.ids, trigger);
          }}
          actions={
            <>
              <Button ref={cancelButton} onClick={() => setPending({ ...pending, status: "cancelled" })}>
                取消
              </Button>
              <Button variant="danger" onClick={() => setPending({ ...pending, status: "confirmed" })}>
                {pending.ids.length > 1 ? "全部关闭" : "关闭"}
              </Button>
            </>
          }
        >
          <ul className="hu-tabstrip-impacts">
            {pending.impacts.map((impact) => (
              <li key={impact.id}>
                <strong>{impact.label}</strong> · {impact.message}
              </li>
            ))}
          </ul>
        </Dialog>
      ) : null}
    </div>
  );

  function renderAction(action: TabMenuAction) {
    return (
      <button
        key={action.label}
        type="button"
        role="menuitem"
        disabled={action.disabled}
        onClick={() => {
          setPopup(null);
          popup?.trigger.focus({ preventScroll: true });
          action.run();
        }}
      >
        {action.label}
      </button>
    );
  }
}
