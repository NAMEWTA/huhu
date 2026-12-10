import { MAIL_PANE_WIDTHS } from "@huhu/contracts";
import { AdjustableSeparator } from "@huhu/ui";
import { useLayoutEffect, useRef, useState } from "react";

const separatorWidth = 12;
const minReader = 320;

export function useMailColumn(pane: keyof typeof MAIL_PANE_WIDTHS, preferred: number) {
  const [grid, attachGrid] = useState<HTMLDivElement | null>(null);
  const [space, setSpace] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!grid) return;
    setSpace(grid.clientWidth);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSpace(Math.floor(entry.contentRect.width));
    });
    observer.observe(grid);
    return () => observer.disconnect();
  }, [grid]);

  const { min, max: limit } = MAIL_PANE_WIDTHS[pane];
  const reserve = pane === "accountWidth" ? 2 * separatorWidth + MAIL_PANE_WIDTHS.contactWidth.min + minReader : separatorWidth + minReader;
  const max = space ? Math.max(min, Math.min(limit, space - reserve)) : limit;
  return { attachGrid, space, min, max, width: Math.max(min, Math.min(max, preview ?? preferred)), setPreview };
}

export function MailPaneSeparator({ label, controls, column, onResize }: { label: string; controls: string; column: ReturnType<typeof useMailColumn>; onResize(width: number): void }) {
  const { width, min, max, setPreview } = column;
  const drag = useRef<{ id: number; initialWidth: number; width: number } | null>(null);
  const finish = (pointerId: number, commit: boolean) => {
    const pending = drag.current;
    if (pending?.id !== pointerId) return;
    drag.current = null;
    setPreview(null);
    if (commit && pending.width !== pending.initialWidth) onResize(pending.width);
  };
  const changeWidth = (next: number) => {
    if (drag.current) {
      drag.current.width = next;
      setPreview(next);
    } else if (next !== width) {
      onResize(next);
    }
  };

  return (
    <div
      className="hu-mail-pane-separator"
      onPointerDown={(event) => {
        if (event.button === 0 && event.isPrimary !== false) drag.current = { id: event.pointerId, initialWidth: width, width };
      }}
      onPointerUp={(event) => finish(event.pointerId, true)}
      onPointerCancel={(event) => finish(event.pointerId, false)}
      onLostPointerCapture={(event) => finish(event.pointerId, false)}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !drag.current) return;
        const { id } = drag.current;
        finish(id, false);
        if (event.target instanceof Element && event.target.hasPointerCapture?.(id)) event.target.releasePointerCapture(id);
        event.preventDefault();
      }}
    >
      <AdjustableSeparator label={label} controls={controls} value={width} min={min} max={max} step={12} edge="start" onChange={changeWidth} onReset={() => changeWidth(min)} />
    </div>
  );
}
