import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { randomUuidV4, type EngineClient } from "@huhu/workbench";
import type { FileSearch } from "../shared/files.js";

// The engine allows one search per file session. Even after a panel remounts,
// let the previous search release its slot before submitting the next one.
type FileSearchRequest = { cancel?: () => void };
const stoppingSearches = new WeakMap<EngineClient, Map<string, Promise<unknown>>>();
function stopRemoteSearch(engine: EngineClient, fileSessionId: string, searchId: string, pending: Promise<FileSearch>) {
  const sessions = stoppingSearches.get(engine) ?? new Map<string, Promise<unknown>>();
  stoppingSearches.set(engine, sessions);
  // Only the search owns the slot. A delayed cancellation is scoped to its
  // original ID and its response must never hold up the next search.
  void engine
    .call("ssh.fileSessions.cancelSearch", { fileSessionId, searchId }, { write: true })
    .catch(() => undefined);
  const settled = pending.catch(() => undefined);
  sessions.set(fileSessionId, settled);
  void settled.then(() => {
    if (sessions.get(fileSessionId) === settled) sessions.delete(fileSessionId);
  });
}

export function useFileSearch(
  directoryOwner: { engine: EngineClient; key: string },
  fileSessionId: string,
  cwd: string,
  ready: boolean,
  setError: (message: string | null) => void,
) {
  const { engine } = directoryOwner;
  const [searchOpen, setSearchOpen] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const [{ recursive, query }, setInput] = useState({ recursive: true, query: "" });
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<FileSearch>();
  const activeSearch = useRef<FileSearchRequest | null>(null);

  const clearFilter = useCallback(() => {
    setInput((prev) => (prev.recursive || !prev.query ? prev : { ...prev, query: "" }));
  }, []);
  const retireSearch = useCallback(() => {
    const current = activeSearch.current;
    activeSearch.current = null;
    current?.cancel?.();
  }, []);
  useLayoutEffect(() => {
    setSearching(false);
    setMatches(undefined);
    clearFilter();
    return retireSearch;
  }, [directoryOwner, cwd, ready, retireSearch, clearFilter]);

  async function find() {
    if (!ready || !cwd || !recursive || activeSearch.current || !query.trim()) return;
    const current: FileSearchRequest = {};
    activeSearch.current = current;
    setSearching(true);
    setMatches(undefined);
    setError(null);
    try {
      const stopping = stoppingSearches.get(engine)?.get(fileSessionId);
      if (stopping) await stopping;
      if (activeSearch.current !== current) return;
      const searchId = randomUuidV4();
      const pending = engine.call<FileSearch>(
        "ssh.fileSessions.search",
        { fileSessionId, path: cwd, query: query.trim(), searchId },
        { write: true },
      );
      current.cancel = () => stopRemoteSearch(engine, fileSessionId, searchId, pending);
      const result = await pending;
      if (activeSearch.current === current) setMatches(result);
    } catch (error) {
      if (activeSearch.current !== current) return;
      if (error instanceof Error && !error.message.includes("已取消")) setError(error.message);
    } finally {
      if (activeSearch.current === current) {
        activeSearch.current = null;
        setSearching(false);
      }
    }
  }

  function changeInput(query: string, recursive: boolean) {
    retireSearch();
    setSearching(false);
    setInput({ query, recursive });
    setMatches(undefined);
  }

  function clearSearch() {
    changeInput("", recursive);
  }

  function cancelSearch() {
    clearSearch();
    setSearchOpen(false);
    searchButton.current?.focus();
  }

  return {
    searchButton,
    searchOpen,
    setSearchOpen,
    clearSearch,
    cancelSearch,
    recursive,
    find,
    query,
    changeQuery: (value: string) => changeInput(value, recursive),
    changeRecursive: (value: boolean) => changeInput(query, value),
    matches,
    setMatches,
    searching,
    filter: recursive ? "" : query,
    clearFilter,
  };
}
