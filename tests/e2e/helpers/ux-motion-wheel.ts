import type { Locator, Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/** The pointer probe is not armed for a wheel-only interaction. Use the same User Timing window and frame samples. */
export async function sampleImageWheel(page: Page, scroller: Locator, label: string, direction: 1 | -1) {
  const mark = `mo11:${label}:${randomUUID()}`;
  const probe = await scroller.evaluateHandle(
    (node, { mark, direction }) => {
      const cover = node.querySelector(".hu-collapsible-header-cover")!;
      const fade = () => Number(getComputedStyle(cover).opacity);
      const initialTop = node.scrollTop;
      const initialOpacity = fade();
      const targetTop = direction === 1 ? node.scrollHeight - node.clientHeight : 0;
      if (Math.abs(targetTop - initialTop) < 2) throw new Error("头图在滚轮输入前已到终态");

      let frame = 0;
      let inputAt: number | undefined;
      let feedbackAt: number | undefined;
      let settledFrames = 0;
      let previousFrame: number | undefined;
      const frameGapsMs: number[] = [];
      let finish!: (
        sample: {
          mark: string;
          inputType: "wheel";
          feedbackMs: number;
          settledMs: number;
          frameGapsMs: number[];
        } | null,
      ) => void;
      const sample = new Promise<Parameters<typeof finish>[0]>((resolve) => {
        finish = resolve;
      });
      function input(event: Event) {
        if (!(event instanceof WheelEvent)) return;
        if (!event.isTrusted || Math.sign(event.deltaY) !== direction || inputAt !== undefined) return;
        inputAt = event.timeStamp;
        performance.mark(`${mark}:input`, { startTime: inputAt });
        node.removeEventListener("wheel", input, true);
      }
      function cleanup() {
        node.removeEventListener("wheel", input, true);
        cancelAnimationFrame(frame);
      }
      function watch(now: number) {
        if (inputAt !== undefined) {
          if (previousFrame !== undefined) frameGapsMs.push(now - previousFrame);
          const opacity = fade();
          if (
            feedbackAt === undefined &&
            Math.abs(node.scrollTop - initialTop) > 1 &&
            Math.abs(opacity - initialOpacity) > 0.01
          )
            feedbackAt = performance.mark(`${mark}:feedback`).startTime;
          if (
            feedbackAt !== undefined &&
            Math.abs(node.scrollTop - targetTop) <= 1 &&
            (direction === 1 ? opacity <= 0.05 : opacity >= 0.95)
          ) {
            if (++settledFrames >= 2) {
              const end = performance.mark(`${mark}:settled`);
              performance.clearMarks(`${mark}:input`);
              performance.clearMarks(`${mark}:feedback`);
              performance.clearMarks(end.name);
              cleanup();
              finish({
                mark,
                inputType: "wheel",
                feedbackMs: feedbackAt - inputAt,
                settledMs: end.startTime - inputAt,
                frameGapsMs: frameGapsMs.slice(0, -1),
              });
              return;
            }
          } else settledFrames = 0;
        }
        previousFrame = now;
        frame = requestAnimationFrame(watch);
      }
      node.addEventListener("wheel", input, { capture: true, passive: true });
      frame = requestAnimationFrame(watch);
      return {
        sample,
        cancel: () => {
          cleanup();
          finish(null);
        },
      };
    },
    { mark, direction },
  );
  try {
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    await page.mouse.wheel(0, direction * 640);
    const sample = await probe.evaluate(async ({ sample, cancel }) => {
      const deadline = setTimeout(cancel, 4_000);
      try {
        return await sample;
      } finally {
        clearTimeout(deadline);
      }
    });
    if (!sample) throw new Error(`${label} 未观察到可信滚轮后的封面变化和终态`);
    return sample;
  } finally {
    await probe.evaluate(({ cancel }) => cancel()).catch(() => undefined);
    await probe.dispose();
  }
}
