import { createHash } from "node:crypto";
import { accessSync, constants, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

export const RENDERER_MANIFEST = "renderer-assets.json";
export const FIRST_PAINT = "appearance-init.js";
export type RendererHost = "desktop" | "web";
export type RendererAsset = { size: number; sha256: string; shared: boolean; required: boolean };
export type RendererManifest = { format: 1; host: RendererHost; entry: string; files: Record<string, RendererAsset> };

const assetFolders = new Set(["assets", "cmaps", "standard_fonts", "wasm"]);
export function validRendererAssetName(name: string, host: RendererHost): boolean {
  if (name === `${host}.html` || name === FIRST_PAINT) return true;
  if (name.endsWith(".map") || /[\\?#%\p{Cc}]/u.test(name)) return false;
  const parts = name.split("/");
  if (parts.some((part) => !part || part === "." || part === ".." || part.includes(":"))) return false;
  return (
    (parts.length >= 2 && assetFolders.has(parts[0]!)) ||
    /^api\/local-emoji\/(?:en|zh)\/(?:data|messages)\.json$/.test(name)
  );
}

export function rendererRequestName(pathname: string): string | undefined {
  if (!pathname.startsWith("/") || pathname.startsWith("//")) return undefined;
  try {
    const parts = pathname.slice(1).split("/").map(decodeURIComponent);
    if (parts.some((part) => !part || part === "." || part === ".." || /[/\\?#%\p{Cc}]/u.test(part))) return undefined;
    return parts.join("/");
  } catch {
    return undefined;
  }
}

export const rendererDigest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export function parseRendererManifest(value: unknown, host: RendererHost): RendererManifest {
  const invalid = () => new Error(`Invalid ${host} renderer manifest`);
  if (!value || typeof value !== "object") throw invalid();
  const v = value as Partial<RendererManifest>;
  if (
    v.format !== 1 ||
    v.host !== host ||
    v.entry !== `${host}.html` ||
    !v.files ||
    typeof v.files !== "object" ||
    Array.isArray(v.files)
  )
    throw invalid();
  const files: Record<string, RendererAsset> = Object.create(null);
  for (const [name, file] of Object.entries(v.files)) {
    if (
      !validRendererAssetName(name, host) ||
      !file ||
      !Number.isSafeInteger(file.size) ||
      file.size < 0 ||
      !/^[0-9a-f]{64}$/.test(file.sha256) ||
      typeof file.required !== "boolean" ||
      typeof file.shared !== "boolean"
    )
      throw invalid();
    files[name] = { size: file.size, sha256: file.sha256, required: file.required, shared: file.shared };
  }
  const entry = files[v.entry];
  if (!entry?.required || entry.shared || !files[FIRST_PAINT]?.required) throw invalid();
  return { format: 1, host, entry: v.entry, files };
}

/** Only actual files of the chosen asset root can satisfy a declared path. */
export function rendererAssetFile(root: string, name: string, expected?: RendererAsset): string {
  const base = realpathSync(root);
  const file = path.resolve(base, ...name.split("/"));
  const actual = realpathSync(file);
  const rel = path.relative(base, actual);
  if (
    !rel ||
    rel.startsWith(`..${path.sep}`) ||
    rel === ".." ||
    path.isAbsolute(rel) ||
    path.relative(file, actual) !== ""
  )
    throw new Error(`Invalid renderer file: ${name}`);
  const stat = statSync(actual);
  if (!stat.isFile() || (expected && stat.size !== expected.size))
    throw new Error(`Missing or changed renderer file: ${name}`);
  accessSync(actual, constants.R_OK);
  return actual;
}

export function loadRendererManifest(root: string, host: RendererHost): RendererManifest {
  return parseRendererManifest(JSON.parse(readFileSync(rendererAssetFile(root, RENDERER_MANIFEST), "utf8")), host);
}

/** Generated HTML is read as build evidence, not used as an arbitrary asset allowlist. */
export function rendererHtmlReferences(html: string): { files: string[]; module: boolean; firstPaint: boolean } {
  const files = new Set<string>();
  let module = false;
  let firstPaint = false;
  for (const [, element, source] of html.matchAll(/<!--[\s\S]*?-->|<(script|link)\b([^<>]*)>/gi)) {
    if (!element || source === undefined) continue;
    const attrs = new Map<string, string>();
    for (const [, name, dq, sq, bare] of source.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g))
      attrs.set(name!.toLowerCase(), dq ?? sq ?? bare ?? "");
    const script = element.toLowerCase() === "script";
    const link =
      !script &&
      attrs
        .get("rel")
        ?.toLowerCase()
        .split(/\s+/)
        .some((rel) => ["stylesheet", "modulepreload", "preload", "icon"].includes(rel));
    if (!script && !link) continue;
    const ref = attrs.get(script ? "src" : "href");
    if (!ref) throw new Error("Missing external renderer resource");
    const origin = "https://renderer.invalid";
    const url = new URL(ref, `${origin}/`);
    const name = rendererRequestName(url.pathname);
    if (url.origin !== origin || !name) throw new Error("Renderer resource must be same-origin");
    files.add(name);
    if (script) {
      if (attrs.get("type") === "module") module = true;
      if (name === FIRST_PAINT && !attrs.has("type") && !attrs.has("async") && !attrs.has("defer")) firstPaint = true;
    }
  }
  return { files: [...files], module, firstPaint };
}

export function verifyRendererEntry(root: string, manifest: RendererManifest): void {
  for (const [name, expected] of Object.entries(manifest.files)) {
    const file = rendererAssetFile(root, name, expected);
    if (name !== manifest.entry && expected.required && rendererDigest(readFileSync(file)) !== expected.sha256)
      throw new Error(`Renderer entry dependency changed: ${name}`);
  }
  const entry = readFileSync(rendererAssetFile(root, manifest.entry, manifest.files[manifest.entry]));
  if (rendererDigest(entry) !== manifest.files[manifest.entry]!.sha256) throw new Error("Renderer entry changed");
  const refs = rendererHtmlReferences(entry.toString("utf8"));
  if (!refs.module || !refs.firstPaint || refs.files.some((name) => !manifest.files[name]?.required))
    throw new Error("Renderer entry resources do not match manifest");
}
