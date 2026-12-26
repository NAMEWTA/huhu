import {
  defaultRangeExtractor,
  elementScroll,
  measureElement,
  observeElementRect,
  useVirtualizer,
  type Range,
  type Virtualizer,
} from "@tanstack/react-virtual";
import {
  createContext,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

export interface VirtualRowGroup<K extends string | number = number> {
  key: K;
  start: number;
  end: number;
}

export const VirtualRowGroupRetention = createContext<((id: string, batch: number | null) => void) | null>(null);

interface RowLayout<T> {
  rows: readonly T[];
  batches: VirtualRowGroup[];
  nextKey: number;
  size: number;
  limit: number;
}

function groupRows<T extends { id: string }>(
  rows: readonly T[],
  size: number,
  limit: number,
  previous?: RowLayout<T>,
): RowLayout<T> {
  const batches: VirtualRowGroup[] = [];
  let nextKey = previous?.nextKey ?? 0;
  let key = nextKey++;
  let start = 0;

  function append(end: number) {
    while (end - start > limit) {
      batches.push({ key, start, end: start + size });
      start += size;
      key = nextKey++;
    }
    if (end > start) batches.push({ key, start, end });
    start = end;
  }

  if (previous && previous.batches.length > 0) {
    // Keep a boundary at the first surviving row in each batch so a routine
    // insertion or removal does not remount controls in every later batch.
    const positions = new Map(rows.map(({ id }, index) => [id, index]));
    // A prefix inserted before the first surviving row needs its own key too.
    for (const batch of previous.batches) {
      const boundary = previous.rows.slice(batch.start, batch.end).find(({ id }) => (positions.get(id) ?? -1) >= start);
      if (!boundary) continue;
      append(positions.get(boundary.id)!);
      key = batch.key;
    }
  }
  append(rows.length);
  return { rows, batches, nextKey, size, limit };
}

/** Preserve group keys across insertion and removal so a focused control keeps its DOM node. */
export function useStableRowGroups<T extends { id: string }>(rows: readonly T[], size: number, limit: number) {
  if (!Number.isInteger(size) || size < 1 || !Number.isInteger(limit) || limit < size)
    throw new Error("Invalid row group size or limit");
  const [previous, setLayout] = useState(() => groupRows(rows, size, limit));
  const sameSize = previous.size === size && previous.limit === limit;
  const layout =
    previous.rows === rows && sameSize ? previous : groupRows(rows, size, limit, sameSize ? previous : undefined);
  if (layout !== previous) setLayout(layout);
  return layout.batches;
}

export interface VirtualRowGroupGeometry {
  totalHeight: number;
  mountedIndexes: readonly number[];
  /** All sizes use the same measurements as the mounted row batches. */
  batch(index: number): { top: number; bottom: number; size: number } | undefined;
}

interface Props<K extends string | number> {
  scrollSelector: string;
  rowSelector: string;
  headingSelector?: string;
  rowGap?: number;
  estimatedRowHeight: number;
  groupClassName: string;
  pinnedKeys?: ReadonlySet<K>;
  estimateBatchHeight?(batch: VirtualRowGroup<K>, sampledRowHeight: number): number;
  containerRole?: "list" | "group" | "presentation";
  containerClassName?: string;
  groupStyle?: CSSProperties;
  /** Re-read a nested list origin when its enclosing positioned group moves. */
  layoutAnchor?: number | undefined;
  /** An outer group can retain focus originating inside a nested row window. */
  nestedFocus?: boolean;
  /** Optional overlays share actual/estimated batch geometry, even in small lists. */
  renderOverlay?(geometry: VirtualRowGroupGeometry): ReactNode;

  batches: readonly VirtualRowGroup<K>[];
  selectedIndex: number;
  windowed: boolean;
  renderBatch(batch: VirtualRowGroup<K>, offset?: number): ReactNode;
}

type BatchVirtualizer = Virtualizer<HTMLElement, HTMLDivElement>;

// Collapsing a group or showing detail on a phone can hide the entire master.
// Keep its last usable measurements while the master has no layout box.
function observeViewport(instance: BatchVirtualizer, update: (rect: { width: number; height: number }) => void) {
  return observeElementRect(instance, (rect) => {
    if (rect.height > 0) update(rect);
  });
}

function batchHeight(element: HTMLDivElement, entry: ResizeObserverEntry | undefined, instance: BatchVirtualizer) {
  const height = measureElement(element, entry, instance);
  const index = Number(element.dataset["index"]);
  return height || instance.measurementsCache[index]?.size || instance.options.estimateSize(index);
}

export function VirtualRowGroups<K extends string | number>({
  batches,
  selectedIndex,
  windowed,
  renderBatch,
  scrollSelector,
  rowSelector,
  headingSelector,
  estimatedRowHeight,
  groupClassName,
  rowGap = 0,
  pinnedKeys,
  estimateBatchHeight,
  containerRole = "list",
  containerClassName,
  groupStyle,
  layoutAnchor,
  nestedFocus = false,
  renderOverlay,
}: Props<K>) {
  const measuring = windowed || renderOverlay !== undefined;
  const list = useRef<HTMLDivElement>(null);
  const [origin, setOrigin] = useState<{ key: K; index: number } | null>(null);
  const remember = useCallback((key: K, index: number) => {
    setOrigin((current) => (current?.key === key && current.index === index ? current : { key, index }));
  }, []);
  const [retained, setRetained] = useState<ReadonlyMap<string, number>>(() => new Map());
  const [margin, setMargin] = useState(0);
  const [rowHeight, setRowHeight] = useState(estimatedRowHeight);
  const selectedBatch =
    selectedIndex < 0 ? -1 : batches.findIndex(({ start, end }) => start <= selectedIndex && selectedIndex < end);
  const selected = batches[selectedBatch]?.key;
  useLayoutEffect(() => {
    if (windowed && selected !== undefined) remember(selected, selectedBatch);
  }, [windowed, selected, selectedBatch, remember]);

  // All groups share one scrollport. A fold, resize or remeasurement of an
  // earlier group can move this group's origin without scrolling the page.
  useLayoutEffect(() => {
    const group = list.current;
    const scroll = group?.closest<HTMLElement>(scrollSelector);
    if (!windowed || !group || !scroll) return;
    const update = () => {
      if (!group.getClientRects().length) return;
      setMargin(
        group.getBoundingClientRect().top - scroll.getBoundingClientRect().top - scroll.clientTop + scroll.scrollTop,
      );
      const sample = group.querySelector<HTMLElement>(rowSelector);
      if (sample?.offsetHeight) setRowHeight(sample.offsetHeight + rowGap);
    };
    const observer = new ResizeObserver(update);
    const observeSections = () => {
      observer.disconnect();
      observer.observe(scroll);
      for (const section of scroll.children) observer.observe(section);
      const sample = group.querySelector(rowSelector);
      if (sample) observer.observe(sample);
      const heading = headingSelector ? group.closest("section")?.querySelector(headingSelector) : null;
      if (heading) observer.observe(heading);
      update();
    };
    observeSections();
    const order = new MutationObserver(observeSections);
    order.observe(scroll, { childList: true });
    return () => {
      order.disconnect();
      observer.disconnect();
    };
  }, [windowed, batches, scrollSelector, rowSelector, headingSelector, rowGap, layoutAnchor]);

  const retain = useCallback((id: string, key: number | null) => {
    setRetained((previous) => {
      if ((previous.get(id) ?? null) === key) return previous;
      const next = new Map(previous);
      if (key === null) next.delete(id);
      else next.set(id, key);
      return next;
    });
  }, []);
  const pinned = useMemo(() => {
    const keys = new Set(retained.values());
    const indexes = new Set([0, batches.length - 1]);
    const currentOrigin = origin ? batches.findIndex(({ key }) => key === origin.key) : -1;
    // A removed one-row batch leaves its successor at the old index.
    const returnIndex = currentOrigin < 0 ? origin?.index : currentOrigin;
    batches.forEach(({ key }, index) => {
      if (index === returnIndex || key === selected) {
        // Native Tab must find the neighbouring row before it scrolls into view.
        for (let next = Math.max(0, index - 1); next <= Math.min(index + 1, batches.length - 1); next++)
          indexes.add(next);
      }
      if ((typeof key === "number" && keys.has(key)) || pinnedKeys?.has(key)) indexes.add(index);
    });
    return indexes;
  }, [batches, origin, selected, retained, pinnedKeys]);
  const rangeExtractor = useCallback(
    (range: Range) => [...new Set([...defaultRangeExtractor(range), ...pinned])].sort((a, b) => a - b),
    [pinned],
  );
  const getItemKey = useCallback((index: number) => batches[index]!.key, [batches]);
  const estimateSize = useCallback(
    (index: number) => {
      const batch = batches[index]!;
      return estimateBatchHeight?.(batch, rowHeight) ?? (batch.end - batch.start) * rowHeight;
    },
    [batches, rowHeight, estimateBatchHeight],
  );
  const virtual = useVirtualizer<HTMLElement, HTMLDivElement>({
    count: measuring ? batches.length : 0,
    enabled: measuring,
    getScrollElement: () =>
      list.current?.closest<HTMLElement>(scrollSelector) ?? (!windowed && measuring ? list.current : null),
    initialRect: { width: 0, height: 800 },
    getItemKey,
    estimateSize,
    rangeExtractor,
    observeElementRect: observeViewport,
    measureElement: batchHeight,
    // This virtualizer owns measurement corrections only. Mounting a second
    // group must never reset the scroll position shared with the first group.
    scrollToFn(offset, options, instance) {
      if (windowed && options.adjustments !== undefined) elementScroll(offset, options, instance);
    },
    scrollMargin: windowed ? margin : 0,
    overscan: 1,
  });
  // A nested list owns corrections inside its visible date. The enclosing
  // date window adjusts only a completely preceding measured group.
  useLayoutEffect(() => {
    if (!nestedFocus) return;
    const previous = virtual.shouldAdjustScrollPositionOnItemSizeChange;
    virtual.shouldAdjustScrollPositionOnItemSizeChange = (item, _delta, instance) =>
      item.end <= (instance.scrollOffset ?? 0);
    return () => {
      virtual.shouldAdjustScrollPositionOnItemSizeChange = previous;
    };
  }, [virtual, nestedFocus]);
  useLayoutEffect(() => {
    if (!measuring) return;
    // Non-windowed overlays already mount every batch, so keep the real
    // ref/observer measurements. Resetting the cache here discards a just
    // measured same-size item before the next geometry read.
    if (windowed) virtual.measure();
    for (const element of list.current?.querySelectorAll<HTMLDivElement>(":scope > [data-batch]") ?? [])
      virtual.measureElement(element);
  }, [measuring, virtual, rowHeight, windowed]);

  // Re-estimating a changed day (e.g. a fold) must not discard measured
  // heights for every other date. Mounted batches use their actual new size.
  const previousEstimates = useRef(new Map<K, number>());
  useLayoutEffect(() => {
    if (!measuring || !estimateBatchHeight) {
      previousEstimates.current.clear();
      return;
    }
    const next = new Map<K, number>();
    batches.forEach(({ key }, index) => {
      const size = estimateSize(index);
      next.set(key, size);
      const previous = previousEstimates.current.get(key);
      if (previous === undefined || previous === size) return;
      const mounted = virtual.elementsCache.get(key);
      // A mounted date reports its actual new height through the shared
      // ResizeObserver. Only an absent date needs an immediate estimate.
      if (!mounted?.isConnected) virtual.resizeItem(index, size);
    });
    previousEstimates.current = next;
  }, [measuring, batches, estimateBatchHeight, estimateSize, virtual]);

  const rememberOrigin = useCallback(
    (target: EventTarget | null) => {
      if (!windowed || !(target instanceof Element)) return;
      let batch = target.closest<HTMLElement>("[data-batch]");
      if (nestedFocus)
        while (batch && batch.parentElement !== list.current)
          batch = batch.parentElement?.closest<HTMLElement>("[data-batch]") ?? null;
      if (batch?.parentElement === list.current) {
        const index = Number(batch.dataset["index"]);
        const key = batches[index]?.key;
        if (key !== undefined) remember(key, index);
      }
    },
    [windowed, nestedFocus, batches, remember],
  );
  useLayoutEffect(() => {
    if (nestedFocus) rememberOrigin(document.activeElement);
  }, [nestedFocus, rememberOrigin]);
  const render = (index: number, offset?: number) => {
    const batch = batches[index]!;
    return (
      <div
        key={batch.key}
        role="presentation"
        className={groupClassName}
        data-index={index}
        data-batch={batch.key}
        ref={measuring ? virtual.measureElement : undefined}
        style={offset === undefined ? groupStyle : { ...groupStyle, insetBlockStart: offset }}
      >
        {renderBatch(batch, offset)}
      </div>
    );
  };
  const items = windowed ? virtual.getVirtualItems() : undefined;
  const totalHeight = measuring ? virtual.getTotalSize() : 0;
  const geometry: VirtualRowGroupGeometry | undefined = renderOverlay
    ? {
        totalHeight,
        mountedIndexes: items ? items.map(({ index }) => index) : batches.map((_, index) => index),
        batch(index) {
          const item = virtual.measurementsCache[index];
          const offset = windowed ? margin : 0;
          return item && { top: item.start - offset, bottom: item.end - offset, size: item.size };
        },
      }
    : undefined;
  return (
    <VirtualRowGroupRetention.Provider value={windowed ? retain : null}>
      <div
        ref={list}
        role={containerRole}
        className={
          windowed ? ["hu-virtual-row-groups", containerClassName].filter(Boolean).join(" ") : containerClassName
        }
        style={windowed ? { height: totalHeight } : renderOverlay ? { position: "relative" } : undefined}
        onFocusCapture={(event) => {
          rememberOrigin(event.target);
          // Focus restoration can request preventScroll for an original row
          // that has since left the viewport (e.g. detail reached by deep link).
          if (!windowed || event.currentTarget.contains(event.relatedTarget)) return;
          const scroll = event.currentTarget.closest(scrollSelector);
          const viewport = scroll?.getBoundingClientRect();
          const row = event.target.getBoundingClientRect();
          if (viewport && row.height > 0 && (row.bottom <= viewport.top || row.top >= viewport.bottom))
            event.target.scrollIntoView({ block: "nearest" });
        }}
        onPointerDownCapture={(event) => rememberOrigin(event.target)}
      >
        {geometry && renderOverlay?.(geometry)}
        {items
          ? items.map(({ index, start }) => render(index, start - margin))
          : batches.map((_, index) => render(index))}
      </div>
    </VirtualRowGroupRetention.Provider>
  );
}
