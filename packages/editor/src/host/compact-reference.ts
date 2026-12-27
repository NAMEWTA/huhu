/** The actual catalog is the current, already-authorized projection. A miss is
 * only "not in this projection", never authority to read or create a path. */
export type CompactReferenceStatus = "loading" | "ready" | "unavailable";
export type CompactReferenceResolution =
  | { state: "resolved" | "folder" | "asset"; path: string }
  | { state: "ambiguous"; candidates: readonly string[] }
  | { state: "unresolved" | "loading" | "unavailable" };
export interface CompactReferenceCatalog {
  resolve(target: string): CompactReferenceResolution;
}
const md = /\.(?:md|mdx)$/i;
const leaf = (path: string) => path.split("/").at(-1) ?? "";
const docName = (path: string) => path.replace(md, "");
const indexes = new WeakMap<readonly { path: string }[], CompactReferenceCatalog>();
function append(map: Map<string, string[]>, key: string, path: string) {
  const list = map.get(key);
  if (list) list.push(path);
  else map.set(key, [path]);
}
function resolved(path: string): CompactReferenceResolution {
  return { state: path.endsWith("/") ? "folder" : md.test(path) ? "resolved" : "asset", path };
}
function choose(paths: readonly string[] | undefined): CompactReferenceResolution {
  const items = [...new Set(paths ?? [])].sort();
  return items.length === 1
    ? resolved(items[0]!)
    : items.length > 1
      ? { state: "ambiguous", candidates: items }
      : { state: "unresolved" };
}
const known = (result: CompactReferenceResolution) => result.state !== "unresolved";
export function createCompactReferenceCatalog(pages: readonly { path: string }[]): CompactReferenceCatalog {
  const existing = indexes.get(pages);
  if (existing) return existing;
  const all = new Set(pages.map((p) => p.path));
  const docs = new Map<string, string[]>(),
    names = new Map<string, string[]>(),
    stems = new Map<string, string[]>();
  for (const p of all) {
    if (p.endsWith("/")) continue;
    append(names, leaf(p), p);
    if (md.test(p)) {
      append(docs, docName(p), p);
      append(stems, leaf(docName(p)), p);
    }
  }
  const catalog: CompactReferenceCatalog = {
    resolve(raw) {
      const rooted = raw.startsWith("/");
      const target = (rooted ? raw.slice(1) : raw).trim();
      if (!target) return { state: "unresolved" };
      if (target.endsWith("/")) {
        if (!all.has(target)) return { state: "unresolved" };
        // Pass an authorized file path through navigation even before Notes has loaded its own list.
        const index = choose(docs.get(target + "index"));
        return known(index) ? index : resolved(target);
      }
      if (all.has(target)) return resolved(target);
      // Exact extension means this file, not another extension or a guessed path.
      // A short explicit filename may match one already authorized basename.
      const ext = md.test(target);
      const exact = ext ? ({ state: "unresolved" } as const) : choose(docs.get(target));
      if (known(exact)) return exact;
      if (!ext) {
        const index = choose(docs.get(target + "/index"));
        if (known(index)) return index;
        const legacy = choose(docs.get(target + "/" + leaf(target)));
        if (known(legacy)) return legacy;
        if (all.has(target + "/")) return resolved(target + "/");
      }
      if (rooted || target.includes("/")) return { state: "unresolved" };
      return choose(ext ? names.get(target) : [...(stems.get(target) ?? []), ...(names.get(target) ?? [])]);
    },
  };
  indexes.set(pages, catalog);
  return catalog;
}
export function compactReferenceIncludes(resolution: CompactReferenceResolution, path: string): boolean {
  return "path" in resolution
    ? resolution.path === path
    : resolution.state === "ambiguous" && resolution.candidates.includes(path);
}
