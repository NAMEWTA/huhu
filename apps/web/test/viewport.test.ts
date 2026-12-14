// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { trackWebViewport } from "../src/viewport.js";

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

test("键盘只压缩可视区时保留输入焦点，缩放不改排版，收起后恢复并释放监听", () => {
  const visual = Object.assign(new EventTarget(), { scale: 1, height: window.innerHeight });
  vi.stubGlobal("visualViewport", visual);
  const frames = new Map<number, FrameRequestCallback>();
  let next = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++next, callback);
    return next;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  const flush = () => {
    expect(frames.size).toBe(1);
    for (const frame of frames.values()) frame(0);
    frames.clear();
  };
  const root = document.body.appendChild(document.createElement("main"));
  const input = root.appendChild(document.createElement("input"));
  input.value = "继续编辑";
  input.focus();
  input.scrollIntoView = vi.fn();
  const stop = trackWebViewport(root)!;
  try {
    flush();
    expect(root.style.blockSize).toBe("");
    visual.height = 280;
    visual.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("resize"));
    flush();
    expect(root.style.blockSize).toBe("280px");
    expect(input.scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("继续编辑");
    visual.scale = 2;
    visual.height = 140;
    visual.dispatchEvent(new Event("resize"));
    flush();
    expect(root.style.blockSize).toBe("280px");
    visual.scale = 1;
    visual.height = window.innerHeight;
    visual.dispatchEvent(new Event("resize"));
    flush();
    expect(root.style.blockSize).toBe("");
    visual.dispatchEvent(new Event("resize"));
  } finally {
    stop();
  }
  window.dispatchEvent(new Event("resize"));
  visual.dispatchEvent(new Event("resize"));
  expect(frames.size).toBe(0);
});

test("没有 VisualViewport 时沿用网页自身尺寸", () => {
  vi.stubGlobal("visualViewport", null);
  expect(trackWebViewport(document.body)).toBeUndefined();
});
