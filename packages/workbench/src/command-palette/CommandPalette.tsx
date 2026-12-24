import { Button, ContentButton } from "@huhu/ui/controls";
import { AnchoredPopover, useWorkbenchFeedback } from "@huhu/ui";
import { Command, FileText, LayoutGrid, Search } from "lucide-react";
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import type { ContributionRegistry } from "../contributions.js";
import { EngineClient } from "../engine-client/client.js";
import { useEngineEvents } from "../engine-client/react.js";
import type { UiState } from "../state/ui-store.js";
import { runExternalCommand, type ExternalCommandRef } from "../plugins/run-command.js";
import { LatestOnly, rankItems, type PaletteItem } from "./palette-model.js";
import { browserPlatform, displayKeys } from "../shortcuts.js";
import { isQuickCommand, useQuickActions } from "../shell/QuickActions.js";
import { focusOpenedModule } from "../shell/destination-focus.js";
import { captureOpenRequestSource, requestKnowledgeSearch } from "../state/open-request.js";

export type PaletteSearchHit = { path: string; kind: string; title: string; id?: string; archive?: boolean };

export interface CommandPaletteProps {
  registry: ContributionRegistry;
  ui: StoreApi<UiState>;
  /** 用于 vault.search；缺省时只有模块与命令。 */
  client?: EngineClient | null;
  /** 搜索结果被选中时的处理（例如在知识库里打开）。 */
  onOpenResult?(r: PaletteSearchHit, returnFocus: () => HTMLElement | null): void;
}

/** 搜索结果按来源分组（规格：最近、命令、笔记、任务、档案）。 */
const RESULT_GROUPS: { kind: string; label: string }[] = [
  { kind: "note", label: "笔记" },
  { kind: "wiki", label: "Wiki" },
  { kind: "memory", label: "记忆" },
  { kind: "task", label: "任务" },
  { kind: "archive", label: "档案" },
];
const groupOf = (kind: string): { label: string; rank: number } => {
  const i = RESULT_GROUPS.findIndex((g) => g.kind === kind);
  return i >= 0 ? { label: RESULT_GROUPS[i]!.label, rank: i } : { label: "文件", rank: RESULT_GROUPS.length };
};

const RECENTS_KEY = "huhu.palette.recents";
function invalidRecentId(id: string) {
  for (const ch of id) {
    const code = ch.charCodeAt(0);
    if (code < 0x20 || code === 0x7f || ch === "/" || ch === "\\") return true;
  }
  return false;
}
function normalizeRecents(value: unknown) {
  if (!Array.isArray(value)) return [];
  const valid = new Set<string>();
  for (const id of value) {
    if (typeof id !== "string" || invalidRecentId(id)) continue;
    const parts = id.split(":");
    if (
      parts.length !== (parts[0] === "ext" ? 3 : 2) ||
      !["mod", "cmd", "ext"].includes(parts[0]!) ||
      parts.some((part) => !part.trim())
    )
      continue;
    valid.add(id);
    if (valid.size === 8) break;
  }
  return [...valid];
}
const readRecents = () => {
  try {
    return normalizeRecents(JSON.parse(localStorage.getItem(RECENTS_KEY) ?? "[]"));
  } catch {
    return [];
  }
};

const noSubscription = () => () => {};
const closedRegistry = () => null;

/**
 * 顶栏展开搜索：点放大镜或按 `Mod+K` 在原位向左展开；↑↓ 选择，Enter 执行，Esc 收回放大镜。
 * 展开状态仍由 UI store 的 `paletteOpen` 持有，其他入口（功能标签「+」、应用菜单）照旧调用 `setPaletteOpen(true)`。
 */
export function CommandPalette({ registry, ui, client, onOpenResult }: CommandPaletteProps) {
  const open = useStore(ui, (state) => state.paletteOpen);
  const snapshot = useSyncExternalStore<ReturnType<ContributionRegistry["getSnapshot"]> | null>(
    open ? registry.subscribe : noSubscription,
    open ? registry.getSnapshot : closedRegistry,
  );
  const { modules, commands, pluginsPending } = snapshot ?? { modules: [], commands: [], pluginsPending: true };
  const actions = useQuickActions();
  const newNote = actions.find((action) => action.id === "notes.new");
  const setOpen = ui.getState().setPaletteOpen;
  const feedback = useWorkbenchFeedback();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [results, setResults] = useState<PaletteItem[]>([]);
  const [searching, setSearching] = useState(false);
  const latest = useRef(new LatestOnly());
  const pendingAction = useRef<(() => void) | null>(null);
  const currentClient = useRef(client);
  useLayoutEffect(() => {
    currentClient.current = client;
    return () => {
      currentClient.current = null;
    };
  }, [client]);
  const listId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useCallback(() => buttonRef.current, []);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [field, setField] = useState<HTMLDivElement | null>(null);
  const [showField, setShowField] = useState(false);
  const openerRef = useRef<HTMLElement | null>(null);
  /** Esc、再次点放大镜和 Mod+K 把焦点还给入口；点外部、失焦和执行结果不抢焦点。 */
  const restoreFocus = useRef(false);
  const close = useCallback(
    (restore: boolean) => {
      restoreFocus.current = restore;
      setOpen(false);
    },
    [setOpen],
  );
  const [recents, setRecents] = useState<string[]>(readRecents);
  const resetSearch = useCallback(() => {
    latest.current.cancel();
    setResults([]);
    setSearching(false);
    setSel(0);
  }, []);
  useEngineEvents((event) => {
    if (event.type !== "knowledge.policyChanged") return;
    pendingAction.current = null;
    restoreFocus.current = false;
    openerRef.current = null;
    resetSearch();
    setQ("");
    setShowField(false);
    setField(null);
    setOpen(false);
  });

  useLayoutEffect(
    () =>
      ui.subscribe((state, previous) => {
        if (state.paletteOpen === previous.paletteOpen) return;
        if (state.paletteOpen) {
          const focused = document.activeElement;
          openerRef.current =
            focused instanceof HTMLElement && focused !== document.body && !rootRef.current?.contains(focused)
              ? focused
              : buttonRef.current;
          restoreFocus.current = false;
          pendingAction.current = null;
          resetSearch();
          setQ("");
        } else {
          latest.current.cancel();
        }
      }),
    [resetSearch, ui],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "n") {
        if (
          !newNote ||
          e.defaultPrevented ||
          e.repeat ||
          e.isComposing ||
          e.keyCode === 229 ||
          e.altKey ||
          document.querySelector("dialog[open]")
        )
          return;
        e.preventDefault();
        const fromSearch = ui.getState().paletteOpen;
        if (fromSearch) close(false);
        newNote.open(fromSearch ? (buttonRef.current ?? undefined) : undefined, { ui, template: "quick-note" });
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.altKey || e.shiftKey) return;
        if (
          e.target instanceof Element &&
          e.target.closest('[data-editor-link-shortcut] .ProseMirror[contenteditable="true"]')
        )
          return;
        // A modal dialog or drawer makes the title bar inert; the shortcut must not open a search nobody can reach.
        if (document.querySelector("dialog[open]")) return;
        e.preventDefault();
        if (ui.getState().paletteOpen) close(true);
        else setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, setOpen, ui, newNote]);
  useLayoutEffect(() => {
    if (open) {
      setShowField(true);
      inputRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    const opener = openerRef.current;
    if (opener?.isConnected && !opener.closest("[inert]")) opener.focus({ preventScroll: true });
    if (document.activeElement !== opener) buttonRef.current?.focus({ preventScroll: true });
  }, [open]);
  // 点击外部或焦点离开面板：干净收起。窗口失焦（relatedTarget 为空）不算离开。
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target) &&
        !resultsRef.current?.contains(event.target)
      )
        close(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [close, open]);
  useLayoutEffect(() => {
    if (open || !pendingAction.current) return;
    const perform = pendingAction.current;
    pendingAction.current = null;
    perform();
  }, [open]);

  // 展开时读取声明，并随当前 Vault 的贡献刷新。
  const [pluginList, setPluginList] = useState<{
    owner: EngineClient;
    snapshot: typeof snapshot;
    items: ExternalCommandRef[];
  }>();
  const pluginCommands =
    pluginList?.owner === client && pluginList?.snapshot === snapshot ? (pluginList?.items ?? []) : [];
  // 换了客户端（切 Vault / 端点）就立刻放掉旧端点的命令，新清单回来之前不显示也不执行它们
  useLayoutEffect(() => {
    setPluginList(undefined);
  }, [client, snapshot]);
  useLayoutEffect(() => {
    setResults([]);
  }, [client]);
  useEffect(() => {
    if (!open || !client || pluginsPending) return;
    let alive = true;
    client
      .call<ExternalCommandRef[]>("plugins.commands.list", {})
      .then((items) => alive && setPluginList({ owner: client, snapshot, items }))
      .catch(() => alive && setPluginList(undefined));
    return () => {
      alive = false;
    };
  }, [open, client, snapshot, pluginsPending]);

  // Invalidate the previous generation before painting, including empty queries and replacement clients.
  useLayoutEffect(() => {
    const query = q.trim();
    if (!open) return;
    if (!client || (query.length < 2 && !/\p{Script=Han}/u.test(query))) {
      setResults([]);
      setSearching(false);
      return;
    }
    const request = latest.current.next();
    const isLatest = () => request.isCurrent() && ui.getState().paletteOpen;
    setSearching(true);
    const timer = setTimeout(() => {
      client
        .call<{ indexing: boolean; hits: PaletteSearchHit[] }>(
          "vault.search",
          { query, limit: 8 },
          { signal: request.signal },
        )
        .then((r) => {
          if (!isLatest()) return;
          const mapped = r.hits.map((h) => ({
            rank: groupOf(h.archive ? "archive" : h.kind).rank,
            item: {
              id: `res:${h.path}`,
              group: "result" as const,
              groupLabel: groupOf(h.archive ? "archive" : h.kind).label,
              title: h.title || h.path,
              hint: h.path,
              icon: <FileText />,
              isCurrent: isLatest,
              run: () => onOpenResult?.(h, returnFocus),
            },
          }));
          setResults(mapped.sort((a, b) => a.rank - b.rank).map((m) => m.item)); // 稳定排序：同组内保持相关度顺序
        })
        .catch(() => {
          if (isLatest()) setResults([]);
        })
        .finally(() => {
          if (isLatest()) setSearching(false);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      latest.current.cancel();
    };
  }, [q, open, client, onOpenResult, ui, returnFocus]);

  const base = useMemo<PaletteItem[]>(
    () =>
      !open
        ? []
        : [
            ...modules.map((m): PaletteItem => ({
              id: `mod:${m.id}`,
              group: "module",
              title: m.title,
              icon: m.icon ?? <LayoutGrid />,
              run: () => {
                void ui.getState().openModule(m.id, { returnFocus, onOpen: () => focusOpenedModule(ui, m.id) });
              },
            })),
            ...commands.flatMap((command): PaletteItem[] => {
              const item = {
                id: "cmd:" + command.id,
                group: "command" as const,
                title: command.title,
                icon: <Command />,
                run: command.run,
              };
              if (!isQuickCommand(command)) return [item];
              const action = actions.find(({ id }) => id === command.id);
              if (!action) return [];
              const trigger = () => buttonRef.current ?? undefined;
              if (action.id !== "notes.new") return [{ ...item, run: () => action.open(trigger()) }];
              return [
                { ...item, run: () => action.open(trigger(), { ui, template: "blank" }) },
                {
                  ...item,
                  id: "cmd:notes.quick-note",
                  title: "速记收集",
                  hint: displayKeys("Mod+Shift+N", browserPlatform()),
                  run: () => action.open(trigger(), { ui, template: "quick-note" }),
                },
              ];
            }),
            ...pluginCommands
              .filter((c) => registry.hasVisiblePlugin(c.pluginId))
              .map((c): PaletteItem => ({
                id: `ext:${c.pluginId}:${c.id}`,
                group: "command",
                title: c.title,
                icon: <Command />,
                hint: `扩展 · ${c.pluginId}`,
                isCurrent: () =>
                  currentClient.current === client &&
                  registry.getSnapshot() === snapshot &&
                  registry.hasVisiblePlugin(c.pluginId),
                run: () => {
                  if (client)
                    void runExternalCommand(client, c).catch((cause: unknown) =>
                      feedback(cause instanceof Error ? cause.message : "命令执行失败", "error"),
                    );
                },
              })),
          ],
    [modules, commands, actions, pluginCommands, client, registry, open, ui, feedback, snapshot, returnFocus],
  );
  const items = useMemo(() => {
    if (!open) return [];
    const visible = new Set(base.map((item) => item.id));
    const items = [
      ...rankItems(
        base,
        q,
        recents.filter((id) => visible.has(id)),
      ),
      ...results,
    ];
    const query = q.trim();
    if (query && query.length <= 8000 && client && modules.some(({ id }) => id === "notes")) {
      items.push({
        id: "search:knowledge",
        group: "result",
        groupLabel: "知识库",
        title: "在知识库检索",
        icon: <Search />,
        run: () => {
          const source = captureOpenRequestSource(client, "notes");
          void ui.getState().openModule("notes", {
            returnFocus,
            onOpen: () => {
              if (!source()) return;
              requestKnowledgeSearch(client.vaultId, query);
              focusOpenedModule(ui, "notes");
            },
            guardCurrent: true,
            isCurrent: () =>
              source() &&
              currentClient.current === client &&
              registry.getSnapshot().modules.some(({ id }) => id === "notes"),
          });
        },
      });
    }
    return items;
  }, [open, base, q, recents, results, client, modules, registry, ui]);
  // 键盘移动选中项时让它进入滚动区可视范围（输入框一直持有焦点，列表不会自己滚动）；鼠标悬停不触发
  const keyboardMove = useRef(false);
  useEffect(() => {
    if (!keyboardMove.current) return;
    keyboardMove.current = false;
    document.getElementById(`${listId}-option-${sel}`)?.scrollIntoView?.({ block: "nearest" });
  }, [sel, listId]);
  const run = (it: PaletteItem) => {
    if (it.isCurrent?.() === false) return;
    if (it.group !== "result" && normalizeRecents([it.id]).length) {
      const next = normalizeRecents([it.id, ...recents]);
      setRecents(next);
      try {
        localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
      } catch {
        /* 隐私模式下不可用 */
      }
    }
    pendingAction.current = () => {
      if (it.group !== "result" && it.isCurrent?.() === false) return;
      it.run();
      // 命令没有把焦点交给别处时，回到放大镜而不是落在 body。
      requestAnimationFrame(() => {
        const active = document.activeElement;
        if (!ui.getState().paletteOpen && (!active || active === document.body))
          buttonRef.current?.focus({ preventScroll: true });
      });
    };
    close(false);
  };
  return (
    <div
      ref={rootRef}
      className="shell-search"
      data-open={open || undefined}
      onBlur={(event) => {
        if (
          open &&
          event.relatedTarget instanceof Node &&
          !event.currentTarget.contains(event.relatedTarget) &&
          !resultsRef.current?.contains(event.relatedTarget)
        )
          close(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)
          return;
        event.preventDefault();
        close(true);
      }}
    >
      <Button
        variant="ghost"
        ref={buttonRef}
        icon={Search}
        aria-label="搜索与命令"
        title="搜索与命令"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        data-testid="search-toggle"
        onClick={(event) => {
          if (open) close(true);
          else {
            setOpen(true);
            openerRef.current = event.currentTarget;
          }
        }}
      >
        <span className="shell-search-hint" aria-hidden>
          搜索 <kbd>{displayKeys("Mod K", browserPlatform())}</kbd>
        </span>
      </Button>
      {open || showField ? (
        <div
          className="shell-search-panel"
          role="search"
          aria-label="搜索与命令"
          data-testid="command-palette"
          aria-hidden={!open || undefined}
          inert={!open}
          data-closing={!open || undefined}
        >
          <div className="hu-palette-search" ref={setField}>
            <input
              ref={inputRef}
              role="combobox"
              aria-expanded={open}
              aria-autocomplete="list"
              aria-controls={listId}
              aria-activedescendant={items[sel] ? `${listId}-option-${sel}` : undefined}
              aria-label="搜索模块、命令和内容"
              placeholder="搜索笔记、任务、功能，或输入命令…"
              value={q}
              onChange={(e) => {
                latest.current.cancel();
                setSel(0);
                setQ(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  keyboardMove.current = true;
                  setSel((x) => Math.min(Math.max(0, items.length - 1), x + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  keyboardMove.current = true;
                  setSel((x) => Math.max(0, x - 1));
                } else if (e.key === "Home" || e.key === "End") {
                  e.preventDefault();
                  keyboardMove.current = true;
                  setSel(e.key === "Home" ? 0 : Math.max(0, items.length - 1));
                } else if (e.key === "Enter") {
                  // Enter 与 Mod+Enter 都执行并在标签里打开（模块与笔记本来就是在新标签里打开）
                  e.preventDefault();
                  const it = items[sel];
                  if (it) run(it);
                } // IME 组合期间 Enter 不执行
              }}
            />
            <kbd>ESC</kbd>
          </div>
        </div>
      ) : null}
      <AnchoredPopover
        anchor={field}
        open={open}
        align="end"
        matchAnchor
        autoFocus={false}
        dismissOnOutside={false}
        dismissOnEscape={false}
        onOpenChange={setOpen}
        onClosed={() => setShowField(false)}
        surfaceRef={resultsRef}
        variant="search"
      >
        {(items.length === 0 || (items.length === 1 && items[0]?.id === "search:knowledge")) && (
          <p className="shell-command-empty" role="status">
            {searching ? "搜索中…" : "没有找到结果"}
          </p>
        )}
        <div
          id={listId}
          className="shell-command-results"
          role="listbox"
          aria-label="搜索结果"
          aria-busy={searching || undefined}
        >
          {items.map((it, i) => (
            <Fragment key={it.id}>
              {it.groupLabel && items[i - 1]?.groupLabel !== it.groupLabel ? (
                <div className="shell-command-group" role="presentation" data-testid="palette-group">
                  {it.groupLabel}
                </div>
              ) : null}
              <ContentButton
                id={`${listId}-option-${i}`}
                variant="option"
                aria-selected={i === sel}
                aria-disabled={it.isCurrent?.() === false || undefined}
                data-testid="palette-item"
                data-group={it.group}
                onPointerMove={() => setSel(i)}
                onClick={() => run(it)}
              >
                <span className="shell-command-result-layout">
                  <span className="shell-command-icon" aria-hidden>
                    {it.icon}
                  </span>
                  <span className="shell-command-name" title={it.hint ? `${it.title} · ${it.hint}` : it.title}>
                    <strong>{it.title}</strong>
                    {it.hint ? <small>{it.hint}</small> : null}
                  </span>
                  <kbd className="shell-command-shortcut" aria-hidden>
                    {i === sel ? "Enter" : ""}
                  </kbd>
                </span>
              </ContentButton>
            </Fragment>
          ))}
        </div>
        <div className="shell-palette-foot">
          <span>
            <kbd>↑ ↓</kbd> 选择 · <kbd>Enter</kbd> 打开
          </span>
          <span>
            <kbd>Esc</kbd> 关闭
          </span>
        </div>
      </AnchoredPopover>
    </div>
  );
}
