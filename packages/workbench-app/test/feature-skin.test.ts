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

function slot(doc: Document, rank: number) {
  const item = links(doc).find((link) => Number(link.dataset.huhuStyleSlot) === rank);
  if (!item) throw new Error(`未加载样式槽 ${rank}`);
  return item;
}
function loaded(doc: Document, ...items: number[]) {
  for (const rank of items) slot(doc, rank).dispatchEvent(new Event("load"));
}

test("模块扩展色仅按需加载，颜色表失败不展示未着色的首个模块", async () => {
  const doc = frame();
  enableFeatureSkin(doc);
  const home = prepareFeatureSkin("home", doc);
  expect(ranks(doc)).not.toContain(102);
  for (const item of links(doc)) item.dispatchEvent(new Event("load"));
  await home;
  const auxiliary = prepareFeatureSkin("palette", doc);
  expect(ranks(doc)).toEqual([76, 78, 102]);
  const notes = prepareFeatureSkin("notes", doc);
  const palette = links(doc).find((item) => item.dataset.huhuStyleSlot === "102")!;
  expect(palette).toBeDefined();
  for (const item of links(doc)) if (item !== palette) item.dispatchEvent(new Event("load"));
  palette.dispatchEvent(new Event("error"));
  await expect(notes).rejects.toThrow("工作台样式暂不可用");
  await expect(auxiliary).rejects.toThrow("工作台样式暂不可用");
  expect(ranks(doc)).not.toContain(102);
  const retry = prepareFeatureSkin("notes", doc);
  const next = links(doc).at(-1)!;
  expect(next.dataset.huhuStyleSlot).toBe("102");
  expect(next).not.toBe(palette);
  next.dispatchEvent(new Event("load"));
  await retry;
});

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
  expect(ranks(doc)).toEqual([22, 27, 28, 29, 30, 32, 34, 41, 57, 59, 61, 71, 81, 82, 90, 102]);
  const check = slot(doc, 34),
    table = slot(doc, 59),
    collapse = slot(doc, 61),
    quick = slot(doc, 81),
    fields = slot(doc, 82);
  loaded(doc, 22, 27, 28, 29, 30, 34, 41, 57, 59, 61, 71, 82, 102);
  quick!.dispatchEvent(new Event("error"));
  await expect(request).rejects.toThrow("工作台样式暂不可用");
  expect(ranks(doc)).toEqual([22, 27, 28, 29, 30, 32, 34, 41, 57, 59, 61, 71, 82, 90, 102]);
  let ready = false;
  const retry = prepareFeatureSkin("tasks", doc).then(() => {
    ready = true;
  });
  const other = prepareFeatureSkin("plugins", doc);
  expect(ranks(doc)).toEqual([22, 27, 28, 29, 30, 32, 34, 36, 38, 41, 57, 59, 61, 71, 76, 81, 82, 90, 101, 102]);
  expect(slot(doc, 34)).toBe(check);
  expect(slot(doc, 82)).toBe(fields);
  expect(slot(doc, 59)).toBe(table);
  loaded(doc, 36, 38, 76, 101);
  await other;
  expect(ready).toBe(false);
  loaded(doc, 81);
  await retry;
  expect(ready).toBe(true);
  const next = prepareFeatureSkin("notifications", doc);
  expect(ranks(doc)).toEqual([22, 27, 28, 29, 30, 32, 34, 36, 38, 41, 57, 59, 61, 62, 71, 76, 81, 82, 90, 101, 102]);
  expect(slot(doc, 61)).toBe(collapse);
  loaded(doc, 62);
  await next;
});

test("组合框由版本、设置和任务共享，健康中心自带表格、折叠行和资源面板", async () => {
  const doc = frame();
  enableFeatureSkin(doc);
  const health = prepareFeatureSkin("system", doc);
  expect(ranks(doc)).toEqual([28, 30, 59, 61, 101]);
  const settings = prepareFeatureSkin("settings", doc);
  const history = prepareFeatureSkin("versioning", doc);
  expect(ranks(doc)).toEqual([20, 22, 27, 28, 29, 30, 37, 38, 41, 59, 61, 71, 101, 102]);
  for (const item of links(doc)) item.dispatchEvent(new Event("load"));
  await Promise.all([health, settings, history]);
});

test("直达笔记不预付首页操作，首次切回首页等待样式，失败重试仍在原槽位", async () => {
  const doc = frame();
  enableFeatureSkin(doc);
  const notes = prepareFeatureSkin("notes", doc);
  expect(ranks(doc)).toEqual([22, 24, 27, 28, 29, 30, 36, 57, 59, 61, 71, 76, 79, 102]);
  const pane = slot(doc, 36),
    sorting = slot(doc, 76),
    tabs = slot(doc, 79);
  for (const link of links(doc)) link.dispatchEvent(new Event("load"));
  await notes;
  const first = prepareFeatureSkin("home", doc);
  expect(ranks(doc)).toEqual([22, 24, 27, 28, 29, 30, 36, 57, 59, 61, 71, 76, 78, 79, 102]);
  const failed = slot(doc, 78);
  failed!.dispatchEvent(new Event("error"));
  await expect(first).rejects.toThrow("工作台样式暂不可用");
  expect(ranks(doc)).toEqual([22, 24, 27, 28, 29, 30, 36, 57, 59, 61, 71, 76, 79, 102]);
  let ready = false;
  const retry = prepareFeatureSkin("home", doc).then(() => {
    ready = true;
  });
  const shared = prepareFeatureSkin("home", doc);
  expect(ranks(doc)).toEqual([22, 24, 27, 28, 29, 30, 36, 57, 59, 61, 71, 76, 78, 79, 102]);
  const retained = slot(doc, 36),
    prior = slot(doc, 76),
    dashboard = slot(doc, 78),
    after = slot(doc, 79);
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
  expect(ranks(doc)).toEqual([22, 27, 28, 29, 30, 38, 59, 61, 71, 74, 76, 82, 83, 101, 102]);
  for (const link of links(doc)) link.dispatchEvent(new Event("load"));
  await safe;
  const ssh = prepareFeatureSkin("ssh", doc);
  expect(ranks(doc)).toEqual([22, 27, 28, 29, 30, 38, 56, 59, 61, 71, 74, 76, 82, 83, 101, 102]);
  expect(slot(doc, 76)).toBe(sortLink);
  const preview = slot(doc, 56);
  loaded(doc, 56);
  await ssh;
  const main = prepareFeatureSkin("sshModule", doc);
  expect(ranks(doc)).toEqual([22, 27, 28, 29, 30, 36, 37, 38, 56, 57, 59, 61, 63, 71, 74, 76, 82, 83, 101, 102]);
  expect(slot(doc, 56)).toBe(preview);
  expect(slot(doc, 76)).toBe(sortLink);
  loaded(doc, 36, 37, 57, 63);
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
  expect(ranks(doc)).toEqual([20, 22, 27, 30, 57, 59, 75, 76, 78, 102]);
  const failed = slot(doc, 75),
    remaining = links(doc).filter((node) => node !== failed);
  loaded(doc, 20, 22, 27, 30, 57, 59, 102);
  failed!.dispatchEvent(new Event("error"));
  await expect(first).rejects.toThrow("工作台样式暂不可用");
  expect(links(doc)).toEqual(remaining);
  const retry = prepareFeatureSkin("ledger", doc);
  const card = slot(doc, 75),
    sorting = slot(doc, 76),
    dashboard = slot(doc, 78);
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
  expect(ranks(doc)).toEqual([22, 24, 27, 28, 29, 30, 33, 57, 71, 76, 78, 83, 102]);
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
  expect(ranks(doc)).toEqual(module === "mail" ? [20, 22, 27, 28, 30, 57, 61, 71, 83] : [22, 27, 28, 29, 30, 57, 59]);
  for (const sheet of links(doc)) sheet.dispatchEvent(new Event("load"));
  await first;
});

test("邮件和版本共用页面正文，首次失败只补回原槽位并同时等待重试", async () => {
  const doc = frame();
  enableFeatureSkin(doc);
  const mail = prepareFeatureSkin("mail", doc);
  expect(ranks(doc)).toEqual([20, 22, 27, 28, 30, 57, 61, 71, 83]);
  const [failed, rows, toggle, ...rest] = links(doc);
  loaded(doc, 22, 27, 28, 30, 57, 61, 71, 83);
  failed!.dispatchEvent(new Event("error"));
  await expect(mail).rejects.toThrow("工作台样式暂不可用");
  expect(links(doc)).toEqual([rows, toggle, ...rest]);
  const ready: string[] = [];
  const history = prepareFeatureSkin("versioning", doc).then(() => ready.push("versioning"));
  expect(ranks(doc)).toEqual([20, 22, 27, 28, 29, 30, 41, 57, 61, 71, 83, 102]);
  const retry = prepareFeatureSkin("mail", doc).then(() => ready.push("mail"));
  expect(ranks(doc)).toEqual([20, 22, 27, 28, 29, 30, 41, 57, 61, 71, 83, 102]);
  const page = slot(doc, 20),
    suggestions = slot(doc, 41);
  expect(page).not.toBe(failed);
  expect(links(doc).slice(1, 3)).toEqual([rows, toggle]);
  suggestions!.dispatchEvent(new Event("load"));
  loaded(doc, 29, 102);
  const plans = prepareFeatureSkin("automations", doc);
  expect(ranks(doc)).toEqual([20, 22, 27, 28, 29, 30, 41, 57, 59, 61, 71, 83, 102]);
  loaded(doc, 59);
  await plans;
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

test("首开入口各自提供表格和折叠行，首页与 SSH 卡片均不提前请求", async () => {
  for (const [feature, expected] of [
    ["home", []],
    ["rows", []],
    ["notifications", [61]],
    ["system", [59, 61]],
    ["settings", [59, 61]],
    ["notes", [59, 61]],
    ["tasks", [59, 61]],
    ["safe", [59, 61]],
    ["ssh", [59, 61]],
    ["automations", [59]],
    ["ledger", [59]],
    ["homecli", []],
    ["gateway", [59]],
    ["plugins", [59]],
    ["mcp", [59, 61]],
    ["sshModule", [59, 61]],
    ["mail", [61]],
    ["versioning", [61]],
  ] as const) {
    const doc = frame();
    enableFeatureSkin(doc);
    const ready = prepareFeatureSkin(feature, doc);
    expect(
      ranks(doc).filter((slot) => slot === 59 || slot === 61),
      feature,
    ).toEqual(expected);
    for (const link of links(doc)) link.dispatchEvent(new Event("load"));
    await ready;
  }
});

test("首开模块按使用场景准备动效、表单、复制和详情，首页与独立窗口保持原有样式", async () => {
  for (const [feature, expected] of [
    ["home", []],
    ["rows", []],
    ["reorder", []],
    ["palette", []],
    ["ssh", []],
    ["notifications", []],
    ["plugins", []],
    ["gateway", []],
    ["system", [28]],
    ["mail", [28, 57, 71, 83]],
    ["safe", [28, 71, 83]],
    ["sshModule", [28, 57, 71, 83]],
    ["homecli", [28, 57, 71, 83]],
    ["ledger", [57]],
    ["notes", [28, 57, 71]],
    ["tasks", [28, 57, 71]],
    ["automations", [28, 57]],
    ["versioning", [28, 71]],
    ["settings", [71]],
    ["mcp", [71]],
    ["tools", [71]],
    ["syncSettings", [28]],
  ] as const) {
    const doc = frame();
    enableFeatureSkin(doc);
    const ready = prepareFeatureSkin(feature, doc);
    expect(
      ranks(doc).filter((slot) => [28, 57, 71, 83].includes(slot)),
      feature,
    ).toEqual(expected);
    for (const item of links(doc)) item.dispatchEvent(new Event("load"));
    await ready;
  }
});

test("首次打开模块时再准备行内编辑、检索、设置组和纵向标签，保留外壳分段导航", async () => {
  for (const [feature, expected] of [
    ["home", []],
    ["rows", []],
    ["reorder", []],
    ["palette", []],
    ["ssh", [29]],
    ["sshFiles", [29, 30, 37]],
    ["sshWorkspace", [29, 63]],
    ["notifications", []],
    ["plugins", [30]],
    ["gateway", []],
    ["system", [30]],
    ["mail", [30]],
    ["safe", [29, 30]],
    ["sshModule", [29, 30, 37, 63]],
    ["homecli", [29, 30]],
    ["ledger", [30]],
    ["notes", [29, 30]],
    ["tasks", [29, 30]],
    ["automations", [29, 30]],
    ["versioning", [29, 30]],
    ["settings", [29, 30, 37]],
    ["mcp", [30]],
    ["tools", [29]],
    ["syncSettings", []],
  ] as const) {
    const doc = frame();
    enableFeatureSkin(doc);
    const ready = prepareFeatureSkin(feature, doc);
    expect(
      ranks(doc).filter((rank) => [29, 30, 37, 63].includes(rank)),
      feature,
    ).toEqual(expected);
    for (const item of links(doc)) item.dispatchEvent(new Event("load"));
    await ready;
  }
});

test.each([28, 29, 30, 37, 57, 63, 71, 83])("SSH 首开时样式槽 %i 的失败只重取失败项并等待其就绪", async (rank) => {
  const doc = frame();
  enableFeatureSkin(doc);
  const first = prepareFeatureSkin("sshModule", doc);
  const original = links(doc);
  const failed = slot(doc, rank);
  for (const item of original) item.dispatchEvent(new Event(item === failed ? "error" : "load"));
  await expect(first).rejects.toThrow("工作台样式暂不可用");
  expect(links(doc)).toEqual(original.filter((item) => item !== failed));
  let mounted = false;
  const retry = prepareFeatureSkin("sshModule", doc).then(() => {
    mounted = true;
  });
  const next = slot(doc, rank);
  expect(next).not.toBe(failed);
  expect(links(doc)).toEqual(original.map((item) => (item === failed ? next : item)));
  await Promise.resolve();
  expect(mounted).toBe(false);
  next.dispatchEvent(new Event("load"));
  await retry;
  expect(mounted).toBe(true);
});
