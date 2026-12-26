import { chromium, expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeItem } from "../helpers/tree.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const photo = "B10-合成图.svg";
const script = "B10-只定位.cmd";
const note = "B10-原文.md";
const zip = "B10-空归档.zip";
const tar = "B10-空归档.tar";
const second = "B10-另一张.svg";
const pendingNote = "B10-在途原文.md";
const secondGraphic =
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><rect width="640" height="480" fill="#724650"/></svg>';
const pendingNoteText = "# B10 在途原文\n\n![第一张](/" + photo + ")\n\n![第二张](/" + second + ")\n";
const tarBytes = Buffer.alloc(1024);
const noteText =
  "# B10 原文\n\n" +
  Array.from({ length: 48 }, (_, i) => "保留原文位置 " + i + "。").join("\n\n") +
  "\n\n![静态原图](/" +
  photo +
  ")\n";
const zipBytes = Buffer.from("504b0506000000000000000000000000000000000000", "hex");
const graphic =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><rect width="1200" height="900" fill="#173644"/><circle cx="600" cy="450" r="180" fill="#c5aa66"/></svg>';
const scriptText = "rem B10 synthetic text; this fixture is not executed\r\n";
function prepare(vault: string) {
  writeFileSync(path.join(vault, photo), graphic, { flag: "wx" });
  writeFileSync(path.join(vault, script), scriptText, { flag: "wx" });
  writeFileSync(path.join(vault, note), noteText, { flag: "wx" });
  writeFileSync(path.join(vault, zip), zipBytes, { flag: "wx" });
  writeFileSync(path.join(vault, tar), tarBytes, { flag: "wx" });
  writeFileSync(path.join(vault, second), secondGraphic, { flag: "wx" });
  writeFileSync(path.join(vault, pendingNote), pendingNoteText, { flag: "wx" });
}
async function enter(page: Page) {
  await engineReady(page);
  await page.getByRole("button", { name: "知识库", exact: true }).first().click();
  await expect(treeItem(page, photo)).toBeVisible();
}
type AttachmentHost = "desktop" | "web";
type ImageIdentity = {
  sourceKind: "blob" | "root-relative" | "other" | "missing";
  matches: boolean;
  width: number;
  height: number;
};

async function imageIdentity(image: Locator, expected: string): Promise<ImageIdentity> {
  return image.evaluate((el: HTMLImageElement, name: string) => {
    const src = el.getAttribute("src") ?? "";
    const sourceKind = src.startsWith("blob:")
      ? "blob"
      : src.startsWith("/") && !src.startsWith("//")
        ? "root-relative"
        : src
          ? "other"
          : "missing";
    let matches = false;
    if (sourceKind === "blob") matches = el.getAttribute("data-vault-path") === name;
    else if (sourceKind === "root-relative") {
      try {
        matches = decodeURIComponent(src) === "/" + name;
      } catch {}
    }
    return { sourceKind, matches, width: el.naturalWidth, height: el.naturalHeight };
  }, expected);
}

// Record only fixed scenario identity and bounded counts/booleans from the
// two known synthetic assets. No raw href, path, note text, error or screenshot.
async function observeFirstB10Failure(
  page: Page,
  host: AttachmentHost,
  phase: "tree-reopen" | "inline-first-identity" | "inline-second-identity",
) {
  const row = treeItem(page, photo);
  const matches = await row.count().catch(() => null);
  const rowState =
    matches === 1
      ? await row
          .evaluate((el) => {
            const root = el.getRootNode();
            return {
              isFile: el.getAttribute("data-item-type") === "file",
              selected: el.getAttribute("aria-selected") === "true",
              focused: (root instanceof ShadowRoot || root instanceof Document) && root.activeElement === el,
            };
          })
          .catch(() => null)
      : null;
  const imgs = page
    .getByTestId("note-document")
    .getByTestId("markdown-editor")
    .locator(".ProseMirror")
    .getByTestId("image-slot")
    .locator("img");
  const imageCount = await imgs.count().catch(() => null);
  const identities =
    imageCount === 2
      ? await Promise.all([
          imageIdentity(imgs.nth(0), photo).catch(() => null),
          imageIdentity(imgs.nth(1), second).catch(() => null),
        ])
      : null;
  const viewerCount = await page
    .locator('dialog[data-testid="notes-image-viewer"][open]')
    .count()
    .catch(() => null);
  await test.info().attach("b10-first-failure", {
    contentType: "application/json",
    body: JSON.stringify({
      protocol: 1,
      host,
      phase,
      rowMatches: matches,
      rowState,
      imageCount,
      identities,
      viewerCount,
    }),
  });
}

async function viewer(page: Page, resize: (w: number, h: number) => Promise<void>, host: AttachmentHost) {
  const row = treeItem(page, photo),
    dialog = page.getByTestId("notes-image-viewer"),
    surface = dialog.getByTestId("notes-image-surface"),
    aside = dialog.getByTestId("notes-image-aside"),
    info = dialog.getByTestId("notes-image-info");
  await row.focus();
  await row.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect
    .poll(() =>
      dialog.getByTestId("file-image").evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]),
    )
    .toEqual([1200, 900]);
  await expect(info).toHaveAttribute("open", "");
  await expect(info).toContainText(photo);
  await expect(info).toContainText("1,200 × 900 px");
  const imageBounds = await surface.boundingBox(),
    detailsBounds = await aside.boundingBox();
  expect(detailsBounds!.x).toBeGreaterThanOrEqual(imageBounds!.x + imageBounds!.width - 1);
  await expect(surface).toHaveJSProperty("scrollLeft", 0);
  await dialog.getByRole("button", { name: "查看原图", exact: true }).click();
  await expect(surface).toHaveAttribute("data-original", "true");
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect.poll(() => surface.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0);
  await expect.poll(() => surface.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
  await expect
    .poll(() =>
      dialog.getByTestId("file-image").evaluate((image: HTMLImageElement) => {
        const bounds = image.getBoundingClientRect();
        return [Math.round(bounds.width), Math.round(bounds.height)];
      }),
    )
    .toEqual([1200, 900]);
  await surface.evaluate((el) => el.scrollTo({ left: 24, top: 24 }));
  await expect.poll(() => surface.evaluate((el) => Math.min(el.scrollLeft, el.scrollTop))).toBeGreaterThan(0);
  await dialog.getByRole("button", { name: "适应窗口", exact: true }).click();
  await expect(surface).not.toHaveAttribute("data-original", /.*/);
  await expect(surface).toHaveJSProperty("scrollLeft", 0);
  await expect(surface).toHaveJSProperty("scrollTop", 0);
  await resize(390, 640);
  await expect(info).not.toHaveAttribute("open", /.*/);
  await info.locator("summary").click();
  await expect(info).toHaveAttribute("open", "");
  await expect(info).toContainText("1,200 × 900 px");
  await expect.poll(() => dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await resize(1280, 850);
  // The wide tree is a different mounted surface from the drawer. A width
  // read alone does not prove its actual row has been committed.
  await expect(row).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(row).toBeFocused();
  // The current file remains the selected tab: pressing Enter on that exact focused row is a real new open intent.
  try {
    await expect(row).toHaveAttribute("aria-selected", "true");
    await row.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await expect(dialog.getByTestId("file-image")).toHaveAttribute("alt", photo);
  } catch (failure) {
    await observeFirstB10Failure(page, host, "tree-reopen").catch(() => undefined);
    throw failure;
  }
  await dialog.getByRole("button", { name: "返回图片目录", exact: true }).click();
  const thumb = page.locator('[data-image-tile][data-image-path="' + photo + '"]');
  await expect(thumb).toBeFocused();
  await thumb.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(thumb).toBeFocused();
}
async function documentViewer(page: Page, host: AttachmentHost) {
  await treeItem(page, note).click();
  const doc = page.getByTestId("note-document"),
    rich = doc.getByTestId("markdown-editor").locator(".ProseMirror");
  // The actual note's image comes after 48 paragraphs and loads lazily.
  // Reach its real, already-mounted slot before requiring decoded pixels.
  const slot = rich.getByTestId("image-slot"),
    image = slot.locator("img");
  try {
    await expect(slot).toHaveCount(1);
    await slot.scrollIntoViewIfNeeded();
    await expect(slot).toBeInViewport();
    await expect(image).toBeVisible();
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(() => image.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]))
      .toEqual([1200, 900]);
    expect((await imageIdentity(image, photo)).matches).toBe(true);
  } catch (cause) {
    const startup = await slot
      .evaluateAll((nodes) =>
        nodes.slice(0, 2).map((el) => {
          const img = el.querySelector("img");
          const slotRect = el.getBoundingClientRect(),
            rect = img?.getBoundingClientRect();
          const src = img?.getAttribute("src");
          const kind = el.getAttribute("data-image-error-kind");
          return {
            slotArea: slotRect.width > 0 && slotRect.height > 0,
            viewport: slotRect.top < innerHeight && slotRect.bottom > 0,
            img: !!img,
            area: !!rect && rect.width > 0 && rect.height > 0,
            hidden: img?.hidden ?? null,
            lazy: img?.loading === "lazy",
            complete: img?.complete ?? null,
            width: img?.naturalWidth ?? null,
            height: img?.naturalHeight ?? null,
            source: src?.startsWith("blob:")
              ? "blob"
              : src?.startsWith("/")
                ? "root-relative"
                : src
                  ? "other"
                  : "absent",
            errorKind: kind === "not-found" || kind === "undisplayable" ? kind : kind ? "other" : "none",
          };
        }),
      )
      .catch(() => []);
    await test
      .info()
      .attach("B10-long-note-inline-image", {
        contentType: "application/json",
        body: JSON.stringify({ host, startup }),
      })
      .catch(() => {});
    throw cause;
  }
  const savedDom = await rich.elementHandle();
  const savedImage = await image.boundingBox();
  const imageDom = await savedDom?.$('[data-testid="image-slot"] img').catch(() => null);
  type Phase =
    | "before-right-click"
    | "after-right-click"
    | "viewer-requested"
    | "viewer-visible"
    | "escape-sent"
    | "viewer-closed";
  // Inspect only the existing synthetic document and scroll owners; no DOM
  // text, classes, URLs, user paths, screenshots or protocol/event logs.
  const readPosition = () =>
    imageDom
      ? imageDom
          .evaluate((img) => {
            const bounded = (n: number) => (Number.isFinite(n) && Math.abs(n) <= 1_000_000 ? n : null);
            const rect = img.getBoundingClientRect();
            const doc = img.ownerDocument;
            const editor = img.closest(".ProseMirror");
            let active = doc.activeElement;
            while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
            const focus = !active
              ? "none"
              : active === editor
                ? "rich"
                : editor?.contains(active)
                  ? "inside-rich"
                  : active.closest('[role="menu"]')
                    ? "menu"
                    : active.closest('[data-testid="notes-image-viewer"]')
                      ? "viewer"
                      : "other";
            const scrollOwners = [];
            let node: Element | null = img.parentElement;
            for (let depth = 0; node && depth < 24; depth++) {
              if (node.scrollHeight > node.clientHeight + 1 || node.scrollTop !== 0 || node === doc.scrollingElement) {
                const owner =
                  node === doc.scrollingElement
                    ? "root"
                    : node === doc.body
                      ? "body"
                      : node.matches(".ProseMirror")
                        ? "rich"
                        : node.matches("[data-ok-editor]")
                          ? "editor-scope"
                          : node.matches('[data-testid="markdown-editor"]')
                            ? "markdown"
                            : node.matches('[data-testid="note-document"]')
                              ? "document-area"
                              : node.matches('[data-testid="editor-scroll-container"]')
                                ? "declared-editor-scroll"
                                : "other";
                scrollOwners.push({
                  depth,
                  owner,
                  top: bounded(node.scrollTop),
                  y: bounded(node.getBoundingClientRect().y),
                  height: bounded(node.clientHeight),
                  scrollHeight: bounded(node.scrollHeight),
                });
              }
              const root = node.getRootNode();
              node = node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
            }
            return {
              connected: img.isConnected,
              imageY: bounded(rect.y),
              imageWidth: bounded(rect.width),
              imageHeight: bounded(rect.height),
              focus,
              ownerHandoff: {
                matchesDocument: Boolean(
                  editor?.closest('[data-testid="note-document"]')?.closest('[data-testid="notes-module"]'),
                ),
                declaredOwnerTop:
                  editor?.closest<HTMLElement>('[data-testid="editor-scroll-container"]')?.scrollTop ?? null,
                originExplicitlyCovered: Boolean(editor?.closest('[hidden], [inert], [aria-hidden="true"]')),
                viewerOpen: Boolean(doc.querySelector('dialog[data-testid="notes-image-viewer"][open]')),
                viewerClosing: Boolean(doc.querySelector('dialog[data-testid="notes-image-viewer"][data-closing]')),
              },
              scrollOwners,
            };
          })
          .catch(() => null)
      : Promise.resolve(null);
  type Position = Awaited<ReturnType<typeof readPosition>>;
  const positions: { phase: Phase; state: Position }[] = [];
  const sample = async (phase: Phase) => positions.push({ phase, state: await readPosition() });
  const tabs = page.getByTestId("document-tabs");
  const count = await tabs.getByRole("tab").count();
  await sample("before-right-click");
  const dialog = page.getByTestId("notes-image-viewer");
  const watchCloseBoundary = () =>
    dialog
      .evaluateHandle((node, editor) => {
        if (!(node instanceof HTMLDialogElement) || !(editor instanceof HTMLElement)) return null;
        const owner = editor.closest<HTMLElement>('[data-testid="editor-scroll-container"]');
        if (!owner || !owner.contains(editor)) return null;
        const doc = editor.ownerDocument;
        type Phase =
          | "attached"
          | "native-close-before"
          | "native-close-after"
          | "editor-focus-before"
          | "editor-focus-after"
          | "focus-in"
          | "owner-scroll"
          | "selection-change";
        const rows: {
          phase: Phase;
          sameOwner: boolean;
          connected: boolean;
          top: number | null;
          open: boolean;
          focus: "rich" | "inside-rich" | "viewer" | "other" | "none";
          selection: "editor" | "outside" | "mixed" | "none";
        }[] = [];
        let overflow = false;
        const sample = (phase: Phase) => {
          try {
            if (rows.length >= 24) {
              overflow = true;
              return;
            }
            let active = doc.activeElement;
            while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
            const s = doc.getSelection();
            const anchor = s?.anchorNode,
              head = s?.focusNode;
            const inAnchor = Boolean(anchor && editor.contains(anchor)),
              inHead = Boolean(head && editor.contains(head));
            const top = owner.scrollTop;
            rows.push({
              phase,
              sameOwner: editor.closest('[data-testid="editor-scroll-container"]') === owner,
              connected: owner.isConnected && editor.isConnected,
              top: Number.isFinite(top) && Math.abs(top) <= 1_000_000 ? top : null,
              open: node.open,
              focus: !active
                ? "none"
                : active === editor
                  ? "rich"
                  : editor.contains(active)
                    ? "inside-rich"
                    : node.contains(active)
                      ? "viewer"
                      : "other",
              selection:
                !anchor || !head ? "none" : inAnchor && inHead ? "editor" : inAnchor || inHead ? "mixed" : "outside",
            });
          } catch {
            /* optional evidence cannot change the original action */
          }
        };
        // Scope the call-through to these two actual fixture instances; do not
        // patch a prototype, delay native close, or replace any browser action.
        const close = node.close,
          focus = editor.focus;
        const ownClose = Object.getOwnPropertyDescriptor(node, "close");
        const ownFocus = Object.getOwnPropertyDescriptor(editor, "focus");
        const closeCall = function (this: HTMLDialogElement, ...args: Parameters<HTMLDialogElement["close"]>) {
          sample("native-close-before");
          try {
            return close.apply(this, args);
          } finally {
            sample("native-close-after");
          }
        };
        const focusCall = function (this: HTMLElement, ...args: Parameters<HTMLElement["focus"]>) {
          sample("editor-focus-before");
          try {
            return focus.apply(this, args);
          } finally {
            sample("editor-focus-after");
          }
        };
        const onFocus = () => sample("focus-in");
        const onScroll = () => sample("owner-scroll");
        const onSelection = () => sample("selection-change");
        const dispose = () => {
          doc.removeEventListener("focusin", onFocus, true);
          doc.removeEventListener("selectionchange", onSelection);
          owner.removeEventListener("scroll", onScroll);
          if (node.close === closeCall) {
            if (ownClose) Object.defineProperty(node, "close", ownClose);
            else Reflect.deleteProperty(node, "close");
          }
          if (editor.focus === focusCall) {
            if (ownFocus) Object.defineProperty(editor, "focus", ownFocus);
            else Reflect.deleteProperty(editor, "focus");
          }
        };
        try {
          Object.defineProperty(node, "close", { configurable: true, writable: true, value: closeCall });
          Object.defineProperty(editor, "focus", { configurable: true, writable: true, value: focusCall });
          doc.addEventListener("focusin", onFocus, true);
          doc.addEventListener("selectionchange", onSelection);
          owner.addEventListener("scroll", onScroll, { passive: true });
          sample("attached");
          return { read: () => ({ protocol: 1, rows: [...rows], overflow }), dispose };
        } catch {
          dispose();
          return null;
        }
      }, savedDom)
      .catch(() => null);
  let boundary: Awaited<ReturnType<typeof watchCloseBoundary>> = null;
  let reopened: Awaited<ReturnType<typeof image.boundingBox>> = null;
  let originalConnected: boolean | null = null;
  try {
    await image.click({ button: "right" });
    await sample("after-right-click");
    await page
      .getByRole("menu", { name: "资源操作：" + photo })
      .getByRole("menuitem", { name: "打开", exact: true })
      .click();
    await sample("viewer-requested");
    await expect(dialog).toBeVisible();
    await expect
      .poll(() => dialog.getByTestId("file-image").evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBe(1200);
    await sample("viewer-visible");
    await expect(tabs.getByRole("tab")).toHaveCount(count);
    await expect(tabs.getByRole("tab", { name: "B10-原文", exact: true })).toHaveAttribute("aria-selected", "true");
    boundary = await watchCloseBoundary();
    await page.keyboard.press("Escape");
    await sample("escape-sent");
    await expect(dialog).not.toBeVisible();
    originalConnected = await savedDom!.evaluate((el) => el.isConnected);
    expect(originalConnected).toBe(true);
    reopened = await image.boundingBox();
    await sample("viewer-closed");
    expect(Math.abs(reopened!.y - savedImage!.y)).toBeLessThanOrEqual(2);
    await expect(rich).toBeFocused();
  } catch (failure) {
    const positionY = (n: number | undefined) =>
      n !== undefined && Number.isFinite(n) && Math.abs(n) <= 1_000_000 ? n : null;
    await test
      .info()
      .attach("B10-inline-image-scroll-return", {
        contentType: "application/json",
        body: JSON.stringify({
          host,
          savedY: positionY(savedImage?.y),
          reopenedY: positionY(reopened?.y),
          originalConnected,
          positions,
        }),
      })
      .catch(() => {});
    const facts = await boundary?.evaluate((watch) => watch?.read() ?? null).catch(() => null);
    if (facts)
      await test
        .info()
        .attach("B10-inline-image-close-boundary", {
          contentType: "application/json",
          body: JSON.stringify({ host, ...facts }),
        })
        .catch(() => {});
    throw failure;
  } finally {
    await boundary?.evaluate((watch) => watch?.dispose()).catch(() => {});
    await boundary?.dispose().catch(() => {});
    await imageDom?.dispose().catch(() => {});
  }
  // The same actual link opens again, without changing document/scroll/draft or adding a tab.
  await image.click({ button: "right" });
  await page
    .getByRole("menu", { name: "资源操作：" + photo })
    .getByRole("menuitem", { name: "打开", exact: true })
    .click();
  await expect(dialog).toBeVisible();
  await expect(tabs.getByRole("tab")).toHaveCount(count);
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(rich).toBeFocused();
  expect(await savedDom!.evaluate((el) => el.isConnected)).toBe(true);
  await savedDom!.dispose();
}
test("B10 照片信息侧栏与脚本定位，真实桌面和独立 Web 只用合成静态文件", async () => {
  test.setTimeout(150_000);
  const desktop = await openOwnedApp({}, withPluginChoices({ notes: true }, prepare));
  try {
    const resize = async (width: number, height: number) => {
      await desktop.app.evaluate(
        ({ BrowserWindow }, [width, height]) => {
          const win = BrowserWindow.getAllWindows()[0]!;
          win.setMinimumSize(320, 500);
          win.setContentSize(width, height);
        },
        [width, height] as const,
      );
      await expect.poll(() => desktop.page.evaluate(() => innerWidth)).toBe(width);
    };
    await resize(1280, 850);
    await enter(desktop.page);
    await viewer(desktop.page, resize, "desktop");
    await documentViewer(desktop.page, "desktop");
    // Keep the real renderer→preload→native host path, but never open or execute the ordinary .cmd fixture.
    await desktop.app.evaluate(({ shell }) => {
      const events: string[] = [];
      Object.assign(globalThis, { __b10HostActions: events });
      shell.showItemInFolder = (target) => {
        events.push("reveal:" + target.split(/[\\/]/).at(-1));
      };
      let nativeAttempts = 0;
      shell.openPath = async (target) => {
        events.push("open:" + target.split(/[\\/]/).at(-1));
        return ++nativeAttempts === 1 ? "B10 fixture refuses first external open" : "";
      };
    });
    await treeItem(desktop.page, script).click();
    const center = desktop.page.getByTestId("file-unknown");
    await expect(center).toBeVisible();
    await expect(center).toContainText(script);
    const action = center.getByRole("button", { name: "在系统文件管理器中显示", exact: true });
    await expect(action).toHaveCount(1);
    await expect(
      desktop.page.locator(
        '[data-testid="file-toolbar"] [data-testid="file-open-external"], [data-testid="file-size-footer"]',
      ),
    ).toHaveCount(0);
    await action.click();
    await expect
      .poll(() =>
        desktop.app.evaluate(() => (globalThis as typeof globalThis & { __b10HostActions: string[] }).__b10HostActions),
      )
      .toEqual(["reveal:" + script]);
    await treeItem(desktop.page, zip).click();
    const archive = desktop.page.getByTestId("file-unknown");
    await expect(archive.getByRole("button", { name: "用系统应用打开", exact: true })).toHaveCount(1);
    const archiveAction = archive.getByRole("button", { name: "用系统应用打开", exact: true });
    await archiveAction.focus();
    await expect(archiveAction).toBeFocused();
    await archiveAction.press("Enter");
    await expect
      .poll(() =>
        desktop.app.evaluate(() => (globalThis as typeof globalThis & { __b10HostActions: string[] }).__b10HostActions),
      )
      .toEqual(["reveal:" + script, "open:" + zip]);
    await expect(desktop.page.getByText("无法打开", { exact: true })).toBeVisible();
    await archiveAction.press("Enter");
    await expect(desktop.page.getByText("已交给系统应用打开", { exact: true })).toBeVisible();
    await treeItem(desktop.page, tar).click();
    const tarCenter = desktop.page.getByTestId("file-unknown");
    const tarReveal = tarCenter.getByRole("button", { name: "在系统文件管理器中显示", exact: true });
    await expect(tarReveal).toHaveCount(1);
    await tarReveal.focus();
    await tarReveal.press("Enter");
    await expect
      .poll(() =>
        desktop.app.evaluate(() => (globalThis as typeof globalThis & { __b10HostActions: string[] }).__b10HostActions),
      )
      .toEqual(["reveal:" + script, "open:" + zip, "open:" + zip, "reveal:" + tar]);
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "B10 静态图片夹具");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({ viewport: { width: 1280, height: 850 }, reducedMotion: "reduce" });
      await connectWebWorkbench(web, access.link);
      await enter(web);
      await viewer(web, (width, height) => web.setViewportSize({ width, height }), "web");
      await documentViewer(web, "web");
      await treeItem(web, script).click();
      const empty = web.getByTestId("file-unknown");
      await expect(empty).toBeVisible();
      await expect(empty.getByRole("button", { name: "复制相对路径", exact: true })).toBeVisible();
      await expect(web.getByTestId("file-open-external")).toHaveCount(0);
      await web.evaluate(() => {
        const writes: string[] = [];
        Object.assign(window, { __b10RelativeWrites: writes });
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: async (value: string) => {
              writes.push(value);
            },
            write: async (items: ClipboardItem[]) => {
              writes.push(await (await items[0]!.getType("text/plain")).text());
            },
          },
        });
      });
      for (const file of [script, zip, tar]) {
        await treeItem(web, file).click();
        const copy = web.getByTestId("file-unknown").getByRole("button", { name: "复制相对路径", exact: true });
        await expect(copy).toHaveCount(1);
        await expect(web.getByTestId("file-open-external")).toHaveCount(0);
        await copy.focus();
        await copy.press("Enter");
        await expect
          .poll(() =>
            web.evaluate(() => (window as unknown as { __b10RelativeWrites: string[] }).__b10RelativeWrites.length),
          )
          .toBe([script, zip, tar].indexOf(file) + 1);
      }
      expect(
        await web.evaluate(() => (window as unknown as { __b10RelativeWrites: string[] }).__b10RelativeWrites),
      ).toEqual([script, zip, tar]);
    } finally {
      await browser.close();
    }
    expect(readFileSync(path.join(desktop.vault, photo), "utf8")).toBe(graphic);
    expect(readFileSync(path.join(desktop.vault, script), "utf8")).toBe(scriptText);
    expect(readFileSync(path.join(desktop.vault, note), "utf8")).toBe(noteText);
    expect(readFileSync(path.join(desktop.vault, zip))).toEqual(zipBytes);
    expect(readFileSync(path.join(desktop.vault, tar))).toEqual(tarBytes);
  } finally {
    await desktop.close();
  }
});

async function delayedNativeDocumentViewer(page: Page, host: AttachmentHost) {
  await treeItem(page, pendingNote).click();
  const rich = page.getByTestId("note-document").getByTestId("markdown-editor").locator(".ProseMirror");
  const slots = rich.getByTestId("image-slot");
  const imgs = slots.locator("img");
  await expect(imgs).toHaveCount(2);
  // Inline assets are intentionally loaded lazily. Bring each actual slot into view before decoding it.
  await slots.nth(0).scrollIntoViewIfNeeded();
  await expect.poll(() => imgs.nth(0).evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1200);
  // Native bare images use the real root-relative asset href; only the
  // independent browser host materializes a blob with a resolved vault path.
  const sourceKind = host === "web" ? "blob" : "root-relative";
  try {
    await expect
      .poll(() => imageIdentity(imgs.nth(0), photo))
      .toEqual({ sourceKind, matches: true, width: 1200, height: 900 });
  } catch (failure) {
    await observeFirstB10Failure(page, host, "inline-first-identity").catch(() => undefined);
    throw failure;
  }
  await slots.nth(1).scrollIntoViewIfNeeded();
  await expect.poll(() => imgs.nth(1).evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(640);
  try {
    await expect
      .poll(() => imageIdentity(imgs.nth(1), second))
      .toEqual({ sourceKind, matches: true, width: 640, height: 480 });
  } catch (failure) {
    await observeFirstB10Failure(page, host, "inline-second-identity").catch(() => undefined);
    throw failure;
  }
  const tabCount = await page.getByTestId("document-tabs").getByRole("tab").count();
  let waiting = 0,
    delivered = 0,
    release = () => {};
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const match = "**/api/v1/call";
  const route = async (r: import("@playwright/test").Route) => {
    const data = r.request().postDataJSON() as { capability?: string; input?: { path?: string } } | null;
    if (data?.capability !== "vault.readBinary" || data.input?.path !== photo) return r.continue();
    if (waiting) return r.continue();
    const response = await r.fetch();
    waiting++;
    await hold;
    await r.fulfill({ response });
    delivered++;
  };
  await page.route(match, route);
  const openImage = async (index: number, name: string) => {
    await imgs.nth(index).click({ button: "right" });
    const open = page
      .getByRole("menu", { name: "资源操作：" + name })
      .getByRole("menuitem", { name: "打开", exact: true });
    await open.focus();
    await open.press("Enter");
  };
  const dialog = page.getByTestId("notes-image-viewer");
  try {
    await openImage(0, photo);
    await expect(dialog).toBeVisible();
    await expect.poll(() => waiting).toBe(1);
    await expect(dialog.getByTestId("notes-image-surface").getByRole("status")).toContainText("正在读取");
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(rich).toBeFocused();
    await openImage(1, second);
    await expect(dialog).toBeVisible();
    await expect
      .poll(() => dialog.getByTestId("file-image").evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBe(640);
    release();
    await expect.poll(() => delivered).toBe(1);
    await expect(dialog.getByTestId("file-image")).toHaveAttribute("alt", second);
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await expect(page.getByTestId("document-tabs").getByRole("tab")).toHaveCount(tabCount);
    const close = dialog.getByRole("button", { name: "关闭", exact: true });
    await close.focus();
    await close.press("Enter");
    await expect(dialog).not.toBeVisible();
    await expect(rich).toBeFocused();
  } finally {
    release();
    await page.unroute(match, route);
  }
}

test("B10 原文图片在途读取后关闭并换图：真实桌面与独立 Web 保持原编辑位置", async () => {
  test.setTimeout(150_000);
  const desktop = await openOwnedApp({}, withPluginChoices({ notes: true }, prepare));
  try {
    await enter(desktop.page);
    await delayedNativeDocumentViewer(desktop.page, "desktop");
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "B10 普通在途图");
    const browser = await chromium.launch();
    try {
      const web = await browser.newPage({ viewport: { width: 1280, height: 850 }, reducedMotion: "reduce" });
      await connectWebWorkbench(web, access.link);
      await enter(web);
      await delayedNativeDocumentViewer(web, "web");
    } finally {
      await browser.close();
    }
    expect(readFileSync(path.join(desktop.vault, pendingNote), "utf8")).toBe(pendingNoteText);
    expect(readFileSync(path.join(desktop.vault, photo), "utf8")).toBe(graphic);
    expect(readFileSync(path.join(desktop.vault, second), "utf8")).toBe(secondGraphic);
  } finally {
    await desktop.close();
  }
});
