// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useLayoutEffect, useRef } from "react";
import { afterEach, expect, test, vi } from "vitest";
import type { Editor } from "@tiptap/core";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import {
  createNodePropertyPanel,
  readNodePropertyTarget,
} from "../src/vendor/open-knowledge/app/src/editor/components/NodePropertyPanel";
import type { PropPanel } from "../src/vendor/open-knowledge/app/src/editor/components/PropPanel";

vi.mock("@lingui/react/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
afterEach(cleanup);
type Panel = typeof PropPanel;
type Props = Parameters<Panel>[0];
function later<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((yay, no) => {
    resolve = yay;
    reject = no;
  });
  return { promise, resolve, reject };
}
const descriptor = { name: "fixture" } as Props["descriptor"];
const live: Panel = ({ values, onChange }) => {
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    input.current?.focus();
  }, []);
  return (
    <input
      ref={input}
      aria-label="property"
      defaultValue={String(values["title"])}
      onChange={(e) => onChange("title", e.target.value)}
    />
  );
};
function setup(load: () => Promise<Panel>) {
  const usePanel = createNodePropertyPanel(load);
  const changes = vi.fn();
  function Node({ id, valid = true, autoSelect = false }: { id: string; valid?: boolean; autoSelect?: boolean }) {
    const ref = useRef<HTMLButtonElement>(null);
    const current = useRef(valid);
    current.current = valid;
    const owner = useRef({});
    const {
      open,
      radixOpen,
      triggerCapture,
      setOpen,
      Panel: Active,
    } = usePanel(owner.current, id, () => {
      const anchor = ref.current;
      return anchor && { anchor, current: () => current.current && anchor.isConnected };
    });
    const { onClick, ...capture } = triggerCapture;
    return (
      <>
        <button
          ref={ref}
          {...capture}
          data-exit-owner={Active === live ? "real" : "other"}
          aria-expanded={open}
          onPointerDown={() => {
            if (autoSelect) setOpen(true);
          }}
          onClick={() => {
            onClick();
            setOpen(radixOpen(!open));
          }}
        >
          {id}
        </button>
        {open && (
          <div role="dialog">
            <Active
              descriptor={descriptor}
              values={{ title: id }}
              onChange={changes}
              onDismiss={() => setOpen(false)}
            />
          </div>
        )}
      </>
    );
  }
  return { Node, changes };
}
test("a delayed request keeps the editor live; a second node wins without duplicate loading or stale focus", async () => {
  const deferred = later<Panel>();
  const load = vi.fn(() => deferred.promise);
  const { Node, changes } = setup(load);
  render(
    <>
      <Node id="a" />
      <Node id="b" />
      <input aria-label="other" />
    </>,
  );
  const a = screen.getByRole("button", { name: "a" }),
    b = screen.getByRole("button", { name: "b" });
  expect(load).not.toHaveBeenCalled();
  fireEvent.click(a);
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  expect(a.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.keyDown(a, { key: "Escape", isComposing: true, keyCode: 229 });
  fireEvent.click(b);
  await act(async () => {
    deferred.resolve(live);
    await deferred.promise;
  });
  expect(a.getAttribute("aria-expanded")).toBe("false");
  expect(b.getAttribute("aria-expanded")).toBe("true");
  const field = screen.getByLabelText<HTMLInputElement>("property");
  expect(field.value).toBe("b");
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: "edited" } });
  expect(changes).toHaveBeenCalledWith("title", "edited");
  fireEvent.click(b);
  expect(b.getAttribute("data-exit-owner")).toBe("real");
  fireEvent.click(a);
  expect(screen.getByLabelText<HTMLInputElement>("property").value).toBe("a");
  expect(load).toHaveBeenCalledTimes(1);
});
test.each(["escape", "outside", "replaced", "unmount"])(
  "a delayed %s never opens or steals focus on resolution",
  async (action) => {
    const deferred = later<Panel>();
    const load = vi.fn(() => deferred.promise);
    const { Node } = setup(load);
    const mounted = render(
      <>
        <Node id="entry" />
        <input aria-label="outside" />
      </>,
    );
    const button = screen.getByRole("button", { name: "entry" });
    fireEvent.click(button);
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    if (action === "escape") fireEvent.keyDown(button, { key: "Escape" });
    if (action === "outside") {
      const outside = screen.getByLabelText("outside");
      fireEvent.pointerDown(outside);
      act(() => outside.focus());
    }
    if (action === "replaced")
      mounted.rerender(
        <>
          <Node id="entry" valid={false} />
          <input aria-label="outside" />
        </>,
      );
    if (action === "unmount") mounted.unmount();
    const original = document.activeElement;
    await act(async () => {
      deferred.resolve(live);
      await deferred.promise;
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(original);
  },
);
test("the first real error can be retried or cancelled without counting its status as a property form", async () => {
  const first = later<Panel>(),
    second = later<Panel>();
  let calls = 0;
  const { Node } = setup(() => (++calls === 1 ? first.promise : second.promise));
  render(<Node id="retry-owner" />);
  fireEvent.click(screen.getByRole("button", { name: "retry-owner" }));
  await waitFor(() => expect(calls).toBe(1));
  first.reject(new Error("controlled test"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByLabelText("property")).toBeNull();
  const retry = screen.getByRole("button", { name: "Retry" }) as HTMLButtonElement;
  const cancel = screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement;
  for (const button of [retry, cancel]) {
    expect(button.classList.contains("hu-btn")).toBe(true);
    expect(button.dataset.controlSize).toBe("compact");
    expect(button.type).toBe("button");
  }
  expect(cancel.classList.contains("hu-btn-ghost")).toBe(true);
  fireEvent.click(retry);
  await waitFor(() => expect(calls).toBe(2));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await act(async () => {
    second.resolve(live);
    await second.promise;
  });
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "retry-owner" }));
  expect(screen.getByLabelText<HTMLInputElement>("property").value).toBe("retry-owner");
});

test("node selection on pointerdown and that same Radix trigger click are one intent, not a synthetic close", async () => {
  const resource = later<Panel>();
  const load = vi.fn(() => resource.promise);
  const { Node } = setup(load);
  render(<Node id="inline" autoSelect />);
  const trigger = screen.getByRole("button", { name: "inline" });
  fireEvent.pointerDown(trigger);
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  fireEvent.click(trigger);
  await act(async () => {
    resource.resolve(live);
    await resource.promise;
  });
  expect(screen.getByLabelText<HTMLInputElement>("property").value).toBe("inline");
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
});

test("returning focus to an unrelated previously focused control cancels pending intent", async () => {
  const deferred = later<Panel>();
  const load = vi.fn(() => deferred.promise);
  const { Node } = setup(load);
  render(
    <>
      <Node id="entry" />
      <input aria-label="previous" />
    </>,
  );
  const trigger = screen.getByRole("button", { name: "entry" }),
    previous = screen.getByLabelText("previous");
  act(() => previous.focus());
  fireEvent.click(trigger);
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  act(() => {
    trigger.focus();
    previous.focus();
  });
  await act(async () => {
    deferred.resolve(live);
    await deferred.promise;
  });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(previous);
});

test("the original ProseMirror node and DOM owner must still exist when a delayed panel settles", () => {
  const schema = new Schema({
    nodes: {
      doc: { content: "paragraph+" },
      paragraph: { content: "text*", toDOM: () => ["p", 0] },
      text: {},
    },
  });
  const parent = document.createElement("div");
  document.body.append(parent);
  const view = new EditorView(parent, { state: EditorState.create({ schema }) });
  try {
    const host = { editorView: view } as unknown as Editor;
    const node = view.state.doc.firstChild!;
    let removed = false;
    const getPos = () => {
      if (removed) throw new RangeError("node removed from this editor");
      return 0;
    };
    const target = readNodePropertyTarget(host, node, getPos);
    expect(target?.anchor).toBe(view.nodeDOM(0));
    expect(target?.current()).toBe(true);
    removed = true;
    expect(target?.current()).toBe(false);
    expect(readNodePropertyTarget(host, node, getPos)).toBeNull();
    const bug = new TypeError("unrelated misconfiguration");
    expect(() =>
      readNodePropertyTarget(host, node, () => {
        throw bug;
      }),
    ).toThrow(bug);
  } finally {
    view.destroy();
    parent.remove();
  }
});

test("a cached field opened by this same pointer selection stays open; the next trigger still closes it", async () => {
  const resource = later<Panel>();
  const load = vi.fn(() => resource.promise);
  const { Node } = setup(load);
  render(<Node id="warm-inline" autoSelect />);
  const trigger = screen.getByRole("button", { name: "warm-inline" });
  fireEvent.click(trigger);
  await act(async () => {
    resource.resolve(live);
    await resource.promise;
  });
  expect(screen.getByLabelText("property")).toBeTruthy();
  fireEvent.click(trigger);
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.pointerDown(trigger, { button: 0 });
  expect(screen.getByLabelText("property")).toBeTruthy(); // NodeSelection arrived before its own click.
  fireEvent.click(trigger);
  expect(screen.getByLabelText("property")).toBeTruthy();
  fireEvent.pointerDown(trigger, { button: 0 });
  fireEvent.click(trigger);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(load).toHaveBeenCalledTimes(1);
});
