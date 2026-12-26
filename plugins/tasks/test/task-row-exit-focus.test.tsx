// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useLayoutEffect, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { useTaskExitFocus } from "../src/ui/use-task-row-exits.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };

async function withFocusFixture(
  run: (fixture: {
    render(view: string, active?: boolean): Promise<void>;
    request(view: string): void;
    frame(): void;
    target: HTMLButtonElement;
    user: HTMLButtonElement;
    visited: string[][];
  }) => Promise<void>,
) {
  const stage = document.body.appendChild(document.createElement("section"));
  const container = stage.appendChild(document.createElement("div"));
  const target = stage.appendChild(document.createElement("button"));
  const user = stage.appendChild(document.createElement("button"));
  const root = createRoot(container);
  const frames: FrameRequestCallback[] = [];
  const visited: string[][] = [];
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
  let request: ReturnType<typeof useTaskExitFocus>;
  const resolveFocus = (ids: string[]) => {
    visited.push(ids);
    return target;
  };
  function Scene({ view, active }: { view: string; active: boolean }) {
    const focus = useTaskExitFocus({ rowView: view, active, resolveFocus });
    useLayoutEffect(() => {
      request = focus;
    }, [focus]);
    return null;
  }
  try {
    await run({
      render: async (view, active = true) => {
        await act(async () => root.render(<Scene view={view} active={active} />));
      },
      request: (view) => request({ view, next: ["next"], previous: ["previous"] }),
      frame: () => {
        const frame = frames.shift();
        if (!frame) throw new Error("没有待处理的帧");
        frame(0);
      },
      target,
      user,
      visited,
    });
  } finally {
    await act(async () => root.unmount());
    stage.remove();
    vi.unstubAllGlobals();
  }
}

test("原页仍在且焦点回落到正文才按逻辑邻序还焦，不抢走用户新焦点", async () => {
  await withFocusFixture(async (f) => {
    await f.render("next");
    f.request("next");
    f.frame();
    expect(document.activeElement).toBe(f.target);
    expect(f.visited).toEqual([["next", "previous"]]);
    f.user.focus();
    f.request("next");
    f.frame();
    expect(document.activeElement).toBe(f.user);
    expect(f.visited).toHaveLength(1);
  });
});

test("删除或完成后排队的帧不会跨页面往返夺焦，即使回到同名页", async () => {
  await withFocusFixture(async (f) => {
    await f.render("next");
    f.request("next");
    await f.render("search");
    await f.render("next");
    f.frame();
    expect(f.visited).toEqual([]);
    expect(document.activeElement).toBe(document.body);
    f.request("next");
    f.frame();
    expect(document.activeElement).toBe(f.target);
  });
});

test("同一个保持挂载的工作区隐藏后再激活，不交付旧帧", async () => {
  await withFocusFixture(async (f) => {
    await f.render("next");
    f.request("next");
    await f.render("next", false);
    await f.render("next");
    f.frame();
    expect(f.visited).toEqual([]);
    expect(document.activeElement).toBe(document.body);
  });
});
