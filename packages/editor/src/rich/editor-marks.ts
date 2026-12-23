import { Compartment, StateEffect, StateField } from "@codemirror/state";
import { Decoration as SourceDecoration, EditorView, type DecorationSet as SourceMarks } from "@codemirror/view";
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { getEditorForDoc, subscribeEditorRegistry } from "@/editor/active-editor";
import { getMarkdownSourceViewForDoc, subscribeFullPageCmViewRegistry } from "@/editor/full-page-cm-views";

export type Surface = Editor | EditorView;
export function useSurface(docName: string, source: boolean) {
  return useSyncExternalStore<Surface | null>(source ? subscribeFullPageCmViewRegistry : subscribeEditorRegistry, () =>
    source ? getMarkdownSourceViewForDoc(docName) : getEditorForDoc(docName),
  );
}

// Each overlay owns its own decorations. Changing the marks never replaces a plugin or edits the document.
export function markLayer(name: string) {
  const key = new PluginKey<DecorationSet>(name);
  const compartment = new Compartment();
  const update = StateEffect.define<SourceMarks>();
  const field = StateField.define<SourceMarks>({
    create: () => SourceDecoration.none,
    update(previous, tx) {
      for (const effect of tx.effects) if (effect.is(update)) return effect.value;
      return tx.docChanged ? SourceDecoration.none : previous;
    },
    provide: (state) => EditorView.decorations.from(state),
  });
  return { key, compartment, update, field };
}

export function useMarks(
  surface: Surface | null,
  layer: ReturnType<typeof markLayer>,
  marks: DecorationSet | SourceMarks | null,
  changed?: () => void,
) {
  const { key, compartment, update, field } = layer;
  useLayoutEffect(() => {
    if (!surface) return;
    if (surface instanceof EditorView) {
      const config = [
        field,
        EditorView.updateListener.of((event) => {
          if (event.docChanged) changed?.();
        }),
      ];
      surface.dispatch({
        effects:
          compartment.get(surface.state) === undefined
            ? StateEffect.appendConfig.of(compartment.of(config))
            : compartment.reconfigure(config),
      });
      return () => {
        if (surface.dom.isConnected && compartment.get(surface.state) !== undefined)
          surface.dispatch({ effects: compartment.reconfigure([]) });
      };
    }
    if (surface.isDestroyed) return;
    surface.registerPlugin(
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, previous) => tr.getMeta(key) ?? (tr.docChanged ? DecorationSet.empty : previous),
        },
        props: { decorations: (state) => key.getState(state) },
      }),
    );
    if (changed) surface.on("update", changed);
    return () => {
      if (changed) surface.off("update", changed);
      if (!surface.isDestroyed) surface.unregisterPlugin(key);
    };
  }, [surface, key, compartment, field, changed]);

  useLayoutEffect(() => {
    if (!surface || !marks) return;
    if (surface instanceof EditorView) {
      if (!(marks instanceof DecorationSet) && surface.state.field(field, false) !== marks)
        surface.dispatch({ effects: update.of(marks) });
    } else if (!surface.isDestroyed && marks instanceof DecorationSet && key.getState(surface.state) !== marks) {
      surface.view.dispatch(surface.state.tr.setMeta(key, marks).setMeta("addToHistory", false));
    }
  }, [surface, key, update, field, marks]);
}

export function highlight(surface: Surface, ranges: readonly { from: number; to: number }[], active: number) {
  const style = (index: number) =>
    index === active ? "editor-find-match editor-find-match-active" : "editor-find-match";
  if (surface instanceof EditorView)
    return SourceDecoration.set(
      ranges.map(({ from, to }, i) => SourceDecoration.mark({ class: style(i) }).range(from, to)),
      true,
    );
  return DecorationSet.create(
    surface.state.doc,
    ranges.map(({ from, to }, i) => Decoration.inline(from, to, { class: style(i) })),
  );
}
