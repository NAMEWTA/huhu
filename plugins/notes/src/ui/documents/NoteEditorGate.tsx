import { Button } from "@huhu/ui";
import { Suspense, useLayoutEffect, useState, type ReactNode } from "react";
import { notesFeature } from "../notes-feature-intent.js";

export const editorSurface = notesFeature(() => import("./NoteEditorSurface.js"));
type Surface = typeof import("./NoteEditorSurface.js").default;

/** Share the prefetch, but keep failure and retry on this mounted document.
 * React.lazy would retain a rejected import across retries and future tabs. */
export function NoteEditorGate({ children, fallback }: { children(surface: Surface): ReactNode; fallback: ReactNode }) {
  const [module, setModule] = useState(editorSurface.peek);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    if (module || failed) return;
    let current = true;
    void editorSurface.load().then(
      (loaded) => {
        if (current) setModule(loaded);
      },
      () => {
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [module, failed]);
  if (failed)
    return (
      <div role="alert">
        <p>无法加载编辑器。</p>
        <Button onClick={() => setFailed(false)}>重试加载编辑器</Button>
      </div>
    );
  if (!module) return fallback;
  return <Suspense fallback={fallback}>{children(module.default)}</Suspense>;
}
