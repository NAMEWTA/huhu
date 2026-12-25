export type RendererStyleSlot = readonly [order: number, href: string];
type Entry = { link: HTMLLinkElement; href: string; ready: Promise<void> };
const scopes = new WeakMap<Document, Map<number, Entry>>();
const anchorSelector = 'meta[name="huhu-workbench-styles-end"]';
/** Install immutable, same-origin production CSS in source order, irrespective of
 * network completion or which screen appeared first. No inline text or copies. */
export function ensureRendererStyles(slots: readonly RendererStyleSlot[], doc = document): Promise<void> {
  const anchor = doc.head.querySelector(anchorSelector);
  if (!anchor) return Promise.reject(new Error("缺少工作台样式位置"));
  let scope = scopes.get(doc);
  if (!scope) {
    scope = new Map();
    scopes.set(doc, scope);
  }
  const entries = scope;
  const install = ([order, href]: RendererStyleSlot): Promise<void> => {
    const base = new URL(doc.baseURI);
    const url = new URL(href, base);
    if (!Number.isSafeInteger(order) || url.protocol !== base.protocol || url.host !== base.host) {
      return Promise.reject(new Error("工作台样式位置不正确"));
    }
    const prior = entries.get(order);
    if (prior) {
      if (prior.href !== url.href) return Promise.reject(new Error("工作台样式次序冲突"));
      return prior.ready;
    }
    const link = doc.createElement("link");
    link.rel = "stylesheet";
    link.href = url.href;
    link.dataset.huhuStyleSlot = String(order);
    let resolve!: () => void;
    let reject!: (cause: Error) => void;
    const ready = new Promise<void>((ok, no) => {
      resolve = ok;
      reject = no;
    });
    const entry = { link, href: url.href, ready };
    entries.set(order, entry);
    const cleanup = () => {
      link.onload = null;
      link.onerror = null;
    };
    const failed = () => {
      cleanup();
      if (entries.get(order) === entry) entries.delete(order);
      link.remove();
      reject(new Error("工作台样式暂不可用"));
    };
    link.onload = () => {
      cleanup();
      resolve();
    };
    link.onerror = failed;
    const next = [...entries].filter(([slot]) => slot > order).sort((a, b) => a[0] - b[0])[0]?.[1].link;
    try {
      doc.head.insertBefore(link, next ?? anchor);
    } catch {
      failed();
    }
    return ready;
  };
  return Promise.all(slots.map(install)).then(() => undefined);
}
