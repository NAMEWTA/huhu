import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

// Package an empty window with the same Linux formats, Electron and builder as Huhu.
const root = path.resolve(import.meta.dirname, "../../../../..");
const desktop = path.join(root, "apps/desktop");
const desktopRequire = createRequire(path.join(desktop, "package.json"));
const { parse } = createRequire(path.join(root, "packages/vault/package.json"))("yaml");
const production = parse(readFileSync(path.join(desktop, "electron-builder.yml"), "utf8"));
const manifest = JSON.parse(readFileSync(path.join(desktop, "package.json"), "utf8"));
const electronVersion = desktopRequire("electron/package.json").version;
assert.equal(process.platform, "linux");
assert.equal(process.arch, "x64");
const working = mkdtempSync(path.join(tmpdir(), "huhu-shell-"));
const output = path.join(working, "dist");
const builder = path.join(desktop, "node_modules/.bin/electron-builder");
function build(args) {
  execFileSync(builder, ["--linux", ...args, "--x64", "--publish", "never", "--config", "builder.json"], { cwd: working, stdio: ["ignore", 2, 2] });
}
try {
  const { name, version, description, homepage, author } = manifest;
  writeFileSync(path.join(working, "package.json"), JSON.stringify({ name, version, description, homepage, author, main: "main.cjs" }));
  writeFileSync(path.join(working, "main.cjs"), 'const { app, BrowserWindow } = require("electron");\napp.whenReady().then(() => new BrowserWindow().loadURL("about:blank"));\n');
  const { extraResources, ...linux } = production.linux;
  assert(Array.isArray(extraResources));
  const config = { appId: production.appId, productName: production.productName, electronVersion, npmRebuild: false, icon: path.resolve(desktop, production.icon), directories: { output }, files: ["main.cjs", "package.json"], linux, publish: null };
  if (production.compression) config.compression = production.compression;
  writeFileSync(path.join(working, "builder.json"), JSON.stringify(config));
  build(["dir"]);
  const targets = linux.target.map(({ target }) => target);
  for (const target of targets) build([target, "--prepackaged", path.join(output, "linux-unpacked")]);
  const artifacts = [];
  for (const name of readdirSync(output).filter((item) => /\.(deb|AppImage)$/.test(item)).sort()) {
    const file = path.join(output, name);
    const sha = createHash("sha256");
    for await (const block of createReadStream(file)) sha.update(block);
    artifacts.push({ name, bytes: statSync(file).size, sha256: sha.digest("hex") });
  }
  assert.equal(artifacts.length, targets.length);
  console.log(JSON.stringify({ commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(), electronVersion, builderVersion: desktopRequire("electron-builder/package.json").version, config, artifacts }, null, 2));
} finally {
  rmSync(working, { recursive: true, force: true });
}
