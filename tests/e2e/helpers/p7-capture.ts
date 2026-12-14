import { expect, type Page } from "@playwright/test";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { screen } from "./a09/screens.js";

const output = process.env["HUHU_P7_DIR"];
export async function capture(page: Page, id: string, host = "Electron") {
  if (!output) throw new Error("请指定全新 HUHU_P7_DIR");
  const meta = await screen(page, id + ".png");
  const layout = await page.evaluate(() => {
    const bounds = [...document.querySelectorAll<HTMLElement>("button, [role=button], [role=tab], input, [role=menuitem]")].flatMap((item) => {
      const { x, y, width, height } = item.getBoundingClientRect();
      if (!width || !height || x >= innerWidth || y >= innerHeight || x + width <= 0 || y + height <= 0) return [];
      return [{ testId: item.dataset["testid"], tag: item.tagName, x, y, width, height, focused: document.activeElement === item }];
    });
    return { scrollWidth: document.documentElement.scrollWidth, bounds };
  });
  await mkdir(output, { recursive: true });
  await copyFile(meta.file, path.join(output, id + ".png"), constants.COPYFILE_EXCL);
  await writeFile(path.join(output, id + ".json"), JSON.stringify({ ...meta, ...layout, id, host }), { flag: "wx" });
  expect([meta.width, meta.height]).toEqual([page.viewportSize()!.width, page.viewportSize()!.height]);
  expect.soft(layout.scrollWidth, id).toBeLessThanOrEqual(meta.width);
}
