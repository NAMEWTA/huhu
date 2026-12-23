// @vitest-environment jsdom

import { describe, expect, test } from "vitest";
import { handleRegionCycle, nextIndex } from "../src/shell/region-cycle.js";

describe("F6 区域循环", () => {
  test("向前循环并在末尾回到开头；Shift+F6 反向", () => {
    expect(nextIndex(4, 0, false)).toBe(1);
    expect(nextIndex(4, 3, false)).toBe(0);
    expect(nextIndex(4, 0, true)).toBe(3);
    expect(nextIndex(4, 2, true)).toBe(1);
  });
  test("焦点不在任何区域时：向前去第一个，反向去最后一个；没有区域返回 -1", () => {
    expect(nextIndex(3, -1, false)).toBe(0);
    expect(nextIndex(3, -1, true)).toBe(2);
    expect(nextIndex(0, -1, false)).toBe(-1);
  });

  test("模态层阻止 F6 和 Shift+F6 的浏览器默认导航", () => {
    const dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.open = true;
    const input = dialog.appendChild(document.createElement("input"));
    input.focus();
    try {
      for (const shiftKey of [false, true]) {
        const event = new KeyboardEvent("keydown", { key: "F6", shiftKey, cancelable: true });
        handleRegionCycle(document, event);
        expect(event.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(input);
      }
    } finally {
      dialog.remove();
    }
  });

  test("从会消耗键盘事件的终端用 F6 回到工作台导航，Tab 仍交给终端", () => {
    const regions = document.body.appendChild(document.createElement("div"));
    regions.innerHTML =
      '<nav data-region="rail"><button aria-current="page">HomeCLI</button></nav><main data-region="content"><textarea></textarea></main>';
    for (const region of regions.querySelectorAll<HTMLElement>("[data-region], button, textarea")) {
      Object.defineProperty(region, "getClientRects", { value: () => [new DOMRect(0, 0, 10, 10)] });
    }
    const terminal = regions.querySelector("textarea")!;
    const received: string[] = [];
    terminal.addEventListener("keydown", (event) => {
      received.push(event.key);
      event.preventDefault();
      event.stopPropagation();
    });
    const route = (event: KeyboardEvent) => handleRegionCycle(document, event);
    window.addEventListener("keydown", route, { capture: true });
    try {
      terminal.focus();
      const press = (key: string) =>
        terminal.dispatchEvent(new KeyboardEvent("keydown", { key, cancelable: true, bubbles: true }));
      press("Tab");
      expect(document.activeElement).toBe(terminal);
      press("F6");
      expect(document.activeElement).toBe(regions.querySelector("button"));
      expect(received).toEqual(["Tab"]);
    } finally {
      window.removeEventListener("keydown", route, { capture: true });
      regions.remove();
    }
  });

  test("F6 and Shift+F6 skip hidden and inert panes as well as their focus targets", () => {
    const root = document.body.appendChild(document.createElement("div"));
    root.innerHTML = `
      <aside data-region="sidebar"><button aria-current="page">Sidebar</button></aside>
      <section inert data-region="detail"><button aria-selected="true">Inactive region</button></section>
      <main data-region="content">
        <div hidden><button aria-selected="true">Hidden tab</button></div>
        <div inert><button aria-selected="true">Leaving tab</button></div>
        <div aria-hidden="true"><button aria-selected="true">Hidden from accessibility</button></div>
        <div><button>Visible result</button></div>
      </main>`;
    const [sidebar, , , , , result] = root.querySelectorAll("button");
    for (const node of root.querySelectorAll<HTMLElement>("[data-region], button")) {
      node.getClientRects = () => [new DOMRect(0, 0, 10, 10)] as unknown as DOMRectList;
    }
    const press = (shiftKey: boolean) =>
      handleRegionCycle(document, new KeyboardEvent("keydown", { key: "F6", shiftKey, cancelable: true }));
    try {
      sidebar!.focus();
      press(false);
      expect(document.activeElement).toBe(result);
      press(true);
      expect(document.activeElement).toBe(sidebar);
    } finally {
      root.remove();
    }
  });
});
