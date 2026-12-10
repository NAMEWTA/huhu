import { defaultRangeExtractor, elementScroll, measureElement, observeElementRect, useVirtualizer, type Range, type Virtualizer } from "@tanstack/react-virtual";
import { createContext, useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

export interface NextRowBatch {
  key: number;
  start: number;
  end: number;
}

export const NextBatchRetention = createContext<((id: string, batch: number | null) => void) | null>(null);

interface Props {
  batches: readonly NextRowBatch[];
  selectedIndex: number;
  windowed: boolean;
  renderBatch(batch: NextRowBatch): ReactNode;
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

export function NextTaskWindow({ batches, selectedIndex, windowed, renderBatch }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const [origin, setOrigin] = useState<{ key: number; index: number } | null>(null);
  const remember = useCallback((key: number, index: number) => {
    setOrigin((current) => (current?.key === key && current.index === index ? current : { key, index }));
  }, []);
  const [retained, setRetained] = useState<ReadonlyMap<string, number>>(() => new Map());
  const [margin, setMargin] = useState(0);
  const [rowHeight, setRowHeight] = useState(58);
  const selectedBatch = selectedIndex < 0 ? -1 : batches.findIndex(({ start, end }) => start <= selectedIndex && selectedIndex < end);
  const selected = batches[selectedBatch]?.key;
  useLayoutEffect(() => {
    if (windowed && selected !== undefined) remember(selected, selectedBatch);
  }, [windowed, selected, selectedBatch, remember]);

  // All groups share one scrollport. A fold, resize or remeasurement of an
  // earlier group can move this group's origin without scrolling the page.
  useLayoutEffect(() => {
    const group = list.current;
    const scroll = group?.closest<HTMLElement>(".tasks-scroll");
    if (!windowed || !group || !scroll) return;
    const update = () => {
      if (!group.getClientRects().length) return;
      setMargin(group.getBoundingClientRect().top - scroll.getBoundingClientRect().top - scroll.clientTop + scroll.scrollTop);
      const sample = group.querySelector<HTMLElement>(".tasks-row");
      if (sample?.offsetHeight) setRowHeight(sample.offsetHeight + 1);
    };
    const observer = new ResizeObserver(update);
    const observeSections = () => {
      observer.disconnect();
      observer.observe(scroll);
      for (const section of scroll.children) observer.observe(section);
      const sample = group.querySelector(".tasks-row");
      if (sample) observer.observe(sample);
      const heading = group.closest("section")?.querySelector("h2");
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
  }, [windowed, batches]);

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
        for (let next = Math.max(0, index - 1); next <= Math.min(index + 1, batches.length - 1); next++) indexes.add(next);
      }
      if (keys.has(key)) indexes.add(index);
    });
    return indexes;
  }, [batches, origin, selected, retained]);
  const rangeExtractor = useCallback((range: Range) => [...new Set([...defaultRangeExtractor(range), ...pinned])].sort((a, b) => a - b), [pinned]);
  const getItemKey = useCallback((index: number) => batches[index]!.key, [batches]);
  const estimateSize = useCallback((index: number) => (batches[index]!.end - batches[index]!.start) * rowHeight, [batches, rowHeight]);
  const virtual = useVirtualizer<HTMLElement, HTMLDivElement>({
    count: windowed ? batches.length : 0,
    enabled: windowed,
    getScrollElement: () => list.current?.closest<HTMLElement>(".tasks-scroll") ?? null,
    initialRect: { width: 0, height: 800 },
    getItemKey,
    estimateSize,
    rangeExtractor,
    observeElementRect: observeViewport,
    measureElement: batchHeight,
    // This virtualizer owns measurement corrections only. Mounting a second
    // group must never reset the scroll position shared with the first group.
    scrollToFn(offset, options, instance) {
      if (options.adjustments !== undefined) elementScroll(offset, options, instance);
    },
    scrollMargin: margin,
    overscan: 1,
  });
  useLayoutEffect(() => {
    if (!windowed) return;
    virtual.measure();
    for (const element of list.current?.querySelectorAll<HTMLDivElement>("[data-batch]") ?? []) virtual.measureElement(element);
  }, [windowed, virtual, rowHeight]);

  const rememberOrigin = (target: EventTarget) => {
    if (!windowed || !(target instanceof Element)) return;
    const batch = target.closest<HTMLElement>("[data-batch]");
    if (batch) remember(Number(batch.dataset["batch"]), Number(batch.dataset["index"]));
  };
  const render = (index: number, offset?: number) => {
    const batch = batches[index]!;
    return (
      <div
        key={batch.key}
        role="presentation"
        className="tasks-next-row-batch"
        data-index={index}
        data-batch={batch.key}
        ref={windowed ? virtual.measureElement : undefined}
        style={offset === undefined ? undefined : { insetBlockStart: offset }}
      >
        {renderBatch(batch)}
      </div>
    );
  };
  return (
    <NextBatchRetention.Provider value={windowed ? retain : null}>
      <div
        ref={list}
        role="list"
        className={windowed ? "tasks-next-window" : undefined}
        style={windowed ? { height: virtual.getTotalSize() } : undefined}
        onFocusCapture={(event) => {
          rememberOrigin(event.target);
          // Focus restoration can request preventScroll for an original row
          // that has since left the viewport (e.g. detail reached by deep link).
          if (!windowed || event.currentTarget.contains(event.relatedTarget)) return;
          const scroll = event.currentTarget.closest(".tasks-scroll");
          const viewport = scroll?.getBoundingClientRect();
          const row = event.target.getBoundingClientRect();
          if (viewport && row.height > 0 && (row.bottom <= viewport.top || row.top >= viewport.bottom)) event.target.scrollIntoView({ block: "nearest" });
        }}
        onPointerDownCapture={(event) => rememberOrigin(event.target)}
      >
        {windowed ? virtual.getVirtualItems().map(({ index, start }) => render(index, start - margin)) : batches.map((_, index) => render(index))}
      </div>
    </NextBatchRetention.Provider>
  );
}
