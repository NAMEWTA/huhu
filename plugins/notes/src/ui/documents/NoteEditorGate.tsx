import type { ReactNode } from "react";
import { NoteSurfaceGate } from "../NoteSurfaceGate.js";
import { notesFeature } from "../notes-feature-intent.js";

export const editorSurface = notesFeature(async () => {
  const { default: Editor, preloadSourceMode } = await import("./NoteEditorSurface.js");
  return { default: Editor, preloadSourceMode };
});
type Surface = typeof import("./NoteEditorSurface.js").default;

export function NoteEditorGate({ children, fallback }: { children(surface: Surface): ReactNode; fallback: ReactNode }) {
  return (
    <NoteSurfaceGate feature={editorSurface} label="编辑器" fallback={fallback}>
      {children}
    </NoteSurfaceGate>
  );
}
