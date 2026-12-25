import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
const OVERSCAN = 6;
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
export function useFileTableWindow(count: number, compact: boolean, scope: string) {
  const enabled = count > VIRTUAL_FILE_THRESHOLD;
  const estimate = compact ? 32 : 40;
  const regionRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLTableSectionElement>(null);
  const [view, setView] = useState({ scrollTop: 0, height: 448, rowHeight: estimate, headerHeight: 40 });
  const owner = () => {
    const region = regionRef.current;
    return region?.parentElement?.closest<HTMLElement>(".ssh-file-list") ?? region;
  };
  const geometry = () => {
    const region = regionRef.current,
      host = owner();
    if (!region || !host) return undefined;
    const offset =
      region === host ? 0 : region.getBoundingClientRect().top - host.getBoundingClientRect().top + host.scrollTop;
    return { region, host, offset };
  };
  const measure = useCallback(() => {
    const current = geometry();
    if (!current) return;
    const { region, host, offset } = current;
    const header = headerRef.current?.getBoundingClientRect().height ?? 0;
    const row = region.querySelector<HTMLElement>('[data-testid="files-row"]')?.getBoundingClientRect().height ?? 0;
    const next = {
      scrollTop: Math.max(0, host.scrollTop - offset),
      height: host.clientHeight || 448,
      rowHeight: row > 0 ? row : estimate,
      headerHeight: header > 0 ? header : 40,
    };
    setView((previous) =>
      Object.keys(next).every(
        (key) => Math.abs(next[key as keyof typeof next] - previous[key as keyof typeof next]) < 0.1,
      )
        ? previous
        : next,
    );
  }, [estimate]);
  const committedScope = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (committedScope.current === scope) return;
    const initialCommit = committedScope.current === undefined;
    committedScope.current = scope;
    // A new committed directory starts at its own first row. Re-reading or sorting the same directory stays put.
    const host = owner();
    if (host) host.scrollTop = 0;
    // The initial observer effect below measures the same committed geometry.
    // Later directory replacements still need the immediate reset measurement.
    if (enabled && !initialCommit) measure();
  }, [scope, enabled, measure]);
  const window = useMemo(
    () =>
      enabled
        ? fileTableWindow(count, view.scrollTop, view.height, view.rowHeight, view.headerHeight)
        : { start: 0, end: count, before: 0, after: 0 },
    [enabled, count, view],
  );
  useLayoutEffect(() => {
    if (!enabled) return;
    const current = geometry();
    if (!current) return;
    const { region, host } = current;
    measure();
    host.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(host);
    if (headerRef.current) observer?.observe(headerRef.current);
    const row = region.querySelector<HTMLElement>('[data-testid="files-row"]');
    if (row) observer?.observe(row);
    return () => {
      host.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, [enabled, measure, window.start]);
  const scrollTo = useCallback(
    (index: number) => {
      const current = geometry();
      if (!current || index < 0 || index >= count) return;
      const { host, offset } = current;
      const rowTop = offset + view.headerHeight + index * view.rowHeight;
      if (rowTop < host.scrollTop) host.scrollTop = rowTop;
      else if (rowTop + view.rowHeight > host.scrollTop + (host.clientHeight || view.height))
        host.scrollTop = rowTop + view.rowHeight - (host.clientHeight || view.height);
      measure();
    },
    [count, view, measure],
  );
  return { enabled, window, regionRef, headerRef, scrollTo };
}
