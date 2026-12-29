import { expect, type Page } from "@playwright/test";
type Saved = { node: HTMLLinkElement; href: string };
type Witness = Window & { huhuAccessWitness?: Map<number, Saved> };
const base = [10, 21, 23, 25, 32, 50, 70, 90, 110],
  workspace = [...base, 19, 26, 31, 35, 40, 55, 58, 60, 77, 80, 100];
const routes = {
  gate: base,
  home: [...workspace, 76, 78],
  notes: [...workspace, 22, 24, 27, 28, 29, 30, 36, 57, 59, 61, 71, 76, 79, 102],
  "notes-to-home": [...workspace, 22, 24, 27, 28, 29, 30, 36, 57, 59, 61, 71, 76, 78, 79, 102],
};
export async function observeAccessSkin(
  page: Page,
  host: "desktop" | "web",
  mode: keyof typeof routes,
  follow = false,
) {
  const seen = await page.evaluate((follow) => {
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][data-huhu-style-slot]')];
    const anchor = document.querySelector('meta[name="huhu-workbench-styles-end"]');
    const preloads = new Set(
      [...document.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="style"]')].map((x) => x.href),
    );
    const origin = new URL(location.href),
      base = new URL(document.baseURI);
    const checkUrl = (href: string) => {
      const u = new URL(href, base);
      return (
        u.protocol === origin.protocol &&
        u.host === origin.host &&
        u.pathname.startsWith("/assets/") &&
        !u.search &&
        !u.hash &&
        !u.username &&
        !u.password
      );
    };
    const local = (href: string) => new URL(href, base).pathname.replace(/^\//, "");
    function appearance(sheet: CSSStyleSheet) {
      // Existing production tokens and the actual bundled typeface, not a test class or filename guess.
      const pending = Array.from(sheet.cssRules);
      let family = false,
        tokens = false;
      while (pending.length) {
        const rule = pending.pop()!;
        if (
          rule instanceof CSSFontFaceRule &&
          rule.style.getPropertyValue("font-family").includes("JetBrains Mono Variable")
        )
          family = true;
        if (rule instanceof CSSStyleRule && rule.style.getPropertyValue("--font-ui").includes("Noto Sans SC Variable"))
          tokens = true;
        if (rule instanceof CSSGroupingRule) pending.push(...rule.cssRules);
        if (family && tokens) return true;
      }
      return false;
    }
    const staticSheets = [...document.styleSheets].filter(
      (s) =>
        s.ownerNode instanceof HTMLLinkElement &&
        !s.ownerNode.hasAttribute("data-huhu-style-slot") &&
        s.href &&
        checkUrl(s.href) &&
        appearance(s),
    );
    const absolute = staticSheets.length === 1 ? staticSheets[0] : undefined;
    const staticLink = absolute?.ownerNode as HTMLLinkElement | undefined;
    const group = absolute ? [absolute, ...links.flatMap((l) => (l.sheet ? [l.sheet] : []))] : [];
    let cascade = false;
    if (group.length === links.length + 1 && group.length > 1) {
      const node = document.createElement("i");
      node.hidden = true;
      node.className = "huhu-test-css-owner-order";
      document.body.append(node);
      const added: Array<[CSSStyleSheet, number]> = [];
      try {
        // Each adjacent physical owner writes one identical-specificity declaration in the same layer, then the browser decides.
        // These inert rules cannot fetch resources and are removed before returning to product UI.
        for (let i = 0; i + 1 < group.length; i++)
          for (const [sheet, token] of [
            [group[i]!, "first"],
            [group[i + 1]!, "second"],
          ] as const) {
            const ix = sheet.insertRule(
              "@layer components { .huhu-test-css-owner-order { --huhu-order-" + i + ": " + token + "; } }",
              sheet.cssRules.length,
            );
            added.push([sheet, ix]);
          }
        const win = getComputedStyle(node);
        cascade = Array.from({ length: group.length - 1 }, (_, i) =>
          win.getPropertyValue("--huhu-order-" + i).trim(),
        ).every((v) => v === "second");
      } finally {
        for (const [sheet, ix] of added.reverse()) sheet.deleteRule(ix);
        node.remove();
      }
    }
    const w = window as Witness,
      now = new Map<number, Saved>(links.map((l) => [Number(l.dataset.huhuStyleSlot), { node: l, href: l.href }]));
    if (staticLink) now.set(0, { node: staticLink, href: staticLink.href });
    const preserved =
      follow && w.huhuAccessWitness
        ? [...w.huhuAccessWitness].every(
            ([rank, item]) => now.get(rank)?.node === item.node && now.get(rank)?.href === item.href,
          )
        : !follow;
    if (!follow) w.huhuAccessWitness = now;
    function hasRule(sheet: CSSStyleSheet, selector: string) {
      const pending = Array.from(sheet.cssRules);
      while (pending.length) {
        const rule = pending.pop()!;
        if (rule instanceof CSSStyleRule && rule.selectorText.includes(selector)) return true;
        if (rule instanceof CSSGroupingRule) pending.push(...rule.cssRules);
      }
      return false;
    }
    const ownerSlots = (selector: string) =>
      group.flatMap((sheet) => {
        if (!hasRule(sheet, selector)) return [];
        const link = sheet.ownerNode;
        return [link instanceof HTMLLinkElement ? Number(link.dataset.huhuStyleSlot ?? 0) : -1];
      });
    return {
      moduleRows: ownerSlots(".hu-control-action-row:hover"),
      treeRows: ownerSlots("[data-tree-row]"),
      switches: ownerSlots(".hu-switch"),
      quickActions: ownerSlots(".hu-drop-actions"),
      adjustableSeparatorOwners: ownerSlots(".hu-adjustable-separator"),
      resizeHandleOwners: ownerSlots(".hu-resize-handle"),
      completionFocusOwners: ownerSlots("button.hu-control-completion:focus-visible"),
      resourceListOwners: ownerSlots(".hu-resource-list"),
      tableOwners: ownerSlots(".hu-table"),
      collapsibleOwners: ownerSlots(".hu-collapsible-row[data-collapse-finished]"),
      archiveActionOwners: ownerSlots(".hu-row-actions"),
      avatarOwners: ownerSlots(".hu-control-initial"),
      cardActionOwners: ownerSlots(".hu-control-card-action"),
      // Even a collapsed first-access control must not depend on workspace-only CSS.
      workspaceContentPresent: !!document.querySelector(
        ".hu-page-head,.hu-page-actions,.hu-search-box,.hu-module-layout,.hu-palette-search,.markdown,.hu-settings-section,.hu-setting-row,.hu-resource-pane,.hu-resource-head,.hu-breadcrumb>.hu-badge,.hu-adjustable-separator,.hu-resize-handle",
      ),
      preserved,
      order: links.map((l) => Number(l.dataset.huhuStyleSlot)),
      files: [...(staticLink ? [local(staticLink.href)] : []), ...links.map((l) => local(l.href))],
      ready: links.every((l) => !!l.sheet && !l.sheet.disabled),
      staticCount: staticSheets.length,
      appearanceBefore:
        !!staticLink &&
        links.every((l) => !!(staticLink.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING)),
      cascade,
      exactBase:
        base.protocol === origin.protocol &&
        base.host === origin.host &&
        base.pathname === "/" &&
        !base.search &&
        !base.hash &&
        document.querySelector("base")?.getAttribute("href") === "/",
      host:
        origin.protocol === "huhu-app:" && origin.host === "workbench"
          ? "desktop"
          : origin.protocol === "http:" || origin.protocol === "https:"
            ? "web"
            : "invalid",
      sameOrigin: links.every((l) => checkUrl(l.href) && l.href === new URL("/" + local(l.href), base).href),
      beforeAnchor:
        !!anchor && links.every((l) => !!(l.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING)),
      preloaded: links.filter((l) => preloads.has(l.href)).map((l) => Number(l.dataset.huhuStyleSlot)),
    };
  }, follow);
  if (mode === "gate") expect(seen.workspaceContentPresent).toBe(false);
  expect(seen.adjustableSeparatorOwners).toEqual(mode === "gate" ? [] : [31]);
  expect(seen.resizeHandleOwners).toEqual([]);
  expect(seen.completionFocusOwners).toEqual([25]);
  const hasNotes = mode === "notes" || mode === "notes-to-home";
  expect(seen.moduleRows).toEqual(hasNotes ? [22] : []);
  expect(seen.treeRows).toEqual(hasNotes ? [24] : []);
  expect(seen.switches).toEqual(hasNotes ? [27] : []);
  expect(seen.quickActions).toEqual(mode === "gate" ? [] : [77]);
  expect(seen.resourceListOwners).toEqual(hasNotes ? [36] : []);
  expect(seen.tableOwners).toEqual(hasNotes ? [59] : []);
  expect(seen.collapsibleOwners).toEqual(hasNotes ? [61] : []);
  expect(seen.archiveActionOwners).toEqual(hasNotes ? [79] : []);
  expect(seen.avatarOwners).toEqual([]);
  expect(seen.cardActionOwners).toEqual([]);
  expect(seen.order).toEqual([...routes[mode]].sort((a, b) => a - b));
  expect(new Set(seen.files).size).toBe(seen.files.length);
  expect(seen.staticCount).toBe(1);
  expect(seen.appearanceBefore).toBe(true);
  expect(seen.cascade).toBe(true);
  expect(seen.host).toBe(host);
  expect(seen.exactBase && seen.sameOrigin).toBe(true);
  expect(seen.ready && seen.beforeAnchor && seen.preserved).toBe(true);
  expect(seen.preloaded).toEqual(base);
  return seen;
}
type Receipt = {
  assets: readonly {
    name: string;
    kind: string;
    raw: number;
    networkResponses: number;
    resourceTimingEntries: number;
    requestCountLowerBound: number;
  }[];
};
export function assertSkinTransfer(skin: Awaited<ReturnType<typeof observeAccessSkin>>, receipt: Receipt) {
  const css = new Map(receipt.assets.filter((a) => a.kind === "css").map((a) => [a.name, a]));
  for (const file of skin.files) {
    const a = css.get(file);
    expect(a, file + " missing from actual CSS byte budget").toBeDefined();
    expect(a!.raw, file + " must count emitted raw bytes").toBeGreaterThan(0);
    expect(
      a!.networkResponses > 0 || a!.resourceTimingEntries > 0,
      file + " missing independent Chromium or ResourceTiming observation",
    ).toBe(true);
    expect(a!.requestCountLowerBound).toBe(Math.max(a!.networkResponses, a!.resourceTimingEntries));
  }
}
