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
  expect(ranks(doc)).toEqual([22, 27, 32, 34, 41, 81, 82, 90]);
  const [rows, toggle, , check, suggestions, quick, fields] = links(doc);
  rows!.dispatchEvent(new Event("load"));
  toggle!.dispatchEvent(new Event("load"));
  check!.dispatchEvent(new Event("load"));
  suggestions!.dispatchEvent(new Event("load"));
  fields!.dispatchEvent(new Event("load"));
  quick!.dispatchEvent(new Event("error"));
  await expect(request).rejects.toThrow("工作台样式暂不可用");
  expect(ranks(doc)).toEqual([22, 27, 32, 34, 41, 82, 90]);
  let ready = false;
  const retry = prepareFeatureSkin("tasks", doc).then(() => {
    ready = true;
  });
  const other = prepareFeatureSkin("plugins", doc);
  expect(ranks(doc)).toEqual([22, 27, 32, 34, 36, 38, 41, 76, 81, 82, 90, 101]);
  expect(links(doc)[3]).toBe(check);
  expect(links(doc)[9]).toBe(fields);
  links(doc)[4]!.dispatchEvent(new Event("load"));
  links(doc)[5]!.dispatchEvent(new Event("load"));
  links(doc)[7]!.dispatchEvent(new Event("load"));
  links(doc).at(-1)!.dispatchEvent(new Event("load"));
  await other;
  expect(ready).toBe(false);
  links(doc)[8]!.dispatchEvent(new Event("load"));
  await retry;
  expect(ready).toBe(true);
  const next = prepareFeatureSkin("notifications", doc);
  expect(ranks(doc)).toEqual([22, 27, 32, 34, 36, 38, 41, 61, 76, 81, 82, 90, 101]);
  links(doc)[7]!.dispatchEvent(new Event("load"));
  await next;
});

test("组合框样式由版本、设置和任务共享，健康中心只请求资源面板", async () => {
  const doc = frame();
  enableFeatureSkin(doc);
  const health = prepareFeatureSkin("system", doc);
  expect(ranks(doc)).toEqual([101]);
  const settings = prepareFeatureSkin("settings", doc);
  const history = prepareFeatureSkin("versioning", doc);
  expect(ranks(doc)).toEqual([20, 22, 27, 38, 41, 101]);
  for (const item of links(doc)) item.dispatchEvent(new Event("load"));
  await Promise.all([health, settings, history]);
});

test("直达笔记不预付首页操作，首次切回首页等待样式，失败重试仍在原槽位", async () => {
  const doc = frame();
  enableFeatureSkin(doc);
  const notes = prepareFeatureSkin("notes", doc);
  expect(ranks(doc)).toEqual([22, 24, 27, 36, 76, 79]);
  const [, , , pane, sorting, tabs] = links(doc);
  for (const link of links(doc)) link.dispatchEvent(new Event("load"));
  await notes;
  const first = prepareFeatureSkin("home", doc);
  expect(ranks(doc)).toEqual([22, 24, 27, 36, 76, 78, 79]);
  const failed = links(doc)[5]!;
  failed!.dispatchEvent(new Event("error"));
  await expect(first).rejects.toThrow("工作台样式暂不可用");
  expect(ranks(doc)).toEqual([22, 24, 27, 36, 76, 79]);
  let ready = false;
  const retry = prepareFeatureSkin("home", doc).then(() => {
    ready = true;
  });
  const shared = prepareFeatureSkin("home", doc);
  expect(ranks(doc)).toEqual([22, 24, 27, 36, 76, 78, 79]);
  const [, , , retained, prior, dashboard, after] = links(doc);
  expect(retained).toBe(pane);
  expect(prior).toBe(sorting);
  expect(after).toBe(tabs);
  expect(dashboard).not.toBe(failed);
  await prepareFeatureSkin("notes", doc);
  expect(ready).toBe(false);
  dashboard!.dispatchEvent(new Event("load"));
  await Promise.all([retry, shared]);
  expect(ready).toBe(true);
});

test("仅 SSH 首次打开需要远程预览，独立排序、系统工具与预览样式不相互替代", async () => {
  const doc = frame();
  enableFeatureSkin(doc);
  const reorder = prepareFeatureSkin("reorder", doc);
  expect(ranks(doc)).toEqual([76]);
  const sortLink = links(doc)[0]!;
  sortLink.dispatchEvent(new Event("load"));
  await reorder;
  const safe = prepareFeatureSkin("safe", doc);
  expect(ranks(doc)).toEqual([22, 27, 38, 74, 76, 82, 101]);
  for (const link of links(doc)) link.dispatchEvent(new Event("load"));
  await safe;
  const ssh = prepareFeatureSkin("ssh", doc);
  expect(ranks(doc)).toEqual([22, 27, 38, 56, 74, 76, 82, 101]);
  expect(links(doc)[5]).toBe(sortLink);
  const preview = links(doc)[3]!;
  preview.dispatchEvent(new Event("load"));
  await ssh;
  const main = prepareFeatureSkin("sshModule", doc);
  expect(ranks(doc)).toEqual([22, 27, 36, 38, 56, 74, 76, 82, 101]);
  expect(links(doc)[4]).toBe(preview);
  expect(links(doc)[6]).toBe(sortLink);
  links(doc)[2]!.dispatchEvent(new Event("load"));
  await main;
});

test("从首页打开账本时等待卡片操作样式，失败后保留排序和首页样式", async () => {
  const doc = frame();
  enableFeatureSkin(doc);
  const home = prepareFeatureSkin("home", doc);
  expect(ranks(doc)).toEqual([76, 78]);
  const original = links(doc);
  for (const link of original) link.dispatchEvent(new Event("load"));
  await home;
  const first = prepareFeatureSkin("ledger", doc);
  expect(ranks(doc)).toEqual([20, 22, 27, 75, 76, 78]);
  const [page, rows, toggle, failed] = links(doc);
  page!.dispatchEvent(new Event("load"));
  rows!.dispatchEvent(new Event("load"));
  toggle!.dispatchEvent(new Event("load"));
  failed!.dispatchEvent(new Event("error"));
  await expect(first).rejects.toThrow("工作台样式暂不可用");
  expect(links(doc)).toEqual([page, rows, toggle, ...original]);
  const retry = prepareFeatureSkin("ledger", doc);
  const [, , , card, sorting, dashboard] = links(doc);
  expect(card).not.toBe(failed);
  expect(sorting).toBe(original[0]);
  expect(dashboard).toBe(original[1]);
  card!.dispatchEvent(new Event("load"));
  await retry;
});

test("首页未用行按钮、树行和开关时不请求；卡片和主模块共用同一次行按钮载入", async () => {
  const doc = frame();
  enableFeatureSkin(doc);
  const home = prepareFeatureSkin("home", doc);
  expect(ranks(doc)).toEqual([76, 78]);
  for (const sheet of links(doc)) sheet.dispatchEvent(new Event("load"));
  await home;
  const widget = prepareFeatureSkin("rows", doc);
  expect(ranks(doc)).toEqual([22, 76, 78]);
  const rows = links(doc)[0]!;
  let mounted = false;
  const main = prepareFeatureSkin("homecli", doc).then(() => {
    mounted = true;
  });
  expect(ranks(doc)).toEqual([22, 24, 27, 33, 76, 78]);
  expect(links(doc)[0]).toBe(rows);
  for (const sheet of links(doc).slice(1)) sheet.dispatchEvent(new Event("load"));
  await Promise.resolve();
  expect(mounted).toBe(false);
  rows.dispatchEvent(new Event("load"));
  await Promise.all([widget, main]);
  expect(mounted).toBe(true);
});

test.each(["mail", "automations"] as const)("%s 独立首开即加载时间选择器的吸附开关", async (module) => {
  const doc = frame();
  enableFeatureSkin(doc);
  const first = prepareFeatureSkin(module, doc);
  expect(ranks(doc)).toEqual(module === "mail" ? [20, 22, 27] : [22, 27]);
  for (const sheet of links(doc)) sheet.dispatchEvent(new Event("load"));
  await first;
});

test("邮件和版本共用页面正文，首次失败只补回原槽位并同时等待重试", async () => {
  const doc = frame();
  enableFeatureSkin(doc);
  const mail = prepareFeatureSkin("mail", doc);
  expect(ranks(doc)).toEqual([20, 22, 27]);
  const [failed, rows, toggle] = links(doc);
  rows!.dispatchEvent(new Event("load"));
  toggle!.dispatchEvent(new Event("load"));
  failed!.dispatchEvent(new Event("error"));
  await expect(mail).rejects.toThrow("工作台样式暂不可用");
  expect(links(doc)).toEqual([rows, toggle]);
  const ready: string[] = [];
  const history = prepareFeatureSkin("versioning", doc).then(() => ready.push("versioning"));
  expect(ranks(doc)).toEqual([20, 22, 27, 41]);
  const retry = prepareFeatureSkin("mail", doc).then(() => ready.push("mail"));
  expect(ranks(doc)).toEqual([20, 22, 27, 41]);
  const [page, , , suggestions] = links(doc);
  expect(page).not.toBe(failed);
  expect(links(doc).slice(1, 3)).toEqual([rows, toggle]);
  suggestions!.dispatchEvent(new Event("load"));
  await prepareFeatureSkin("automations", doc);
  expect(ready).toEqual([]);
  page!.dispatchEvent(new Event("load"));
  await Promise.all([retry, history]);
  expect(ready).toHaveLength(2);
});

test("仅挂载首页也准备单列拖动和读屏提示，不依赖其他路由先访问", async () => {
  const doc = frame();
  enableFeatureSkin(doc);
  let ready = false;
  const home = prepareFeatureSkin("home", doc).then(() => {
    ready = true;
  });
  expect(ranks(doc)).toEqual([76, 78]);
  const [sorting, dashboard] = links(doc);
  dashboard!.dispatchEvent(new Event("load"));
  await Promise.resolve();
  expect(ready).toBe(false);
  sorting!.dispatchEvent(new Event("load"));
  await home;
  expect(ready).toBe(true);
});
