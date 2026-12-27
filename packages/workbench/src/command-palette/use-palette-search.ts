import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ContributionSnapshot } from "../contributions.js";
import type { CommandPaletteProps } from "./CommandPalette.js";
import { LatestOnly, type PaletteItem } from "./palette-model.js";
import { paletteHits, paletteQuery, wantsSearch } from "./palette-query.js";
import { searchItems } from "./palette-results.js";

const noResults: readonly PaletteItem[] = [];

export function usePaletteSearch(
  { registry, ui, client, onOpenResult, capabilities }: CommandPaletteProps,
  snapshot: ContributionSnapshot | null,
  raw: string,
  returnFocus: () => HTMLElement | null,
) {
  const query = useMemo(() => paletteQuery(raw), [raw]);
  const owner = useMemo(() => {
    const allows = (name: string) => !capabilities || capabilities.has(name);
    const module = (name: string) => snapshot?.modules.some(({ id }) => id === name) === true;
    return {
      client,
      snapshot,
      allows,
      notes: allows("notes.read") && (module("notes") || (!capabilities && query.mode === "all")),
      tasks: allows("tasks.read") && (module("tasks") || (!capabilities && query.mode === "all")),
    };
  }, [client, snapshot, capabilities, query.mode]);
  const latest = useRef(new LatestOnly());
  const [results, setResults] = useState<{ owner: typeof owner; items: PaletteItem[] }>();
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const cancel = useCallback(() => latest.current.cancel(), []);
  const reset = useCallback(() => {
    cancel();
    setResults(undefined);
    setFailed(false);
    setSearching(false);
  }, [cancel]);
  useLayoutEffect(() => {
    if (!snapshot || !client || !wantsSearch(query, owner)) {
      reset();
      return;
    }
    const request = latest.current.next();
    const isLatest = () => request.isCurrent() && ui.getState().paletteOpen && registry.getSnapshot() === snapshot;
    setSearching(true);
    setFailed(false);
    const timer = setTimeout(() => {
      void paletteHits(client, query, owner, request.signal)
        .then((hits) => {
          if (isLatest()) setResults({ owner, items: searchItems(hits, isLatest, onOpenResult, returnFocus) });
        })
        .catch(() => {
          if (!isLatest()) return;
          setResults(undefined);
          setFailed(true);
        })
        .finally(() => {
          if (isLatest()) setSearching(false);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      cancel();
    };
  }, [client, snapshot, query, owner, attempt, registry, ui, onOpenResult, returnFocus, reset, cancel]);
  const accessDenied =
    !!snapshot &&
    !!client &&
    !!capabilities &&
    query.mode !== "commands" &&
    !wantsSearch(query, owner) &&
    (query.mode === "all"
      ? query.text.length >= 2 || /\p{Script=Han}/u.test(query.text)
      : snapshot.modules.some(({ id }) => id === (query.mode === "tasks" ? "tasks" : "notes")));
  return {
    accessDenied,
    query,
    results: results?.owner === owner ? results.items : noResults,
    searching,
    failed,
    access: owner,
    cancel,
    reset,
    retry: () => retry((n) => n + 1),
  };
}
