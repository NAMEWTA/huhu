import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, appendFileSync, readFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = fileURLToPath(new URL("../",import.meta.url));
const prototype = join(root,"prototype");
const expected = "e4c2e1970ba2bb0f1c5cb01d9634e1daf434f6ff8d87d6714438889d85bb20b4";
execFileSync(process.execPath,[".agents/skills/dev-prototype/scripts/fingerprint.mjs",prototype,"--expect",expected],{stdio:"inherit"});
const directory = resolve("temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/17-integration");
const dest = join(directory,"p7-"+new Date().toISOString().replace(/[:.]/g,"-"));
mkdirSync(dest,{recursive:true});
console.log(dest);
const url = pathToFileURL(join(prototype,"index.html")).href;
const browser = await chromium.launch();
const sha = data => createHash("sha256").update(data).digest("hex");
const failures=[];
try {
  const base = await browser.newPage();
  await base.goto(url);
  const all = await base.evaluate("scenes");
  await base.close();
  const index = readFileSync(join(root,"screens.md"),"utf8");
  assert.equal(new Set(all.map(row=>row.key)).size,276);
  assert.equal(new Set(all.map(row=>row.group)).size,23);
  for (const row of all) {
    assert.match(row.key,/^[a-z0-9-]+$/i);
    assert.ok(index.includes("prototype/index.html#"+row.key+")"),row.key);
  }
  writeFileSync(join(dest,"catalog.json"), JSON.stringify({expected, chromium:browser.version(), scenes:all},null,2));
  const previous = process.argv[2];
  const prior = new Map();
  if (previous) {
    const catalog = JSON.parse(readFileSync(join(previous, "catalog.json"), "utf8"));
    assert.deepEqual(catalog, { expected, chromium: browser.version(), scenes: all });
    for (const line of readFileSync(join(previous, "reference.ndjson"), "utf8").trim().split("\n")) {
      const row = JSON.parse(line);
      prior.set(row.key, row);
    }
  }
  for(const row of all) {
    const entry = prior.get(row.key);
    if (entry) {
      const original = readFileSync(join(previous, row.key + ".png"));
      assert.equal(sha(original), entry.sha256);
      if (original.readUInt32BE(16) === entry.w && original.readUInt32BE(20) === entry.h) {
        writeFileSync(join(dest, row.key + ".png"), original, { flag: "wx" });
        appendFileSync(join(dest, "reference.ndjson"), JSON.stringify(entry) + "\n");
        continue;
      }
    }
    const viewport={width:1440,height:["phone","window"].includes(row.group)?1100:900};
    const page=await browser.newPage({viewport,deviceScaleFactor:1,colorScheme:"light",locale:"zh-CN",timezoneId:"Asia/Taipei"});
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    try {
      const target=url+"#"+row.key;
      await page.goto(target,{waitUntil:"load"});
      await page.locator("#prototype-app").waitFor({state:"visible",timeout:4000});
      await page.evaluate(async()=>{
        await document.fonts.ready;
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const finite=document.getAnimations().filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime));
        await Promise.allSettled(finite.map(a=>a.finished));
      });
      const device=page.locator("#device");
      // Centering an odd CSS width in an even viewport adds a pixel to the native crop.
      const bounds = await device.boundingBox();
      if (bounds && bounds.x % 1 !== 0) {
        await page.setViewportSize({ ...viewport, width: viewport.width + 1 });
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      }
      const geometry=await device.evaluate(el=>{
        const box=el.getBoundingClientRect();
        const controls=[...el.querySelectorAll("button,a,input,select,textarea,[role=button],[role=tab]")].filter(n=>!n.closest("[inert],[hidden]") && n.getClientRects().length).map(n=>{
          const r=n.getBoundingClientRect();
          return {name:n.getAttribute("aria-label")||n.title||n.innerText?.trim()||n.placeholder||"",disabled:!!n.disabled,
             x:r.x-box.x,y:r.y-box.y,w:r.width,h:r.height};
        });
        return {w:box.width,h:box.height,theme:{...document.documentElement.dataset},font:getComputedStyle(document.documentElement).getPropertyValue("--fz"),controls};
      });
      assert.equal(decodeURIComponent(page.url().split("#")[1]),row.key);
      assert.ok(geometry.w>0 && geometry.h>0);
      const image=await device.screenshot({path:join(dest,row.key+".png"),animations:"disabled",caret:"hide",timeout:5000});
      assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [geometry.w, geometry.h], row.key);
      assert.deepEqual(errors,[]);
      appendFileSync(join(dest,"reference.ndjson"),JSON.stringify({key:row.key,sha256:sha(image),...geometry})+"\n");
    } catch(error) {
      failures.push(row.key);
      appendFileSync(join(dest,"failures.ndjson"),JSON.stringify({key:row.key,error:String(error),errors})+"\n");
    } finally {await page.close();}
  }
} finally {await browser.close();}
assert.deepEqual(failures,[]);
