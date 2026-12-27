import type { DecorationSet as SourceMarks } from "@codemirror/view";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorProps } from "@tiptap/pm/view";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { getEditorForDoc, subscribeEditorRegistry } from "@/editor/active-editor";
import { getMarkdownSourceViewForDoc, subscribeFullPageCmViewRegistry } from "@/editor/full-page-cm-views";
import { isSourceSurface, type Surface } from "./editor-surface";
import { currentSourceView, sourceOverlays } from "./source-view";

export type { Surface } from "./editor-surface";

export function useSurface(docName: string, source: boolean) {
  return useSyncExternalStore<Surface | null>(source ? subscribeFullPageCmViewRegistry : subscribeEditorRegistry, () =>
    source ? (currentSourceView() ? getMarkdownSourceViewForDoc(docName) : null) : getEditorForDoc(docName),
  );
}

// A rich overlay allocates only a PM key. Its CM field and compartment are created
// once, only when this same overlay is first attached to the active full-page source editor.
export function markLayer(name: string, props: Pick<EditorProps, "createSelectionBetween"> = {}) {
  const key = new PluginKey<DecorationSet>(name);
  let source: ReturnType<ReturnType<typeof sourceOverlays>["createLayer"]> | undefined;
  return { key, props, source: () => (source ??= sourceOverlays().createLayer()) };
}

export function useMarks(
  surface: Surface | null,
  layer: ReturnType<typeof markLayer>,
  marks: DecorationSet | SourceMarks | null,
  changed?: () => void,
) {
  const { key } = layer;
  useLayoutEffect(() => {
    if (!surface) return;
    if (isSourceSurface(surface)) return sourceOverlays().attach(surface, layer.source(), changed);
    if (surface.isDestroyed) return;
    surface.registerPlugin(
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, previous) => tr.getMeta(key) ?? (tr.docChanged ? DecorationSet.empty : previous),
        },
        props: { ...layer.props, decorations: (state) => key.getState(state) },
      }),
    );
    if (changed) surface.on("update", changed);
    return () => {
      if (changed) surface.off("update", changed);
      if (!surface.isDestroyed) surface.unregisterPlugin(key);
    };
  }, [surface, layer, key, changed]);

  useLayoutEffect(() => {
    if (!surface || !marks) return;
    if (isSourceSurface(surface)) {
      if (!(marks instanceof DecorationSet)) sourceOverlays().replace(surface, layer.source(), marks);
    } else if (!surface.isDestroyed && marks instanceof DecorationSet && key.getState(surface.state) !== marks) {
      surface.view.dispatch(surface.state.tr.setMeta(key, marks).setMeta("addToHistory", false));
    }
  }, [surface, layer, key, marks]);
}

export function highlight(surface: Surface, ranges: readonly { from: number; to: number }[], active: number) {
  const style = (index: number) =>
    index === active ? "editor-find-match editor-find-match-active" : "editor-find-match";
  if (isSourceSurface(surface)) {
    const { Decoration: source } = sourceOverlays();
    return source.set(
      ranges.map(({ from, to }, i) => source.mark({ class: style(i) }).range(from, to)),
      true,
    );
  }
  return DecorationSet.create(
    surface.state.doc,
    ranges.map(({ from, to }, i) => Decoration.inline(from, to, { class: style(i) })),
  );
}
