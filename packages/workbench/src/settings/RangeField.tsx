import { Badge } from "@huhu/ui";
import { useEffect, useRef, useState } from "react";

/** 原生滑块保留键盘与触控交互。拖动时只预览，释放或键盘输入停下后提交。 */
export function RangeField({
  label,
  value,
  min,
  max,
  step,
  onPreview,
  onCancel,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onPreview?(value: number): void;
  onCancel?(): void;
  onCommit(value: number): void | boolean | Promise<void | boolean>;
}) {
  const [draft, setDraft] = useState(value);
  const phase = useRef<"pointer" | "keyboard" | "saving" | null>(null);
  const current = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const generation = useRef(0);
  const cancelPreview = useRef(onCancel);
  cancelPreview.current = onCancel;
  const committed = useRef(value);
  committed.current = value;
  useEffect(() => {
    if (phase.current) return;
    current.current = value;
    setDraft(value);
  }, [value]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      generation.current += 1;
      if (phase.current === "keyboard" || phase.current === "pointer") cancelPreview.current?.();
    },
    [],
  );
  function cancel() {
    clearTimeout(timer.current);
    generation.current += 1;
    phase.current = null;
    current.current = committed.current;
    setDraft(current.current);
    onCancel?.();
  }
  function commit() {
    clearTimeout(timer.current);
    const candidate = current.current;
    if (candidate === committed.current) {
      cancel();
      return;
    }
    const request = ++generation.current;
    phase.current = "saving";
    void Promise.resolve()
      .then(() => onCommit(candidate))
      .then(
        (saved) => {
          if (request !== generation.current) return;
          phase.current = null;
          if (saved === false) cancel();
        },
        () => {
          if (request === generation.current) cancel();
        },
      );
  }
  return (
    <div className="row">
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step ?? 1}
        value={draft}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          clearTimeout(timer.current);
          generation.current += 1;
          phase.current = "pointer";
        }}
        onPointerUp={() => {
          if (phase.current === "pointer") commit();
        }}
        onPointerCancel={cancel}
        onBlur={() => {
          if (phase.current === "keyboard" || phase.current === "pointer") commit();
        }}
        onChange={(e) => {
          const next = Number(e.target.value);
          current.current = next;
          setDraft(next);
          onPreview?.(next);
          if (phase.current === "pointer") return;
          generation.current += 1;
          phase.current = "keyboard";
          clearTimeout(timer.current);
          timer.current = setTimeout(commit, 250);
        }}
      />
      <Badge>{draft}px</Badge>
    </div>
  );
}
