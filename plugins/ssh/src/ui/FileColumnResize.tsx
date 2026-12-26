import { ResizeHandle } from "@huhu/ui/resize-handle";
import { useRef } from "react";
import { fileColumnLimits } from "./device-preferences.js";

type Drag = { pointer: number; x: number; width: number; direction: number };
const { min, max } = fileColumnLimits;

export function FileColumnResize({
  label,
  width,
  preview,
  save,
  panelSide,
}: {
  label: string;
  width: number;
  preview(width?: number): void;
  save(width: number): void;
  panelSide?: "left" | "right";
}) {
  const drag = useRef<Drag>(undefined);
  const lower = panelSide ? 280 : min;
  const upper = panelSide ? 640 : max;
  const clamp = (value: number) => Math.max(lower, Math.min(upper, Math.round(value)));
  const direction = (element: HTMLElement) =>
    (getComputedStyle(element).direction === "rtl" ? -1 : 1) * (panelSide === "right" ? -1 : 1);
  function clear() {
    if (!drag.current) return;
    drag.current = undefined;
    preview();
  }
  return (
    <span className={panelSide ? "ssh-workspace-file-resizer" : "ssh-file-col-resizer"}>
      <ResizeHandle
        variant={panelSide ? "panel" : "column"}
        aria-label={panelSide ? `调整${label}宽度` : `调整“${label}”列宽`}
        aria-orientation="vertical"
        aria-valuemin={lower}
        aria-valuemax={upper}
        aria-valuenow={width}
        aria-valuetext={`${width} 像素`}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || drag.current) return;
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = {
            pointer: event.pointerId,
            x: event.clientX,
            width,
            direction: direction(event.currentTarget),
          };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (start?.pointer === event.pointerId)
            preview(clamp(start.width + start.direction * (event.clientX - start.x)));
        }}
        onPointerUp={(event) => {
          const start = drag.current;
          if (start?.pointer !== event.pointerId) return;
          const next = clamp(start.width + start.direction * (event.clientX - start.x));
          clear();
          if (next !== start.width) save(next);
        }}
        onPointerCancel={clear}
        onLostPointerCapture={clear}
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
          if (event.key === "Escape" && drag.current) {
            const pointer = drag.current.pointer;
            clear();
            event.currentTarget.releasePointerCapture(pointer);
            event.preventDefault();
            return;
          }
          if (drag.current) return;
          const step = (event.shiftKey ? 40 : 8) * direction(event.currentTarget);
          const targets: Record<string, number> = {
            ArrowLeft: width - step,
            ArrowRight: width + step,
            Home: lower,
            End: upper,
          };
          if (!Object.hasOwn(targets, event.key)) return;
          const target = clamp(targets[event.key]!);
          event.preventDefault();
          if (target !== width) save(target);
        }}
      />
    </span>
  );
}
