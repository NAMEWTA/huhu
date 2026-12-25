import { expect, type Page } from "@playwright/test";
type Witness = Window & { huhuAccessWitness?: Map<number, HTMLLinkElement> };
const base = [10, 30, 50, 70, 90, 110],
  full = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110];
export async function observeAccessSkin(page: Page, mode: "gate" | "workspace", follow = false) {
  const seen = await page.evaluate((follow) => {
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][data-huhu-style-slot]')];
    const anchor = document.querySelector('meta[name="huhu-workbench-styles-end"]');
    const preloads = new Set(
      [...document.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="style"]')].map((x) => x.href),
    );
    const w = window as Witness;
    const preserved =
      follow && w.huhuAccessWitness
        ? [...w.huhuAccessWitness].every(
            ([n, link]) => links.find((l) => Number(l.dataset.huhuStyleSlot) === n) === link,
          )
        : !follow;
    if (!follow) w.huhuAccessWitness = new Map(links.map((l) => [Number(l.dataset.huhuStyleSlot), l]));
    return {
      preserved,
      order: links.map((l) => Number(l.dataset.huhuStyleSlot)),
      files: links.map((l) => new URL(l.href).pathname.replace(/^\//, "")),
      ready: links.every((l) => Boolean(l.sheet) && l.sheet?.disabled === false),
      beforeAnchor:
        !!anchor && links.every((l) => Boolean(l.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING)),
      preloaded: links.filter((l) => preloads.has(l.href)).map((l) => Number(l.dataset.huhuStyleSlot)),
    };
  }, follow);
  expect(seen.order).toEqual(mode === "gate" ? base : full);
  expect(new Set(seen.files).size).toBe(seen.files.length);
  expect(seen.ready).toBe(true);
  expect(seen.beforeAnchor).toBe(true);
  expect(seen.preloaded).toEqual(base);
  expect(seen.preserved).toBe(true);
  return seen;
}
