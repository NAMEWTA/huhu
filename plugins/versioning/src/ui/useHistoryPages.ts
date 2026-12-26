import { useCapability, useEngine, useEngineEvents } from "@huhu/workbench";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export interface HistoryEntry {
  id: string;
  at: string;
  source: string;
  title: string | null;
  path: string;
}
interface Page {
  entries: HistoryEntry[];
  next: string | null;
  snapshot: string;
}
type Appended = { scope: string; key: string; entries: HistoryEntry[]; next: string | null };

function segment(base: Page | undefined, extra: Appended | undefined) {
  return {
    entries: [...(base?.entries ?? []), ...(extra?.entries ?? [])],
    next: extra ? extra.next : (base?.next ?? null),
  };
}

/** First page is an ordinary observed workbench query. Only the user opens
 * an older parent page; a different file, Vault, scope or snapshot never
 * inherits its entries or cursor. Direct old links use a separate segment. */
export function useHistoryPages(file: string | null, selected: string | null, active: boolean) {
  const engine = useEngine();
  const first = useCapability<Page>("history.timelinePage", { path: file ?? "" }, { enabled: active && file !== null });
  const requestIdentity = JSON.stringify([engine.connectionGeneration, engine.vaultId, file]);
  const [normalExtra, setNormalExtra] = useState<Appended>();
  const [anchorExtra, setAnchorExtra] = useState<Appended>();
  const [anchorChoice, setAnchorChoice] = useState<{ scope: string; id: string }>();
  const [blockedAt, setBlockedAt] = useState<number | null>(null);
  const [failure, setFailure] = useState<{ scope: string; key: string; message: string }>();
  const [loading, setLoading] = useState<{ scope: string; key: string; controller: AbortController }>();
  const inFlight = useRef<AbortController | null>(null);
  const refetchedAnchor = useRef("");
  const policyGeneration = useRef(0);
  const waitingForScope =
    blockedAt !== null && (!first.isSuccess || first.isFetching || first.dataUpdatedAt <= blockedAt);
  useEffect(() => {
    if (blockedAt !== null && !waitingForScope) setBlockedAt(null);
  }, [blockedAt, waitingForScope]);
  useEngineEvents((event) => {
    if (event.type !== "knowledge.policyChanged" && event.type !== "engine.closing") return;
    // The existing provider invalidates the queries at this boundary. Do not
    // expose accumulated rows while their first-page observation is obsolete.
    policyGeneration.current++;
    setBlockedAt(first.dataUpdatedAt);
    setNormalExtra(undefined);
    setAnchorExtra(undefined);
    setAnchorChoice(undefined);
    setFailure(undefined);
    inFlight.current?.abort();
    inFlight.current = null;
  });
  const scope =
    active && file && first.isSuccess && first.data && !waitingForScope
      ? JSON.stringify([engine.connectionGeneration, engine.vaultId, file, first.data.snapshot])
      : "";
  const normal = segment(
    scope ? first.data : undefined,
    scope && normalExtra?.scope === scope ? normalExtra : undefined,
  );
  const inNormal = !!selected && normal.entries.some(({ id }) => id === selected);
  const anchored = !!scope && !!selected && !inNormal;
  const anchorRoot = anchorChoice?.scope === scope ? anchorChoice.id : selected;
  const anchorQuery = useCapability<Page>(
    "history.timelinePage",
    { path: file ?? "", ...(anchorRoot && { anchor: anchorRoot }) },
    { enabled: anchored && !!anchorRoot },
  );
  const anchorMatches = !!scope && anchorQuery.data?.snapshot === first.data?.snapshot;
  const anchorPage = segment(
    anchorMatches ? anchorQuery.data : undefined,
    anchorMatches && anchorExtra?.scope === scope && anchorExtra.key === anchorRoot ? anchorExtra : undefined,
  );
  const anchorContains =
    !!selected && (anchorRoot === selected || anchorPage.entries.some(({ id }) => id === selected));
  useEffect(() => {
    if (!anchored || !selected || !scope) return;
    if (anchorChoice?.scope !== scope || !anchorContains) setAnchorChoice({ scope, id: selected });
  }, [anchored, selected, scope, anchorChoice?.scope, anchorContains]);
  const key = anchored ? (anchorRoot ?? "missing") : "latest";
  const shown = anchored ? (anchorMatches && anchorContains ? anchorPage : { entries: [], next: null }) : normal;
  const live = useRef({ scope, key, active, requestIdentity });
  useLayoutEffect(() => {
    live.current = { scope, key, active, requestIdentity };
    return () => {
      live.current.active = false;
      inFlight.current?.abort();
      inFlight.current = null;
    };
  }, [scope, key, active, requestIdentity]);
  useEffect(() => {
    if (active) return;
    // A parked pane does not retain a separate stale page cache.
    setNormalExtra(undefined);
    setAnchorExtra(undefined);
    setAnchorChoice(undefined);
    setFailure(undefined);
  }, [active]);
  useEffect(() => {
    if (!anchored || !scope || !anchorQuery.isSuccess || anchorQuery.isFetching || anchorMatches) return;
    const request = JSON.stringify([scope, key]);
    if (refetchedAnchor.current === request) return;
    refetchedAnchor.current = request;
    void anchorQuery.refetch().then((reply) => {
      if (live.current.scope !== scope || live.current.key !== key || !live.current.active) return;
      if (!reply.isSuccess || reply.data?.snapshot !== first.data?.snapshot)
        setFailure({ scope, key, message: "文件历史已变化，请重新读取时间线。" });
    });
  }, [
    anchored,
    scope,
    key,
    anchorQuery.isSuccess,
    anchorQuery.isFetching,
    anchorMatches,
    anchorQuery.refetch,
    first.data?.snapshot,
  ]);
  const currentFailure = failure?.scope === scope && failure.key === key ? failure.message : null;
  const busy = !!loading && loading.scope === scope && loading.key === key && !loading.controller.signal.aborted;
  const isSuccess =
    !!scope &&
    first.isSuccess &&
    (!anchored || (anchorQuery.isSuccess && anchorMatches && anchorContains)) &&
    !currentFailure;
  const isError = first.isError || (anchored && anchorQuery.isError) || !!currentFailure;
  async function loadMore() {
    const cursor = shown.next;
    if (!file || !scope || !cursor || !isSuccess || !active || inFlight.current) return;
    const snapshot = first.data!.snapshot;
    const controller = new AbortController();
    inFlight.current = controller;
    setLoading({ scope, key, controller });
    setFailure(undefined);
    try {
      const result = await engine.call<Page>(
        "history.timelinePage",
        { path: file, cursor },
        { signal: controller.signal },
      );
      if (controller.signal.aborted || !live.current.active || live.current.scope !== scope || live.current.key !== key)
        return;
      if (result.snapshot !== snapshot || result.next === cursor) throw new Error("文件历史已变化，请重新读取时间线。");
      const seen = new Set(shown.entries.map(({ id }) => id));
      for (const row of result.entries) {
        if (seen.has(row.id)) throw new Error("文件历史页未能确认，请重新读取时间线。");
        seen.add(row.id);
      }
      const setExtra = anchored ? setAnchorExtra : setNormalExtra;
      setExtra((previous) => ({
        scope,
        key,
        entries: [...(previous?.scope === scope && previous.key === key ? previous.entries : []), ...result.entries],
        next: result.next,
      }));
    } catch (error) {
      if (!controller.signal.aborted && live.current.active && live.current.scope === scope && live.current.key === key)
        setFailure({ scope, key, message: error instanceof Error ? error.message : "无法读取更早版本。" });
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
        setLoading(undefined);
      }
    }
  }
  async function refetch() {
    const generation = policyGeneration.current;
    inFlight.current?.abort();
    inFlight.current = null;
    setLoading(undefined);
    setNormalExtra(undefined);
    setAnchorExtra(undefined);
    setFailure(undefined);
    refetchedAnchor.current = "";
    const reply = await first.refetch();
    if (
      live.current.requestIdentity !== requestIdentity ||
      !live.current.active ||
      policyGeneration.current !== generation
    )
      return;
    if (reply?.isSuccess) setBlockedAt(null);
    if (anchored) await anchorQuery.refetch();
  }
  return {
    data: shown.entries,
    next: shown.next,
    anchored,
    loadingMore: busy,
    isFetching:
      busy || first.isFetching || first.isPaused || (anchored && (anchorQuery.isFetching || anchorQuery.isPaused)),
    loadMore,
    isSuccess,
    isError,
    isPending: !!file && (waitingForScope || first.isPending || (anchored && !isSuccess && !isError)),
    error: currentFailure ? new Error(currentFailure) : (first.error ?? (anchored ? anchorQuery.error : null)),
    refetch,
  };
}
