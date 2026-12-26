// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, createRef, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { expect, test, vi } from "vitest";
import { FloatingActionMenu, MotionProvider } from "../src/index.js";
import { installFakeAnimate, removeFakeAnimate } from "./fake-animate.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };

test("快捷新建对称进出只用位移缩放及透明度，退出不接操作、不抢焦点，取消旧退出与减动即时落稳", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const log = installFakeAnimate();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const trigger = createRef<HTMLButtonElement>();
  const run = vi.fn();
  const draw = (reduced = false) =>
    act(() =>
      root.render(
        <MotionProvider preference={reduced ? "reduced" : "full"}>
          <FloatingActionMenu
            label="快捷新建"
            triggerRef={trigger}
            items={[{ id: "new", label: "新建", icon: Plus, run }]}
          />
        </MotionProvider>,
      ),
    );
  try {
    await draw();
    const group = host.querySelector<HTMLElement>('[role="group"]')!;
    const action = group.querySelector("button")!;
    group.style.setProperty("--motion-drop", "180ms");
    group.style.setProperty("--motion-drop-gap", "55ms");
    group.style.setProperty("--ease-drop-rise", "ease-in");
    group.style.setProperty("--ease-drop-expand", "ease-out");
    trigger.current!.getBoundingClientRect = () => new DOMRect(20, 20, 36, 36);
    action.getBoundingClientRect = () => new DOMRect(20, 64, 112, 36);
    const toggle = () => act(() => trigger.current!.click());
    const editor = host.appendChild(document.createElement("div"));
    editor.contentEditable = "true";
    editor.textContent = "编辑选区";
    const range = document.createRange();
    range.selectNodeContents(editor);
    const selection = document.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 });
    trigger.current!.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    await toggle();
    expect(selection.toString()).toBe("编辑选区");
    expect(document.activeElement).toBe(action);
    const enter = log.splice(0);
    expect(enter).toHaveLength(2);
    await act(async () => enter.forEach((effect) => effect.finish()));
    await toggle();
    const exit = log.splice(0);
    expect(exit).toHaveLength(2);
    expect(group.hidden).toBe(false);
    expect(group.hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(trigger.current);
    expect(selection.toString()).toBe("编辑选区");
    await act(() => action.click());
    expect(run).not.toHaveBeenCalled();
    for (const effect of [...enter, ...exit])
      for (const frame of effect.frames) {
        expect(Object.keys(frame).filter((key) => !["transform", "opacity", "offset", "easing"].includes(key))).toEqual(
          [],
        );
      }
    expect(exit[0]?.frames.at(-1)?.transform).toBe(enter[0]?.frames[0]?.transform);
    selection.setBaseAndExtent(editor.firstChild!, 3, editor.firstChild!, 1);
    await toggle();
    expect(selection.anchorOffset).toBe(3);
    expect(selection.focusOffset).toBe(1);
    expect(exit.every((effect) => effect.state === "cancelled")).toBe(true);
    expect(group.hasAttribute("inert")).toBe(false);
    await draw(true);
    expect(log.every((effect) => effect.state !== "running")).toBe(true);
    await toggle();
    expect(group.hidden).toBe(true);
    await draw();
    await toggle();
    await act(async () => log.forEach((effect) => effect.finish()));
    await toggle();
    await act(async () => log.forEach((effect) => effect.finish()));
    expect(group.hidden).toBe(true);
    expect(run).not.toHaveBeenCalled();
  } finally {
    await act(() => root.unmount());
    host.remove();
    removeFakeAnimate();
    vi.unstubAllGlobals();
  }
});
