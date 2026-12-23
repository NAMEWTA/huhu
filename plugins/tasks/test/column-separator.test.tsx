// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ColumnSeparator } from "../src/ui/ColumnSeparator.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const onChange = vi.fn();
const onReset = vi.fn();

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  onChange.mockClear();
  onReset.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const mount = (column: "sidebar" | "detail", value: number, max: number) =>
  act(() =>
    root.render(
      <ColumnSeparator
        column={column}
        label="调整"
        controls="pane"
        value={value}
        max={max}
        onChange={onChange}
        onReset={onReset}
      />,
    ),
  );
const edge = () => host.querySelector<HTMLElement>('[role="separator"]')!;
const press = (key: string) =>
  act(() => void edge().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

test("分隔线是可聚焦的 separator，并公布当前、最小与最大宽度", async () => {
  await mount("detail", 400, 560);
  expect(edge().tabIndex).toBe(0);
  expect(edge().getAttribute("aria-valuemin")).toBe("320");
  expect(edge().getAttribute("aria-valuenow")).toBe("400");
  expect(edge().getAttribute("aria-valuemax")).toBe("560");
  expect(edge().getAttribute("aria-controls")).toBe("pane");
});

test("左栏：→ 加 16px，← 减 16px，Home 还原标准宽度", async () => {
  await mount("sidebar", 272, 400);
  press("ArrowRight");
  expect(onChange).toHaveBeenLastCalledWith(288);
  press("ArrowLeft");
  expect(onChange).toHaveBeenLastCalledWith(256);
  press("Home");
  expect(onReset).toHaveBeenCalledOnce();
});

test("详情栏：← 加宽，→ 变窄但不低于 320，End 到当前上限", async () => {
  await mount("detail", 328, 560);
  press("ArrowRight");
  expect(onChange).toHaveBeenLastCalledWith(320);
  press("ArrowLeft");
  expect(onChange).toHaveBeenLastCalledWith(344);
  press("End");
  expect(onChange).toHaveBeenLastCalledWith(560);
  press("a");
  expect(onChange).toHaveBeenCalledTimes(3);
});

test("双击还原标准宽度；指针拖动按位移改变宽度并夹在上下限内", async () => {
  await mount("sidebar", 272, 400);
  act(() => void edge().dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
  expect(onReset).toHaveBeenCalledOnce();
  const pointer = (type: string, clientX: number) =>
    act(
      () =>
        void edge().dispatchEvent(
          Object.assign(new MouseEvent(type, { bubbles: true, button: 0, clientX }), { pointerId: 1 }),
        ),
    );
  pointer("pointerdown", 300);
  pointer("pointermove", 340);
  expect(onChange).toHaveBeenLastCalledWith(312);
  pointer("pointermove", 900);
  expect(onChange).toHaveBeenLastCalledWith(400);
  pointer("pointermove", -500);
  expect(onChange).toHaveBeenLastCalledWith(200);
  pointer("pointerup", 0);
  onChange.mockClear();
  pointer("pointermove", 350);
  expect(onChange).not.toHaveBeenCalled();
});
