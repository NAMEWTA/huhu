import { randomUUID } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  RENDERER_MANIFEST,
  rendererAssetFile,
  rendererDigest,
  rendererHtmlReferences,
  rendererRequestName,
  validRendererAssetName,
} from "../packages/contracts/src/renderer-assets.ts";

// These exact IDs are Vite/Rolldown's generated runtime modules, not source
// files relative to the host build cwd. Keep every other virtual/non-file ID
// fail-closed until its actual provenance is independently reviewed.
const runtimeVirtualIds = new Set([
  "\0rolldown/runtime.js",
  "\0vite/modulepreload-polyfill.js",
  "\0vite/preload-helper.js",
]);

const runtimeVirtualSources = new Set([...runtimeVirtualIds].map((id) => `virtual:${id.slice(1)}`));
// These adapters are native window entry points, even though their packages also
// export genuinely shared, embedded Web views. Never classify all SSH UI as native.
const desktopOnlySources = new Set([
  "packages/workbench-app/src/desktop-workbench.tsx",
  "plugins/ssh/src/ui/desktop-windows-entry.ts",
]);
const normalizedSource = (name) =>
  name &&
  !name.includes("\0") &&
  !name.includes("\\") &&
  !name.includes(":") &&
  !name.split("/").some((part) => !part || part === "." || part === "..");

export function rendererGraphModuleSource(workspaceRoot, id) {
  if (runtimeVirtualIds.has(id)) return `virtual:${id.slice(1)}`;
  const unverified = () => `unverified-module:${id.replaceAll("\0", "<NUL>")}`;
  const source = id.split("?")[0];
  if (!source || id.includes("\0") || !path.isAbsolute(source)) return unverified();
  try {
    const workspace = realpathSync.native(workspaceRoot);
    const actual = realpathSync.native(source);
    const relative = path.relative(workspace, actual);
    if (path.isAbsolute(relative) || !statSync(actual).isFile()) return unverified();
    const normalized = relative.replaceAll("\\", "/");
    return normalizedSource(normalized) ? normalized : unverified();
  } catch {
    return unverified();
  }
}

export function listRendererFiles(root) {
  const files = [];
  function visit(dir, prefix = "") {
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      const name = prefix + file.name;
      if (file.isDirectory()) visit(path.join(dir, file.name), name + "/");
      else if (file.isFile()) files.push(name);
      else throw new Error(`Unexpected renderer file: ${name}`);
    }
  }
  visit(root);
  return files.sort();
}

function localCssReferences(graphRoot, file) {
  if (!file.endsWith(".css")) return [];
  const css = readFileSync(rendererAssetFile(graphRoot, file), "utf8");
  const refs = [];
  for (const match of css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]+))\s*\)/gi)) {
    const ref = match[1] ?? match[2] ?? match[3];
    if (!ref || ref.startsWith("data:") || ref.startsWith("#")) continue;
    const origin = "https://renderer.invalid";
    const url = new URL(ref, `${origin}/${file}`);
    const name = rendererRequestName(url.pathname);
    if (url.origin !== origin || !name) throw new Error(`Unexpected CSS asset: ${file}`);
    refs.push(name);
  }
  return refs;
}

function projection({ graphRoot, graph, entries, runtimeAssets }, host) {
  const entry = `${host}.html`;
  const source = entries[host];
  if (!source) throw new Error(`Missing ${host} entry`);
  const html = readFileSync(rendererAssetFile(graphRoot, source), "utf8");
  const refs = rendererHtmlReferences(html);
  if (!refs.firstPaint || !refs.module) throw new Error(`Missing ${host} first paint or module entry`);
  const reached = new Map();
  const collect = (file, required) => {
    if (!validRendererAssetName(file, host) || file === entry) throw new Error(`Invalid ${host} graph file: ${file}`);
    if (reached.get(file) === true || (reached.has(file) && !required)) return;
    reached.set(file, required);
    rendererAssetFile(graphRoot, file);
    const node = graph[file];
    if (node) {
      if (node.modules.some((module) => !runtimeVirtualSources.has(module) && !normalizedSource(module)))
        throw new Error(`${host} graph contains unverified source module: ${file}`);
      const opposite = host === "desktop" ? "web" : "desktop";
      if (
        node.modules.some((module) => {
          const source = module.toLowerCase();
          return source.startsWith(`apps/${opposite}/`) || (host === "web" && desktopOnlySources.has(source));
        })
      )
        throw new Error(`${host} graph contains ${opposite} source: ${file}`);
      for (const next of [...node.imports, ...node.assets]) collect(next, required);
      for (const next of node.dynamicImports) collect(next, false);
    }
    for (const next of localCssReferences(graphRoot, file)) collect(next, required);
  };
  for (const file of refs.files) collect(file, true);
  for (const file of runtimeAssets) collect(file, false);
  const files = new Map([[entry, { source, required: true }]]);
  for (const [file, required] of reached) files.set(file, { source: file, required });
  return files;
}

/** Stage every complete projection before moving either live output. Roll back any failed move. */
export function projectRendererAssets(options) {
  const { graphRoot, desktop, web, packedDesktop, entries } = options;
  const d = entries.desktop ? projection(options, "desktop") : undefined;
  const w = projection(options, "web");
  if (d && (!desktop || !packedDesktop)) throw new Error("Missing desktop projection destination");
  const shared = new Set(d ? [...d.keys()].filter((file) => w.has(file)) : []);
  const stageId = randomUUID();
  const stages = [];
  const stage = (destination, host, selected, packaged = false) => {
    const temporary = `${destination}.stage-${stageId}`;
    const previous = `${destination}.old-${stageId}`;
    mkdirSync(path.dirname(destination), { recursive: true });
    mkdirSync(temporary);
    const state = { destination, temporary, previous, moved: false, installed: false };
    stages.push(state);
    const files = {};
    for (const [file, item] of [...selected.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      const source = rendererAssetFile(graphRoot, item.source);
      const bytes = readFileSync(source);
      files[file] = {
        size: bytes.length,
        sha256: rendererDigest(bytes),
        shared: shared.has(file),
        required: item.required,
      };
      if (packaged && shared.has(file)) continue;
      const dest = path.join(temporary, file);
      mkdirSync(path.dirname(dest), { recursive: true });
      cpSync(source, dest);
    }
    const manifest = { format: 1, host, entry: `${host}.html`, files };
    writeFileSync(path.join(temporary, RENDERER_MANIFEST), JSON.stringify(manifest, null, 2) + "\n");
    return manifest;
  };
  try {
    const manifestW = stage(web, "web", w);
    if (d) {
      const a = stage(desktop, "desktop", d);
      const b = stage(packedDesktop, "desktop", d, true);
      if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error("Desktop projections differ");
      for (const file of shared)
        if (a.files[file].sha256 !== manifestW.files[file].sha256)
          throw new Error(`Shared renderer bytes differ: ${file}`);
    }
    for (const state of stages) {
      if (existsSync(state.destination)) {
        renameSync(state.destination, state.previous);
        state.moved = true;
      }
      renameSync(state.temporary, state.destination);
      state.installed = true;
    }
  } catch (error) {
    for (const state of stages.reverse()) {
      if (state.installed) rmSync(state.destination, { recursive: true, force: true });
      if (state.moved) renameSync(state.previous, state.destination);
    }
    throw error;
  } finally {
    for (const state of stages) rmSync(state.temporary, { recursive: true, force: true });
  }
  for (const state of stages) if (state.moved) rmSync(state.previous, { recursive: true, force: true });
}
