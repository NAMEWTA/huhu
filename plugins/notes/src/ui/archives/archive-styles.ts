import type { notesFeature } from "../notes-feature-intent.js";
import { a } from "./i18n.js";

type Style = { link: HTMLLinkElement; href: string; nonce: string };

function localAsset(link: HTMLLinkElement): boolean {
  if (link.rel !== "stylesheet" || link.hasAttribute("data-huhu-style-slot")) return false;
  const page = new URL(document.URL);
  if (!["http:", "https:", "huhu-app:"].includes(page.protocol)) return false;
  if (page.protocol === "huhu-app:" && page.host !== "workbench") return false;
  const url = new URL(link.href);
  return (
    url.protocol === page.protocol &&
    url.host === page.host &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash &&
    /^\/assets\/[A-Za-z0-9_.-]+\.css$/.test(url.pathname)
  );
}

function current({ link, href, nonce }: Style) {
  return link.parentNode === document.head && link.href === href && (link.nonce ?? "") === nonce && localAsset(link);
}

function applied(style: Style) {
  return current(style) && !!style.link.sheet && !style.link.sheet.disabled;
}

function restore(style: Style) {
  const previous = style.link;
  if (!current(style) || previous.sheet) return false;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.crossOrigin = "";
  if (style.nonce) link.nonce = style.nonce;
  link.href = style.href;
  return new Promise<boolean>((resolve) => {
    const settled = (event: Event) => {
      link.removeEventListener("load", settled);
      link.removeEventListener("error", settled);
      resolve(event.type === "load" && applied(style));
    };
    link.addEventListener("load", settled);
    link.addEventListener("error", settled);
    previous.replaceWith(link);
    style.link = link;
  });
}

// Vite appends all preload links synchronously, waits for every stylesheet, then
// leaves even failed URLs in its seen map. Capture only this import's additions.
// Never infer a URL from an error or adopt an earlier / concurrent feature's link.
export function withArchiveStyles<M extends object>(assets: ReturnType<typeof notesFeature<M>>) {
  let missing: Style[] = [];
  let pending: Promise<M> | undefined;
  async function load() {
    if (missing.length) {
      const results = await Promise.allSettled(missing.map(restore));
      missing = missing.filter((style, index) => {
        const result = results[index];
        return result?.status !== "fulfilled" || !result.value || !applied(style);
      });
      if (missing.length) throw new Error(a.stylesFailed);
    }
    if (typeof document === "undefined") return assets.load();
    const head = document.head;
    const last = head.lastElementChild;
    const request = assets.load();
    const added: Style[] = [];
    for (let node = last ? last.nextElementSibling : head.firstElementChild; node; node = node.nextElementSibling) {
      if (node instanceof HTMLLinkElement && localAsset(node)) {
        added.push({ link: node, href: node.href, nonce: node.nonce ?? "" });
      }
    }
    try {
      return await request;
    } catch (reason) {
      missing = added.filter((style) => !applied(style));
      if (missing.length) throw new Error(a.stylesFailed, { cause: reason });
      throw reason;
    }
  }
  return {
    ...assets,
    load() {
      return (pending ??= load().finally(() => {
        pending = undefined;
      }));
    },
  };
}
