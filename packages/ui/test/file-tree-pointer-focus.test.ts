// @vitest-environment jsdom
import { FileTree } from "@pierre/trees";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fileTreeDensity } from "../src/components/file-tree-presentation.js";

let host: HTMLDivElement;
let model: FileTree;
const file = (index: number) => `fixture-${String(index).padStart(3, "0")}.md`;

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(260);
  host = document.body.appendChild(document.createElement("div"));
  model = new FileTree({
    paths: Array.from({ length: 100 }, (_, index) => file(index)),
    ...fileTreeDensity,
    stickyFolders: true,
    dragAndDrop: { canDrag: () => true },
  });
  model.render({ containerWrapper: host });
});

afterEach(() => {
  model.cleanUp();
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const shadow = () => model.getFileTreeContainer()!.shadowRoot!;
const viewport = () => shadow().querySelector<HTMLElement>("[data-file-tree-virtualized-scroll]")!;
const row = (index: number) =>
  shadow().querySelector<HTMLButtonElement>(`[role="treeitem"][data-item-path="${file(index)}"]`)!;
const box = (y: number, height = 26) => new DOMRect(0, y, 240, height);
const geometry = (element: HTMLElement, y: number, height = 26) =>
  vi.spyOn(element, "getBoundingClientRect").mockImplementation(() => box(y, height));

async function scrollTo(scrollTop: number) {
  viewport().scrollTop = scrollTop;
  viewport().dispatchEvent(new Event("scroll"));
  await vi.waitFor(() => expect(viewport().scrollTop).toBe(scrollTop));
}

function pointer(target: HTMLElement, overrides: PointerEventInit = {}) {
  const event = new PointerEvent("pointerdown", {
    bubbles: true,
    composed: true,
    cancelable: true,
    isPrimary: true,
    pointerType: "mouse",
    button: 0,
    clientX: 20,
    clientY: 115,
    ctrlKey: true,
    ...overrides,
  });
  target.dispatchEvent(event);
  return event;
}

function modifiedClick(target: HTMLElement) {
  target.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      composed: true,
      cancelable: true,
      button: 0,
      ctrlKey: true,
    }),
  );
}

test("a visible modifier press transfers focus without scrolling, selecting early, or cancelling native drag", async () => {
  await vi.waitFor(() => expect(row(0)).toBeTruthy());
  row(0).click();
  await vi.waitFor(() => expect(model.getSelectedPaths()).toEqual([file(0)]));
  row(0).focus();
  await vi.waitFor(() => expect(shadow().activeElement).toBe(row(0)));
  geometry(viewport(), 0, 260);
  await scrollTo(26 * 12);
  await vi.waitFor(() => expect(row(16)).toBeTruthy());
  geometry(row(16), 104);
  const focus = vi.spyOn(row(16), "focus");

  expect(row(16).draggable).toBe(true);
  const event = pointer(row(16));
  expect(event.defaultPrevented).toBe(false);
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  await vi.waitFor(() => expect(model.getFocusedPath()).toBe(file(16)));
  expect(shadow().activeElement).toBe(row(16));
  expect(model.getSelectedPaths()).toEqual([file(0)]);
  expect(viewport().scrollTop).toBe(26 * 12);

  modifiedClick(row(16));
  await vi.waitFor(() => expect(new Set(model.getSelectedPaths())).toEqual(new Set([file(0), file(16)])));
  expect(row(16).getAttribute("aria-selected")).toBe("true");
  modifiedClick(row(16));
  await vi.waitFor(() => expect(model.getSelectedPaths()).toEqual([file(0)]));
});

test("an actually visible focused row does not trigger a second logical-index scroll", async () => {
  await vi.waitFor(() => expect(row(0)).toBeTruthy());
  row(0).focus();
  await vi.waitFor(() => expect(model.getFocusedPath()).toBe(file(0)));
  geometry(viewport(), 0, 260);
  await scrollTo(26 * 12);
  // The locked renderer's overscan supplies this mounted row. The fixture
  // independently supplies visible physical geometry to exercise the sticky
  // virtual-window case where logical index alone would scroll it backwards.
  await vi.waitFor(() => expect(row(5)).toBeTruthy());
  geometry(row(5), 104);
  row(5).focus({ preventScroll: true });
  await vi.waitFor(() => expect(model.getFocusedPath()).toBe(file(5)));
  await vi.waitFor(() => expect(shadow().activeElement).toBe(row(5)));
  await vi.waitFor(() => expect(row(5).dataset.itemFocused).toBe("true"));
  expect(viewport().scrollTop).toBe(26 * 12);
});

test("ordinary, touch, secondary, and off-viewport presses do not consume the selected-row gesture", async () => {
  await vi.waitFor(() => expect(row(0)).toBeTruthy());
  row(0).focus();
  await vi.waitFor(() => expect(shadow().activeElement).toBe(row(0)));
  geometry(viewport(), 0, 260);
  geometry(row(4), 104);
  const target = row(4);
  const focus = vi.spyOn(target, "focus");
  for (const init of [
    { ctrlKey: false },
    { pointerType: "touch" },
    { isPrimary: false },
    { button: 2 },
    { altKey: true },
    { clientY: 20 },
  ]) {
    expect(pointer(target, init).defaultPrevented).toBe(false);
  }
  expect(focus).not.toHaveBeenCalled();
  expect(shadow().activeElement).toBe(row(0));
  expect(model.getSelectedPaths()).toEqual([]);
  geometry(row(5), 270);
  const offscreen = vi.spyOn(row(5), "focus");
  expect(pointer(row(5), { clientY: 280 }).defaultPrevented).toBe(false);
  expect(offscreen).not.toHaveBeenCalled();

  row(0).dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "End",
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  );
  await vi.waitFor(() => expect(model.getFocusedPath()).toBe(file(99)));
  await vi.waitFor(() => expect(viewport().scrollTop).toBeGreaterThan(0));
  await vi.waitFor(() => expect(row(99)).toBeTruthy());
});
