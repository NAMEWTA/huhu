import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import type { EditorViewMode } from "./RichMarkdownEditor";
import { currentSourceView, preloadSourceMode } from "./source-view";

/** Ordinary rich/read never request source. A controlled switch keeps the preceding real
 * surface live; an initially-source document does not build rich just to fill the wait. */
export function useSourceView(
  requested: EditorViewMode,
  docName: string,
  composition?: { active(docName: string): boolean; subscribe(update: () => void): () => void },
) {
  const Frame = currentSourceView();
  const [, resume] = useReducer((n: number) => n + 1, 0);
  const last = useRef<{ docName: string; mode: EditorViewMode } | null>(null);
  const [attempt, retry] = useReducer((n: number) => n + 1, 0);
  const [settled, setSettled] = useState<{ docName: string; attempt: number; failed: boolean } | null>(null);
  const waiting = requested === "source" && !Frame;
  const previous = last.current;
  const same = previous?.docName === docName;
  const hold = requested === "source" && same && previous.mode !== "source" && composition?.active(docName) === true;
  const mode = (waiting || hold) && same ? previous.mode : requested;
  useEffect(() => {
    if (!hold || !composition) return;
    const stop = composition.subscribe(resume);
    // The final input may have arrived between render and the subscription.
    if (!composition.active(docName)) resume();
    return stop;
  }, [composition, docName, hold]);

  useLayoutEffect(() => {
    if (!waiting && !hold) last.current = { docName, mode };
  }, [docName, hold, mode, waiting]);

  useEffect(() => {
    if (!waiting) return;
    let live = true;
    void preloadSourceMode().then(
      () => {
        if (live) setSettled({ docName, attempt, failed: false });
      },
      () => {
        if (live) setSettled({ docName, attempt, failed: true });
      },
    );
    return () => {
      live = false;
    };
  }, [docName, attempt, waiting]);
  const failed = waiting && settled?.docName === docName && settled.attempt === attempt && settled.failed;
  return { Frame, mode, waiting, failed, retry };
}
