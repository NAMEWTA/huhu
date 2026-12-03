import { Dialog, IconButton } from "@huhu/ui";
import { X } from "lucide-react";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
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

export function WorkbenchPalette({ mode, actions, onClose }: { mode: "commands" | "search"; actions: WorkbenchCommand[]; onClose(): void }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [recents] = useState(recent);
  const needle = query.trim().toLocaleLowerCase();
  const results = (
    needle
      ? actions.filter(({ label, detail }) => `${label} ${detail ?? ""}`.toLocaleLowerCase().includes(needle))
      : [...actions.filter(({ id }) => recents.includes(id)).sort((a, b) => recents.indexOf(a.id) - recents.indexOf(b.id)), ...actions.filter(({ id }) => !recents.includes(id))]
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
    if (active >= 0) document.querySelector('[data-agent-command-active="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [active]);
  return (
    <Dialog open title={mode === "commands" ? "工作台命令" : "转到工作区或 Agent"} onClose={onClose} dismissOnBackdrop>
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
            if (event.nativeEvent.isComposing || !results.length || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
            event.preventDefault();
            setIndex((active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
          }}
        />
      </form>
      {results.length ? (
        <ul className="homecli-tools-command-list">
          {results.map((action, index) => (
            <li key={action.id}>
              <button type="button" className="homecli-tools-item" data-agent-command-active={index === active} onClick={() => choose(action)}>
                <span className="homecli-command-space-label">
                  {action.colorSlot !== undefined && <SpaceMark slot={action.colorSlot} />}
                  {action.label}
                </span>
                <small>{action.detail}</small>
              </button>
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
  onClose,
  onEscape = onClose,
  actions,
  bodyRef,
  children,
}: {
  title: string;
  onClose(): void;
  onEscape?: (() => void) | undefined;
  actions?: ReactNode;
  bodyRef?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const dismiss = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || document.querySelector("dialog[open]")) return;
    event.preventDefault();
    onEscape();
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // A virtualized row can disappear while it has focus, sending focus back to the document.
      if (event.target === document.body && document.activeElement === document.body && !panel.current?.closest("[inert]")) dismiss(event);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  useLayoutEffect(() => {
    const active = document.activeElement;
    const element = panel.current;
    element?.focus();
    return () => {
      if (active instanceof HTMLElement && active.isConnected && (document.activeElement === document.body || element?.contains(document.activeElement))) active.focus();
    };
  }, [title]);
  return (
    <aside
      ref={panel}
      tabIndex={-1}
      className="homecli-workbench-auxiliary"
      aria-label={title}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented && !event.nativeEvent.isComposing && !document.querySelector("dialog[open]")) {
          event.stopPropagation();
          onEscape();
        }
      }}
    >
      <header className="homecli-tools-section-head">
        <strong>{title}</strong>
        {actions}
        <IconButton icon={X} label={`关闭 ${title}`} onClick={onClose} />
      </header>
      <div ref={bodyRef} className="homecli-tools-scroll">
        {children}
      </div>
    </aside>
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
