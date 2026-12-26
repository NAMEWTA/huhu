// @vitest-environment jsdom
import { act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { EditorViewMode } from "../src/rich/RichMarkdownEditor";
import { useSourceView } from "../src/rich/use-source-view";

const code = vi.hoisted(() => ({
  ready: false,
  preload: vi.fn<() => Promise<void>>(),
}));
vi.mock("../src/rich/source-view", () => ({
  currentSourceView: () => (code.ready ? Source : undefined),
  preloadSourceMode: () => code.preload(),
}));
function Source() {
  return null;
}
function promise() {
  let yes!: () => void, no!: (e: Error) => void;
  const pending = new Promise<void>((a, b) => {
    yes = a;
    no = b;
  });
  return { pending, yes, no };
}
const remove: (() => void)[] = [];
afterEach(() => {
  for (const f of remove.splice(0)) f();
  code.ready = false;
  code.preload.mockReset();
});
function mount(mode: EditorViewMode, name: string, composition?: Parameters<typeof useSourceView>[2]) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  let state!: ReturnType<typeof useSourceView>;
  function Surface({ view, docName }: { view: EditorViewMode; docName: string }) {
    const next = useSourceView(view, docName, composition);
    useLayoutEffect(() => {
      state = next;
    });
    return <div data-mode={next.mode}>{next.Frame && next.mode === "source" ? "source" : next.mode}</div>;
  }
  const render = (view: EditorViewMode, docName: string) =>
    act(() => root.render(<Surface view={view} docName={docName} />));
  render(mode, name);
  remove.push(() => {
    act(() => root.unmount());
    el.remove();
  });
  return { state: () => state, render };
}

it("a controlled switch keeps the preceding real representation only for that document", async () => {
  const codeRequest = promise();
  code.preload.mockImplementation(() => codeRequest.pending);
  const view = mount("rich", "a");
  expect(code.preload).not.toHaveBeenCalled();
  view.render("read", "a");
  expect(code.preload).not.toHaveBeenCalled();
  view.render("source", "a");
  expect(view.state().mode).toBe("read");
  expect(view.state().waiting).toBe(true);
  view.render("source", "b");
  expect(view.state().mode).toBe("source");
  expect(view.state().Frame).toBeUndefined();
  view.render("rich", "c");
  await act(async () => {
    code.ready = true;
    codeRequest.yes();
    await codeRequest.pending;
  });
  expect(view.state().mode).toBe("rich");
  view.render("source", "c");
  expect(view.state().Frame).toBe(Source);
  expect(view.state().waiting).toBe(false);
});

it("an initially-source document never pretends to be rich, and a genuine failure can retry", async () => {
  let p = promise();
  code.preload.mockImplementation(() => p.pending);
  const view = mount("source", "large");
  expect(view.state().mode).toBe("source");
  expect(view.state().waiting).toBe(true);
  expect(view.state().Frame).toBeUndefined();
  await act(async () => {
    p.no(new Error("unavailable"));
    await p.pending.catch(() => {});
  });
  expect(view.state().failed).toBe(true);
  expect(view.state().Frame).toBeUndefined();
  p = promise();
  act(() => view.state().retry());
  expect(view.state().failed).toBe(false);
  await act(async () => {
    code.ready = true;
    p.yes();
    await p.pending;
  });
  expect(view.state().Frame).toBe(Source);
  expect(view.state().mode).toBe("source");
});

it("even an already loaded source frame waits for the current rich composition to deliver its final input", () => {
  code.ready = true;
  const listeners = new Set<() => void>();
  let composing = true;
  const view = mount("rich", "original", {
    active: (name) => name === "original" && composing,
    subscribe(update) {
      listeners.add(update);
      return () => {
        listeners.delete(update);
      };
    },
  });
  view.render("source", "original");
  expect(view.state().mode).toBe("rich");
  expect(code.preload).not.toHaveBeenCalled();
  act(() => {
    composing = false;
    for (const update of listeners) update();
  });
  expect(view.state().mode).toBe("source");
  expect(view.state().Frame).toBe(Source);
});
