import { type DialogPresentation, controlMotion, Button, Dialog, IconButton } from "@huhu/ui";
import { ChevronRight, PanelRight, X, type LucideIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { SpaceLayout } from "../shared/workspace-layout.js";

import { SpaceMark } from "./SpaceActionsMenu.js";

export type WorkbenchCommand = { id: string; label: string; detail?: string; colorSlot?: number; run(): void };
const key = "huhu.homecli.recent-commands";
function recent() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function WorkbenchPalette({
  presentation,
  mode,
  actions,
  onClose,
}: { mode: "commands" | "search"; actions: WorkbenchCommand[]; onClose(): void } & {
  presentation?: DialogPresentation;
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [recents] = useState(recent);
  const needle = query.trim().toLocaleLowerCase();
  const results = (
    needle
      ? actions.filter(({ label, detail }) => `${label} ${detail ?? ""}`.toLocaleLowerCase().includes(needle))
      : [
          ...actions
            .filter(({ id }) => recents.includes(id))
            .sort((a, b) => recents.indexOf(a.id) - recents.indexOf(b.id)),
          ...actions.filter(({ id }) => !recents.includes(id)),
        ]
  ).slice(0, 100);
  const active = Math.min(index, results.length - 1);
  function choose(command: WorkbenchCommand) {
    try {
      localStorage.setItem(key, JSON.stringify([command.id, ...recents.filter((id) => id !== command.id)].slice(0, 8)));
    } catch {
      /* Private browsing may disable storage. */
    }
    onClose();
    command.run();
  }
  useEffect(() => {
    if (active >= 0)
      document.querySelector('[data-agent-command-active="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [active]);
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title={mode === "commands" ? "工作台命令" : "转到工作区或 Agent"}
      onClose={onClose}
      dismissOnBackdrop
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (results[active]) choose(results[active]);
        }}
      >
        <input
          className="hu-input"
          type="search"
          placeholder={mode === "commands" ? "输入命令或快捷键…" : "搜索 Space、终端或会话历史…"}
          aria-label={mode === "commands" ? "搜索命令" : "搜索工作区或 Agent"}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          onKeyDown={(event) => {
            if (
              event.nativeEvent.isComposing ||
              !results.length ||
              (event.key !== "ArrowDown" && event.key !== "ArrowUp")
            )
              return;
            event.preventDefault();
            setIndex((active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
          }}
        />
      </form>
      {results.length ? (
        <ul className="homecli-tools-command-list">
          {results.map((action, index) => (
            <li key={action.id}>
              <Button
                variant="ghost"
                type="button"
                layout="item"
                active={index === active}
                data-agent-command-active={index === active}
                onClick={() => choose(action)}
              >
                <span className="homecli-command-space-label">
                  {action.colorSlot !== undefined && <SpaceMark slot={action.colorSlot} />}
                  {action.label}
                </span>
                <small>{action.detail}</small>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status">没有匹配项。</p>
      )}
    </Dialog>
  );
}

export function WorkbenchAuxiliary({
  title,
  regionLabel = title,
  panelLabel,
  hidden = false,
  onClose,
  onEscape = onClose,
  actions,
  bodyRef,
  scrollMemory,
  children,
}: {
  title: string;
  regionLabel?: string | undefined;
  panelLabel?: string | undefined;
  hidden?: boolean;
  onClose(): void;
  onEscape?: (() => void) | undefined;
  actions?: ReactNode;
  bodyRef?: RefObject<HTMLDivElement | null>;
  scrollMemory?: { key: string; positions: Map<string, number> };
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const internalBody = useRef<HTMLDivElement>(null);
  const body = bodyRef ?? internalBody;
  const scrollKey = scrollMemory?.key;
  const positions = scrollMemory?.positions;
  useLayoutEffect(() => {
    if (body.current && scrollKey !== undefined) body.current.scrollTop = positions?.get(scrollKey) ?? 0;
  }, [body, positions, scrollKey]);
  useLayoutEffect(() => {
    const active = document.activeElement;
    const element = panel.current;
    element?.focus();
    return () => {
      if (
        active instanceof HTMLElement &&
        active.isConnected &&
        (document.activeElement === document.body || element?.contains(document.activeElement))
      )
        active.focus();
    };
  }, [title]);
  return (
    <aside
      ref={panel}
      tabIndex={-1}
      hidden={hidden}
      className={`homecli-workbench-auxiliary ${hidden ? "" : controlMotion.fadeIn}`.trimEnd()}
      aria-label={regionLabel}
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !event.defaultPrevented &&
          !event.nativeEvent.isComposing &&
          !document.querySelector("dialog[open]")
        ) {
          event.stopPropagation();
          onEscape();
        }
      }}
    >
      <header className="homecli-panel-heading" data-control-toolbar>
        <PanelRight className="homecli-panel-icon" size={14} aria-hidden />
        <strong>工作区工具</strong>
        {actions}
        <IconButton icon={X} label={`关闭 ${regionLabel}`} onClick={onClose} />
      </header>
      <div
        ref={body}
        role={panelLabel ? "tabpanel" : undefined}
        aria-label={panelLabel}
        className="homecli-tools-scroll"
        onScroll={(event) => {
          if (scrollKey !== undefined) positions?.set(scrollKey, event.currentTarget.scrollTop);
        }}
      >
        {children}
      </div>
    </aside>
  );
}

export function WorkbenchToolGroup({
  icon: Icon,
  label,
  count,
  expanded,
  onToggle,
  children,
}: {
  icon: LucideIcon;
  label: string;
  count?: number | undefined;
  expanded: boolean;
  onToggle?: (() => void) | undefined;
  children?: ReactNode;
}) {
  return (
    <section className="homecli-tool-group">
      <Button
        variant="ghost"
        type="button"
        layout="disclosure"
        aria-expanded={expanded}
        disabled={!onToggle}
        onClick={onToggle}
      >
        <span className="homecli-tool-group-head">
          <Icon size={14} aria-hidden />
          <strong>{label}</strong>
          <span className="homecli-tool-group-count">{count}</span>
          <ChevronRight className={controlMotion.chevron} size={12} aria-hidden />
        </span>
      </Button>
      {expanded && children}
    </section>
  );
}

const layoutKey = (vault: string, space: string) => `huhu.homecli.layout.${vault}.${space}`;

export function storePreset(vault: string, space: string, layout: SpaceLayout) {
  // A preset owns the pane geometry. Terminal ownership remains on the live layout.
  localStorage.setItem(layoutKey(vault, space), JSON.stringify(layout));
}

export function readPreset(vault: string, space: string): unknown {
  const data = localStorage.getItem(layoutKey(vault, space));
  return data ? JSON.parse(data) : undefined;
}
