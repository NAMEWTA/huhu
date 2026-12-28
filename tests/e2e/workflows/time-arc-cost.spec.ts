import { expect, test } from "@playwright/test";
import { dragTimeArc } from "./time-arc-cost.js";

test("B13 取证能区分首帧命中和延后一次绘制才更新的时刻", async ({ page }) => {
  // A controlled counterexample for the observer. The product journey runs on the real ClockField.
  await page.setContent('<div class="hu-time-arc"><input type="range" aria-label="时刻" aria-valuetext="07:15"></div>');
  const dial = page.getByRole("slider", { name: "时刻" });
  await dial.evaluate((element) => {
    const input = element as HTMLInputElement;
    const card = input.parentElement!;
    input.onpointerdown = (event) => {
      input.setPointerCapture(event.pointerId);
      // Match TimeArc's custom drag. The native range thumb otherwise takes the pointer.
      event.preventDefault();
      input.focus({ preventScroll: true });
      card.setAttribute("data-dragging", "");
    };
    input.onpointerup = () => card.removeAttribute("data-dragging");
    input.onpointermove = (event) => {
      if (!input.hasPointerCapture(event.pointerId)) return;
      if (event.clientX > input.getBoundingClientRect().right) {
        input.setAttribute("aria-valuetext", "23:59");
      } else {
        requestAnimationFrame(() => requestAnimationFrame(() => input.setAttribute("aria-valuetext", "00:00")));
      }
    };
  });
  const held = () => expect(dial.locator("..")).toHaveAttribute("data-dragging", "");
  expect(await dragTimeArc(page, dial, true, held)).toMatchObject({ edge: "23:59", firstFrameHit: true });
  expect(await dragTimeArc(page, dial, false, held)).toMatchObject({ edge: "00:00", firstFrameHit: false });
});
