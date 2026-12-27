import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { lstatSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  RENDERER_MANIFEST,
  loadRendererManifest,
  parseRendererManifest,
  rendererAssetFile,
  rendererDigest,
  rendererHtmlReferences,
} from "../packages/contracts/src/renderer-assets.ts";
import { listRendererFiles } from "./renderer-projection.mjs";
import { serverArchiveInventory } from "./server-archive-inventory.mjs";

const requiredDesktop = [
  "out/main/index.js",
  "out/main/engine.js",
  "out/main/serve.js",
  "out/main/index-reader.js",
  "out/preload/index.cjs",
];
const requiredServer = [
  "bin/node",
  "bin/huhu",
  "lib/cli.mjs",
  "lib/engine.mjs",
  "skills/catalog.json",
  ...["codex", "claude", "pi", "agy"].map((name) => `lib/${name}-dispatch-helper.cjs`),
];
const asarRenderer = "out/renderer/";

function checkBytes(name, bytes, expected) {
  if (bytes.length !== expected.size || rendererDigest(bytes) !== expected.sha256)
    throw new Error(`Renderer bytes differ: ${name}`);
}
function equalFiles(actual, expected) {
  const a = new Set(actual);
  const b = new Set(expected);
  const extra = actual.filter((name) => !b.has(name));
  const missing = expected.filter((name) => !a.has(name));
  if (extra.length || missing.length || actual.length !== a.size)
    throw new Error(`Renderer file set differs: extra=${extra.join(", ")} missing=${missing.join(", ")}`);
}
function verifyHtml(manifest, bytes) {
  const refs = rendererHtmlReferences(bytes.toString("utf8"));
  if (!refs.firstPaint || !refs.module || refs.files.some((name) => !manifest.files[name]?.required))
    throw new Error(`Invalid ${manifest.entry} references`);
}
function directoryManifest(root, host) {
  const manifest = loadRendererManifest(root, host);
  equalFiles(listRendererFiles(root), [RENDERER_MANIFEST, ...Object.keys(manifest.files)]);
  for (const [name, expected] of Object.entries(manifest.files))
    checkBytes(name, readFileSync(rendererAssetFile(root, name, expected)), expected);
  verifyHtml(manifest, readFileSync(path.join(root, manifest.entry)));
  return manifest;
}
function assertShared(d, w) {
  for (const [name, file] of Object.entries(d.files)) {
    const other = w.files[name];
    if (
      file.shared !== Boolean(other) ||
      (other && (!other.shared || file.sha256 !== other.sha256 || file.size !== other.size))
    )
      throw new Error(`Shared renderer ownership differs: ${name}`);
  }
  for (const [name, file] of Object.entries(w.files))
    if (file.shared !== Boolean(d.files[name])) throw new Error(`Shared renderer ownership differs: ${name}`);
}

export function verifyDesktopAsar(archive, projections) {
  // Load electron-builder's own ASAR implementation only on Desktop verification.
  const desktopRequire = createRequire(new URL("../apps/desktop/package.json", import.meta.url));
  const builderRequire = createRequire(desktopRequire.resolve("electron-builder"));
  const libraryRequire = createRequire(builderRequire.resolve("app-builder-lib"));
  const { extractFile, listPackage, statFile } = libraryRequire("@electron/asar");
  // ASAR indexes native paths. Keep manifest comparisons in portable slash form.
  const readEntry = (name) => extractFile(archive, path.normalize(name));
  const entries = listPackage(archive).map((name) => name.replaceAll("\\", "/").replace(/^\//, ""));
  // Workspace TypeScript and the frontend have already been compiled into
  // out/main and the renderer projections. Never ship their package trees again.
  const bundled = entries.find((name) =>
    /(?:^|\/)node_modules\/(?:@huhu|@excalidraw|@tiptap|mermaid|pdfjs-dist|react-dom|lucide-react)(?:\/|$)/.test(name),
  );
  if (bundled) throw new Error("Redundant build dependency in ASAR: " + bundled);
  const excluded = entries.filter(
    (name) =>
      /\.(?:test|spec|test-helpers?)\.[^/]+$/i.test(name) ||
      /(?:^|\/)(?:__tests__|__fixtures__|test-utils|test-results|test|tests)(?:\/|$)/.test(name) ||
      /\/open-knowledge\/(?:[^/]+\/)*fixtures(?:\/|$)/.test(name),
  );
  if (excluded.length) throw new Error(excluded.join("\n"));
  for (const file of requiredDesktop)
    if (!entries.includes(file) || !readEntry(file).length) throw new Error(`Missing Desktop runtime: ${file}`);
  const app = JSON.parse(readEntry("package.json").toString("utf8"));
  const build = JSON.parse(readEntry("out/build-info.json").toString("utf8"));
  if (app.name !== "@huhu/desktop" || build.version !== app.version || !build.commit)
    throw new Error("应用名、版本或提交标识无效");
  const assets = [];
  for (const name of entries) {
    if (name !== asarRenderer.slice(0, -1) && !name.startsWith(asarRenderer)) continue;
    // Verify physical ownership before reading even the manifest. ASAR otherwise
    // resolves links and transparently reads entries from the unpacked directory.
    const entry = statFile(archive, path.normalize(name), false);
    if ("link" in entry || entry.unpacked) throw new Error(`Renderer asset must remain in ASAR: ${name}`);
    if (!entry.files) assets.push(name.slice(asarRenderer.length));
  }
  if (!assets.includes(RENDERER_MANIFEST)) throw new Error("Missing ASAR renderer manifest");
  const d = parseRendererManifest(JSON.parse(readEntry(asarRenderer + RENDERER_MANIFEST).toString("utf8")), "desktop");
  const w = directoryManifest(path.join(path.dirname(archive), "web"), "web");
  assertShared(d, w);
  equalFiles(assets, [RENDERER_MANIFEST, ...Object.keys(d.files).filter((name) => !d.files[name].shared)]);
  for (const [name, expected] of Object.entries(d.files)) {
    if (expected.shared) continue;
    checkBytes(name, readEntry(asarRenderer + name), expected);
  }
  verifyHtml(d, readEntry(asarRenderer + d.entry));
  if (projections) {
    const actualD = directoryManifest(projections.desktop, "desktop");
    const actualW = directoryManifest(projections.web, "web");
    if (JSON.stringify(actualD) !== JSON.stringify(d) || JSON.stringify(actualW) !== JSON.stringify(w))
      throw new Error("Packaged renderers differ from the production build projections");
  }
  return {
    entries: entries.length,
    version: build.version,
    commit: build.commit,
    shared: Object.values(d.files).filter((file) => file.shared).length,
  };
}

export function verifyServerDirectory(root) {
  const manifest = directoryManifest(path.join(root, "web"), "web");
  if (Object.values(manifest.files).some((file) => file.shared))
    throw new Error("Standalone server must own its complete Web projection");
  for (const name of requiredServer) {
    const actual = lstatSync(path.join(root, name), { throwIfNoEntry: false });
    if (!actual?.isFile() || !actual.size || (name.startsWith("bin/") && !(actual.mode & 0o111)))
      throw new Error(`Missing server runtime: ${name}`);
  }
  return manifest;
}

/** Verify the actual non-release archive. Stream declared Web file bytes in archive order, no extraction into a filesystem. */
export async function verifyServerArchive(archive) {
  const { prefix, entries } = serverArchiveInventory(archive);
  const regular = (name) => entries.get(`${prefix}/${name}`);
  for (const name of requiredServer) {
    const actual = regular(name);
    if (actual?.kind !== "file" || !actual.size || (name.startsWith("bin/") && !/[xs]/i.test(actual.mode)))
      throw new Error(`Missing server runtime: ${name}`);
  }
  const manifestEntry = regular(`web/${RENDERER_MANIFEST}`);
  if (manifestEntry?.kind !== "file" || !manifestEntry.size) throw new Error("Missing standalone Web manifest");
  const manifest = parseRendererManifest(
    JSON.parse(execFileSync("tar", ["-xOzf", archive, `${prefix}/web/${RENDERER_MANIFEST}`], { encoding: "utf8" })),
    "web",
  );
  if (Object.values(manifest.files).some((file) => file.shared))
    throw new Error("Standalone server must own its complete Web projection");
  const webEntries = [...entries.values()].filter(
    (entry) => entry.name.startsWith(`${prefix}/web/`) && entry.kind !== "directory",
  );
  if (webEntries.some((entry) => entry.kind !== "file"))
    throw new Error("Web projection must contain only regular files");
  const webFiles = webEntries.map((entry) => entry.name.slice(prefix.length + 5));
  equalFiles(webFiles, [RENDERER_MANIFEST, ...Object.keys(manifest.files)]);
  for (const [name, expected] of Object.entries(manifest.files))
    if (regular(`web/${name}`).size !== expected.size) throw new Error(`Archive renderer size differs: ${name}`);
  const contents = webFiles.filter((name) => name !== RENDERER_MANIFEST);
  const child = spawn("tar", ["-xOzf", archive, ...contents.map((name) => `${prefix}/web/${name}`)], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  const exited = once(child, "close");
  let index = 0;
  let count = 0;
  let hash = createHash("sha256");
  let entry = [];
  const finish = () => {
    const name = contents[index++];
    const expected = manifest.files[name];
    if (count !== expected.size || hash.digest("hex") !== expected.sha256)
      throw new Error(`Archive renderer bytes differ: ${name}`);
    if (name === manifest.entry) verifyHtml(manifest, Buffer.concat(entry));
    hash = createHash("sha256");
    count = 0;
    entry = [];
  };
  try {
    for await (const bytes of child.stdout) {
      let offset = 0;
      while (offset < bytes.length) {
        if (index >= contents.length) throw new Error("Unexpected Web archive contents");
        const name = contents[index];
        const remaining = manifest.files[name].size - count;
        const part = bytes.subarray(offset, offset + remaining);
        hash.update(part);
        if (name === manifest.entry) entry.push(part);
        count += part.length;
        offset += part.length;
        if (count === manifest.files[name].size) finish();
      }
    }
    while (index < contents.length && manifest.files[contents[index]].size === 0) finish();
    const [status] = await exited;
    if (status !== 0 || index !== contents.length) throw new Error("Incomplete Web archive contents");
  } finally {
    if (child.exitCode === null) child.kill();
    await exited.catch(() => {});
  }
  return { files: contents.length, root: prefix };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [mode, source, desktop, web] = process.argv.slice(2);
  if (!mode || (mode === "--server" && !source)) {
    console.error(
      "用法：node scripts/check-asar-contents.mjs <app.asar> [--projections <desktop> <web>] 或 --server <server.tar.gz>",
    );
    process.exitCode = 2;
  } else {
    try {
      const result =
        mode === "--server"
          ? await verifyServerArchive(source)
          : verifyDesktopAsar(mode, source === "--projections" && desktop && web ? { desktop, web } : undefined);
      console.log(JSON.stringify(result));
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }
}
