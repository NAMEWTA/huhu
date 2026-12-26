import { Badge } from "@huhu/ui";
import { useLayoutEffect, useRef, useState } from "react";
import type { RangeWriteReceipt } from "./settings-data.js";

/** 原生滑块保留键盘与触控交互。拖动时只预览，释放或键盘输入停下后提交。 */
export function RangeField({
  label,
  value,
  min,
  max,
  step,
  writeOwner,
  publication,
  onPreview,
  onCancel,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  writeOwner?: object;
  /** Exact value from the latest durable publication for this writer. */
  publication?: { sequence: number; value: number };
  onPreview?(value: number): void;
  onCancel?(): void;
  onCommit(value: number): void | boolean | Promise<void | boolean | RangeWriteReceipt>;
}) {
  const [draft, setDraft] = useState(value);
  const phase = useRef<"pointer" | "keyboard" | "saving" | null>(null);
  const current = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const generation = useRef(0);
  const cancelPreview = useRef(onCancel);
  const committed = useRef(value);
  const sequence = publication?.sequence;
  const publishedValue = publication?.value;
  const observed = useRef({ value, sequence });
  const canonicalRevision = useRef(0);
  const awaiting = useRef<{ owner: object; sequence: number } | null>(null);
  const connected = useRef(false);
  const syncDraft = () => {
    current.current = committed.current;
    setDraft(current.current);
  };
  useLayoutEffect(
    () => () => {
      const unsent = phase.current === "keyboard" || phase.current === "pointer";
      clearTimeout(timer.current);
      generation.current += 1;
      phase.current = null;
      awaiting.current = null;
      connected.current = false;
      // Accepted writes belong to the SettingsModule writer. Disconnecting a
      // control cancels only the unsent preview, never an accepted write.
      if (unsent) cancelPreview.current?.();
    },
    [writeOwner],
  );
  useLayoutEffect(() => {
    cancelPreview.current = onCancel;
    const reconnect = !connected.current;
    connected.current = true;
    const published = sequence !== undefined && observed.current.sequence !== sequence;
    const propChanged = observed.current.value !== value;
    observed.current = { value, sequence };
    if (!reconnect && !published && !propChanged) return;
    // Reconnect after a real effect disconnect always reads the current
    // controlled value or the existing active-view canonical publication.
    // It must not retain a pending gesture when the numeric prop is unchanged.
    committed.current = reconnect || published ? (publishedValue ?? value) : value;
    canonicalRevision.current += 1;
    const expected = awaiting.current;
    if (expected) {
      if (expected.owner === writeOwner && sequence !== undefined && sequence >= expected.sequence)
        awaiting.current = null;
      else return;
    }
    if (phase.current) return;
    current.current = committed.current;
    setDraft(current.current);
  }, [value, writeOwner, sequence, publishedValue, onCancel]);
  function cancel() {
    clearTimeout(timer.current);
    generation.current += 1;
    phase.current = null;
    awaiting.current = null;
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
    const beforePublication = canonicalRevision.current;
    phase.current = "saving";
    void Promise.resolve()
      .then(() => onCommit(candidate))
      .then(
        (saved) => {
          if (request !== generation.current) return;
          phase.current = null;
          if (saved === false) {
            cancel();
          } else if (saved && typeof saved === "object") {
            if (saved.owner !== writeOwner) return;
            if (!saved.saved) {
              cancel();
              return;
            }
            const published = observed.current.sequence;
            if (published !== undefined && published >= saved.sequence) {
              awaiting.current = null;
              syncDraft();
            } else {
              // A successful receipt from an earlier/lower publication must
              // not roll a normal save back before its actual render arrives.
              awaiting.current = { owner: saved.owner, sequence: saved.sequence };
            }
          } else if (canonicalRevision.current !== beforePublication) {
            syncDraft();
          }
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
