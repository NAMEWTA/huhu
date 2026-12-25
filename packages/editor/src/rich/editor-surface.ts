import type { EditorView } from "@codemirror/view";
import type { Editor } from "@tiptap/core";

export type Surface = Editor | EditorView;

// These are concrete views from our two editor registries, never parsed input. contentDOM
// belongs to CodeMirror; TipTap exposes its ProseMirror DOM through editor.view.dom.
export function isSourceSurface(surface: Surface): surface is EditorView {
  return "contentDOM" in surface;
}
