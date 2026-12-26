// @vitest-environment jsdom
import { Dialog, MotionProvider } from "@huhu/ui";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { Image } from "@tiptap/extension-image";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { StarterKit } from "@tiptap/starter-kit";
import { expect, it, vi } from "vitest";
import { EditorAssetMenu } from "../src/rich/EditorAssetMenu";
import { registerEditor, unregisterEditor } from "../src/vendor/open-knowledge/app/src/editor/active-editor";
import "./vendor-jsdom-setup";

it("B10 a native editor return synchronizes the current PM selection before reporting closed", async () => {
  const scroll = document.body.appendChild(document.createElement("div"));
  const foreign = document.body.appendChild(document.createElement("span"));
  foreign.textContent = "Outside editor";
  const schema = new Schema({
    nodes: {
      doc: { content: "paragraph+" },
      paragraph: { content: "text*", toDOM: () => ["p", 0] },
      text: {},
    },
  });
  const text = schema.node("doc", null, [
    schema.node("paragraph", null, schema.text("first")),
    schema.node("paragraph", null, schema.text("selected location")),
  ]);
  const modelPosition = text.firstChild!.nodeSize + 4;
  const view = new EditorView(scroll, {
    state: EditorState.create({ doc: text, selection: TextSelection.create(text, modelPosition) }),
  });
  view.focus();
  scroll.scrollTop = 1439;
  const native = HTMLDialogElement.prototype;
  const oldShow = Object.getOwnPropertyDescriptor(native, "showModal");
  const oldClose = Object.getOwnPropertyDescriptor(native, "close");
  Object.defineProperty(native, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute("open", "");
      this.querySelector<HTMLButtonElement>("button")?.focus();
    },
  });
  Object.defineProperty(native, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.removeAttribute("open");
      // Model the native synchronous return boundary, not Chromium's layout.
      view.dom.focus({ preventScroll: true });
      scroll.scrollTop = 62;
    },
  });
  const restore = vi.fn(() => {
    view.focus(); // actual locked PM EditorView, no mocked selection algorithm
    return view.hasFocus();
  });
  const lease = { owner: scroll, target: view.dom, isCurrent: () => true, restoreFocus: restore };
  const closed = vi.fn(() => {
    const selection = document.getSelection();
    return {
      focus: document.activeElement === view.dom,
      modelPosition: view.state.selection.anchor,
      domPosition:
        selection?.anchorNode && view.dom.contains(selection.anchorNode)
          ? view.posAtDOM(selection.anchorNode, selection.anchorOffset)
          : null,
      top: scroll.scrollTop,
    };
  });
  const dialog = (open: boolean) => (
    <MotionProvider preference="reduced">
      <Dialog
        open={open}
        title="Attachment"
        resolveReturnFocus={() => view.dom}
        returnFocusScroll={lease}
        onClose={() => {}}
        onClosed={closed}
      >
        <button type="button">Viewer</button>
      </Dialog>
    </MotionProvider>
  );
  const result = render(dialog(true));
  try {
    expect(view.state.selection.anchor).toBe(modelPosition);
    expect(document.activeElement).not.toBe(view.dom);
    // While the modal owns focus the native DOM selection can leave the PM
    // selection model. This is ordinary DOM state, not a fabricated PM result.
    document.getSelection()!.collapse(foreign.firstChild!, 0);
    result.rerender(dialog(false));
    expect(closed).toHaveBeenCalledTimes(1);
    expect(closed).toHaveReturnedWith({ focus: true, modelPosition, domPosition: modelPosition, top: 1439 });
    expect(restore).toHaveBeenCalledTimes(1);
    expect(view.state.selection.anchor).toBe(modelPosition);
    expect(view.state.doc.eq(text)).toBe(true);
  } finally {
    result.unmount();
    view.destroy();
    scroll.remove();
    foreign.remove();
    if (oldShow) Object.defineProperty(native, "showModal", oldShow);
    else Reflect.deleteProperty(native, "showModal");
    if (oldClose) Object.defineProperty(native, "close", oldClose);
    else Reflect.deleteProperty(native, "close");
  }
});

type CapturedOrigin = {
  target: HTMLElement;
  isCurrent(): boolean;
  restoreFocus(): boolean;
};

it("B10 the actual resource menu carries its original mounted editor and rejects a same-name replacement", async () => {
  const scope = document.body.appendChild(document.createElement("div"));
  const other = document.body.appendChild(document.createElement("div"));
  const input = document.body.appendChild(document.createElement("button"));
  const docName = "b10-original-note";
  const create = (element: HTMLElement) =>
    new Editor({
      element,
      extensions: [StarterKit, Image],
      content: '<p>Before asset</p><img src="/shots/a.png"><p>After asset</p>',
    });
  const original = create(scope);
  const replacement = create(other);
  registerEditor(docName, original);
  const open = vi.fn<(path: string, origin?: CapturedOrigin) => void>();
  const actions = { resolve: (path: string) => path, open, reveal: vi.fn(), copy: vi.fn() };
  const result = render(<EditorAssetMenu scope={{ current: scope }} docName={docName} actions={actions} />);
  try {
    const image = original.view.dom.querySelector("img")!;
    expect(image).not.toBeNull();
    fireEvent.contextMenu(image, { clientX: 25, clientY: 40 });
    fireEvent.click(await screen.findByRole("menuitem", { name: "打开" }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith("shots/a.png", expect.objectContaining({ target: original.view.dom }));
    const origin = open.mock.calls[0]![1]!;
    expect(origin.isCurrent()).toBe(true);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    input.focus();
    const currentSelection = original.state.selection.toJSON();
    expect(origin.restoreFocus()).toBe(true);
    expect(document.activeElement).toBe(original.view.dom);
    expect(original.state.selection.toJSON()).toEqual(currentSelection);
    // A connected but superseded original editor remains the original DOM;
    // the captured operation must not borrow a new view with the same name.
    registerEditor(docName, replacement);
    input.focus();
    expect(origin.isCurrent()).toBe(false);
    expect(origin.restoreFocus()).toBe(false);
    expect(document.activeElement).toBe(input);
    expect(original.view.dom.isConnected).toBe(true);
  } finally {
    result.unmount();
    cleanup();
    unregisterEditor(docName, original);
    unregisterEditor(docName, replacement);
    original.destroy();
    replacement.destroy();
    scope.remove();
    other.remove();
    input.remove();
  }
});
