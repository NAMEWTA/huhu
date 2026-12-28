import { TitlebarSearchButton } from "@huhu/ui/controls";
import { useWorkbenchFeedback } from "@huhu/ui";
import { PaletteDialog } from "./PaletteDialog.js";
import { usePaletteSearch } from "./use-palette-search.js";
import { useStatusCommands } from "../shell/status-commands.js";
import { Command, LayoutGrid, Search } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import type { ContributionRegistry } from "../contributions.js";
import type { EngineClient } from "../engine-client/client.js";
import { useEngineEvents } from "../engine-client/react.js";
import type { UiState } from "../state/ui-store.js";
import { runExternalCommand, type ExternalCommandRef } from "../plugins/run-command.js";
import { rankItems, type PaletteItem } from "./palette-model.js";
import { browserPlatform, displayKeys } from "../shortcuts.js";
import { isQuickCommand, useQuickActions } from "../shell/QuickActions.js";
import { focusOpenedModule } from "../shell/destination-focus.js";
import { captureOpenRequestSource, requestKnowledgeSearch } from "../state/open-request.js";
import { readRecents, rememberCommand } from "./palette-recents.js";
export type PaletteSearchHit = {
  path: string;
  kind: string;
  title: string;
  id?: string;
  archive?: boolean;
  detail?: string;
};
export interface CommandPaletteProps {
  registry: ContributionRegistry;
  capabilities?: ReadonlySet<string> | undefined;
  refreshAccess?(): void;
  accessFailed?: boolean;
  discovering?: boolean;
  ui: StoreApi<UiState>;
  /** 用于 vault.search；缺省时只有模块与命令。 */
  client?: EngineClient | null;
  /** 搜索结果被选中时的处理（例如在知识库里打开）。 */
  onOpenResult?(r: PaletteSearchHit, returnFocus: () => HTMLElement | null): void;
}

const noSubscription = () => () => {};
const closedRegistry = () => null;
const noPluginCommands: readonly ExternalCommandRef[] = [];

/** Global shortcuts remain available while the native dialog is closed. */
export function CommandPalette(props: CommandPaletteProps) {
  const { registry, ui, client } = props;
  const statusCommands = useStatusCommands();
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
  const { query, access, accessDenied, searching, failed, results, reset, cancel, retry } = usePaletteSearch(
    props,
    snapshot,
    q,
    returnFocus,
  );
  const otherDialog = useCallback(
    () =>
      Array.from(document.querySelectorAll("dialog[open]")).some(
        (item) => item !== inputRef.current?.closest("dialog"),
      ),
    [],
  );
  const restoreOnDismiss = useRef(true);
  const fallbackFocus = useCallback(() => (restoreOnDismiss.current ? buttonRef.current : null), []);
  const openerRef = useRef<HTMLElement | null>(null);
  /** Esc、再次点放大镜和 Mod+K 把焦点还给入口；点外部、失焦和执行结果不抢焦点。 */
  const [dismissing, setDismissing] = useState(false);
  const close = useCallback(
    (restore: boolean) => {
      restoreOnDismiss.current = restore;
      if (!restore) openerRef.current = null;
      setDismissing(restore);
      setOpen(false);
    },
    [setOpen],
  );
  const [recents, setRecents] = useState<string[]>(readRecents);
  const resetSearch = useCallback(() => {
    reset();
    setSel(0);
  }, [reset]);
  useEngineEvents((event) => {
    if (
      event.type !== "knowledge.policyChanged" &&
      !(event.type === "entity.changed" && (event.payload as { kind?: string })?.kind === "tool-access")
    )
      return;
    pendingAction.current = null;
    setDismissing(false);
    openerRef.current = null;
    resetSearch();
    setQ("");
    setOpen(false);
  });

  useLayoutEffect(
    () =>
      ui.subscribe((state, previous) => {
        if (state.paletteOpen === previous.paletteOpen) return;
        if (state.paletteOpen) {
          restoreOnDismiss.current = true;
          const focused = document.activeElement;
          openerRef.current =
            focused instanceof HTMLElement && focused !== document.body && !rootRef.current?.contains(focused)
              ? focused
              : buttonRef.current;
          setDismissing(false);
          pendingAction.current = null;
          resetSearch();
          setQ("");
        } else {
          cancel();
        }
      }),
    [resetSearch, ui, cancel],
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
          otherDialog()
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
        if (otherDialog()) return;
        e.preventDefault();
        if (ui.getState().paletteOpen) close(true);
        else setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, setOpen, ui, newNote, otherDialog]);
  // 点击外部或焦点离开面板：干净收起。窗口失焦（relatedTarget 为空）不算离开。
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) close(false);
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
  const [extensionAttempt, refreshExtensions] = useState(0);
  const [extensionFailed, setExtensionFailed] = useState(false);
  const pluginCommands =
    pluginList?.owner === client && pluginList?.snapshot === snapshot
      ? (pluginList?.items ?? noPluginCommands)
      : noPluginCommands;
  const canExtend = access.allows("plugins.commands.list") && access.allows("plugins.commands.run");
  // 换了客户端（切 Vault / 端点）就立刻放掉旧端点的命令，新清单回来之前不显示也不执行它们
  useLayoutEffect(() => {
    setPluginList(undefined);
    setExtensionFailed(false);
  }, [client, snapshot, canExtend, extensionAttempt]);
  useEffect(() => {
    if (!open || !client || pluginsPending || !canExtend) return;
    let alive = true;
    client
      .call<ExternalCommandRef[]>("plugins.commands.list", {})
      .then((items) => {
        if (alive) setPluginList(items.length ? { owner: client, snapshot, items } : undefined);
      })
      .catch(() => {
        if (alive) setExtensionFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [open, client, snapshot, pluginsPending, canExtend, extensionAttempt]);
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
            ...statusCommands.map((status): PaletteItem => ({
              ...status,
              id: "cmd:" + status.id,
              group: "command",
              icon: <Command />,
            })),
            ...commands.flatMap((command): PaletteItem[] => {
              if (command.id === "safe.lock" && !access.allows(command.id)) return [];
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
              .filter((c) => canExtend && registry.hasVisiblePlugin(c.pluginId))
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
    [
      modules,
      commands,
      actions,
      pluginCommands,
      client,
      registry,
      open,
      ui,
      feedback,
      snapshot,
      returnFocus,
      statusCommands,
      access,
      canExtend,
    ],
  );
  const items = useMemo(() => {
    if (!open) return [];
    const candidates =
      query.mode === "commands"
        ? base.filter((item) => item.group === "command")
        : query.mode === "tasks"
          ? base.filter((item) => item.group === "module")
          : query.mode === "all"
            ? base
            : [];
    const visible = new Set(candidates.map((item) => item.id));
    const items = [
      ...rankItems(
        candidates,
        query.text,
        recents.filter((id) => visible.has(id)),
      ),
      ...results,
    ];
    const text = query.text;
    if (
      query.mode === "all" &&
      text &&
      text.length <= 8000 &&
      client &&
      access.notes &&
      access.allows("knowledge.search") &&
      modules.some(({ id }) => id === "notes")
    ) {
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
              requestKnowledgeSearch(client.vaultId, text);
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
  }, [open, base, query, access, recents, results, client, modules, registry, ui]);
  const run = (it: PaletteItem) => {
    if (it.isCurrent?.() === false) return;
    if (it.group !== "result") rememberCommand(it.id, recents, setRecents);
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
        if (open && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget))
          close(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)
          return;
        event.preventDefault();
        close(true);
      }}
    >
      <TitlebarSearchButton
        ref={buttonRef}
        icon={Search}
        open={open}
        listId={listId}
        label="搜索与命令"
        hint="搜索"
        shortcut={displayKeys("Mod K", browserPlatform())}
        data-testid="search-toggle"
        onClick={(event) => {
          if (open) close(true);
          else {
            setOpen(true);
            openerRef.current = event.currentTarget;
          }
        }}
      />
      {(open || dismissing) && (
        <PaletteDialog
          open={open}
          opener={openerRef}
          trigger={fallbackFocus}
          onClosed={() => setDismissing(false)}
          listId={listId}
          inputRef={inputRef}
          searching={searching || !!props.discovering}
          failed={failed || extensionFailed || !!props.accessFailed || accessDenied}
          retry={() => {
            if (accessDenied || props.accessFailed) props.refreshAccess?.();
            if (extensionFailed) refreshExtensions((n) => n + 1);
            if (failed) retry();
          }}
          run={run}
          q={q}
          query={query.text}
          setQ={(value) => {
            cancel();
            setSel(0);
            setQ(value);
          }}
          items={items}
          sel={Math.min(sel, Math.max(0, items.length - 1))}
          setSel={setSel}
          close={() => close(true)}
        />
      )}
    </div>
  );
}
