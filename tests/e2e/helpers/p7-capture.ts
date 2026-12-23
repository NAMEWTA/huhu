import { expect, type Page } from "@playwright/test";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { screen } from "./a09/screens.js";

const output = process.env["HUHU_P7_DIR"];
export async function capture(page: Page, id: string, host = "Electron") {
  if (!output) throw new Error("请指定全新 HUHU_P7_DIR");
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const finite = document
      .getAnimations()
      .filter((item) => item.playState === "running" && Number(item.effect?.getComputedTiming().endTime) <= 600);
    await Promise.allSettled(finite.map((item) => item.finished));
  });
  const meta = await screen(page, id + ".png");
  const layout = await page.evaluate(() => {
    const bounds = [
      ...document.querySelectorAll<HTMLElement>(
        "button, [role=button], [role=tab], input, [role=menuitem], [role=switch], select, textarea",
      ),
    ].flatMap((item) => {
      const { x, y, width, height } = item.getBoundingClientRect();
      if (!width || !height || x >= innerWidth || y >= innerHeight || x + width <= 0 || y + height <= 0) return [];
      if (item.closest('[inert],[hidden],[aria-hidden="true"]') || getComputedStyle(item).visibility !== "visible")
        return [];
      const name =
        item.getAttribute("aria-label") ||
        item.title ||
        (item.matches("button,[role=tab],[role=menuitem]") ? item.innerText.trim().slice(0, 80) : "");
      return [
        {
          name,
          testId: item.dataset["testid"],
          tag: item.tagName,
          x,
          y,
          width,
          height,
          focused: document.activeElement === item,
        },
      ];
    });
    return { scrollWidth: document.documentElement.scrollWidth, bounds };
  });
  await mkdir(output, { recursive: true });
  await copyFile(meta.file, path.join(output, id + ".png"), constants.COPYFILE_EXCL);
  await writeFile(path.join(output, id + ".json"), JSON.stringify({ ...meta, ...layout, id, host }), { flag: "wx" });
  // Native Electron windows have no Playwright viewport override.
  const viewport = page.viewportSize() ?? { width: 1440, height: 900 };
  expect([meta.width, meta.height]).toEqual([viewport.width, viewport.height]);
  expect.soft(layout.scrollWidth, id).toBeLessThanOrEqual(meta.width);
}
