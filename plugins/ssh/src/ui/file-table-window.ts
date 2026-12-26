import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
const OVERSCAN = 6;
// Server output and the hydration render retain the ordinary estimated range.
// A fresh client mount can read a single real row in its layout-effect cycle.
const noGeometrySubscription = () => () => undefined;
const clientGeometry = () => true;
const serverGeometry = () => false;
export const VIRTUAL_FILE_THRESHOLD = 120;
export function fileTableWindow(
  count: number,
  scrollTop: number,
  viewport: number,
  rowHeight: number,
  headerHeight: number,
) {
  const unit = Math.max(1, rowHeight);
  const top = Math.min(Math.max(0, scrollTop - headerHeight), Math.max(0, count * unit - viewport));
  const start = Math.max(0, Math.floor(top / unit) - OVERSCAN);
  const end = Math.min(count, Math.ceil((top + viewport) / unit) + OVERSCAN);
  return { start, end, before: start * unit, after: (count - end) * unit };
}
type WindowBinding = {
  region: HTMLDivElement;
  host: HTMLElement;
  header: HTMLTableSectionElement | null;
  row: HTMLTableRowElement | null;
  observer?: ResizeObserver;
};

function geometry({ region, host }: WindowBinding) {
  const offset =
    region === host ? 0 : region.getBoundingClientRect().top - host.getBoundingClientRect().top + host.scrollTop;
  return { host, offset };
}

export function useFileTableWindow(count: number, compact: boolean, scope: string) {
  const enabled = count > VIRTUAL_FILE_THRESHOLD;
  const estimate = compact ? 32 : 40;
  const regionRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLTableSectionElement>(null);
  const firstRow = useRef<HTMLTableRowElement | null>(null);
  const binding = useRef<WindowBinding | undefined>(undefined);
  const committedEstimate = useRef(estimate);
  const committedScope = useRef<string | undefined>(undefined);
  const hasClientGeometry = useSyncExternalStore(noGeometrySubscription, clientGeometry, serverGeometry);
  const [view, setView] = useState({
    scrollTop: 0,
    height: 448,
    rowHeight: estimate,
    headerHeight: 40,
    measured: false,
  });

  // Compare against the latest queued measurement, including changes that
  // have not committed yet. An identical first ResizeObserver delivery must
  // not enqueue another render of the complete window.
  const lastMeasurement = useRef(view);

  // Track the actual first mounted row, not its array index. React can keep
  // the same window start while replacing a name/row on a directory reread.
  const firstRowRef = useCallback((row: HTMLTableRowElement | null) => {
    firstRow.current = row;
    if (row)
      return () => {
        if (firstRow.current === row) firstRow.current = null;
      };
  }, []);

  const measure = useCallback(() => {
    const current = binding.current;
    if (!current) return;
    const { host, offset } = geometry(current);
    const header = current.header?.getBoundingClientRect().height ?? 0;
    const row = current.row?.getBoundingClientRect().height ?? 0;
    const next = {
      scrollTop: Math.max(0, host.scrollTop - offset),
      height: host.clientHeight || 448,
      rowHeight: row > 0 ? row : committedEstimate.current,
      headerHeight: header > 0 ? header : 40,
      measured: true,
    };
    const previous = lastMeasurement.current;
    if (
      previous.measured &&
      Math.abs(next.scrollTop - previous.scrollTop) < 0.1 &&
      Math.abs(next.height - previous.height) < 0.1 &&
      Math.abs(next.rowHeight - previous.rowHeight) < 0.1 &&
      Math.abs(next.headerHeight - previous.headerHeight) < 0.1
    )
      return;
    lastMeasurement.current = next;
    setView(next);
  }, []);

  const detach = useCallback(() => {
    const current = binding.current;
    if (!current) return;
    binding.current = undefined;
    current.host.removeEventListener("scroll", measure);
    current.observer?.disconnect();
  }, [measure]);

  // A committed viewport owns one native listener and observer. Compare DOM
  // identities after refs settle; a window/start/row change only replaces
  // the specific observed row, not the host's lifetime or listener.
  useLayoutEffect(() => {
    const region = regionRef.current;
    const host = region?.parentElement?.closest<HTMLElement>(".ssh-file-list") ?? region;
    const scopeChanged = committedScope.current !== scope;
    const estimateChanged = committedEstimate.current !== estimate;
    committedScope.current = scope;
    committedEstimate.current = estimate;
    // New directory scope starts at its own first row; ordinary same-scope
    // sorting/re-reading and row replacement retain the scroll position.
    if (scopeChanged && host) host.scrollTop = 0;
    if (!enabled || !region || !host) {
      detach();
      return;
    }

    let current = binding.current;
    const ownerChanged = !current || current.host !== host || current.region !== region;
    if (ownerChanged) {
      detach();
      const next: WindowBinding = { region, host, header: null, row: null };
      if (typeof ResizeObserver !== "undefined") {
        next.observer = new ResizeObserver(() => {
          if (binding.current === next) measure();
        });
      }
      binding.current = current = next;
      host.addEventListener("scroll", measure, { passive: true });
      current.observer?.observe(host);
    }
    if (!current) return;
    const header = headerRef.current;
    const row = firstRow.current;
    const headerChanged = current.header !== header;
    const rowChanged = current.row !== row;
    if (headerChanged) {
      if (current.header) current.observer?.unobserve(current.header);
      current.header = header;
      if (header) current.observer?.observe(header);
    }
    if (rowChanged) {
      if (current.row) current.observer?.unobserve(current.row);
      current.row = row;
      if (row) current.observer?.observe(row);
    }
    // Initial, scope and density commits need one complete synchronous
    // geometry read. For subsequent row-only switches the native observer
    // reports the new actual row; without it retain synchronous measurement.
    if (ownerChanged || scopeChanged || estimateChanged || headerChanged || (rowChanged && !current.observer))
      measure();
  });
  useLayoutEffect(() => detach, [detach]);

  const window = useMemo(
    () =>
      !enabled
        ? { start: 0, end: count, before: 0, after: 0 }
        : hasClientGeometry && !view.measured
          ? // A single genuine row and the usual virtual spacer establish real
            // geometry without synchronously laying out an estimated batch.
            // measure() runs in the layout effect and commits the full actual
            // range before paint, even if no native ResizeObserver is available.
            { start: 0, end: 1, before: 0, after: (count - 1) * estimate }
          : fileTableWindow(count, view.scrollTop, view.height, view.rowHeight, view.headerHeight),
    [enabled, count, view, hasClientGeometry, estimate],
  );
  const scrollTo = useCallback(
    (index: number) => {
      const current = binding.current;
      if (!current || index < 0 || index >= count) return;
      const { host, offset } = geometry(current);
      const rowTop = offset + view.headerHeight + index * view.rowHeight;
      if (rowTop < host.scrollTop) host.scrollTop = rowTop;
      else if (rowTop + view.rowHeight > host.scrollTop + (host.clientHeight || view.height))
        host.scrollTop = rowTop + view.rowHeight - (host.clientHeight || view.height);
      measure();
    },
    [count, view, measure],
  );
  return { enabled, window, regionRef, headerRef, firstRowRef, scrollTo };
}
