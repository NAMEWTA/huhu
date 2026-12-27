// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { ChoiceSwitch, MotionProvider } from "../src/index.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

test("突出开关只在确认值变化时反馈，改变动效策略会立即停止并保留焦点", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onChange = vi.fn();
  const render = (checked: boolean, preference: "full" | "reduced" = "full") =>
    act(async () =>
      root.render(
        <MotionProvider preference={preference}>
          <ChoiceSwitch prominent label="在此资料库启用" checked={checked} onChange={onChange} />
          <ChoiceSwitch label="普通选择" checked={checked} onChange={onChange} />
        </MotionProvider>,
      ),
    );
  try {
    await render(false);
    const [trigger, normal] = Array.from(host.querySelectorAll<HTMLButtonElement>('button[role="switch"]'));
    expect(trigger!.hasAttribute("data-prominent")).toBe(true);
    expect(normal!.hasAttribute("data-prominent")).toBe(false);
    const cancel = vi.fn();
    const animate = vi.fn(() => ({ cancel }));
    for (const button of [trigger!, normal!])
      Object.defineProperty(button.querySelector("span")!, "animate", { value: animate });
    trigger!.focus();
    await act(async () => trigger!.click());
    expect(onChange).toHaveBeenCalledWith(true, trigger);
    expect(animate).not.toHaveBeenCalled();
    await render(true);
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.instances[0]).toBe(trigger!.querySelector("span"));
    expect(cancel).not.toHaveBeenCalled();
    await render(true, "reduced");
    expect(cancel).toHaveBeenCalledTimes(1);
    await render(false, "reduced");
    await render(false);
    expect(document.activeElement).toBe(trigger);
    expect(animate).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
