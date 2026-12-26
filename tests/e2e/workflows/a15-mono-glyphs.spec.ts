import {
  chromium,
  expect,
  test,
  type Browser,
  type CDPSession,
  type Locator,
  type Page,
  type Request,
  type TestInfo,
} from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";

const choices = [12, 14, 18] as const;
const targets = ["vault-id", "markdown-code", "json", "txt"] as const;
type Kind = (typeof targets)[number];
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const fixture: Record<string, string> = {
  "A15-glyph.md": "# A15 specimen\n\n```text\nA15MonoGlyph012345\n```\n",
  "A15-glyph.json": '{"A15MonoGlyph":"ABCDE012345"}\n',
  "A15-glyph.txt": "A15MonoGlyphABCDE012345\n",
};
const prepare = (vault: string) => {
  for (const [file, content] of Object.entries(fixture)) writeFileSync(path.join(vault, file), content, { flag: "wx" });
};
const family = (text: string) => /^JetBrains Mono(?: Variable)?(?: Regular)?$/iu.test(text);
const cssFamily = (text: string) => /^["']?JetBrains Mono Variable["']?(?:,|$)/iu.test(text.trim());
const shape = (val: number) => Number(val.toFixed(2));
function faces() {
  const dir = path.resolve(
    import.meta.dirname,
    "../../../packages/ui/node_modules/@fontsource-variable/jetbrains-mono/files",
  );
  const names = readdirSync(dir).filter((name) => /^jetbrains-mono-[a-z0-9-]+-wght-normal\.woff2$/u.test(name));
  expect(names.length).toBeGreaterThan(0);
  return new Set(names.map((n) => sha(readFileSync(path.join(dir, n)))));
}
async function setUISize(page: Page, size: (typeof choices)[number]) {
  const settings = page.locator('[data-region="rail"]').getByRole("button", { name: "设置", exact: true });
  if ((await settings.getAttribute("aria-current")) !== "page") await settings.click();
  await page.getByTestId("settings-nav-appearance").click();
  const slider = page.getByTestId("settings-appearance").getByRole("slider", { name: "界面字号", exact: true });
  await slider.press(size === 18 ? "End" : "Home");
  if (size === 14) {
    await slider.press("ArrowRight");
    await slider.press("ArrowRight");
  }
  await expect(page.locator("html")).toHaveCSS("--font-size", String(size) + "px");
}
async function observeGlyph(cdp: CDPSession, node: Locator, expectedText: RegExp) {
  await expect(node).toBeVisible();
  await node.scrollIntoViewIfNeeded();
  await expect(node).toContainText(expectedText);
  await node.page().evaluate(() => document.fonts.ready.then(() => true));
  // Observe an existing text node. Do not add replacement glyphs or force a font download.
  const info = await node.evaluate((element) => {
    const w = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let text: Node | null = null,
      best = 0;
    while (w.nextNode()) {
      const t = (w.currentNode.textContent ?? "").trim();
      if (!/^[\x20-\x7e]+$/.test(t) || !/[0-9A-Z]/i.test(t) || !w.currentNode.parentElement?.getClientRects().length)
        continue;
      const score = (t.includes("A15MonoGlyph") ? 10000 : 0) + t.length;
      if (score > best) {
        best = score;
        text = w.currentNode;
      }
    }
    if (!text || !text.parentElement) throw Error("fixture has no rendered ASCII text node");
    const parent = text.parentElement;
    const steps: string[] = [];
    for (let e: Element | null = parent; e; e = e.parentElement) {
      const sib = e.parentElement
        ? Array.from(e.parentElement.children).filter((s) => s.localName === e!.localName)
        : [e];
      steps.unshift(e.localName + ":nth-of-type(" + (sib.indexOf(e) + 1) + ")");
    }
    const range = document.createRange();
    range.selectNodeContents(text);
    const rr = range.getBoundingClientRect(),
      style = getComputedStyle(parent);
    const rect = {
      left: Math.max(0, rr.left),
      right: Math.min(innerWidth, rr.right),
      top: Math.max(0, rr.top),
      bottom: Math.min(innerHeight, rr.bottom),
    };
    for (let el = parent.parentElement; el; el = el.parentElement) {
      const p = el.getBoundingClientRect(),
        s = getComputedStyle(el);
      if (["hidden", "auto", "scroll", "clip"].includes(s.overflowX)) {
        rect.left = Math.max(rect.left, p.left);
        rect.right = Math.min(rect.right, p.right);
      }
      if (["hidden", "auto", "scroll", "clip"].includes(s.overflowY)) {
        rect.top = Math.max(rect.top, p.top);
        rect.bottom = Math.min(rect.bottom, p.bottom);
      }
    }
    return {
      selector: steps.join(">"),
      css: style.fontFamily,
      size: parseFloat(style.fontSize),
      width: rr.width,
      height: rr.height,
      availableWidth: Math.max(0, rect.right - rect.left),
      availableHeight: Math.max(0, rect.bottom - rect.top),
    };
  });
  const { root: doc } = await cdp.send("DOM.getDocument", { depth: 0 });
  const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: doc.nodeId, selector: info.selector });
  expect(nodeId).toBeGreaterThan(0);
  const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
  const rendered = fonts.filter((f) => f.glyphCount > 0);
  return {
    cssIsJetBrains: cssFamily(info.css),
    fontPx: shape(info.size),
    width: shape(info.width),
    height: shape(info.height),
    unclipped:
      info.width > 0 &&
      info.height > 0 &&
      info.availableWidth + 1 >= info.width &&
      info.availableHeight + 1 >= info.height,
    actualJetBrains: rendered.length > 0 && rendered.every((f) => f.isCustomFont && family(f.familyName)),
    glyphs: rendered.reduce((n, f) => n + f.glyphCount, 0),
  };
}
function network(page: Page) {
  const accepted = faces();
  const rows: { stage: string; done: boolean; read: boolean; owned: boolean; bytes: number; digest: string | null }[] =
    [];
  let stage = "login";
  const byRequest = new WeakMap<Request, (typeof rows)[number]>();
  page.on("request", (r) => {
    if (r.resourceType() !== "font") return;
    const row = { stage, done: false, read: false, owned: false, bytes: 0, digest: null as string | null };
    rows.push(row);
    byRequest.set(r, row);
  });
  page.on("requestfailed", (r) => {
    const row = byRequest.get(r);
    if (row) row.done = true;
  });
  page.on("requestfinished", async (r) => {
    const row = byRequest.get(r);
    if (!row) return;
    try {
      const response = await r.response();
      if (response?.ok()) {
        const bytes = await response.body();
        const sum = sha(bytes);
        row.read = bytes.length > 4 && bytes.subarray(0, 4).toString("ascii") === "wOF2";
        if (row.read && accepted.has(sum)) {
          row.owned = true;
          row.bytes = bytes.length;
          row.digest = sum;
        }
      }
    } catch {
      /* Unknown bytes never count as a pass. */
    } finally {
      row.done = true;
    }
  });
  return {
    rows,
    phase: (p: string) => {
      stage = p;
    },
    settle: async () => {
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await expect.poll(() => rows.every((r) => r.done)).toBe(true);
    },
  };
}
async function openNotes(page: Page) {
  await page.locator('[data-region="rail"]').getByRole("button", { name: "知识库", exact: true }).click();
  await page.getByTestId("notes-section-all").click();
}
async function recordScene(page: Page, cdp: CDPSession, kind: Kind) {
  if (kind === "vault-id") {
    await page.getByTestId("settings-nav-vault").click();
    return observeGlyph(cdp, page.getByTestId("svault-id"), /[A-Za-z0-9]{2}/);
  }
  const ext = kind === "markdown-code" ? "md" : kind;
  const file = "A15-glyph." + ext;
  await treeItem(page, file).click();
  const witness =
    kind === "markdown-code"
      ? page.locator(".ok-root .ProseMirror .ok-codeblock pre code:visible").filter({ hasText: "A15MonoGlyph" }).first()
      : page.getByTestId("plain-text-editor").locator(".cm-line:visible").filter({ hasText: "A15MonoGlyph" }).first();
  return observeGlyph(cdp, witness, /A15MonoGlyph/);
}
type Row = Awaited<ReturnType<typeof observeGlyph>> & { host: string; ui: number; kind: Kind };
const attach = (i: TestInfo, n: string, record: unknown) =>
  i.attach(n, { body: Buffer.from(JSON.stringify(record)), contentType: "application/json" });

test("A15 原始双宿字形：代码块、JSON/TXT、mono 列三字号及无代码登录页字体字节", async ({
  browserName: _browserName,
}, info) => {
  test.setTimeout(180_000);
  const desktop = await openApp({}, withPluginChoices({ notes: true }, prepare));
  let browser: Browser | undefined;
  const rows: Row[] = [];
  let login: { observed: number; unknown: number; jetbrains: number } | undefined;
  let fontBytes: { bytes: number; sha256: string }[] = [];
  let untouched = false;
  try {
    await engineReady(desktop.page);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "A15 字形");
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 1440, height: 930 } });
    const wire = network(web);
    await web.goto(access.origin);
    await expect(web.locator("#login-title")).toBeVisible();
    await expect.poll(() => wire.rows.filter((r) => r.stage === "login" && r.done).length).toBeGreaterThan(0);
    await wire.settle();
    const cold = wire.rows.filter((r) => r.stage === "login");
    login = {
      observed: cold.length,
      unknown: cold.filter((r) => !r.read).length,
      jetbrains: cold.filter((r) => r.owned).length,
    };
    expect.soft(login.unknown, "every observed login font has actual WOFF2 bytes").toBe(0);
    expect.soft(login.jetbrains, "no bundled JetBrains response before any code").toBe(0);
    wire.phase("content");
    await connectWebWorkbench(web, access.link);
    await expect(web.getByTestId("home-dashboard")).toBeVisible();
    for (const [host, page] of [
      ["web", web],
      ["desktop", desktop.page],
    ] as const) {
      await page.setViewportSize({ width: 1440, height: 930 });
      const cdp = await page.context().newCDPSession(page);
      try {
        await cdp.send("DOM.enable");
        await cdp.send("CSS.enable");
        for (const ui of choices) {
          await setUISize(page, ui);
          for (const kind of targets) {
            if (kind === "markdown-code") await openNotes(page);
            const g = await recordScene(page, cdp, kind);
            rows.push({ host, ui, kind, ...g });
            expect.soft(g.cssIsJetBrains, host + "/" + ui + "/" + kind + " computed family").toBe(true);
            expect
              .soft(g.actualJetBrains, host + "/" + ui + "/" + kind + " actual custom-font ASCII glyphs")
              .toBe(true);
            expect.soft(g.unclipped, host + "/" + ui + "/" + kind + " visible unclipped glyphs").toBe(true);
          }
        }
      } finally {
        await cdp.detach();
      }
    }
    await wire.settle();
    fontBytes = wire.rows
      .filter((r) => r.stage === "content" && r.owned && r.digest)
      .map((r) => ({ bytes: r.bytes, sha256: r.digest! }));
    expect.soft(fontBytes.length, "real response body matches locked JetBrains WOFF2 bytes").toBeGreaterThan(0);
    expect.soft(rows.length).toBe(24);
    for (const host of ["desktop", "web"])
      for (const kind of targets) {
        const sizes = rows.filter((r) => r.host === host && r.kind === kind).map((r) => r.fontPx);
        expect.soft(sizes.length).toBe(3);
        expect.soft(sizes[0]! <= sizes[1]! && sizes[2]! > sizes[1]!, host + "/" + kind + " actual UI zoom").toBe(true);
      }
    untouched = Object.entries(fixture).every(
      ([file, content]) => readFileSync(path.join(desktop.vault, file), "utf8") === content,
    );
    expect(untouched).toBe(true);
  } finally {
    try {
      await browser?.close();
    } finally {
      try {
        await desktop.close();
      } finally {
        await attach(info, "a15-mono-glyph-evidence", { schema: 1, rows, login, fontBytes, untouched });
      }
    }
  }
});

test("A15 原始 SSH 终端回环输出在三档 UI 字号使用真实等宽字形", async ({ browserName: _browserName }, info) => {
  test.setTimeout(120_000);
  const password = randomUUID();
  const received: string[] = [];
  const server = await startFakeSsh({ password, onShellInput: (t) => received.push(t) });
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  let cdp: CDPSession | undefined;
  const rows: (Awaited<ReturnType<typeof observeGlyph>> & {
    host: "desktop";
    ui: number;
    kind: "ssh";
    serverReceived: boolean;
  })[] = [];
  try {
    desktop = await openApp({}, withPluginChoices({ ssh: true }));
    const page = desktop.page;
    await engineReady(page);
    await page.setViewportSize({ width: 1440, height: 930 });
    await call(page, "ssh.hosts.configure", {
      name: "A15MonoLoop",
      host: "127.0.0.1",
      port: server.port,
      user: "workspace-fixture",
      authKind: "password",
      expectedRevision: null,
      connectTimeoutSec: 5,
      vaultPassphrase: randomUUID(),
      credentials: [{ purpose: "password", action: "replace", value: password }],
    });
    cdp = await page.context().newCDPSession(page);
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    for (const ui of choices) {
      await setUISize(page, ui);
      await page.locator('[data-region="rail"]').getByRole("button", { name: "远程连接", exact: true }).click();
      const module = page.getByTestId("ssh-module");
      const session = module.locator(".ssh-connection-workspace:visible");
      if (ui === choices[0]) {
        await module
          .getByRole("button", { name: /^A15MonoLoop 127/ })
          .first()
          .click();
        await module.getByRole("button", { name: "连接", exact: true }).click();
        // A fresh owned test vault must explicitly trust this loopback fixture, not bypass host-key checking.
        await page.getByTestId("hostkey-dialog").getByRole("button", { name: "信任并连接" }).click();
      }
      const terminal = session.getByTestId("terminal-view");
      await expect(terminal).toBeVisible();
      await terminal.locator(".xterm-helper-textarea").focus();
      const marker = "A15MonoGlyph" + ui;
      await page.keyboard.insertText(marker);
      await expect.poll(() => received.join("").includes(marker)).toBe(true);
      const line = terminal.locator(".xterm-rows > div").filter({ hasText: marker }).last();
      const g = await observeGlyph(cdp, line, new RegExp(marker));
      rows.push({ host: "desktop", ui, kind: "ssh", serverReceived: true, ...g });
      expect.soft(g.cssIsJetBrains, "terminal declared font " + ui).toBe(true);
      expect.soft(g.actualJetBrains, "real rendered terminal ASCII " + ui).toBe(true);
      expect.soft(g.unclipped, "terminal text fits visible character grid " + ui).toBe(true);
    }
    expect(rows).toHaveLength(3);
  } finally {
    try {
      await cdp?.detach();
    } finally {
      try {
        await desktop?.close();
      } finally {
        try {
          await server.close();
        } finally {
          await attach(info, "a15-mono-ssh-evidence", { schema: 1, rows });
        }
      }
    }
  }
});
