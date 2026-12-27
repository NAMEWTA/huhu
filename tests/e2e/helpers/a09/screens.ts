import { readFile, writeFile } from "node:fs/promises";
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
  // Decode the actual PNGs in a blank test page. Never put a product image
  // into the prototype document or resize either side to fit the other.
  const sheet = await proto.context().newPage();
  try {
    const sources = await Promise.all([left.file, right.file].map((file) => readFile(file, "base64")));
    const png = await sheet.evaluate(async (sources) => {
      const images = await Promise.all(
        sources.map(async (source) => {
          const image = new Image();
          image.src = "data:image/png;base64," + source;
          await image.decode();
          return image;
        }),
      );
      const [a, b] = images;
      if (!a || !b || a.naturalWidth !== b.naturalWidth || a.naturalHeight !== b.naturalHeight)
        throw new Error("原型与工作台截图的像素尺寸不一致");
      const canvas = document.createElement("canvas");
      canvas.width = a.naturalWidth * 2;
      canvas.height = a.naturalHeight;
      const context = canvas.getContext("2d")!;
      context.drawImage(a, 0, 0);
      context.drawImage(b, a.naturalWidth, 0);
      const data = canvas.toDataURL("image/png");
      if (!data.startsWith("data:image/png;base64,")) throw new Error("无法生成对照图");
      return data.slice(data.indexOf(",") + 1);
    }, sources);
    await writeFile(test.info().outputPath(id + ".pair.png"), Buffer.from(png, "base64"));
  } finally {
    await sheet.close();
  }
  await writeFile(
    test.info().outputPath(id + ".json"),
    JSON.stringify({ left, right, state, disposition: "待逐图目审" }, null, 2),
  );
}
