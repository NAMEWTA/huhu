import { expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { loadRendererManifest, rendererAssetFile } from "../../../packages/contracts/src/renderer-assets.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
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
    archive = chunks("NotesArchivePane"),
    remember = chunks("RememberMemory"),
    jobs = chunks("KnowledgeJobs"),
    index = chunks("VaultTextIndex"),
    restore = chunks("KnowledgeRestoreNotice");
  const cssFor = (roots: string[]) => {
    const visited = new Set<string>();
    for (const root of roots) visit(root, false, visited);
    return new Set([...visited].flatMap((key) => graph[key]?.assets ?? []).filter((f) => f.endsWith(".css")));
  };
  return { entry, eager, reachable, memory, wiki, inspector, archive, remember, jobs, index, restore, cssFor };
}
function admit(info: ReturnType<typeof graphInfo>, host: string) {
  expect(info.entry.length, host + " Notes owner").toBeGreaterThan(0);
  for (const [owner, list] of Object.entries({
    memory: info.memory,
    wiki: info.wiki,
    inspector: info.inspector,
    archive: info.archive,
    remember: info.remember,
    jobs: info.jobs,
    index: info.index,
  })) {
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
function emittedPanelSkin(root: string, host: "desktop" | "web") {
  const manifest = loadRendererManifest(root, host);
  const cssFiles = Object.entries(manifest.files)
    .filter(([name]) => name.endsWith(".css"))
    .map(([name, meta]) => {
      const bytes = readFileSync(rendererAssetFile(root, name, meta));
      return { name, meta, bytes, text: bytes.toString("utf8") };
    });
  const locate = (markers: string[]) => {
    const found = cssFiles.filter((asset) => markers.every((marker) => asset.text.includes(marker)));
    expect(found, host + " one physical owner for " + markers[0]).toHaveLength(1);
    const { name, meta, bytes } = found[0]!;
    expect(bytes.length).toBe(meta.size);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(meta.sha256);
    return { name, bytes: meta.size, sha256: meta.sha256 };
  };
  const core = locate([".notes-document-toolbar"]);
  const archive = locate([".notes-archive-view[data-detail-focus]"]);
  const panels = locate([".notes-kn-wiki-layout", ".notes-kn-source-memories", ".notes-kn-timeline-range"]);
  expect(panels.name, host + " feature cannot ride the ordinary skin").not.toBe(core.name);
  expect(archive.name, host + " archive has its own stylesheet").not.toBe(core.name);
  expect(archive.name, host + " archive is not a knowledge panel").not.toBe(panels.name);
  return { ...panels, core, archive };
}
function observePanelSkin(page: Page, site: string, name: string) {
  const origin = new URL(site);
  const responses: Promise<boolean>[] = [];
  const same = (url: URL) =>
    url.protocol === origin.protocol && url.host === origin.host && url.pathname === "/" + name;
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (keyFrom(req.url()) !== name) return;
    if (!same(url) || req.method() !== "GET" || req.frame() !== page.mainFrame()) {
      responses.push(Promise.resolve(false));
      return;
    }
    responses.push(
      req
        .response()
        .then(async (r) => {
          const status = r?.status() ?? 0;
          return !!r && ((status >= 200 && status < 300) || status === 304) && !(await r.finished());
        })
        .catch(() => false),
    );
  });
  return {
    same,
    attempts: () => responses.length,
    async settled() {
      const actual = await Promise.all(responses);
      expect(actual, "one successful same-page stylesheet, including any cached response").toEqual([true]);
    },
  };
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
  skin: ReturnType<typeof observePanelSkin>,
) {
  const root = page.getByTestId("notes-module");
  const content = root.getByTestId("markdown-editor").locator('.ProseMirror[contenteditable="true"]');
  await expect(content).toContainText("实时正文", { timeout: 40000 });
  await expect(root).toHaveAttribute("data-knowledge-view", "files");
  for (const f of [
    ...owners.memory,
    ...owners.wiki,
    ...owners.inspector,
    ...owners.archive,
    ...owners.remember,
    ...owners.jobs,
    ...owners.index,
  ])
    expect(seen.has(f), label + " plain fetched " + f).toBe(false);
  expect(skin.attempts(), label + " plain file requested the panel skin").toBe(0);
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
  await skin.settled();
  return {
    label,
    firstPanelStyleResponses: skin.attempts(),
    featureOwners: [...new Set([...owners.memory, ...owners.wiki, ...owners.inspector])],
    styles,
  };
}
async function holdRealPanelSkin(page: Page, site: string, name: string) {
  const net = observePanelSkin(page, site, name);
  const direct = new URL(site);
  direct.pathname = "/notes/" + encodeURIComponent(first);
  await page.addInitScript(witness);
  await page.goto(direct.href);
  const root = page.getByTestId("notes-module");
  const content = root.getByTestId("markdown-editor").locator('.ProseMirror[contenteditable="true"]');
  await expect(content).toContainText("实时正文", { timeout: 40000 });
  expect(net.attempts()).toBe(0);
  let began!: () => void, release!: () => void;
  const started = new Promise<void>((ok) => {
    began = ok;
  });
  const hold = new Promise<void>((ok) => {
    release = ok;
  });
  await page.route(net.same, async (route) => {
    began();
    await hold;
    await route.continue();
  });
  try {
    const tab = root.getByRole("tablist", { name: "知识库视图" }).getByRole("tab", { name: /记忆/ });
    await tab.click();
    await started;
    await expect(root).toHaveAttribute("data-knowledge-view", "files");
    await expect(content).toBeEditable();
    await expect(root.getByTestId("knowledge-memory")).toHaveCount(0);
    const arrived = page.waitForResponse((response) => net.same(new URL(response.url())));
    release();
    await (await arrived).finished();
    await expect(root.getByTestId("knowledge-memory")).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => (window as Window & { notesFirstPanel?: { memory?: string } }).notesFirstPanel?.memory),
      )
      .toBe("flex/column/inline-size");
    await root.getByRole("button", { name: "返回文档" }).click();
    await expect(content).toBeEditable();
    await tab.click();
    await expect(root.getByTestId("knowledge-memory")).toBeVisible();
    await net.settled();
  } finally {
    release();
    await page.unroute(net.same);
  }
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
    const layer = emittedPanelSkin(path.resolve(artifact!, projection), host === "desktop" ? "desktop" : "web");
    expect(info.cssFor(info.entry).has(layer.core.name), host + " genuine ordinary Notes skin").toBe(true);
    expect(info.cssFor(info.entry).has(layer.name), host + " ordinary file fetched panel layer").toBe(false);
    expect(info.cssFor(info.entry).has(layer.archive.name), host + " ordinary file fetched archive layer").toBe(false);
    expect(info.cssFor(info.archive).has(layer.archive.name), host + " first archive includes its skin").toBe(true);
    for (const route of [info.wiki, info.memory, info.inspector, info.remember])
      expect(info.cssFor(route).has(layer.name), host + " earlier than first reveal").toBe(true);
    const manifest = (
      JSON.parse(readFileSync(path.resolve(artifact!, projection, "renderer-assets.json"), "utf8")) as {
        files: Record<string, unknown>;
      }
    ).files;
    for (const asset of [
      ...info.entry,
      ...info.wiki,
      ...info.memory,
      ...info.inspector,
      ...info.archive,
      ...info.remember,
      ...info.jobs,
      ...info.index,
      ...info.restore,
    ])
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
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (vault) => {
      writeFileSync(path.join(vault, first), "# 实时正文\n");
      writeFileSync(path.join(vault, second), "# 第二份正文\n");
    }),
  );
  let web: Page | undefined;
  let cssWeb: Page | undefined;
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
    const webSkin = emittedPanelSkin(path.resolve(artifact!, "../web/dist"), "web");
    const desktopSkin = emittedPanelSkin(path.resolve(artifact!, "out/renderer"), "desktop");
    const webTraffic = observePanelSkin(web, url.href, webSkin.name);
    const browserSeen = observeRequests(web);
    await web.goto(url.href);
    records.push(await exercise(web, "web", browserSeen, owners, true, webTraffic));
    await expect.poll(() => readFileSync(path.join(desktop.vault, first), "utf8")).toContain("等待时继续编写");
    const desktopTraffic = observePanelSkin(desktop.page, desktop.page.url(), desktopSkin.name);
    const desktopSeen = observeRequests(desktop.page);
    await desktop.page.setViewportSize({ width: 1440, height: 900 });
    await desktop.page.evaluate(witness);
    await desktop.page.getByTestId("rail-module-notes").click();
    await treeItem(desktop.page, first).click();
    records.push(await exercise(desktop.page, "desktop", desktopSeen, owners, false, desktopTraffic));
    cssWeb = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const cssAccess = await createWebAccess(desktop.page, listener, "知识面板样式首用");
    await holdRealPanelSkin(cssWeb, cssAccess.link, webSkin.name);
  } finally {
    try {
      await info.attach("a14-knowledge-first-use.json", {
        body: JSON.stringify(records),
        contentType: "application/json",
      });
    } finally {
      try {
        await Promise.all([web?.close(), cssWeb?.close()]);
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
