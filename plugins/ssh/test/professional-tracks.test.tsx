// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FileColumnResize } from "../src/ui/FileColumnResize.js";
import { FileTable } from "../src/ui/FileTable.js";
import { WorkspaceCanvas } from "../src/ui/WorkspaceCanvas.js";

vi.mock("@huhu/workbench", () => ({ useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }) }));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const press = (node: HTMLElement, key: string) =>
  act(() => void node.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key })));

test.each([true, false])("SSH 自定义网格按实际可分配宽度拖动，混合设备主指针为触摸 %s", async (touch) => {
  vi.stubGlobal("matchMedia", (query: string) =>
    Object.assign(new EventTarget(), {
      matches: query === "(any-pointer: coarse)" || query === (touch ? "(pointer: coarse)" : "(pointer: fine)"),
    }),
  );
  const onResize = vi.fn(async () => {});
  const pane = { kind: "pane" } as const;
  const tree = {
    kind: "split",
    axis: "row",
    firstPercent: 50,
    first: pane,
    second: { kind: "split", axis: "column", firstPercent: 50, first: pane, second: pane },
  } as const;
  await act(() =>
    root.render(
      <WorkspaceCanvas
        layout={{ kind: "custom", tree }}
        panes={["a", "b", "c"].map((id) => ({ paneId: id, hostId: id, label: id, phase: "ready" }))}
        active="a"
        maximized={false}
        tabs="top"
        groupVerticalTabs={false}
        collapseVerticalGroups={false}
        connections={[]}
        layoutRevision="r1"
        resizingDisabled={false}
        onActive={vi.fn()}
        onSwap={vi.fn()}
        onResize={onResize}
        render={(item) => item.label}
      />,
    ),
  );
  const grid = host.querySelector<HTMLElement>(".ssh-workspace-grid[data-split]")!;
  const column = grid.querySelector<HTMLElement>('[aria-orientation="vertical"]')!;
  const row = grid.querySelector<HTMLElement>('[aria-orientation="horizontal"]')!;
  const slots = grid.querySelectorAll<HTMLElement>("[data-workspace-spot]");
  expect(column.getAttribute("aria-controls")).toBe(slots[0]!.id);
  expect(row.getAttribute("aria-controls")).toBe(slots[1]!.id);
  expect(row.style.gridColumn).toBe(slots[1]!.style.gridColumn);
  expect(column.style.gridRow).toBe(slots[0]!.style.gridRow);
  const gap = touch ? 44 : 6;
  for (const [index, spot] of slots.entries()) {
    vi.spyOn(spot, "getBoundingClientRect").mockReturnValue(new DOMRect(index ? 300 + gap : 0, 0, 300, 300));
  }
  vi.spyOn(column, "getBoundingClientRect").mockReturnValue(new DOMRect(300, 0, touch ? gap : 12, 600));
  Object.assign(column, { setPointerCapture: vi.fn() });
  const pointer = (type: string, clientX: number) =>
    act(async () => {
      column.dispatchEvent(
        new PointerEvent(type, { pointerId: 7, isPrimary: true, bubbles: true, clientX, button: 0 }),
      );
    });
  await pointer("pointerdown", 302);
  await pointer("pointermove", 362);
  expect(column.getAttribute("aria-valuenow")).toBe("60");
  expect(document.activeElement).toBe(column);
  expect(onResize).not.toHaveBeenCalled();
  await pointer("pointerup", 362);
  expect(onResize).toHaveBeenCalledExactlyOnceWith({ ...tree, firstPercent: 60 }, "r1");
  await press(row, "ArrowDown");
  expect(onResize).toHaveBeenLastCalledWith({ ...tree, second: { ...tree.second, firstPercent: 55 } }, "r1");
});

test.each(["left", "right"] as const)("SSH 文件面板位于 %s 时键盘调宽保持方向，Home 与 End 仍可用", async (side) => {
  const save = vi.fn();
  await act(() =>
    root.render(<FileColumnResize label="文件面板" width={380} preview={vi.fn()} save={save} panelSide={side} />),
  );
  const handle = host.querySelector<HTMLElement>('[role="separator"][data-handle="panel"]')!;
  await press(handle, "ArrowRight");
  await press(handle, "Home");
  await press(handle, "End");
  expect(save.mock.calls).toEqual([[side === "left" ? 388 : 372], [280], [640]]);
});

test("双栏文件表给弹性名称列留足最小宽度，排序与调宽分别聚焦，紧凑表没有调宽入口", async () => {
  const table = (compact: boolean) =>
    act(() => root.render(<FileTable fit compact={compact} caption="目录" entries={[]} onOpen={vi.fn()} />));
  await table(false);
  expect(host.querySelector("table")!.style.getPropertyValue("--ssh-file-fit-min")).toBe("264px");
  const header = host.querySelector<HTMLElement>('th[aria-label="名称"]')!;
  const sort = header.querySelector("button")!;
  const handle = header.querySelector<HTMLElement>('[data-handle="column"]')!;
  expect(sort.contains(handle)).toBe(false);
  expect(handle.tabIndex).toBe(0);
  handle.focus();
  expect(document.activeElement).toBe(handle);
  await act(() => sort.click());
  expect(header.getAttribute("aria-sort")).toBe("descending");
  expect(handle.getAttribute("aria-valuenow")).toBe("200");
  await table(true);
  expect(host.querySelector('[role="separator"]')).toBeNull();
});
