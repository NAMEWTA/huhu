import type { EngineClient } from "@huhu/workbench";
import { BrowserNavigation } from "@huhu/workbench/web-location";
import { type Dispatch, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { hasProtectedSegment } from "../shared/attachments.js";
import { archiveNoteRoute } from "./archives/route.js";
import type { useNotesExplorerLists } from "./NotesModuleExplorer.js";
import type { ShellAction } from "./tabs/shellState.js";
import { isTabProjectionActive } from "./tabs/useNotesTabRestore.js";

// The full attachment index excludes Markdown. Give an admitted Web URL's
// document one turn to start reading after the projected notes list settles.
// Only the existing selection handler and document session can open it.
export function useDirectNoteEntry(
  engine: EngineClient,
  active: boolean,
  selected: string | null,
  every: ReturnType<typeof useNotesExplorerLists>["every"],
  dispatch: Dispatch<ShellAction>,
  inSecondaryView: boolean,
) {
  const navigation = useContext(BrowserNavigation);
  type Owner = { engine: EngineClient; navigation: NonNullable<typeof navigation> };
  const pendingTab = useRef<(Owner & { address: string | undefined }) | null>(null);
  const localView = useRef<(Owner & { address: string | null }) | null>(null);
  const [entry, setEntry] = useState(() => {
    const path = navigation?.currentTarget("notes");
    if (!active || !navigation || !path || !/\.md$/i.test(path) || hasProtectedSegment(path) || archiveNoteRoute(path))
      return null;
    return { navigation, engine, path, stage: "list" as "list" | "document" | "index" };
  });
  const current = active && entry?.engine === engine && entry.navigation === navigation ? entry : null;
  const cancelled = !every.data && !every.isFetching;
  const reading = current?.stage === "document" && current.path === selected;

  useLayoutEffect(() => {
    // Publish only an explicit action after the reducer has resolved the next tab.
    // Restoring a vault or pruning cached paths must never take over a browser URL.
    const intent = pendingTab.current;
    pendingTab.current = null;
    if (
      intent &&
      active &&
      intent.engine === engine &&
      intent.navigation === navigation &&
      intent.address === navigation.currentTarget("notes")
    ) {
      navigation.push("notes", selected ?? undefined);
      localView.current = selected === null ? { engine, navigation, address: null } : null;
    }
    if (!active || localView.current?.engine !== engine || localView.current.navigation !== navigation)
      localView.current = null;
    if (entry && (!current || (entry.stage !== "list" && entry.path !== selected))) setEntry(null);
  });

  useEffect(() => {
    if (!reading) return;
    // Don't wait for a lease that's still draining a previous connection.
    const release = setTimeout(
      () => setEntry((value) => (value === current ? { ...current, stage: "index" } : value)),
      0,
    );
    return () => clearTimeout(release);
  }, [current, reading]);

  function ready(listsReady: boolean) {
    if (every.isError || !isTabProjectionActive(every)) return false;
    if (!current) return listsReady;
    return every.data !== undefined && (current.stage !== "list" || !every.isFetching);
  }

  function leaveFiles(listsReady: boolean) {
    if (!active || !navigation || ready(listsReady)) return;
    // A secondary view may still be loading. Its click supersedes the address now.
    pendingTab.current = null;
    localView.current = { engine, navigation, address: null };
    dispatch({ type: "leave-files" });
    navigation.push("notes");
    setEntry(null);
  }

  return {
    indexEnabled: !current || every.isError || cancelled || (current.stage !== "list" && !reading),
    ready,
    suspend() {
      // The browser may already show the list while a file tab is still selected.
      if (active && navigation && inSecondaryView)
        localView.current ??= { engine, navigation, address: navigation.currentTarget("notes") ?? null };
    },
    leaveFiles,
    browse(listsReady: boolean, setBrowse: (open: boolean) => void) {
      leaveFiles(listsReady);
      setBrowse(true);
    },
    trackSelection(activeKey: string | null, listsReady: boolean): Dispatch<ShellAction> {
      if (!active || !navigation || ready(listsReady)) return dispatch;
      return (action) => {
        if (
          action.type === "open" ||
          action.type === "focus" ||
          (action.type === "close" && action.key === activeKey)
        ) {
          pendingTab.current = { engine, navigation, address: navigation.currentTarget("notes") };
          setEntry(null);
        }
        dispatch(action);
      };
    },
    accept(path: string | null, listsReady: boolean) {
      // Don't open the narrow file drawer over a view the user has just chosen.
      if (localView.current) {
        const { address } = localView.current;
        localView.current = null;
        if (path === address && (path === null || inSecondaryView)) return false;
      }
      if (!current) return listsReady;
      if (path !== current.path) {
        setEntry(null);
        return listsReady;
      }
      if (current.stage === "list") {
        const visible = every.data?.some((note) => note.path === path);
        setEntry({ ...current, stage: visible ? "document" : "index" });
      }
      return true;
    },
  };
}

/** Losing the subscription can also mean an ordinary query reset without a pause or error. */
export function useNoteAddressReady(
  direct: ReturnType<typeof useDirectNoteEntry>,
  active: boolean,
  listsReady: boolean,
) {
  const ready = active && direct.ready(listsReady);
  const subscribed = useRef(false);
  useLayoutEffect(() => {
    if (subscribed.current && !ready) direct.suspend();
    subscribed.current = ready;
  });
  return ready;
}
