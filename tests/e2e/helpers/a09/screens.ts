import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";

const run = process.env["HUHU_A09_ROOT"];
const directories = {
  host: "2026-12-05-issue-21-web-h5-unified-host/prototype",
  plans: "2026-12-05-issue-24-automations-refactor/prototype",
  plugins: "2026-12-05-issue-25-plugin-default-enabled/prototype",
  tasks: "2026-12-05-issue-27-task-tree-and-detail/prototype",
  ux: "ux",
  ui: "ui",
};

export async function prototype(page: Page, member: keyof typeof directories, hash = "") {
  const url = pathToFileURL(path.join(run!, "frozen", directories[member], "index.html"));
  url.hash = hash;
  await page.goto(url.href);
}

export async function screen(page: Page, filename: string) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const meta = await page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    dpr: devicePixelRatio,
    theme: document.documentElement.dataset["theme"],
    mode: document.documentElement.dataset["mode"],
    density: document.documentElement.dataset["density"],
    font: getComputedStyle(document.body).fontSize,
    fontSetting: getComputedStyle(document.documentElement).getPropertyValue("--font-size").trim(),
    userAgent: navigator.userAgent,
  }));
  const file = test.info().outputPath(filename);
  await page.screenshot({ path: file, animations: "disabled", caret: "initial" });
  return { file, ...meta };
}

export async function productScreen(page: Page, id: string, state: object) {
  if (!run) return;
  const product = await screen(page, id + ".product.png");
  await writeFile(
    test.info().outputPath(id + ".json"),
    JSON.stringify({ product, state, host: "Electron", reference: "无独立签收原型" }, null, 2),
  );
}

export async function pair(proto: Page, app: Page, id: string, state: object) {
  const left = await screen(proto, id + ".prototype.png");
  const right = await screen(app, id + ".product.png");
  const record = test.info().outputPath(id + ".json");
  await writeFile(record, JSON.stringify({ left, right, state, disposition: "待校验配对条件" }, null, 2));
  expect([right.width, right.height, right.dpr]).toEqual([left.width, left.height, left.dpr]);
  expect(right.theme).toBe(left.theme);
  expect(right.mode).toBe(left.mode);
  expect(right.density).toBe(left.density === "standard" || !left.density ? "default" : left.density);
  if (left.fontSetting && right.fontSetting) expect(right.fontSetting).toBe(left.fontSetting);
  const size = (file: string) => execFileSync("magick", ["identify", "-format", "%wx%h", file], { encoding: "utf8" });
  expect(size(left.file)).toBe(size(right.file));
  const combined = test.info().outputPath(id + ".pair.png");
  execFileSync("magick", [left.file, right.file, "+append", combined]);
  await writeFile(
    test.info().outputPath(id + ".json"),
    JSON.stringify({ left, right, state, disposition: "待逐图目审" }, null, 2),
  );
}
