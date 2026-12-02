// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { IconButton } from "@huhu/ui";
import { Grip } from "lucide-react";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DashboardGrid } from "../src/home/DashboardGrid.js";
import { orderPlacements, reorderPlacements, type Placement } from "../src/home/dashboard-layout.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const written: string[][] = [];
const announced: string[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  Object.assign(HTMLElement.prototype, { setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => true });
  written.length = 0;
  announced.length = 0;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const initial: Placement[] = [
  { instanceId: "tasks", x: 0, y: 0, w: 6, h: 2 },
  { instanceId: "notes", x: 0, y: 2, w: 6, h: 2 },
  { instanceId: "focus", x: 0, y: 4, w: 6, h: 2 },
];

function Board({ narrow = true, editable = true }: { narrow?: boolean; editable?: boolean }) {
  const [layout, setLayout] = useState(initial);
  const items = orderPlacements(layout);
  return (
    <DashboardGrid
      width={narrow ? 400 : 1200}
      narrow={narrow}
      editable={editable}
      items={items}
      definitionFor={() => undefined}
      onChange={() => undefined}
      onCancel={() => undefined}
      sorting={{
        labelFor: (id) => id,
        onReorder: (ids) => {
          written.push(ids);
          const next = reorderPlacements(layout, ids);
          if (next) setLayout(next);
        },
        onAnnounce: (message) => announced.push(message),
      }}
      renderTile={(item, sort) => (
        <div key={item.instanceId} className="hu-dashboard-tile" data-instance-id={item.instanceId} {...sort?.itemProps}>
          <IconButton icon={Grip} {...sort?.handleProps} label={"移动 " + item.instanceId} className="hu-dashboard-drag" />
          {sort ? <button type="button" {...sort.moveDownProps} aria-label={"下移 " + item.instanceId} /> : null}
        </div>
      )}
    />
  );
}

async function mount(props?: Parameters<typeof Board>[0]) {
  await act(async () => root.render(<Board {...props} />));
  for (const tile of container.querySelectorAll<HTMLElement>("[data-instance-id]")) {
    tile.getBoundingClientRect = () => {
      const top = 300 + [...tile.parentElement!.children].filter((child) => child.hasAttribute("data-instance-id")).indexOf(tile) * 120;
      return { top, bottom: top + 100, height: 100, left: 0, right: 400, width: 400, x: 0, y: top, toJSON: () => ({}) };
    };
  }
}

const order = () => [...container.querySelectorAll<HTMLElement>("[data-instance-id]")].map((tile) => tile.dataset["instanceId"]);
const handle = (id: string) => container.querySelector<HTMLButtonElement>('[data-instance-id="' + id + '"] [data-sortable-handle]')!;
const tile = (id: string) => container.querySelector<HTMLElement>('[data-instance-id="' + id + '"]')!;

function pointer(type: string, target: Element, y: number, kind = "touch") {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 20, clientY: y });
  Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: kind }, isPrimary: { value: true } });
  return act(async () => {
    target.dispatchEvent(event);
  });
}

test("单列编辑：手柄长按 280ms 后拖动，释放得到草稿顺序，卡片节点保持同一个", async () => {
  await mount();
  const notes = tile("notes");
  await pointer("pointerdown", handle("notes"), 435);
  await act(async () => void vi.advanceTimersByTime(280));
  expect(notes.dataset["sortableLifted"]).toBe("");
  await pointer("pointermove", handle("notes"), 300);
  expect(tile("tasks").style.translate).toBe("0px 120px");
  expect(order()).toEqual(["tasks", "notes", "focus"]);
  await pointer("pointerup", handle("notes"), 300);
  expect(written).toEqual([["notes", "tasks", "focus"]]);
  expect(order()).toEqual(["notes", "tasks", "focus"]);
  expect(tile("notes")).toBe(notes);
});

test("键盘方向键、上/下移按钮与指针得到同一个顺序", async () => {
  await mount();
  await act(async () => {
    handle("focus").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
  });
  expect(order()).toEqual(["tasks", "focus", "notes"]);
  await act(async () => container.querySelector<HTMLButtonElement>('[data-instance-id="tasks"] [data-sortable-move="down"]')!.click());
  expect(order()).toEqual(["focus", "tasks", "notes"]);
  expect(written.at(-1)).toEqual(["focus", "tasks", "notes"]);
  await act(async () => void vi.advanceTimersByTime(500));
  expect(announced.at(-1)).toBe("tasks，第 2 项，共 3 项");
});

test("拖动中按 Esc 恢复原顺序，不写入草稿", async () => {
  await mount();
  await pointer("pointerdown", handle("tasks"), 335);
  await act(async () => void vi.advanceTimersByTime(280));
  await pointer("pointermove", handle("tasks"), 560);
  expect(tile("notes").style.translate).toBe("0px -120px");
  await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
  expect(tile("notes").style.translate).toBe("");
  expect(written).toEqual([]);
  expect(order()).toEqual(["tasks", "notes", "focus"]);
});

test("非单列布局和未编辑时不接管：没有排序标记，也不能排序", async () => {
  await mount({ narrow: false });
  expect(container.querySelector("[data-sortable-id]")).toBeNull();
  await act(async () => root.render(<Board editable={false} />));
  for (const element of container.querySelectorAll<HTMLElement>("[data-instance-id]")) element.getBoundingClientRect = () => ({ top: 0, bottom: 100, height: 100, left: 0, right: 400, width: 400, x: 0, y: 0, toJSON: () => ({}) });
  expect(handle("tasks").disabled).toBe(true);
  await act(async () => {
    handle("tasks").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
  });
  expect(written).toEqual([]);
});
