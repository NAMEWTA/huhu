// node p7-compare.mjs REFERENCE NEW_RESULT PRODUCT_DIR [PRODUCT_DIR ...]
// Keep every attempt. A PNG on its own never proves an interaction was completed.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [reference, destination, ...inputs] = process.argv.slice(2).map((s) => resolve(s));
assert(inputs.length && destination && reference, "需要参考目录、新输出目录和至少一个产品图目录");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const hash = (data) => createHash("sha256").update(data).digest("hex");
const { expected, scenes } = read(join(reference, "catalog.json"));
assert.equal(expected, "e4c2e1970ba2bb0f1c5cb01d9634e1daf434f6ff8d87d6714438889d85bb20b4");
const refs = new Map(readFileSync(join(reference, "reference.ndjson"), "utf8").trim().split(/\r?\n/).map((line) => {
  const ref = JSON.parse(line);
  return [ref.key, ref];
}));
assert.equal(new Set(scenes.map(({ key }) => key)).size, 276);
assert.equal(new Set(scenes.map(({ group }) => group)).size, 23);
assert.equal(refs.size, 276);
for (const dir of inputs) {
  for (const name of readdirSync(dir).filter((s) => s.endsWith(".png"))) assert(refs.has(name.slice(0, -4)), "未知入口 " + name);
}
mkdirSync(destination);

function controls(rows) {
  const labels = new Map();
  for (const row of rows) {
    const label = (row.name ?? row.label ?? "").trim();
    if (!label) continue;
    const rect = { x: row.x, y: row.y, w: row.w ?? row.width, h: row.h ?? row.height };
    if (Object.values(rect).some((n) => !Number.isFinite(n))) continue;
    labels.set(label, labels.has(label) ? null : rect);
  }
  return labels;
}

function pairControls(left, right) {
  const product = controls(right);
  return [...controls(left)].flatMap(([name, a]) => {
    const b = product.get(name);
    if (!a || !b) return [];
    return [{ name, a, b, dx: b.x - a.x, dy: b.y - a.y, dw: b.w - a.w, dh: b.h - a.h }];
  });
}

const browser = await chromium.launch();
const index = [];
const missing = [];
try {
  const page = await browser.newPage();
  for (const { key, group } of scenes) {
    assert.match(key, /^[a-z0-9-]+$/i);
    const ref = refs.get(key);
    const left = readFileSync(join(reference, key + ".png"));
    assert.equal(hash(left), ref.sha256, key);
    const pairs = inputs.filter((dir) => existsSync(join(dir, key + ".png")));
    if (!pairs.length) missing.push(key);
    for (const dir of pairs) {
      const right = readFileSync(join(dir, key + ".png"));
      const sha256 = hash(right);
      const file = join(dir, key + ".json");
      const meta = existsSync(file) ? read(file) : {};
      if (meta.sha256) assert.equal(sha256, meta.sha256, key);
      if (meta.id || meta.key) assert.equal(meta.id ?? meta.key, key);
      const setup = {
        w: [ref.w, meta.width ?? meta.w], h: [ref.h, meta.height ?? meta.h], dpr: [1, meta.dpr],
        theme: [ref.theme.theme, meta.theme], mode: [ref.theme.mode, meta.mode],
        density: [ref.theme.density, meta.density], font: [ref.font.trim(), meta.fontSetting ?? meta.font],
        pngWidth: [left.readUInt32BE(16), right.readUInt32BE(16)], pngHeight: [left.readUInt32BE(20), right.readUInt32BE(20)],
      };
      const mismatches = Object.entries(setup).filter(([, [a,b]]) => a !== b).map(([name]) => name);
      const matches = pairControls(ref.controls, meta.bounds ?? meta.controls ?? []);
      const pixels = mismatches.length ? null : await page.evaluate(async ({ frames, regions }) => {
        const [a,b] = await Promise.all(frames.map(async (encoded) => {
          const source = await fetch("data:image/png;base64," + encoded);
          const image = await createImageBitmap(await source.blob());
          const canvas = new OffscreenCanvas(image.width, image.height);
          const context = canvas.getContext("2d");
          context.drawImage(image, 0, 0);
          image.close();
          return context.getImageData(0, 0, canvas.width, canvas.height);
        }));
        function count({ x, y, w, h }) {
          let different = 0;
          let total = 0;
          for(let j=Math.max(0, Math.floor(y)); j<Math.min(a.height,Math.ceil(y+h)); j++) {
            for (let i=Math.max(0,Math.floor(x)); i<Math.min(a.width,Math.ceil(x+w)); i++) {
              const k=(j*a.width+i)*4;
              total++;
              for(let c=k;c<k+4;c++) {
                if(a.data[c] !== b.data[c]) {
                  different++;
                  break;
                }
              }
            }
          }
          return { different, total };
        }
        return { page: count({ x:0, y:0, w:a.width, h:a.height }), regions:regions.map(count) };
      }, { frames:[left.toString("base64"),right.toString("base64")], regions:matches.map((m)=>m.a) });
      const row = { key, group, dir, sha256, referenceSha256:ref.sha256, setup, mismatches, matches, pixels };
      appendFileSync(join(destination,"pairs.ndjson"), JSON.stringify(row)+"\n");
      index.push({ key, group, dir, mismatches, uniqueNames:matches.length, pixels:pixels?.page ?? null });
    }
  }
} finally {
  await browser.close();
}
const result = { expected, inputs, missing, captured:276-missing.length, attempts:index.length, sameSettings:index.filter((row)=>!row.mismatches.length).length, index };
writeFileSync(join(destination,"index.json"),JSON.stringify(result,null,2)+"\n");
console.log({ captured:result.captured, missing:missing.length, attempts:result.attempts, sameSettings:result.sameSettings });
