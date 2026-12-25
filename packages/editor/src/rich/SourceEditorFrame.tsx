import { Compartment, EditorState, StateEffect } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { useLayoutEffect, type ComponentProps } from "react";
import { getMarkdownSourceViewForDoc, subscribeFullPageCmViewRegistry } from "@/editor/full-page-cm-views";
import { SourceEditor } from "@/editor/SourceEditor";

export { sourceOverlayTools } from "./source-overlays";

const SOURCE_READ_ONLY = new Compartment();

export function SourceEditorFrame({ readOnly, ...props }: ComponentProps<typeof SourceEditor> & { readOnly: boolean }) {
  const { docName } = props;
  useLayoutEffect(() => {
    const apply = () => {
      const view = getMarkdownSourceViewForDoc(docName);
      if (!view || view.state.readOnly === readOnly) return;
      const config = readOnly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : [];
      const effect =
        SOURCE_READ_ONLY.get(view.state) === undefined
          ? StateEffect.appendConfig.of(SOURCE_READ_ONLY.of(config))
          : SOURCE_READ_ONLY.reconfigure(config);
      view.dispatch({ effects: effect });
    };
    apply();
    return subscribeFullPageCmViewRegistry(apply);
  }, [docName, readOnly]);
  return <SourceEditor {...props} />;
}
