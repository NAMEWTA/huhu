export type RendererStyleSlot = readonly [order: number, href: string];
type Entry = { link: HTMLLinkElement; href: string; ready: Promise<void> };
// Only immutable stylesheet identities live here, not a vault, endpoint or session.
// A retained document/anchor must share pending promises across Vite module replacements.
const scopeKey = Symbol.for("huhu.renderer-style-slots.v1");
type Anchor = HTMLMetaElement & { [scopeKey]?: Map<number, Entry> };
const anchorSelector = 'meta[name="huhu-workbench-styles-end"]';

function sameStyle(actual: string, expected: URL): boolean {
  if (actual === expected.href) return true;
  if (!import.meta.hot) return false;
  const a = new URL(actual),
    b = new URL(expected);
  // Only Vite's timestamp on the very same immutable source may change during HMR.
  for (const u of [a, b])
    if (u.searchParams.has("t") && /^\d+$/.test(u.searchParams.get("t") ?? "")) u.searchParams.delete("t");
  return a.href === b.href;
}
export function ensureRendererStyles(slots: readonly RendererStyleSlot[], doc = document): Promise<void> {
  const anchor = doc.head.querySelector<Anchor>(anchorSelector);
  if (!anchor) return Promise.reject(new Error("缺少工作台样式位置"));
  let base: URL;
  try {
    const origin = new URL(doc.URL);
    base = new URL(doc.baseURI);
    if (
      !["http:", "https:", "huhu-app:"].includes(origin.protocol) ||
      base.protocol !== origin.protocol ||
      base.host !== origin.host ||
      (origin.protocol === "huhu-app:" && origin.host !== "workbench") ||
      base.username ||
      base.password
    )
      throw Error();
  } catch {
    return Promise.reject(new Error("工作台样式来源不正确"));
  }
  let scope = anchor[scopeKey];
  if (!scope) {
    // Build emits the marker after all native entry styles. Vite dev may inject
    // the real entry CSS as a <style> after parsing; honor that same ordering once.
    const staticSheets = doc.head.querySelectorAll('style,link[rel~="stylesheet"]:not([data-huhu-style-slot])');
    const last = staticSheets[staticSheets.length - 1];
    if (last && anchor.compareDocumentPosition(last) & Node.DOCUMENT_POSITION_FOLLOWING) last.after(anchor);
    scope = new Map();
    anchor[scopeKey] = scope;
  }
  const entries = scope;
  function install([order, href]: RendererStyleSlot): Promise<void> {
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      return Promise.reject(new Error("工作台样式位置不正确"));
    }
    if (
      !Number.isSafeInteger(order) ||
      url.protocol !== base.protocol ||
      url.host !== base.host ||
      url.username ||
      url.password
    )
      return Promise.reject(new Error("工作台样式位置不正确"));
    const prior = entries.get(order);
    if (prior && !sameStyle(prior.href, url)) return Promise.reject(new Error("工作台样式次序冲突"));
    if (prior?.link.parentNode === doc.head && sameStyle(prior.link.href, url)) return prior.ready;
    // HMR may replace the native link itself. Adopt its confirmed same-owner link,
    // never install a second active copy, and never silently adopt a foreign URL.
    const existing = [
      ...doc.head.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][data-huhu-style-slot]'),
    ].filter((link) => Number(link.dataset.huhuStyleSlot) === order);
    if (existing.length > 1 || (existing[0] && !sameStyle(existing[0].href, url)))
      return Promise.reject(new Error("工作台样式次序冲突"));
    const link = existing[0] ?? doc.createElement("link");
    if (existing[0]?.sheet && !existing[0].sheet.disabled) {
      const ready = Promise.resolve();
      entries.set(order, { link, href: url.href, ready });
      return ready;
    }
    let resolve!: () => void, reject!: (error: Error) => void;
    const ready = new Promise<void>((ok, no) => {
      resolve = ok;
      reject = no;
    });
    const entry = { link, href: url.href, ready };
    entries.set(order, entry);
    const cleanup = () => {
      link.removeEventListener("load", done);
      link.removeEventListener("error", failed);
    };
    const done = () => {
      cleanup();
      resolve();
    };
    const failed = () => {
      cleanup();
      if (entries.get(order) === entry) entries.delete(order);
      link.remove();
      reject(new Error("工作台样式暂不可用"));
    };
    link.addEventListener("load", done);
    link.addEventListener("error", failed);
    if (!existing[0]) {
      link.rel = "stylesheet";
      link.href = url.href;
      link.dataset.huhuStyleSlot = String(order);
      const next = [...entries]
        .filter(([n, item]) => n > order && item.link.parentNode === doc.head)
        .sort((a, b) => a[0] - b[0])[0]?.[1].link;
      try {
        doc.head.insertBefore(link, next ?? anchor);
      } catch {
        failed();
      }
    }
    return ready;
  }
  return Promise.all(slots.map(install)).then(() => undefined);
}
