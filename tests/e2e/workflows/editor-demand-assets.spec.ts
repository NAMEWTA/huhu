import { expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { RendererGraphNode } from "../../../scripts/renderer-projection.mjs";
import { openOwnedApp, root, withPluginChoices } from "../helpers/launch.js";
import { createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { withFixtureCleanup } from "../helpers/candidate-desktop.js";
import { observeRendererNetwork } from "../helpers/renderer-network-ledger.js";
import { treeItem } from "../helpers/tree.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

function editorGraph(dir: string) {
  const { graph } = JSON.parse(readFileSync(path.join(dir, "out/renderer-graph/renderer-graph.json"), "utf8")) as {
    graph: Record<string, RendererGraphNode>;
  };
  function owner(suffix: string) {
    const chunks = Object.keys(graph).filter((file) => graph[file]!.modules.some((source) => source.endsWith(suffix)));
    expect(chunks, suffix).toHaveLength(1);
    return chunks[0]!;
  }
  function closure(entry: string, dynamic: boolean) {
    const files = new Set<string>();
    const walk = (name: string) => {
      if (files.has(name)) return;
      files.add(name);
      const node = graph[name];
      if (!node) return;
      node.imports.forEach(walk);
      node.assets.forEach(walk);
      if (dynamic) node.dynamicImports.forEach(walk);
    };
    walk(entry);
    return files;
  }
  const styles = (source: string) => {
    const sheets = graph[owner(source)]!.assets.filter((file) => file.endsWith(".css"));
    expect(sheets, source).toHaveLength(1);
    return sheets[0]!;
  };
  const youtube = owner("/react-lite-youtube-embed/dist/index.es.js");
  const youtubeCss = styles("/react-lite-youtube-embed/dist/LiteYouTubeEmbed.css");
  const vimeo = owner("/@u-wave/react-vimeo/dist/react-vimeo.es.js");
  const code = styles("/ok/ok-codemirror.css");
  const input = styles("/editor/components/code-input-overlays.css");
  const mediaCss = styles("/ok/ok-media.css");
  const videoView = owner("/editor/components/Video.tsx");
  const pdfView = owner("/editor/components/Pdf.tsx");
  const onDemand = [youtube, youtubeCss, vimeo, code, input, mediaCss, videoView, pdfView];
  expect(new Set(onDemand).size).toBe(onDemand.length);
  const rich = owner("packages/editor/src/rich/index.ts");
  for (const entry of [rich, owner("/host/explorer.tsx"), owner("/plain/PlainTextEditor.tsx")]) {
    const cold = closure(entry, false);
    expect(
      onDemand.filter((file) => cold.has(file)),
      entry,
    ).toEqual([]);
  }
  const reachable = closure(rich, true);
  for (const file of onDemand) expect(reachable.has(file), file).toBe(true);
  for (const view of ["SourceEditorFrame", "PropPanel", "CodePreviewEditModal", "RawMdxFallbackCMView"]) {
    expect(reachable.has(owner("/" + view + ".tsx")), view).toBe(true);
  }
  expect(closure(vimeo, false).has(youtube)).toBe(false);
  expect(closure(vimeo, false).has(youtubeCss)).toBe(false);
  expect(closure(youtube, false).has(vimeo)).toBe(false);
  return { youtube, youtubeCss, vimeo, mediaCss, videoView, pdfView };
}

const plain = "正文示例.md";
const local = "本地示例.md";
const yt = "嵌入示例一.md";
const vm = "嵌入示例二.md";
const video = (src: string) => '# 播放器示例\n\n<video src="' + src + '" preload="none" controls />\n';

test("A14 双端实物图和本地资源请求按播放器分离", async ({ browser }) => {
  test.setTimeout(150_000);
  const graphs = [editorGraph(root), editorGraph(path.resolve(root, "../web"))];
  const files = new Map<string, string>();
  for (const record of graphs) {
    for (const [kind, file] of Object.entries(record)) files.set(file, kind);
  }
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (vault) => {
      writeFileSync(path.join(vault, plain), "# 普通正文示例\n");
      writeFileSync(path.join(vault, local), video("/assets/example.mp4"));
      writeFileSync(path.join(vault, yt), video("https://www.youtube-nocookie.com/embed/0123456789a"));
      writeFileSync(path.join(vault, vm), video("https://vimeo.com/123456789"));
    }),
  );
  let web: Page | undefined;
  let serving = false;
  await withFixtureCleanup(async () => {
    const localNetwork = observeRendererNetwork(desktop.page.context(), "desktop", "huhu-app://workbench");
    await localNetwork.seed(desktop.page);
    await engineReady(desktop.page);
    const listener = await startLocalHost(desktop.page);
    serving = true;
    const access = await createWebAccess(desktop.page, listener, "播放器分包测试");
    web = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const remote = observeRendererNetwork(web.context(), "web", access.origin);
    await remote.seed(web);
    for (const [page, network] of [
      [desktop.page, localNetwork],
      [web, remote],
    ] as const) {
      async function players() {
        const { responses } = await network.snapshot();
        const requests: string[] = [];
        for (const [file, count] of responses) {
          const kind = files.get(file);
          if (kind) for (let i = 0; i < count; i++) requests.push(kind);
        }
        const host = page === web ? "web" : "desktop";
        const playerAssets = [...responses.keys()].filter((name) => /youtube|vimeo/i.test(name));
        await test.info().attach(host + "-players-" + requests.length, {
          body: JSON.stringify({ assets: responses.size, playerAssets, players: requests }),
          contentType: "application/json",
        });
        return requests.sort();
      }
      // Keep the renderer's normal protocol and cache path. The production
      // CSP blocks external frames, media, thumbnails and remote players' APIs.
      if (page === web) {
        const url = new URL(access.link);
        url.pathname = "/notes/" + encodeURIComponent(plain);
        await page.goto(url.href);
      } else {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.getByTestId("rail-module-notes").click();
        await treeItem(page, plain).click();
      }
      const editor = page.getByTestId("markdown-editor").locator(".ProseMirror");
      await expect(editor).toContainText("普通正文示例");
      expect(await players()).toEqual([]);
      await treeItem(page, local).click();
      await expect(editor.locator("video.ok-video")).toHaveJSProperty("controls", true);
      await expect(editor.locator("video.ok-video")).toHaveCSS("display","inline-block");
      await expect(editor.locator("video.ok-video")).toHaveCSS("max-width","100%");
      expect(await players()).toEqual(["mediaCss","videoView"]);
      await treeItem(page, yt).click();
      await expect(editor.locator(".ok-video-youtube .yt-lite")).toBeVisible();
      expect(await players()).toEqual(["mediaCss","videoView","youtube", "youtubeCss"]);
      await treeItem(page, vm).click();
      const vimeo = editor.locator(".ok-video-vimeo");
      await expect(vimeo.locator(":scope > div:not([aria-busy]):not([role=status])")).toHaveCount(1);
      await expect(vimeo.locator("[aria-busy], [role=status]")).toHaveCount(0);
      expect(await players()).toEqual(["mediaCss","videoView","vimeo", "youtube", "youtubeCss"]);
    }
  }, [
    ["关闭本次浏览页", () => web?.close()],
    ["停止本次局域网服务", () => (serving ? stopLocalHost(desktop.page) : undefined)],
    ["关闭本次桌面", () => desktop.close()],
  ]);
});
