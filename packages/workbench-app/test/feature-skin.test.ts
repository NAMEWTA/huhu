// @vitest-environment jsdom
import { expect, test } from "vitest";
import { enableFeatureSkin, prepareFeatureSkin } from "../src/feature-skin.js";
import { ensureRendererStyles } from "../src/renderer-style-slots.js";

function frame() {
  const doc = document.implementation.createHTMLDocument("skin");
  const base = doc.createElement("base");
  Object.defineProperty(doc, "URL", { value: document.URL });
  base.href = new URL("/", document.URL).href;
  const anchor = doc.createElement("meta");
  anchor.name = "huhu-workbench-styles-end";
  doc.head.append(base, anchor);
  return doc;
}
const links = (d: Document) => [...d.head.querySelectorAll<HTMLLinkElement>("link[data-huhu-style-slot]")];
const ranks = (d: Document) => links(d).map((link) => Number(link.dataset.huhuStyleSlot));

test("功能样式跟随真实宿主，首次加载等待每张表，失败只重试缺失项", async () => {
  const doc = frame();
  await prepareFeatureSkin("tasks", doc);
  expect(links(doc)).toHaveLength(0);
  enableFeatureSkin(doc);
  const initial = ensureRendererStyles(
    [
      [32, "/start.css"],
      [90, "/last.css"],
    ],
    doc,
  );
  for (const link of links(doc)) link.dispatchEvent(new Event("load"));
  await initial;
  expect(ranks(doc)).toEqual([32, 90]);
  const request = prepareFeatureSkin("tasks", doc);
  expect(ranks(doc)).toEqual([32, 34, 41, 81, 82, 90]);
  const [, check, suggestions, quick, fields] = links(doc);
  check!.dispatchEvent(new Event("load"));
  suggestions!.dispatchEvent(new Event("load"));
  fields!.dispatchEvent(new Event("load"));
  quick!.dispatchEvent(new Event("error"));
  await expect(request).rejects.toThrow("工作台样式暂不可用");
  expect(ranks(doc)).toEqual([32, 34, 41, 82, 90]);
  let ready = false;
  const retry = prepareFeatureSkin("tasks", doc).then(() => {
    ready = true;
  });
  const other = prepareFeatureSkin("plugins", doc);
  expect(ranks(doc)).toEqual([32, 34, 41, 81, 82, 90, 101]);
  expect(links(doc)[1]).toBe(check);
  expect(links(doc)[4]).toBe(fields);
  links(doc).at(-1)!.dispatchEvent(new Event("load"));
  await other;
  expect(ready).toBe(false);
  links(doc)[3]!.dispatchEvent(new Event("load"));
  await retry;
  expect(ready).toBe(true);
  const next = prepareFeatureSkin("notifications", doc);
  expect(ranks(doc)).toEqual([32, 34, 41, 61, 81, 82, 90, 101]);
  links(doc)[3]!.dispatchEvent(new Event("load"));
  await next;
});

test("组合框样式由版本、设置和任务共享，健康中心只请求资源面板", async () => {
  const doc = frame();
  enableFeatureSkin(doc);
  const health = prepareFeatureSkin("system", doc);
  expect(ranks(doc)).toEqual([101]);
  const settings = prepareFeatureSkin("settings", doc);
  const history = prepareFeatureSkin("versioning", doc);
  expect(ranks(doc)).toEqual([41, 101]);
  for (const item of links(doc)) item.dispatchEvent(new Event("load"));
  await Promise.all([health, settings, history]);
});
