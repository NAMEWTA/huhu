// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { useMemo } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { registerFullPageCmView, unregisterFullPageCmView } from "@/editor/full-page-cm-views";
import { highlight, markLayer, useMarks, useSurface } from "../src/rich/editor-marks";
import { useRememberedPassages } from "../src/rich/remembered-passages";
import { preloadSourceMode } from "../src/rich/source-view";
import "./vendor-jsdom-setup";

// Exercise the actual CM document, overlay owner and registry. Do not mount a second full
// source editor behind the one the probe supplies.
vi.mock("@/editor/SourceEditor", () => ({ SourceEditor: () => null }));
afterEach(cleanup);

test("independent search and remembered overlays survive replacement, clean old views, and never edit text", async () => {
  await preloadSourceMode();
  const name = "source-overlay-lifetime";
  const body = "\uFEFFalpha\r\nbeta\r\n";
  const passage = [{ start: 8, end: 12, exact: "beta", prefix: "", suffix: "" }];
  const layer = markLayer("source-overlay-visible-search");
  const edits = vi.fn();
  const create = () =>
    new EditorView({
      parent: document.body,
      state: EditorState.create({
        doc: "alpha\nbeta\n",
        extensions: [
          EditorView.updateListener.of((change) => {
            if (change.docChanged) edits();
          }),
        ],
      }),
    });
  const a = create();
  const b = create();
  function Probe({ find }: { find: boolean }) {
    const surface = useSurface(name, true);
    const marks = useMemo(() => (surface ? highlight(surface, [{ from: 0, to: 5 }], 0) : null), [surface]);
    useMarks(find ? surface : null, layer, marks);
    useRememberedPassages(name, "source", body, passage);
    return null;
  }
  const marked = (view: EditorView, selector: string) => view.dom.querySelector(selector)?.textContent ?? null;
  try {
    registerFullPageCmView(name, a, "sourceEditor");
    const mounted = render(<Probe find />);
    await waitFor(() => expect(marked(a, ".editor-find-match-active")).toBe("alpha"));
    expect(marked(a, "mark.editor-remembered-passage")).toBe("beta");
    mounted.rerender(<Probe find={false} />);
    expect(marked(a, ".editor-find-match-active")).toBeNull();
    expect(marked(a, "mark.editor-remembered-passage")).toBe("beta");
    mounted.rerender(<Probe find />);
    act(() => {
      registerFullPageCmView(name, b, "sourceEditor");
    });
    await waitFor(() => expect(marked(b, ".editor-find-match-active")).toBe("alpha"));
    expect(marked(b, "mark.editor-remembered-passage")).toBe("beta");
    expect(marked(a, ".editor-find-match-active, mark.editor-remembered-passage")).toBeNull();
    act(() => {
      unregisterFullPageCmView(name, a);
    });
    expect(marked(b, ".editor-find-match-active")).toBe("alpha");
    mounted.unmount();
    expect(marked(b, ".editor-find-match-active, mark.editor-remembered-passage")).toBeNull();
    expect([a, b].map((v) => [v.state.doc.toString(), v.state.selection.main.head])).toEqual([
      ["alpha\nbeta\n", 0],
      ["alpha\nbeta\n", 0],
    ]);
    expect(edits).not.toHaveBeenCalled();
  } finally {
    unregisterFullPageCmView(name, a);
    unregisterFullPageCmView(name, b);
    a.destroy();
    b.destroy();
  }
});
