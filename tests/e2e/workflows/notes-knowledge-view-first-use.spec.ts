import { expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { startLocalHost, createWebAccess, stopLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";
type Chunk = { modules: string[]; imports: string[]; dynamicImports: string[]; assets: string[] };
type Graph = Record<string, Chunk>;
const ui = "plugins/notes/src/ui/";
const first = "首用正文.md",
  second = "还在编辑.md";
function graphInfo(file: string) {
  const graph = (JSON.parse(readFileSync(file, "utf8")) as { graph: Graph }).graph;
  const chunks = (name: string) => Object.keys(graph).filter((key) => graph[key]!.modules.includes(ui + name + ".tsx"));
  const entry = chunks("NotesModule");
  const visit = (root: string, all: boolean, seen: Set<string>) => {
    if (seen.has(root)) return;
    seen.add(root);
    const node = graph[root];
    if (!node) return;
    for (const child of [...node.imports, ...(all ? node.dynamicImports : [])]) visit(child, all, seen);
  };
  const eager = new Set<string>(),
    reachable = new Set<string>();
  for (const f of entry) {
    visit(f, false, eager);
    visit(f, true, reachable);
  }
  const memory = chunks("KnowledgeMemory"),
    wiki = chunks("KnowledgeWiki"),
    inspector = chunks("NoteInspector"),
    restore = chunks("KnowledgeRestoreNotice");
  return { entry, eager, reachable, memory, wiki, inspector, restore };
}
function admit(info: ReturnType<typeof graphInfo>, host: string) {
  expect(info.entry.length, host + " Notes owner").toBeGreaterThan(0);
  for (const [owner, list] of Object.entries({ memory: info.memory, wiki: info.wiki, inspector: info.inspector })) {
    expect(list.length, host + " " + owner + " is shipped").toBeGreaterThan(0);
    for (const f of list) {
      expect(info.reachable.has(f), host + " reachable " + f).toBe(true);
      expect(info.eager.has(f), host + " eager " + f).toBe(false);
    }
  }
  expect(
    info.restore.some((f) => info.eager.has(f)),
    host + " isolation notice stays in the ordinary Notes closure",
  ).toBe(true);
}
function witness() {
  const state: { wiki?: string; memory?: string } = {};
  (window as Window & { notesFirstPanel?: typeof state }).notesFirstPanel = state;
  function take() {
    for (const [key, sel] of [
      ["wiki", ".notes-kn-wiki"],
      ["memory", ".notes-knowledge-memory"],
    ] as const) {
      if (state[key]) continue;
      const node = document.querySelector(sel);
      if (!node || !node.getClientRects().length || node.closest("[inert],[hidden]")) continue;
      const css = getComputedStyle(node);
      state[key] = [css.display, css.flexDirection, css.containerType].join("/");
    }
  }
  const observer = new MutationObserver(take);
  observer.observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class", "hidden", "inert", "data-active"],
  });
  take();
}
function keyFrom(url: string) {
  const p = new URL(url).pathname;
  const i = p.lastIndexOf("/assets/");
  return i < 0 ? undefined : p.slice(i + 1);
}
function observeRequests(page: Page) {
  const seen = new Set<string>();
  page.on("request", (req) => {
    const key = keyFrom(req.url());
    if (key) seen.add(key);
  });
  return seen;
}
async function exercise(
  page: Page,
  label: string,
  seen: Set<string>,
  owners: ReturnType<typeof graphInfo>,
  delayed: boolean,
) {
  const root = page.getByTestId("notes-module");
  const content = root.getByTestId("markdown-editor").locator('.ProseMirror[contenteditable="true"]');
  await expect(content).toContainText("实时正文", { timeout: 40000 });
  await expect(root).toHaveAttribute("data-knowledge-view", "files");
  for (const f of [...owners.memory, ...owners.wiki, ...owners.inspector])
    expect(seen.has(f), label + " plain fetched " + f).toBe(false);
  const menu = root.getByRole("tablist", { name: "知识库视图" });
  const memory = menu.getByRole("tab", { name: /记忆/ });
  const wiki = menu.getByRole("tab", { name: /Wiki/ });
  if (delayed) {
    let began!: () => void, release!: () => void;
    const started = new Promise<void>((ok) => {
        began = ok;
      }),
      hold = new Promise<void>((ok) => {
        release = ok;
      });
    const matches = (url: URL) => owners.memory.includes(keyFrom(url.href) ?? "");
    await page.route(matches, async (route) => {
      began();
      await hold;
      await route.continue();
    });
    try {
      await memory.click();
      await started;
      await expect(content).toBeEditable();
      await expect(root).toHaveAttribute("data-knowledge-view", "files");
      await content.click();
      await page.keyboard.press("ControlOrMeta+End");
      await page.keyboard.insertText(" 等待时继续编写");
      await expect(content).toContainText("等待时继续编写");
      await treeItem(page, second).click();
      await expect(content).toContainText("第二份正文");
      const returned = page.waitForResponse((resp) => matches(new URL(resp.url())));
      release();
      await (await returned).finished();
      await treeItem(page, first).click();
      await expect(content).toContainText("等待时继续编写");
      await expect(root).toHaveAttribute("data-knowledge-view", "files");
    } finally {
      release();
      await page.unroute(matches);
    }
  }
  await memory.click();
  await expect(root.getByTestId("knowledge-memory")).toBeVisible();
  await expect(root).toHaveAttribute("data-knowledge-view", "memory");
  await wiki.click();
  await expect(root.getByRole("tabpanel", { name: "Wiki", exact: true })).toBeVisible();
  await root.getByRole("button", { name: "返回文档" }).click();
  await expect(content).toBeEditable();
  await root.getByRole("button", { name: "文档详情", exact: true }).click();
  const inspector = root.getByTestId("note-inspector");
  await expect(inspector).toBeVisible();
  await expect(inspector.getByTestId("note-inspector-close")).toBeFocused();
  await inspector.getByTestId("note-inspector-close").click();
  await expect(content).toBeEditable();
  const styles = await page.evaluate(
    () => (window as Window & { notesFirstPanel?: Record<string, string> }).notesFirstPanel,
  );
  expect(styles, label + " first visible computed layout").toEqual({
    wiki: "flex/column/inline-size",
    memory: "flex/column/inline-size",
  });
  for (const files of [owners.memory, owners.wiki, owners.inspector])
    expect(
      files.some((f) => seen.has(f)),
      label + " real feature was observed",
    ).toBe(true);
  return { label, featureOwners: [...new Set([...owners.memory, ...owners.wiki, ...owners.inspector])], styles };
}
test("A14 three builds retain actual ordinary Notes + restore, and route memory/wiki/inspector to their real view owners", () => {
  const artifact = process.env["HUHU_U0_DESKTOP_APP"];
  expect(artifact, "requires the genuine renderer build").toBeTruthy();
  for (const [host, file] of [
    ["desktop", "out/renderer-graph/renderer-graph.json"],
    ["dual-web", "out/renderer-graph/renderer-graph.json"],
    ["standalone-web", "../web/out/renderer-graph/renderer-graph.json"],
  ] as const) {
    const info = graphInfo(path.resolve(artifact!, file));
    admit(info, host);
    const projection =
      host === "desktop" ? "out/renderer" : host === "dual-web" ? "../web/dist" : "../web/out/standalone";
    const manifest = (
      JSON.parse(readFileSync(path.resolve(artifact!, projection, "renderer-assets.json"), "utf8")) as {
        files: Record<string, unknown>;
      }
    ).files;
    for (const asset of [...info.entry, ...info.wiki, ...info.memory, ...info.inspector, ...info.restore])
      expect(Object.hasOwn(manifest, asset), host + " missing " + asset).toBe(true);
  }
});
test("A14 actual plain Notes remains editable while a cold view waits, honors the newer file, and first panels are styled on both hosts", async ({
  browser,
}, info) => {
  test.setTimeout(150000);
  const artifact = process.env["HUHU_U0_DESKTOP_APP"];
  expect(artifact, "requires shipped renderer graph").toBeTruthy();
  const owners = graphInfo(path.resolve(artifact!, "out/renderer-graph/renderer-graph.json"));
  admit(owners, "dual");
  const desktop = await openApp(
    {},
    withPluginChoices({ notes: true }, (vault) => {
      writeFileSync(path.join(vault, first), "# 实时正文\n");
      writeFileSync(path.join(vault, second), "# 第二份正文\n");
    }),
  );
  let web: Page | undefined;
  let listening = false;
  const records: Awaited<ReturnType<typeof exercise>>[] = [];
  try {
    await engineReady(desktop.page);
    const listener = await startLocalHost(desktop.page);
    listening = true;
    const access = await createWebAccess(desktop.page, listener, "知识视图真实资源");
    const url = new URL(access.link);
    url.pathname = "/notes/" + encodeURIComponent(first);
    web = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await web.addInitScript(witness);
    const browserSeen = observeRequests(web);
    await web.goto(url.href);
    records.push(await exercise(web, "web", browserSeen, owners, true));
    await expect.poll(() => readFileSync(path.join(desktop.vault, first), "utf8")).toContain("等待时继续编写");
    const desktopSeen = observeRequests(desktop.page);
    await desktop.page.setViewportSize({ width: 1440, height: 900 });
    await desktop.page.evaluate(witness);
    await desktop.page.getByTestId("rail-module-notes").click();
    await treeItem(desktop.page, first).click();
    records.push(await exercise(desktop.page, "desktop", desktopSeen, owners, false));
  } finally {
    try {
      await info.attach("a14-knowledge-first-use.json", {
        body: JSON.stringify(records),
        contentType: "application/json",
      });
    } finally {
      try {
        await web?.close();
      } finally {
        try {
          if (listening) await stopLocalHost(desktop.page);
        } finally {
          await desktop.close();
        }
      }
    }
  }
});
