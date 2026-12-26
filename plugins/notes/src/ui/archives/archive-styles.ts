import type { notesFeature } from "../notes-feature-intent.js";
import { a } from "./i18n.js";

type Style = { link: HTMLLinkElement; href: string; nonce: string; state: "pending" | "load" | "error" };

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

// Chromium can leave an enabled sheet on a failed request. Capture the event
// before Vite's non-capturing listeners settle the import, including on first use.
function observe(style: Style, finish?: () => void) {
  const { link } = style;
  style.state = "pending";
  function clear() {
    link.removeEventListener("load", settled, true);
    link.removeEventListener("error", settled, true);
  }
  function settled(event: Event) {
    clear();
    style.state = event.type === "load" && applied(style) ? "load" : "error";
    finish?.();
  }
  link.addEventListener("load", settled, true);
  link.addEventListener("error", settled, true);
  return clear;
}

function failed(style: Style) {
  return style.state !== "load" || !applied(style);
}

function restore(style: Style) {
  const previous = style.link;
  if (!current(style)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.crossOrigin = "";
  if (style.nonce) link.nonce = style.nonce;
  link.href = style.href;
  return new Promise<void>((resolve, reject) => {
    style.link = link;
    const clear = observe(style, resolve);
    try {
      previous.replaceWith(link);
    } catch (error) {
      clear();
      style.link = previous;
      reject(error);
    }
  });
}

// Vite appends all preload links synchronously, waits for every stylesheet, then
// leaves even failed URLs in its seen map. Capture only this import's additions.
// Never infer a URL from an error or adopt an earlier / concurrent feature's link.
export function withNotesStyles<M extends object>(assets: ReturnType<typeof notesFeature<M>>, failure: string) {
  let missing: Style[] = [];
  let pending: Promise<M> | undefined;
  async function load() {
    if (missing.length) {
      await Promise.allSettled(missing.map(restore));
      missing = missing.filter(failed);
      if (missing.length) throw new Error(failure);
    }
    if (typeof document === "undefined") return assets.load();
    const head = document.head;
    const last = head.lastElementChild;
    const request = assets.load();
    const added: Style[] = [];
    for (let node = last ? last.nextElementSibling : head.firstElementChild; node; node = node.nextElementSibling) {
      if (node instanceof HTMLLinkElement && localAsset(node)) {
        added.push({ link: node, href: node.href, nonce: node.nonce ?? "", state: "pending" });
      }
    }
    const listeners = added.map((style) => observe(style));
    const [result] = await Promise.allSettled([request]);
    for (const clear of listeners) clear();
    missing = added.filter(failed);
    if (missing.length) {
      throw new Error(failure, result.status === "rejected" ? { cause: result.reason } : undefined);
    }
    if (result.status === "rejected") throw result.reason;
    return result.value;
  }
  const ready = () => !pending && !missing.length && assets.ready();
  return {
    ready,
    peek: () => (ready() ? assets.peek() : undefined),
    load() {
      return (pending ??= load().finally(() => {
        pending = undefined;
      }));
    },
  };
}

export function withArchiveStyles<M extends object>(assets: ReturnType<typeof notesFeature<M>>) {
  return withNotesStyles(assets, a.stylesFailed);
}
