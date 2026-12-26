import { Compartment, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";

function createLayer() {
  const compartment = new Compartment();
  const update = StateEffect.define<DecorationSet>();
  const field = StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(previous, tx) {
      for (const effect of tx.effects) if (effect.is(update)) return effect.value;
      return tx.docChanged ? Decoration.none : previous;
    },
    provide: (state) => EditorView.decorations.from(state),
  });
  return { compartment, update, field };
}

type Layer = ReturnType<typeof createLayer>;

export const sourceOverlayTools = {
  Decoration,
  createLayer,
  scrollNearest(view: EditorView, from: number) {
    view.dispatch({ effects: EditorView.scrollIntoView(from, { y: "nearest" }) });
  },
  attach(view: EditorView, { compartment, field }: Layer, changed?: () => void) {
    const config = [
      field,
      EditorView.updateListener.of((event) => {
        if (event.docChanged) changed?.();
      }),
    ];
    view.dispatch({
      effects:
        compartment.get(view.state) === undefined
          ? StateEffect.appendConfig.of(compartment.of(config))
          : compartment.reconfigure(config),
    });
    return () => {
      if (view.dom.isConnected && compartment.get(view.state) !== undefined)
        view.dispatch({ effects: compartment.reconfigure([]) });
    };
  },
  replace(view: EditorView, { field, update }: Layer, marks: DecorationSet) {
    if (view.state.field(field, false) !== marks) view.dispatch({ effects: update.of(marks) });
  },
};
