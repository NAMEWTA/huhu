import { MAIL_PANE_WIDTHS } from "@huhu/contracts";
import { AdjustableSeparator } from "@huhu/ui";
import { useLayoutEffect, useState } from "react";

const minReader = 320;

export function useMailColumn(pane: keyof typeof MAIL_PANE_WIDTHS, preferred: number) {
  const [grid, attachGrid] = useState<HTMLDivElement | null>(null);
  const [track, attachTrack] = useState<HTMLDivElement | null>(null);
  const [separatorWidth, setSeparatorWidth] = useState(0);
  const [space, setSpace] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!grid) return;
    setSpace(grid.clientWidth);
    // 分隔轨随指针类型改变，预留其实际占宽，避免侵入阅读栏。
    setSeparatorWidth(track?.clientWidth ?? 0);
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === track) setSeparatorWidth(entry.contentRect.width);
        else setSpace(Math.floor(entry.contentRect.width));
      }
    });
    observer.observe(grid);
    if (track) observer.observe(track);
    return () => observer.disconnect();
  }, [grid, track]);

  const { min, max: limit } = MAIL_PANE_WIDTHS[pane];
  const reserve =
    pane === "accountWidth"
      ? 2 * separatorWidth + MAIL_PANE_WIDTHS.contactWidth.min + minReader
      : separatorWidth + minReader;
  const max = space ? Math.max(min, Math.min(limit, space - reserve)) : limit;
  return {
    attachGrid,
    attachTrack,
    space,
    min,
    max,
    width: Math.max(min, Math.min(max, preview ?? preferred)),
    setPreview,
  };
}

export function MailPaneSeparator({
  label,
  controls,
  column,
  onResize,
}: {
  label: string;
  controls: string;
  column: ReturnType<typeof useMailColumn>;
  onResize(width: number): void;
}) {
  const { width, min, max, setPreview } = column;
  return (
    <div ref={column.attachTrack} className="hu-mail-pane-separator">
      <AdjustableSeparator
        label={label}
        controls={controls}
        value={width}
        min={min}
        max={max}
        step={12}
        edge="start"
        onPreviewChange={setPreview}
        onChange={onResize}
        onReset={() => onResize(min)}
      />
    </div>
  );
}
