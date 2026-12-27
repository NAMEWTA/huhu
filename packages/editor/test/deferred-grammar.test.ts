// @vitest-environment jsdom
import { history, undo, undoDepth } from "@tiptap/pm/history";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { expect, test, vi } from "vitest";
import {
  LowlightPlugin,
  type LowlightLike,
} from "../src/vendor/open-knowledge/app/src/editor/extensions/code-block-lowlight-plugin";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { content: "text*", group: "block", toDOM: () => ["p", 0] },
    codeBlock: { content: "text*", group: "block", attrs: { language: { default: null } }, toDOM: () => ["pre", 0] },
    text: {},
  },
});
const code = (language: string | null, body = "first") => schema.node("codeBlock", { language }, schema.text(body));
function mount(load: () => Promise<LowlightLike>, first = schema.node("paragraph")) {
  const state = EditorState.create({
    doc: schema.node("doc", null, [first]),
    plugins: [history(), LowlightPlugin({ name: "codeBlock", defaultLanguage: null, lowlight: load })],
  });
  return new EditorView(null, { state });
}
const grammar: LowlightLike = {
  highlight: (_language, value) => ({
    children: [{ type: "element", properties: { className: ["token"] }, children: [{ type: "text", value }] }],
  }),
  highlightAuto: () => ({}),
  listLanguages: () => ["js"],
};

test("plain paragraphs and unnamed fences request no grammar; a named fence decorates the latest text without history", async () => {
  const gate = Promise.withResolvers<LowlightLike>();
  const load = vi.fn(() => gate.promise);
  const view = mount(load);
  try {
    view.dispatch(view.state.tr.insertText("normal", 1));
    view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, code(null)));
    expect(load).not.toHaveBeenCalled();
    view.dispatch(view.state.tr.setNodeMarkup(0, undefined, { language: "js" }));
    expect(load).toHaveBeenCalledTimes(1);
    view.dispatch(view.state.tr.insertText("!", 6));
    const { doc, selection } = view.state;
    const depth = undoDepth(view.state);
    gate.resolve(grammar);
    await vi.waitFor(() => expect(view.dom.querySelector(".token")?.textContent).toBe("first!"));
    expect(load).toHaveBeenCalledTimes(1);
    expect(view.state.doc).toBe(doc);
    expect(view.state.selection.eq(selection)).toBe(true);
    expect(undoDepth(view.state)).toBe(depth);
    expect(undo(view.state, view.dispatch)).toBe(true);
    expect(view.state.doc.textContent).not.toBe("first!");
  } finally {
    view.destroy();
  }
});

test("typing elsewhere during a slow grammar import does not rescan a long document", () => {
  const gate = Promise.withResolvers<LowlightLike>();
  const paragraphs = Array.from({ length: 100 }, () => schema.node("paragraph", null, schema.text("plain")));
  const state = EditorState.create({
    doc: schema.node("doc", null, [...paragraphs, code("js")]),
    plugins: [LowlightPlugin({ name: "codeBlock", defaultLanguage: null, lowlight: () => gate.promise })],
  });
  const tr = state.tr.insertText("!", 2);
  const scan = vi.spyOn(tr.doc, "descendants");
  try {
    expect(state.apply(tr).doc.firstChild?.textContent).toBe("p!lain");
    expect(scan).not.toHaveBeenCalled();
  } finally {
    scan.mockRestore();
  }
});

test("the latest fence language wins while a grammar is in flight", async () => {
  for (const lang of ["ts", null]) {
    const gate = Promise.withResolvers<LowlightLike>();
    const view = mount(() => gate.promise, code("js"));
    try {
      view.dispatch(view.state.tr.setNodeMarkup(0, undefined, { language: lang }));
      const highlight = vi.fn(grammar.highlight);
      gate.resolve({ ...grammar, highlight, listLanguages: () => ["ts", "js"] });
      await gate.promise;
      await Promise.resolve();
      if (lang) {
        expect(highlight).toHaveBeenCalledExactlyOnceWith("ts", "first");
        expect(view.dom.querySelector(".token")?.textContent).toBe("first");
      } else {
        expect(highlight).not.toHaveBeenCalled();
        expect(view.dom.querySelector(".token")).toBeNull();
      }
    } finally {
      view.destroy();
    }
  }
});
test("destroy and removing a pending block both discard late grammar resolutions", async () => {
  for (const destroy of [true, false]) {
    const gate = Promise.withResolvers<LowlightLike>();
    const load = vi.fn(() => gate.promise);
    const view = mount(load, code("js"));
    try {
      expect(load).toHaveBeenCalledTimes(1);
      if (destroy) view.destroy();
      else
        view.dispatch(
          view.state.tr.replaceWith(
            0,
            view.state.doc.content.size,
            schema.node("paragraph", null, schema.text("normal")),
          ),
        );
      const dispatch = vi.spyOn(view, "dispatch");
      gate.resolve(grammar);
      await gate.promise;
      await Promise.resolve();
      expect(dispatch).not.toHaveBeenCalled();
      if (!destroy) expect(view.dom.querySelector(".token")).toBeNull();
    } finally {
      if (!view.isDestroyed) view.destroy();
    }
  }
});
test("grammar fetch failure leaves text usable and retries on the next document edit", async () => {
  const load = vi
    .fn<() => Promise<LowlightLike>>()
    .mockRejectedValueOnce(new Error("unavailable"))
    .mockResolvedValue(grammar);
  const view = mount(load, code("js"));
  try {
    await Promise.resolve();
    await Promise.resolve();
    expect(view.state.doc.textContent).toBe("first");
    view.dispatch(view.state.tr.insertText("!", 6));
    await vi.waitFor(() => expect(view.dom.querySelector(".token")?.textContent).toBe("first!"));
    expect(load).toHaveBeenCalledTimes(2);
  } finally {
    view.destroy();
  }
});
