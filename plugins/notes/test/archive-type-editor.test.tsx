// @vitest-environment jsdom
import type { ArchiveTypeDto } from "@huhu/contracts";
import { MotionProvider } from "@huhu/ui";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TypeEditorDialog } from "../src/ui/archives/TypeEditorDialog.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

const contacts = {
  path: ".huhu/notes/archives/通讯录/",
  name: "通讯录",
  icon: "folder",
  count: 0,
  fields: [
    { name: "电话", type: "text" },
    { name: "生日", type: "date" },
    { name: "网址", type: "url" },
  ],
} as unknown as ArchiveTypeDto;

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let preference: "full" | "reduced" = "full";
const animate = vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => ({
  finished: Promise.resolve(),
  cancel() {},
  finish() {},
}));
const onSave = vi.fn(async (_value: unknown) => undefined);
const onClose = vi.fn();

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  Object.assign(HTMLElement.prototype, {
    setPointerCapture() {},
    releasePointerCapture() {},
    hasPointerCapture: () => true,
    animate,
  });
  animate.mockClear();
  onSave.mockClear();
  onClose.mockClear();
  preference = "full";
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
});

async function mount() {
  await act(async () =>
    root.render(
      <MotionProvider preference={preference}>
        <TypeEditorDialog type={contacts} error={null} onClose={onClose} onSave={onSave} />
      </MotionProvider>,
    ),
  );
  // jsdom has no layout: rows are 50px high with a 10px gap, starting well inside the viewport.
  for (const item of host.querySelectorAll<HTMLElement>("[data-sortable-id]")) {
    item.getBoundingClientRect = () => {
      const top = 300 + [...item.parentElement!.children].indexOf(item) * 60;
      return { top, bottom: top + 50, height: 50, left: 0, right: 200, width: 200, x: 0, y: top, toJSON: () => ({}) };
    };
  }
}

const rows = () => [...host.querySelectorAll<HTMLElement>('[data-testid="archive-field-row"]')];
const names = () => rows().map((row) => row.querySelector<HTMLInputElement>('input[aria-label="字段名"]')!.value);
const handle = (label: string) =>
  host.querySelector<HTMLButtonElement>('button[aria-label="调整' + label + '的位置"]')!;
const button = (label: string) => host.querySelector<HTMLButtonElement>('button[aria-label="' + label + '"]')!;
const click = (element: HTMLElement) => act(async () => element.click());
const save = async () => {
  await click(host.querySelector<HTMLButtonElement>('[data-testid="archive-category-save"]')!);
  return onSave.mock.calls.at(-1)![0] as { fields: { name: string }[]; renames: { from: string; to: string }[] };
};
function pointer(type: string, target: Element, y: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 20, clientY: y });
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    pointerType: { value: "mouse" },
    isPrimary: { value: true },
  });
  return act(async () => {
    target.dispatchEvent(event);
  });
}

test("字段顺序：上移按钮、手柄方向键与鼠标拖动得到同一条提议顺序", async () => {
  await mount();
  await click(button("上移生日"));
  const byButton = (await save()).fields.map((field) => field.name);
  expect(byButton).toEqual(["生日", "电话", "网址"]);
  await act(async () => root.unmount());
  root = createRoot(host);

  await mount();
  await act(async () =>
    handle("电话").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })),
  );
  expect(names()).toEqual(byButton);
  expect((await save()).fields.map((field) => field.name)).toEqual(byButton);
  await act(async () => root.unmount());
  root = createRoot(host);

  await mount();
  await pointer("pointerdown", handle("电话"), 325);
  await pointer("pointermove", handle("电话"), 335);
  await pointer("pointermove", handle("电话"), 395);
  await pointer("pointerup", handle("电话"), 395);
  expect(names()).toEqual(byButton);
  expect((await save()).fields.map((field) => field.name)).toEqual(byButton);
});

test("Esc 取消拖动：顺序不变，对话框不被一起关闭", async () => {
  await mount();
  await pointer("pointerdown", handle("电话"), 325);
  await pointer("pointermove", handle("电话"), 335);
  await pointer("pointermove", handle("电话"), 455);
  await act(async () =>
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
  );
  await pointer("pointerup", handle("电话"), 455);
  expect(names()).toEqual(["电话", "生日", "网址"]);
  expect(onClose).not.toHaveBeenCalled();
  expect(host.querySelector("dialog")?.hasAttribute("open")).toBe(true);
});

test("排序跟着字段走：改过名的字段移动后仍以原名声明改名，删除后其余字段不错位", async () => {
  await mount();
  const first = host.querySelector<HTMLInputElement>('input[aria-label="字段名"]')!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setValue.call(first, "手机");
    first.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(button("下移手机"));
  expect(names()).toEqual(["生日", "手机", "网址"]);
  await click(button("删除字段"));
  expect(names()).toEqual(["手机", "网址"]);
  const result = await save();
  expect(result.fields.map((field) => field.name)).toEqual(["手机", "网址"]);
  expect(result.renames).toEqual([{ from: "电话", to: "手机" }]);
});

test("减少动效：拖动落位不播放位移动画，直接是最终顺序", async () => {
  preference = "reduced";
  await mount();
  await pointer("pointerdown", handle("电话"), 325);
  await pointer("pointermove", handle("电话"), 335);
  await pointer("pointermove", handle("电话"), 455);
  await pointer("pointerup", handle("电话"), 455);
  expect(names()).toEqual(["生日", "网址", "电话"]);
  for (const [frames, timing] of animate.mock.calls) {
    expect(timing.duration).toBe(80);
    for (const frame of frames) expect(Object.keys(frame)).toEqual(["opacity"]);
  }
});
