import { useMotionPolicy } from "@huhu/ui";
import { ModuleReadsActive, useEngine, useEngineEventStreamState, useQueryClient } from "@huhu/workbench";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { mailDayFormatter, mailDayWindowFromDay, type MailPeriod } from "../shared/mail-calendar.js";

const documentVisible = () => typeof document === "undefined" || document.visibilityState === "visible";
const subscribeVisibility = (changed: () => void) => {
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
};
export const useMailDocumentVisible = () => useSyncExternalStore(subscribeVisibility, documentVisible, () => true);

/** Imperative readers follow the same live-module gate as capability queries, including hidden documents. */
export function useMailReadsActive() {
  const active = useContext(ModuleReadsActive);
  const visible = useMailDocumentVisible();
  return active && visible;
}

// Rows are reparented between the inline sidebar and the narrow drawer.
// Keep one deadline per uninterrupted busy interval in their common owner.
export function useMailRefreshMotion(busy: ReadonlyMap<string, string | null>) {
  const engine = useEngine();
  const active = useMailReadsActive();
  const { reduced } = useMotionPolicy();
  const deadlines = useRef({ engine, times: new Map<string | undefined, number>(), starts: busy });
  const [spinning, setSpinning] = useState<ReadonlySet<string | undefined>>(new Set());
  useLayoutEffect(() => {
    // React Activity tears down effects on hide. A refresh survives that boundary.
    const previous = deadlines.current;
    const current = new Map<string | undefined, number>();
    const now = performance.now();
    const wallTime = Date.now();
    for (const [key, started] of busy) {
      // Reopening may observe a different scheduled run for the same account.
      const priorStart = previous.starts.get(key);
      const sameRun =
        previous.engine === engine && priorStart !== undefined && (!started || !priorStart || started === priorStart);
      const elapsed = started ? Math.max(0, wallTime - Date.parse(started)) : 0;
      const end = now + (Number.isFinite(elapsed) ? Math.max(0, 10_000 - elapsed) : 0);
      const until = sameRun ? Math.min(previous.times.get(key) ?? end, end) : end;
      current.set(key, until);
      // The toolbar stays static while any original account is still refreshing.
      const group = sameRun ? (previous.times.get(undefined) ?? until) : until;
      current.set(undefined, Math.min(current.get(undefined) ?? until, until, group));
    }
    deadlines.current = { engine, times: current, starts: busy };

    let timer: ReturnType<typeof setTimeout> | undefined;
    function update() {
      const time = performance.now();
      let next = Infinity;
      const visible = new Set<string | undefined>();
      if (active && !reduced) {
        for (const [key, end] of current) {
          if (end <= time) continue;
          visible.add(key);
          next = Math.min(next, end);
        }
      }
      setSpinning((old) => (old.size === visible.size && [...old].every((id) => visible.has(id)) ? old : visible));
      if (next !== Infinity) timer = setTimeout(update, Math.ceil(next - time));
    }
    update();
    return () => clearTimeout(timer);
  }, [active, reduced, busy, engine]);
  return spinning;
}

/** A stable date-filter window. There is no clock for all-mail and no render on a same-day tick. */
export function useMailDayWindow(period: MailPeriod, zone: string | null) {
  const active = useContext(ModuleReadsActive);
  const visible = useMailDocumentVisible();
  const limited = period !== "all" && !!zone;
  const formatter = useMemo(() => (limited && zone ? mailDayFormatter(zone) : null), [limited, zone]);
  const snapshot = useCallback(() => formatter?.(new Date()) ?? null, [formatter]);
  const subscribe = useCallback(
    (changed: () => void) => {
      if (!active || !visible || !formatter) return () => undefined;
      let observed = snapshot();
      const check = () => {
        if (!documentVisible()) return;
        const next = snapshot();
        if (next === observed) return;
        observed = next;
        changed();
      };
      const timer = setInterval(check, 30_000);
      window.addEventListener("focus", check);
      window.addEventListener("pageshow", check);
      return () => {
        clearInterval(timer);
        window.removeEventListener("focus", check);
        window.removeEventListener("pageshow", check);
      };
    },
    [active, visible, formatter, snapshot],
  );
  const day = useSyncExternalStore(subscribe, snapshot, snapshot);
  return useMemo(() => (day && zone ? mailDayWindowFromDay(period, zone, day) : undefined), [day, period, zone]);
}

// Imperative body/search reads are not QueryClient snapshots. Reconcile them with the
// same recovery observation as cache-backed reads; do not introduce an independent writer.
export const MailReadRevision = createContext(0);
export const useMailReadRevision = () => useContext(MailReadRevision);

const FALLBACK_MS = 15_000;
const fallbackReads = (name: unknown) =>
  name === "mail.accounts.list" ||
  name === "mail.sync.settings" ||
  name === "mail.sync.status" ||
  name === "mail.messages.latest" ||
  String(name).startsWith("mail.conversations.");

export function useMailReadObservation(): number {
  const engine = useEngine();
  const query = useQueryClient();
  const active = useContext(ModuleReadsActive);
  const visible = useMailDocumentVisible();
  const stream = useEngineEventStreamState();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!active || !visible) return;
    return engine.onSnapshot(() => {
      if (documentVisible()) setRevision((current) => current + 1);
    });
  }, [active, visible, engine]);
  useEffect(() => {
    if (!active || !visible || stream !== "reconnecting") return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (!cancelled && documentVisible()) timer = setTimeout(check, FALLBACK_MS);
    };
    const check = () => {
      if (cancelled || !documentVisible()) return;
      // Only actual outage, current Vault, active query observers. Never refresh/sync
      // an external mailbox or mutate any draft/delivery. No overlapping fallback cycles.
      setRevision((current) => current + 1);
      void query
        .invalidateQueries(
          {
            predicate: ({ queryKey: [vault, capability] }) => vault === engine.vaultId && fallbackReads(capability),
            refetchType: "active",
          },
          { cancelRefetch: false },
        )
        .then(schedule, schedule);
    };
    schedule();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, visible, stream, engine, query]);
  return revision;
}
