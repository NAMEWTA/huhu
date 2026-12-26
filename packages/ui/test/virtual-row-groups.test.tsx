// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { VirtualRowGroups } from "../src/components/VirtualRowGroups.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

test("非窗口列表无滚动宿主也以同一真实批次测量绘制轨道，保留字符串组身份", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.dataset["batch"] === "first" ? 108 : this.dataset["batch"] === "second" ? 64 : 0;
  });
  // Supply the same physical dimensions whether the installed native
  // measurement uses an offset box or a client rectangle.
  const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const h = (this as HTMLElement).offsetHeight;
    return { width: 320, height: h, top: 0, left: 0, right: 320, bottom: h, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <VirtualRowGroups
          batches={[
            { key: "first", start: 0, end: 1 },
            { key: "second", start: 1, end: 2 },
          ]}
          selectedIndex={-1}
          windowed={false}
          scrollSelector=".no-scrollport"
          rowSelector="button"
          estimatedRowHeight={64}
          groupClassName="test-batch"
          containerRole="group"
          renderBatch={({ key }) => <button>{key}</button>}
          renderOverlay={({ totalHeight, mountedIndexes, batch }) => (
            <output
              data-geometry={JSON.stringify({ totalHeight, mountedIndexes, first: batch(0), second: batch(1) })}
            />
          )}
        />,
      ),
    );
    expect(host.querySelector('[role="group"]')).not.toBeNull();
    const batches = [...host.querySelectorAll<HTMLElement>("[data-batch]")];
    expect(batches.map((batch) => batch.dataset["batch"])).toEqual(["first", "second"]);
    expect(batches.every((batch) => batch.style.insetBlockStart === "")).toBe(true);
    expect(JSON.parse(host.querySelector("output")!.dataset["geometry"]!)).toEqual({
      totalHeight: 172,
      mountedIndexes: [0, 1],
      first: { top: 0, bottom: 108, size: 108 },
      second: { top: 108, bottom: 172, size: 64 },
    });
  } finally {
    act(() => root.unmount());
    host.remove();
    rect.mockRestore();
    height.mockRestore();
    vi.unstubAllGlobals();
  }
});
