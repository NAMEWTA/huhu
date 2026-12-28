import type { EngineClient } from "@huhu/workbench";
import { BrowserNavigation } from "@huhu/workbench/web-location";
import { useContext, useEffect, useLayoutEffect, useState } from "react";
import { hasProtectedSegment } from "../shared/attachments.js";
import { archiveNoteRoute } from "./archives/route.js";
import type { NoteRef } from "./NoteExplorer.js";

// The full attachment index excludes Markdown. Give an admitted Web URL's
// document one turn to start reading after the projected notes list settles.
// Only the existing selection handler and document session can open it.
export function useDirectNoteEntry(
  engine: EngineClient,
  filesActive: boolean,
  selected: string | null,
  every: { data: readonly NoteRef[] | undefined; isError: boolean; isFetching: boolean },
) {
  const navigation = useContext(BrowserNavigation);
  const [entry, setEntry] = useState(() => {
    const path = navigation?.currentTarget("notes");
    if (
      !filesActive ||
      !navigation ||
      !path ||
      !/\.md$/i.test(path) ||
      hasProtectedSegment(path) ||
      archiveNoteRoute(path)
    )
      return null;
    return { navigation, engine, path, initial: selected, stage: "list" as "list" | "document" | "index" };
  });
  const current = filesActive && entry?.engine === engine && entry.navigation === navigation ? entry : null;
  const picked = current?.stage === "list" && selected !== current.initial;
  const cancelled = !every.data && !every.isFetching;
  const reading = current?.stage === "document" && current.path === selected;

  // A local click/close during startup wins over the address we started with.
  // An accepted Back or Forward has already changed the address and wins too.
  useLayoutEffect(() => {
    if (current && picked && current.navigation.currentTarget("notes") === current.path)
      current.navigation.push("notes", selected ?? undefined);
    if (entry && (!current || picked || (entry.stage !== "list" && entry.path !== selected))) setEntry(null);
  }, [entry, current, picked, selected]);

  useEffect(() => {
    if (!reading) return;
    // Don't wait for a lease that's still draining a previous connection.
    const release = setTimeout(
      () => setEntry((value) => (value === current ? { ...current, stage: "index" } : value)),
      0,
    );
    return () => clearTimeout(release);
  }, [current, reading]);

  return {
    indexEnabled: !current || picked || every.isError || cancelled || (current.stage !== "list" && !reading),
    ready(listsReady: boolean) {
      if (every.isError) return false;
      if (!current || picked) return listsReady;
      return every.data !== undefined && (current.stage !== "list" || !every.isFetching);
    },
    accept(path: string | null, listsReady: boolean) {
      if (!current || picked) return listsReady;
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
