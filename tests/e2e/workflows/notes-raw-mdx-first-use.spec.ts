import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp, root as desktopRoot, withPluginChoices } from "../helpers/launch.js";
import { createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { withFixtureCleanup } from "../helpers/candidate-desktop.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const plain = "普通示例代码.md";
const broken = "带原始MDX源码.md";
const offending = "text </Bar> more";
const plainBody = "# 普通正文\n\n```text\n" + offending + "\n```\n";
const rawBody = "# 前文\n\n" + offending + "\n\n**后文**\n";
const rawPath = "packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/RawMdxFallbackCMView.tsx";
const hash = (b: Buffer) => createHash("sha256").update(b).digest("hex");
test.use({ trace: "off", screenshot: "off", video: "off" });

/** Never assume a chunk name or count a same-basename private/third-party response. */
function rawScriptBodies(artifact: string) {
  const targets = new Map<string, Set<string>>();
  for (const [web, report] of [
    [path.resolve(artifact, "../web/dist"), path.join(artifact, "out/renderer-graph/renderer-graph.json")],
    [
      path.resolve(artifact, "../web/out/standalone"),
      path.resolve(artifact, "../web/out/renderer-graph/renderer-graph.json"),
    ],
  ] as const) {
    const { graph } = JSON.parse(readFileSync(report, "utf8")) as { graph: Record<string, { modules: string[] }> };
    const owners = Object.keys(graph).filter((file) => graph[file]!.modules.includes(rawPath));
    expect(owners, "the genuine original CodeMirror NodeView is emitted into one concrete owner").toHaveLength(1);
    const file = owners[0]!;
    expect(file).toMatch(/^assets\/[\w.-]+\.m?js$/u);
    const set = targets.get(file) ?? new Set<string>();
    set.add(hash(readFileSync(path.join(web, file))));
    targets.set(file, set);
  }
  return targets;
}

function direct(link: string, file: string) {
  const target = new URL(link);
  target.pathname = "/notes/" + encodeURIComponent(file);
  return target.href;
}
function freshReaderProbe() {
  const result = { firstVisibleWrapperHasNamedSource: null as boolean | null };
  (window as Window & { huhuRawFirst?: typeof result }).huhuRawFirst = result;
  const code = new MutationObserver(() => {
    const line = document.querySelector(".raw-mdx-fallback-wrapper .cm-content[contenteditable=true] .cm-line");
    if (!line) return;
    const root = document.documentElement;
    // The first non-list line has one rem of logical padding in the hosted theme.
    root.setAttribute(
      "data-a14-first-mdx-indent",
      String(getComputedStyle(line).paddingInlineStart === getComputedStyle(root).fontSize),
    );
    code.disconnect();
  });
  code.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["contenteditable"] });
  const sample = () => {
    for (const el of document.querySelectorAll(".raw-mdx-fallback-wrapper")) {
      if (!el.getClientRects().length) continue;
      const source = el.querySelector<HTMLElement>(
        '.cm-content[contenteditable="true"], [data-raw-pm-source][contenteditable="true"]',
      );
      result.firstVisibleWrapperHasNamedSource = Boolean(
        source?.hasAttribute("aria-label") && source.textContent?.includes("text </Bar> more"),
      );
      observer.disconnect();
      break;
    }
  };
  // Sample the first displayed frame, not an eventual screenshot after a bare node was visible.
  const observer = new MutationObserver(() =>
    requestAnimationFrame(() => {
      if (result.firstVisibleWrapperHasNamedSource === null) sample();
    }),
  );
  observer.observe(document, { subtree: true, childList: true, attributes: true });
}
async function nativeEdit(page: Page, marker: string, filename: string) {
  const pane = page.getByTestId("markdown-editor");
  const editor = pane.locator(".ProseMirror[contenteditable=true]").first();
  const cm = pane.locator('.raw-mdx-fallback-wrapper .cm-content[contenteditable="true"]');
  await expect(editor.locator("h1")).toContainText("前文", { timeout: 40_000 });
  await expect(editor.locator("strong")).toHaveText("后文");
  await expect(cm).toBeVisible();
  await expect(cm).toContainText(offending);
  await expect(cm).toHaveAccessibleName(/\S/u);
  await expect(page.locator("html")).toHaveAttribute("data-a14-first-mdx-indent", "true");
  const first = await page.evaluate(
    () =>
      (window as Window & { huhuRawFirst?: { firstVisibleWrapperHasNamedSource: boolean | null } }).huhuRawFirst
        ?.firstVisibleWrapperHasNamedSource,
  );
  expect(first, "first displayed unsupported block already contained its labelled, editable original text").toBe(true);
  await cm.click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(marker);
  await expect(cm).toContainText(marker);
  await expect.poll(() => readFileSync(filename, "utf8")).toContain(marker);
}
test("A14 ordinary raw-looking fenced text never loads the MDX source editor; damaged documents really edit on both hosts", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const owners = rawScriptBodies(desktopRoot);
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (vault) => {
      writeFileSync(path.join(vault, plain), plainBody);
      writeFileSync(path.join(vault, broken), rawBody);
    }),
  );
  const pages: Page[] = [];
  let listening = false;
  await withFixtureCleanup(async () => {
    await engineReady(desktop.page);
    const listener = await startLocalHost(desktop.page);
    listening = true;
    const access = await createWebAccess(desktop.page, listener, "原始 MDX 首次实际编辑");
    const ordinary = await browser.newPage();
    pages.push(ordinary);
    const early: string[] = [];
    ordinary.on("request", (req) => {
      const url = new URL(req.url());
      if (url.origin === access.origin && owners.has(url.pathname.slice(1))) early.push(url.pathname.slice(1));
    });
    await ordinary.goto(direct(access.link, plain));
    const live = ordinary.getByTestId("markdown-editor").locator(".ProseMirror[contenteditable=true]").first();
    await expect(live.locator("h1")).toHaveText("普通正文", { timeout: 40_000 });
    await expect(live.locator(".raw-mdx-fallback-wrapper")).toHaveCount(0);
    await live.locator("h1").click();
    await ordinary.keyboard.press("End");
    await ordinary.keyboard.insertText("可立即输入");
    await expect.poll(() => readFileSync(path.join(desktop.vault, plain), "utf8")).toContain("可立即输入");
    expect(early).toEqual([]);
    await desktop.page.evaluate(freshReaderProbe);
    await desktop.page.getByTestId("rail-module-notes").click();
    await treeItem(desktop.page, broken).click();
    await nativeEdit(desktop.page, "桌面", path.join(desktop.vault, broken));
    const fresh = await browser.newPage();
    pages.push(fresh);
    await fresh.addInitScript(freshReaderProbe);
    await fresh.goto(direct(access.link, broken));
    await nativeEdit(fresh, "浏览器", path.join(desktop.vault, broken));
    expect(readFileSync(path.join(desktop.vault, broken), "utf8")).toContain("桌面");
  }, [
    ["关闭普通笔记浏览页", () => pages[0]?.close()],
    ["关闭直达损坏笔记浏览页", () => pages[1]?.close()],
    ["停止本次局域网服务", () => (listening ? stopLocalHost(desktop.page) : undefined)],
    ["关闭本次桌面及其进程", () => desktop.close()],
  ]);
});

test("A14 a late raw block accepts CRDT input, undo and real Chromium IME without surrendering focus to a late module", async ({
  browser,
}) => {
  test.setTimeout(160_000);
  const owners = rawScriptBodies(desktopRoot);
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (vault) => {
      writeFileSync(path.join(vault, plain), "# 普通正文\n");
    }),
  );
  let ownedReader: Page | undefined, ownedCDP: CDPSession | undefined;
  let stop = false,
    intent = false,
    captured = 0,
    checked = 0;
  const early: string[] = [],
    failures: string[] = [];
  let release!: () => void;
  const pending = new Promise<void>((done) => {
    release = done;
  });
  await withFixtureCleanup(async () => {
    const reader = (ownedReader = await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    const cdp = (ownedCDP = await reader.context().newCDPSession(reader));
    await engineReady(desktop.page);
    const listener = await startLocalHost(desktop.page);
    stop = true;
    const access = await createWebAccess(desktop.page, listener, "原始 MDX 迟入节点实际编辑");
    await reader.route("**/*", async (route) => {
      const url = new URL(route.request().url()),
        file = url.pathname.slice(1);
      const body = owners.get(file);
      if (url.origin !== access.origin || !body) return route.continue();
      if (!intent) {
        early.push(file);
        return route.continue();
      }
      captured++;
      await pending;
      try {
        const res = await route.fetch(),
          bytes = await res.body();
        if (!res.ok() || !body.has(hash(bytes))) throw Error("wrong emitted body");
        await route.fulfill({ response: res, body: bytes });
        checked++;
      } catch {
        failures.push("raw-owner-transfer");
        await route.abort().catch(() => {});
      }
    });
    await reader.goto(direct(access.link, plain));
    const pane = reader.getByTestId("markdown-editor"),
      rich = pane.locator(".ProseMirror[contenteditable=true]").first();
    await expect(rich.locator("h1")).toHaveText("普通正文", { timeout: 40_000 });
    expect(early).toEqual([]);
    await desktop.page.getByTestId("rail-module-notes").click();
    await treeItem(desktop.page, plain).click();
    const writer = desktop.page.getByTestId("markdown-editor");
    await expect(writer.locator(".ProseMirror[contenteditable=true]").first()).toContainText("普通正文");
    await desktop.page.getByTestId("note-toolbar").getByRole("tab", { name: "源码", exact: true }).click();
    const source = writer.locator('.cm-content[contenteditable="true"]:visible').first();
    await expect(source).toBeVisible();
    intent = true;
    await source.click();
    await desktop.page.keyboard.press("ControlOrMeta+a");
    await desktop.page.keyboard.insertText(rawBody);
    await expect.poll(() => captured).toBe(1);
    const bridge = rich.locator('[data-raw-pm-source][contenteditable="true"]');
    await expect(bridge).toHaveAccessibleName(/\S/u);
    await expect(bridge).toHaveText(offending);
    await expect(rich.locator(".raw-mdx-fallback-wrapper .cm-content")).toHaveCount(0);
    // Record the actual caret at composition start, without a Playwright round trip
    // between the history command and Chromium's first preedit.
    const preedit = await bridge.evaluateHandle((el) => {
      const state = { aligned: false, previous: "", offset: -1 };
      el.addEventListener(
        "compositionstart",
        () => {
          const pm = el.closest(".ProseMirror") as HTMLElement & {
            editor: {
              view: { posAtDOM(node: Node, offset: number): number };
              state: { selection: { head: number; anchor: number } };
            };
          };
          const caret = el.ownerDocument.getSelection();
          if (!caret?.focusNode || !caret.anchorNode || !el.contains(caret.focusNode) || !el.contains(caret.anchorNode))
            return;
          const here = pm.editor.view.posAtDOM(caret.focusNode, caret.focusOffset);
          const anchor = pm.editor.view.posAtDOM(caret.anchorNode, caret.anchorOffset);
          const start = pm.editor.view.posAtDOM(el.querySelector("[data-node-view-content-react]")!, 0);
          state.previous = el.textContent ?? "";
          state.offset = here - start;
          state.aligned =
            caret.isCollapsed &&
            here > start &&
            here === pm.editor.state.selection.head &&
            anchor === pm.editor.state.selection.anchor;
        },
        { once: true },
      );
      return state;
    });
    await bridge.click();
    await reader.keyboard.press("End");
    await reader.keyboard.insertText("键入");
    const disk = () => readFileSync(path.join(desktop.vault, plain), "utf8");
    await expect(bridge).toContainText("键入");
    await expect.poll(disk).toContain("键入");
    await reader.keyboard.press("ControlOrMeta+z");
    await expect(bridge).not.toContainText("键入");
    await reader.keyboard.press("ControlOrMeta+Shift+z");
    await expect(bridge).toContainText("键入");
    await cdp.send("Input.imeSetComposition", { text: "汉", selectionStart: 1, selectionEnd: 1 });
    release();
    await expect.poll(() => checked).toBe(1);
    await expect(bridge).toBeVisible();
    await expect(rich.locator(".raw-mdx-fallback-wrapper .cm-content")).toHaveCount(0);
    await cdp.send("Input.insertText", { text: "汉字" });
    await expect(bridge).toContainText("汉字");
    await expect.poll(disk).toContain("汉字");
    const { aligned, previous, offset } = await preedit.jsonValue();
    await preedit.dispose();
    expect(aligned).toBe(true);
    expect(previous).toBe(offending + "键入");
    expect(offset).toBeLessThanOrEqual(previous.length);
    const edited = previous.slice(0, offset) + "汉字" + previous.slice(offset);
    await expect(bridge).toHaveText(edited);
    await expect.poll(disk).toBe(rawBody.replace(offending, edited));
    expect(
      await bridge.evaluate(
        (el) =>
          el.contains(el.ownerDocument.activeElement) ||
          (el.ownerDocument.activeElement === el.closest(".ProseMirror") &&
            el.contains(el.ownerDocument.getSelection()?.anchorNode ?? null)),
      ),
    ).toBe(true);
    await rich.locator("h1").click();
    const cm = rich.locator(".raw-mdx-fallback-wrapper .cm-content");
    await expect(cm).toBeVisible();
    await expect(cm).toHaveText(edited);
    await expect(rich.locator("h1")).toHaveText("前文");
    await expect(rich.locator("strong")).toHaveText("后文");
    expect(await cm.evaluate((el) => el.contains(el.ownerDocument.activeElement))).toBe(false);
    expect({ early, captured, checked, failures }).toEqual({ early: [], captured: 1, checked: 1, failures: [] });
  }, [
    ["解除本次合成模块的等待", () => release()],
    ["等待本次页面的资源拦截结束", () => ownedReader?.unrouteAll({ behavior: "wait" })],
    ["关闭本次输入调试会话", () => ownedCDP?.detach()],
    ["关闭本次浏览页", () => ownedReader?.close()],
    ["停止本次局域网服务", () => (stop ? stopLocalHost(desktop.page) : undefined)],
    ["关闭本次桌面及其进程", () => desktop.close()],
  ]);
});

test("A14 a direct cold broken document remains genuinely editable while its actual enhanced-module response is in flight", async ({
  browser,
}) => {
  test.setTimeout(160_000);
  const owners = rawScriptBodies(desktopRoot);
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (vault) => {
      writeFileSync(path.join(vault, broken), rawBody);
    }),
  );
  let ownedReader: Page | undefined;
  let stop = false,
    confirmed = 0,
    requested = 0,
    served = 0;
  const problems: string[] = [];
  let release!: () => void;
  const held = new Promise<void>((done) => {
    release = done;
  });
  await withFixtureCleanup(async () => {
    const reader = (ownedReader = await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    await engineReady(desktop.page);
    const listener = await startLocalHost(desktop.page);
    stop = true;
    const access = await createWebAccess(desktop.page, listener, "冷启动真实 MDX 原位编辑");
    await reader.addInitScript(freshReaderProbe);
    await reader.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      const allowed = owners.get(url.pathname.slice(1));
      if (url.origin !== access.origin || !allowed) return route.continue();
      requested++;
      try {
        // Start the original transfer now and verify its bytes. Only delivery to the
        // renderer is held; this doesn't turn an eager network request into a late one.
        const response = await route.fetch();
        const bytes = await response.body();
        if (!response.ok() || !allowed.has(hash(bytes))) throw new Error("asset identity");
        confirmed++;
        await held;
        await route.fulfill({ response, body: bytes });
        served++;
      } catch {
        problems.push("enhanced-module-transfer");
        await route.abort().catch(() => {});
      }
    });
    await reader.goto(direct(access.link, broken), { waitUntil: "commit" });
    await expect.poll(() => confirmed, { timeout: 40_000 }).toBe(1);
    expect(requested).toBe(1);
    const rich = reader.getByTestId("markdown-editor").locator('.ProseMirror[contenteditable="true"]').first();
    await expect(rich.locator("h1")).toHaveText("前文");
    await expect(rich.locator("strong")).toHaveText("后文");
    const raw = rich.locator('[data-raw-pm-source][contenteditable="true"]');
    await expect(raw).toHaveAccessibleName(/\S/u);
    await expect(raw).toHaveText(offending);
    await expect(rich.locator(".raw-mdx-fallback-wrapper .cm-content")).toHaveCount(0);
    await expect
      .poll(() =>
        reader.evaluate(
          () =>
            (window as Window & { huhuRawFirst?: { firstVisibleWrapperHasNamedSource: boolean | null } }).huhuRawFirst
              ?.firstVisibleWrapperHasNamedSource,
        ),
      )
      .toBe(true);
    const disk = () => readFileSync(path.join(desktop.vault, broken), "utf8");
    await raw.click();
    await reader.keyboard.press("ControlOrMeta+a");
    const selected = await raw.evaluate((el) => {
      const selection = el.ownerDocument.getSelection()!;
      return {
        inside: el.contains(selection.anchorNode) && el.contains(selection.focusNode),
        text: selection.toString(),
      };
    });
    await reader.keyboard.press("Backspace");
    await expect(rich.locator("h1")).toHaveText("前文");
    await expect(rich.locator("strong")).toHaveText("后文");
    expect(selected).toEqual({ inside: true, text: offending });
    await expect(raw).toHaveText("");
    await reader.keyboard.press("ControlOrMeta+z");
    await expect(raw).toHaveText(offending);
    await expect.poll(disk).toBe(rawBody);
    await reader.keyboard.press("End");
    await reader.keyboard.insertText("冷态真输入");
    await expect.poll(disk).toContain("冷态真输入");
    await reader.keyboard.press("ControlOrMeta+z");
    await expect(raw).not.toContainText("冷态真输入");
    await expect.poll(disk).not.toContain("冷态真输入");
    await reader.keyboard.press("ControlOrMeta+Shift+z");
    await expect.poll(disk).toContain("冷态真输入");
    expect(served).toBe(0);
    release();
    await expect.poll(() => served).toBe(1);
    await expect(raw).toContainText("冷态真输入");
    expect(
      await raw.evaluate(
        (n) =>
          n.contains(n.ownerDocument.activeElement) || n.contains(n.ownerDocument.getSelection()?.anchorNode ?? null),
      ),
    ).toBe(true);
    await rich.locator("h1").click();
    const cm = rich.locator('.raw-mdx-fallback-wrapper .cm-content[contenteditable="true"]');
    await expect(cm).toHaveAccessibleName(/\S/u);
    await expect(cm).toContainText("冷态真输入");
    expect({ requested, confirmed, served, problems }).toEqual({ requested: 1, confirmed: 1, served: 1, problems: [] });
  }, [
    ["解除本次合成模块的等待", () => release()],
    ["等待本次页面的资源拦截结束", () => ownedReader?.unrouteAll({ behavior: "wait" })],
    ["关闭本次浏览页", () => ownedReader?.close()],
    ["停止本次局域网服务", () => (stop ? stopLocalHost(desktop.page) : undefined)],
    ["关闭本次桌面及其进程", () => desktop.close()],
  ]);
});
