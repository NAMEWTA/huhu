// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { CommitGraph, type LoadGitHistory } from "../src/components/CommitGraph.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

test("提交图谱仅跟随发起拖动的触点，失去捕获后仍可用键盘调整及复位", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const load: LoadGitHistory = async () => ({
    kind: "history",
    head: null,
    branch: null,
    refs: [],
    commits: [],
    more: false,
  });
  try {
    await act(async () =>
      root.render(<CommitGraph root="/fixture" source="工作区" returnLabel="返回" load={load} onClose={vi.fn()} />),
    );
    const handle = host.querySelector<HTMLElement>('[role="separator"][aria-label="调整图谱列宽"]')!;
    const capture = vi.fn();
    Object.assign(handle, { setPointerCapture: capture });
    const pointer = (type: string, pointerId: number, clientX: number) =>
      act(
        () =>
          void handle.dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              pointerId,
              pointerType: "touch",
              isPrimary: pointerId === 1,
              button: 0,
              clientX,
            }),
          ),
      );
    const value = () => Number(handle.getAttribute("aria-valuenow"));
    await pointer("pointerdown", 1, 100);
    await pointer("pointerdown", 2, 30);
    await pointer("pointermove", 2, 200);
    await pointer("lostpointercapture", 2, 200);
    expect(capture).toHaveBeenCalledExactlyOnceWith(1);
    expect(document.activeElement).toBe(handle);
    expect(value()).toBe(132);
    await pointer("pointermove", 1, 130);
    expect(value()).toBe(162);
    await pointer("lostpointercapture", 1, 130);
    await pointer("pointermove", 1, 90);
    expect(value()).toBe(162);
    for (const [key, next] of [
      ["End", 220],
      ["Home", 132],
      ["ArrowLeft", 121],
      ["ArrowRight", 132],
    ] as const) {
      await act(() => void handle.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key })));
      expect(value()).toBe(next);
      expect(host.querySelector("table")!.style.getPropertyValue("--graph-width")).toBe(next + "px");
    }
  } finally {
    await act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
