import assert from "node:assert/strict";
import {
  chmodSync,
  createReadStream,
  statSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { finished } from "node:stream/promises";
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { platformRename } from "../packages/vault/src/rename-platform.ts";
import { projectRendererAssets, rendererGraphModuleSource } from "./renderer-projection.mjs";
import { verifyDesktopAsar, verifyServerDirectory, verifyServerArchive } from "./check-asar-contents.mjs";
import { RENDERER_MANIFEST, loadRendererManifest } from "../packages/contracts/src/renderer-assets.ts";

test("host endpoint signatures follow minified methods and distinguish Engine transfers from editor calls", (t) => {
  // Use the real checker and TypeScript resolver without depending on a previous desktop build.
  const temp = path.resolve(import.meta.dirname, "../temp");
  mkdirSync(temp, { recursive: true });
  const root = mkdtempSync(path.join(temp, "endpoint-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
  const write = (relative, source) => {
    const file = path.join(root, relative);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, source);
    return file;
  };
  const script = "packages/editor/build/check-host-endpoints.mjs";
  for (const file of [script, "packages/editor/build/offline-emoji.mjs", "scripts/ok-parity-paths.mjs"]) {
    write(file, readFileSync(path.resolve(import.meta.dirname, "..", file)));
  }
  write("packages/editor/src/host/routes/comments.ts", 'const routes = { "POST /api/comments": save };');
  write("plugins/notes/src/ui/documents/NoteEditorSurface.tsx", "");
  for (const file of ["main/index.js", "preload/index.cjs"]) write("apps/desktop/out/" + file, "");
  const chunk = "apps/desktop/out/renderer/assets/host.js";
  const upload = "this.request(`/api/v1/transfers/`+encodeURIComponent(handle),{method:`PUT`});";
  const source = [
    "window.okDesktop.platform;",
    'host("/api/comments", {method:"POST"});',
    "host(`/api/comments`, {method:`POST`});",
    upload,
  ].join("\n");
  const check = () =>
    execFileSync(process.execPath, [path.join(root, script), "--assert"], { cwd: root, encoding: "utf8" });
  write(chunk, source);
  assert.match(check(), /0 个待处理/);
  write(
    chunk,
    [
      source,
      'host("/api/comments", {method:`P${suffix}`});',
      'host("/api/comments", {method:"POST", ...options});',
      'host("/api/missing", {method:`POST`});',
      upload.replace("this.request", "host"),
      upload.replace("PUT", "POST"),
    ].join("\n"),
  );
  assert.throws(check, (error) => {
    assert.equal(error.status, 1);
    assert.match(error.stdout, /3 个待处理/);
    for (const endpoint of ["/api/comments", "/api/missing", "/api/v1/transfers/"]) {
      assert.ok(error.stdout.includes(endpoint));
    }
    return true;
  });
});

const entry = (kind) =>
  `<!doctype html><script src="/appearance-init.js"></script><script type="module" src="/assets/${kind}.js"></script><link rel="modulepreload" href="/assets/shared.js"><link rel="stylesheet" href="/assets/core.css">`;
const node = (modules = [], imports = [], dynamicImports = [], assets = []) => ({
  modules,
  imports,
  dynamicImports,
  assets,
});
function fixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-renderer-project-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const graphRoot = path.join(root, "graph");
  const desktop = path.join(root, "renderer");
  const web = path.join(root, "web");
  const packedDesktop = path.join(root, "packed");
  const write = (dir, file, body) => {
    const absolute = path.join(dir, file);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, body);
  };
  const files = {
    "desktop/src/renderer/desktop.html": entry("desktop"),
    "web/web.html": entry("web"),
    "appearance-init.js": "/* first frame */",
    "assets/desktop.js": "import './shared.js';",
    "assets/web.js": "import './shared.js';",
    "assets/shared.js": "export const ready = true;",
    "assets/lazy.js": "export const opened = true;",
    "assets/worker.js": "self.onmessage = () => {};",
    "assets/core.css": "body { margin: 0; }",
    "assets/font.woff2": "fixture font",
    "assets/desktop-icon.svg": "<svg/>",
    "cmaps/fixture.bcmap": "fixture cmap",
    "assets/unused.js": "export {};",
  };
  for (const [name, body] of Object.entries(files)) write(graphRoot, name, body);
  const graph = {
    "assets/desktop.js": node(
      ["apps/desktop/src/renderer/main.tsx"],
      ["assets/shared.js"],
      [],
      ["assets/desktop-icon.svg"],
    ),
    "assets/web.js": node(["apps/web/src/main.tsx"], ["assets/shared.js"], ["assets/lazy.js"]),
    "assets/shared.js": node(["packages/ui/src/index.ts"], [], [], ["assets/core.css", "assets/font.woff2"]),
    "assets/lazy.js": node(["plugins/notes/src/ui/index.tsx"], [], [], ["assets/worker.js"]),
    "assets/worker.js": node(["packages/ui/src/worker.ts"]),
    "assets/unused.js": node(),
  };
  const options = {
    graphRoot,
    graph,
    entries: { desktop: "desktop/src/renderer/desktop.html", web: "web/web.html" },
    desktop,
    web,
    packedDesktop,
    runtimeAssets: ["cmaps/fixture.bcmap"],
  };
  return { ...options, root, write, options };
}

test("a lazy editor cannot pull a second TanStack query runtime into a host projection", (t) => {
  const f = fixture(t);
  const runtime = (pkg) => `node_modules/.pnpm/${pkg}/node_modules/@tanstack/query-core/build/modern/queryClient.js`;
  f.graph["assets/shared.js"].modules.push(runtime("host"));
  f.graph["assets/unused.js"].modules.push(runtime("unused"));
  f.graph["assets/lazy.js"].modules.push(runtime("editor"));
  assert.throws(() => projectRendererAssets(f.options), /web.*multiple TanStack query runtimes/);
  f.graph["assets/lazy.js"].modules.pop();
  projectRendererAssets(f.options);
});

function previouslyPublished(t) {
  const f = fixture(t);
  for (const dir of [f.web, f.desktop, f.packedDesktop]) f.write(dir, "original", path.basename(dir));
  return f;
}

function assertOriginal(dir, original = dir) {
  assert.deepEqual(readdirSync(dir), ["original"]);
  assert.equal(readFileSync(path.join(dir, "original"), "utf8"), path.basename(original));
}

// Inject Win32 status codes at the system-call boundary, retaining real filesystem moves elsewhere.
function simulateWindows(f, fault) {
  projectRendererAssets(f.options, {
    platform: "win32",
    rename(from, to) {
      const code = fault(from, to);
      if (code) return code;
      renameSync(from, to);
      return 0;
    },
  });
}

test("Windows temporarily locks both a live renderer and a staged publication", (t) => {
  const f = previouslyPublished(t);
  let backup = 0;
  let publish = 0;
  simulateWindows(f, (from, to) => {
    if (from === f.web && ++backup === 1) return 32;
    if (to === f.web && ++publish === 1) return 5;
  });
  assert.equal(backup, 2);
  assert.equal(publish, 2);
  assert.ok(loadRendererManifest(f.web, "web").files["assets/web.js"]);
  assert.deepEqual(readdirSync(f.root).sort(), ["graph", "packed", "renderer", "web"]);
});

test("a Windows stage locked through six install calls can still publish", (t) => {
  const f = previouslyPublished(t);
  let installs = 0;
  simulateWindows(f, (from, to) => {
    if (to === f.web && from.startsWith(to + ".stage-") && ++installs <= 6) return 5;
  });
  assert.equal(installs, 7);
  assert.ok(loadRendererManifest(f.web, "web").files["assets/web.js"]);
  assert.deepEqual(readdirSync(f.root).sort(), ["graph", "packed", "renderer", "web"]);
});

test("a persistent Windows stage lock reports bounded attempts and restores every original", (t) => {
  const f = previouslyPublished(t);
  let installs = 0;
  assert.throws(
    () =>
      simulateWindows(f, (from, to) => {
        if (to !== f.desktop || !from.startsWith(to + ".stage-")) return;
        installs++;
        return 5;
      }),
    (error) => {
      assert.equal(error.code, 5);
      assert.equal(error.dest, f.desktop);
      assert.equal(error.attempts, installs);
      assert.match(error.message, /8 attempts, [0-9]+ ms/);
      return true;
    },
  );
  assert.equal(installs, 8);
  for (const dir of [f.web, f.desktop, f.packedDesktop]) assertOriginal(dir);
  assert.deepEqual(readdirSync(f.root).sort(), ["graph", "packed", "renderer", "web"]);
});

test("a new owner claiming the live name during an extended Windows install keeps it", (t) => {
  const f = previouslyPublished(t);
  let installs = 0;
  let backup;
  assert.throws(
    () =>
      simulateWindows(f, (from, to) => {
        if (from === f.web) backup = to;
        if (to !== f.web || !from.startsWith(to + ".stage-")) return;
        if (++installs === 6) mkdirSync(to);
        return 5;
      }),
    (error) => {
      assert.ok(error instanceof AggregateError);
      assert.match(error.cause.message, /destination occupied/);
      return true;
    },
  );
  assert.equal(installs, 6);
  assert.deepEqual(readdirSync(f.web), []);
  assertOriginal(backup, f.web);
  assertOriginal(f.desktop);
  assertOriginal(f.packedDesktop);
});

test("a permanent install error survives a temporarily locked Windows restore", (t) => {
  const f = previouslyPublished(t);
  let publish = 0;
  let restore = 0;
  assert.throws(
    () =>
      simulateWindows(f, (from, to) => {
        if (to !== f.packedDesktop) return;
        if (from.startsWith(to + ".stage-")) {
          publish++;
          return 87;
        }
        if (++restore === 1) return 5;
      }),
    { code: 87, dest: f.packedDesktop },
  );
  assert.equal(publish, 1);
  assert.equal(restore, 2);
  for (const dir of [f.web, f.desktop, f.packedDesktop]) assertOriginal(dir);
  assert.deepEqual(readdirSync(f.root).sort(), ["graph", "packed", "renderer", "web"]);
});

test("a persistently locked Windows rollback retains both errors and the backup and restores earlier outputs", (t) => {
  const f = previouslyPublished(t);
  let backup;
  let attempts = 0;
  assert.throws(
    () =>
      simulateWindows(f, (from, to) => {
        if (to !== f.packedDesktop) return;
        if (from.startsWith(to + ".stage-")) return 87;
        backup = from;
        attempts++;
        return 5;
      }),
    (error) => {
      assert.ok(error instanceof AggregateError);
      assert.equal(error.cause, error.errors[0]);
      assert.deepEqual(
        error.errors.map((e) => e.code),
        [87, 5],
      );
      assert.equal(error.errors[1].path, backup);
      assert.ok(error.message.includes(backup));
      return true;
    },
  );
  assert.ok(attempts > 1 && attempts <= 8);
  assertOriginal(backup, f.packedDesktop);
  assert.equal(existsSync(f.packedDesktop), false);
  assertOriginal(f.web);
  assertOriginal(f.desktop);
  assert.ok(!readdirSync(f.root).some((file) => file.includes(".stage-")));
});

test("rollback leaves replacement directories alone, including an empty name claimed between retries", (t) => {
  const f = previouslyPublished(t);
  const backups = new Map();
  let restore = 0;
  assert.throws(
    () =>
      simulateWindows(f, (from, to) => {
        if (to.startsWith(from + ".old-")) backups.set(from, to);
        if (to !== f.packedDesktop) return;
        if (from.startsWith(to + ".stage-")) {
          renameSync(f.web, path.join(f.root, "displaced"));
          f.write(f.web, "other", "new owner");
          return 87;
        }
        if (++restore === 1) {
          mkdirSync(to);
          return 33;
        }
      }),
    (error) => error instanceof AggregateError && error.cause.code === 87,
  );
  assert.equal(restore, 1);
  assert.deepEqual(readdirSync(f.packedDesktop), []);
  assert.equal(readFileSync(path.join(f.web, "other"), "utf8"), "new owner");
  for (const dir of [f.web, f.packedDesktop]) assertOriginal(backups.get(dir), dir);
  assertOriginal(f.desktop);
});

test("the native move cannot replace an empty directory claimed after the last check", (t) => {
  const f = previouslyPublished(t);
  const rename = platformRename();
  let backup;
  assert.throws(
    () =>
      projectRendererAssets(f.options, {
        rename(from, to) {
          if (from === f.web) backup = to;
          if (to === f.web && from.startsWith(to + ".stage-")) mkdirSync(to);
          return rename(from, to);
        },
      }),
    AggregateError,
  );
  assert.deepEqual(readdirSync(f.web), []);
  assertOriginal(backup, f.web);
  assertOriginal(f.desktop);
  assertOriginal(f.packedDesktop);
});

test("one emitted-graph fixture yields complete independent hosts, unique packaged bytes and no stale assets", (t) => {
  const f = fixture(t);
  f.write(f.web, "assets/old.js", "obsolete");
  projectRendererAssets(f.options);
  const d = loadRendererManifest(f.desktop, "desktop");
  const w = loadRendererManifest(f.web, "web");
  for (const manifest of [d, w]) {
    assert.ok(manifest.files["appearance-init.js"].required);
    assert.ok(manifest.files["assets/shared.js"].shared);
    assert.ok(manifest.files["assets/core.css"].required);
    assert.ok(manifest.files["assets/font.woff2"]);
    assert.ok(manifest.files["cmaps/fixture.bcmap"]);
    assert.equal(manifest.files["assets/unused.js"], undefined);
  }
  assert.ok(w.files["assets/lazy.js"]);
  assert.equal(w.files["assets/lazy.js"].required, false);
  assert.ok(w.files["assets/worker.js"]);
  assert.equal(w.files["desktop.html"], undefined);
  assert.equal(w.files["assets/desktop.js"], undefined);
  assert.equal(w.files["assets/desktop-icon.svg"], undefined);
  assert.equal(d.files["web.html"], undefined);
  assert.equal(d.files["assets/lazy.js"], undefined);
  assert.equal(existsSync(path.join(f.web, "assets/old.js")), false);
  assert.equal(existsSync(path.join(f.packedDesktop, "assets/shared.js")), false);
  assert.equal(existsSync(path.join(f.packedDesktop, "appearance-init.js")), false);
  assert.equal(existsSync(path.join(f.packedDesktop, "assets/desktop.js")), true);
  assert.deepEqual(
    readFileSync(path.join(f.desktop, "assets/shared.js")),
    readFileSync(path.join(f.web, "assets/shared.js")),
  );
  assert.deepEqual(
    readFileSync(path.join(f.desktop, RENDERER_MANIFEST)),
    readFileSync(path.join(f.packedDesktop, RENDERER_MANIFEST)),
  );
});

test("actual Vite and Rolldown runtime module IDs are not filesystem sources, and foreign or unknown modules fail closed", (t) => {
  const f = fixture(t);
  for (const id of ["\0rolldown/runtime.js", "\0vite/modulepreload-polyfill.js", "\0vite/preload-helper.js"]) {
    assert.equal(rendererGraphModuleSource(f.root, id), `virtual:${id.slice(1)}`);
    f.graph["assets/shared.js"].modules.push(rendererGraphModuleSource(f.root, id));
  }
  projectRendererAssets(f.options);
  const before = readFileSync(path.join(f.web, RENDERER_MANIFEST));
  const foreign = path.join(f.root, "apps", "desktop", "src", "bridge.ts");
  f.write(f.root, "apps/desktop/src/bridge.ts", "export {}; ");
  f.graph["assets/shared.js"].modules.push(rendererGraphModuleSource(f.root, foreign));
  assert.throws(() => projectRendererAssets(f.options), /web graph contains desktop source/);
  f.graph["assets/shared.js"].modules.pop();
  // Do not allow an arbitrary plugin's virtual module merely because it has a NUL marker.
  f.graph["assets/shared.js"].modules.push(rendererGraphModuleSource(f.root, `\0${foreign}`));
  assert.throws(() => projectRendererAssets(f.options), /unverified.*module/);
  assert.deepEqual(readFileSync(path.join(f.web, RENDERER_MANIFEST)), before);
});

test("graph provenance rejects missing, outside, directory and embedded-NUL sources and folds host boundary comparison", (t) => {
  const f = fixture(t);
  const workspace = path.join(f.root, "workspace");
  f.write(workspace, "Apps/Desktop/src/bridge.ts", "export const privilegedFixture = true;");
  f.write(f.root, "outside.ts", "export {}; ");
  for (const source of [
    path.join(workspace, "missing.ts"),
    path.join(f.root, "outside.ts"),
    path.join(workspace, "Apps"),
    path.join(workspace, "Apps", "bad\0id.ts"),
  ])
    assert.match(rendererGraphModuleSource(workspace, source), /^unverified-module:/);
  const desktop = rendererGraphModuleSource(workspace, path.join(workspace, "Apps/Desktop/src/bridge.ts"));
  assert.equal(desktop.toLowerCase(), "apps/desktop/src/bridge.ts");
  f.graph["assets/shared.js"].modules.push(desktop);
  assert.throws(() => projectRendererAssets(f.options), /web graph contains desktop source/);
  f.graph["assets/shared.js"].modules.pop();
  f.graph["assets/shared.js"].modules.push("virtual:unknown-runtime.js");
  assert.throws(() => projectRendererAssets(f.options), /unverified.*module/);
});

test("desktop-only adapter entries remain disallowed if a shared module imports them transitively", (t) => {
  const f = fixture(t);
  for (const name of [
    "packages/workbench-app/src/desktop-workbench.tsx",
    "packages/workbench/src/launch/LaunchPage.tsx",
    "packages/workbench/src/shell/desktop-vault-switch.ts",
    "packages/workbench/src/shell/VaultMenu.tsx",
    "packages/workbench/src/shell/VaultSwitchDialog.tsx",
    "packages/workbench/src/shell/save-demo.ts",
    "plugins/ssh/src/ui/desktop-windows-entry.ts",
    "plugins/ssh/src/ui/runtime-entry.ts",
    "plugins/ssh/src/ui/SshStartup.tsx",
  ]) {
    f.write(f.root, name, "export {}; ");
    f.graph["assets/shared.js"].modules.push(rendererGraphModuleSource(f.root, path.join(f.root, name)));
    assert.throws(() => projectRendererAssets(f.options), /web graph contains desktop source/);
    f.graph["assets/shared.js"].modules.pop();
  }
});

test("standalone Linux web projection is complete without a desktop input", (t) => {
  const f = fixture(t);
  projectRendererAssets({
    graphRoot: f.graphRoot,
    graph: f.graph,
    entries: { web: "web/web.html" },
    web: f.web,
    runtimeAssets: f.runtimeAssets,
  });
  const w = loadRendererManifest(f.web, "web");
  assert.equal(w.files["assets/shared.js"].shared, false);
  assert.ok(w.files["assets/worker.js"]);
  assert.equal(existsSync(f.desktop), false);
  assert.equal(existsSync(f.packedDesktop), false);
});

test("a missing declared dependency leaves previously published output intact", (t) => {
  const f = fixture(t);
  projectRendererAssets(f.options);
  const before = readFileSync(path.join(f.web, RENDERER_MANIFEST));
  rmSync(path.join(f.graphRoot, "assets/worker.js"));
  assert.throws(() => projectRendererAssets(f.options), /worker\.js/);
  assert.deepEqual(readFileSync(path.join(f.web, RENDERER_MANIFEST)), before);
  assert.ok(existsSync(path.join(f.web, "assets/worker.js")));
});

// The pinned ASAR library resolves createPackage with out.end(). Its last
// writes can still be in flight when the next synchronous extractFile runs.
async function writeArchive(writing) {
  const output = await writing;
  await finished(output, { cleanup: true });
}

async function asarFixture(t) {
  const f = fixture(t);
  projectRendererAssets(f.options);
  const desktopRequire = createRequire(new URL("../apps/desktop/package.json", import.meta.url));
  const builderRequire = createRequire(desktopRequire.resolve("electron-builder"));
  const libraryRequire = createRequire(builderRequire.resolve("app-builder-lib"));
  const asar = libraryRequire("@electron/asar");
  const app = path.join(f.root, "app");
  const resources = path.join(f.root, "resources");
  const archive = path.join(resources, "app.asar");
  const { cpSync } = await import("node:fs");
  mkdirSync(resources);
  cpSync(f.web, path.join(resources, "web"), { recursive: true });
  cpSync(f.packedDesktop, path.join(app, "out/renderer"), { recursive: true });
  f.write(app, "package.json", JSON.stringify({ name: "@huhu/desktop", version: "0.0.23" }));
  f.write(app, "out/build-info.json", JSON.stringify({ version: "0.0.23", commit: "abc" }));
  for (const file of [
    "out/main/index.js",
    "out/main/engine.js",
    "out/main/serve.js",
    "out/main/index-reader.js",
    "out/preload/index.cjs",
  ])
    f.write(app, file, "/* fixture */");
  await writeArchive(asar.createPackage(app, archive));
  return { f, app, resources, archive, asar };
}

test("ASAR rejects workspace sources and nested frontend copies but keeps native runtime packages", async (t) => {
  const { f, app, resources, asar } = await asarFixture(t);
  f.write(app, "node_modules/@parcel/watcher/package.json", "{}");
  f.write(app, "node_modules/ssh2/lib/client.js", "/* runtime */");
  const runtime = path.join(resources, "runtime.asar");
  await writeArchive(asar.createPackage(app, runtime));
  assert.equal(verifyDesktopAsar(runtime).commit, "abc");
  for (const file of [
    "node_modules/@huhu/editor/src/index.ts",
    "node_modules/other/node_modules/mermaid/dist/mermaid.js",
  ]) {
    const copy = await asarFixture(t);
    const invalid = path.join(copy.resources, "duplicate.asar");
    copy.f.write(copy.app, file, "/* duplicate */");
    await writeArchive(asar.createPackage(copy.app, invalid));
    assert.throws(() => verifyDesktopAsar(invalid), /Redundant build dependency in ASAR/);
  }
});

test("ASAR missing the initial index reader is rejected", async (t) => {
  const { app, resources, asar } = await asarFixture(t);
  const incomplete = path.join(resources, "incomplete.asar");
  rmSync(path.join(app, "out/main/index-reader.js"));
  await writeArchive(asar.createPackage(app, incomplete));
  assert.throws(() => verifyDesktopAsar(incomplete), /Missing Desktop runtime: out\/main\/index-reader/);
});

test("ASAR renderer manifest cannot be unpacked even if the external bytes match", async (t) => {
  const { app, resources, asar } = await asarFixture(t);
  const unpacked = path.join(resources, "unpacked.asar");
  await writeArchive(asar.createPackageWithOptions(app, unpacked, { unpack: RENDERER_MANIFEST }));
  assert.equal(asar.statFile(unpacked, path.join("out/renderer", RENDERER_MANIFEST)).unpacked, true);
  assert.throws(() => verifyDesktopAsar(unpacked), /Renderer asset must remain in ASAR/);
});

test("ASAR renderer cannot borrow identical bytes from a link", async (t) => {
  const { app, resources, archive, asar } = await asarFixture(t);
  const linked = path.join(resources, "linked.asar");
  const asset = path.join("out/renderer/assets/desktop.js");
  const mirror = "mirror.js";
  // Use real ASAR link metadata without requiring host OS symlink privileges.
  const streams = asar.listPackage(archive).map((name) => {
    const file = name.slice(1);
    const src = path.join(app, file);
    const stat = statSync(src);
    if (file === asset) return { type: "link", path: file, stat, symlink: path.relative(path.dirname(file), mirror) };
    return {
      type: stat.isDirectory() ? "directory" : "file",
      path: file,
      stat,
      streamGenerator: () => createReadStream(src),
    };
  });
  const original = path.join(app, asset);
  streams.push({
    type: "file",
    path: mirror,
    stat: statSync(original),
    streamGenerator: () => createReadStream(original),
  });
  await writeArchive(asar.createPackageFromStreams(linked, streams));
  assert.deepEqual(asar.extractFile(linked, asset), readFileSync(original));
  assert.throws(() => verifyDesktopAsar(linked), /Renderer asset must remain in ASAR/);
});

function runPackagingCheck(...args) {
  const cli = path.join(import.meta.dirname, "check-asar-contents.mjs");
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

test("ASAR CLI checks projected bytes in Web extraResources even when a shared asset keeps its size", async (t) => {
  const { f, resources, archive } = await asarFixture(t);
  const args = [archive, "--projections", f.desktop, f.web];
  const valid = runPackagingCheck(...args);
  assert.equal(valid.status, 0, valid.stderr);
  assert.equal(JSON.parse(valid.stdout).commit, "abc");
  const shared = path.join(resources, "web/assets/shared.js");
  const changed = readFileSync(shared);
  changed[0] ^= 1;
  writeFileSync(shared, changed);
  const mismatch = runPackagingCheck(...args);
  assert.equal(mismatch.status, 1, mismatch.stderr);
  assert.match(mismatch.stderr, /Renderer bytes differ: assets\/shared\.js/);
});

test("real ASAR and resources conform to projected byte ownership", async (t) => {
  const { f, app, resources, archive, asar } = await asarFixture(t);
  assert.equal(verifyDesktopAsar(archive).version, "0.0.23");
  f.write(app, "out/renderer/assets/shared.js", "duplicated");
  const duplicate = path.join(resources, "duplicate.asar");
  await writeArchive(asar.createPackage(app, duplicate));
  assert.throws(() => verifyDesktopAsar(duplicate), /shared\.js|重复/);
});

test("Linux package web directory matches manifest and has required runtime entries", async (t) => {
  const f = fixture(t);
  projectRendererAssets({
    graphRoot: f.graphRoot,
    graph: f.graph,
    entries: { web: "web/web.html" },
    web: f.web,
    runtimeAssets: f.runtimeAssets,
  });
  const server = path.join(f.root, "HUHU-0.0.23-server-linux-amd64");
  mkdirSync(server);
  const { cpSync } = createRequire(import.meta.url)("node:fs");
  cpSync(f.web, path.join(server, "web"), { recursive: true });
  for (const file of [
    "bin/node",
    "bin/huhu",
    "lib/cli.mjs",
    "lib/engine.mjs",
    "skills/catalog.json",
    "lib/codex-dispatch-helper.cjs",
    "lib/claude-dispatch-helper.cjs",
    "lib/pi-dispatch-helper.cjs",
    "lib/agy-dispatch-helper.cjs",
  ])
    f.write(server, file, "fixture");
  const node = path.join(server, "bin/node");
  chmodSync(node, 0o644);
  chmodSync(path.join(server, "bin/huhu"), 0o755);
  assert.throws(() => verifyServerDirectory(server), /Missing server runtime: bin\/node/);
  chmodSync(node, 0o755);
  // NTFS chmod cannot grant a Unix execute bit. The Linux verifier must reject that tree.
  if (process.platform === "win32")
    assert.throws(() => verifyServerDirectory(server), /Missing server runtime: bin\/node/);
  else assert.doesNotThrow(() => verifyServerDirectory(server));
  if (process.platform === "linux") {
    const archive = (label) => {
      const result = path.join(f.root, `${label}.tar.gz`);
      execFileSync("tar", ["--sort=name", "--numeric-owner", "-czf", result, "-C", f.root, path.basename(server)]);
      return result;
    };
    // Real portable pnpm link layout, ordinary dependency and synthetic files only.
    f.write(server, "node_modules/.pnpm/fixture@1.0.0/node_modules/fixture/index.js", "export {};");
    symlinkSync(".pnpm/fixture@1.0.0/node_modules/fixture", path.join(server, "node_modules/fixture"));
    const valid = archive("valid");
    assert.equal((await verifyServerArchive(valid)).root, path.basename(server));
    const accepted = runPackagingCheck("--server", valid);
    assert.equal(accepted.status, 0, accepted.stderr);
    assert.equal(JSON.parse(accepted.stdout).root, path.basename(server));
    rmSync(path.join(server, "lib/engine.mjs"));
    mkdirSync(path.join(server, "lib/engine.mjs"));
    const invalid = archive("wrong-runtime-type");
    await assert.rejects(verifyServerArchive(invalid), /Missing server runtime/);
    const rejected = runPackagingCheck("--server", invalid);
    assert.equal(rejected.status, 1, rejected.stderr);
    assert.match(rejected.stderr, /Missing server runtime: lib\/engine\.mjs/);
    rmSync(path.join(server, "lib/engine.mjs"), { recursive: true });
    f.write(server, "lib/engine.mjs", "fixture");
    f.write(server, "node_modules/.pnpm/electron@44.9.1/README.md", "unexpected desktop package");
    await assert.rejects(verifyServerArchive(archive("desktop-dependency")), /Desktop dependency/);
    rmSync(path.join(server, "node_modules/.pnpm/electron@44.9.1"), { recursive: true });
    symlinkSync(".pnpm/fixture@2.0.0/node_modules/fixture", path.join(server, "node_modules/missing-fixture"));
    await assert.rejects(verifyServerArchive(archive("missing-dependency-link")), /Missing archive link destination/);
    rmSync(path.join(server, "node_modules/missing-fixture"));
    const loose = path.join(f.root, "ordinary-build-output.txt");
    writeFileSync(loose, "ordinary build scratch file");
    symlinkSync(loose, path.join(server, "node_modules/unportable-local-link"));
    await assert.rejects(verifyServerArchive(archive("unportable-dependency-link")), /Invalid archive link target/);
    rmSync(path.join(server, "node_modules/unportable-local-link"));
    // Duplicate entry from an ordinary erroneous packaging invocation is rejected before reading bytes.
    const duplicated = path.join(f.root, "duplicate.tar.gz");
    execFileSync("tar", [
      "--sort=name",
      "--numeric-owner",
      "-czf",
      duplicated,
      "-C",
      f.root,
      path.basename(server),
      `${path.basename(server)}/bin/huhu`,
    ]);
    await assert.rejects(verifyServerArchive(duplicated), /Duplicate archive path/);
  }
  rmSync(path.join(server, "web", "appearance-init.js"));
  assert.throws(() => verifyServerDirectory(server), /appearance-init\.js/);
});

test("release packaging CLI rejects changed dispatch helpers and nested extraResources", async (t) => {
  const target = process.platform + "-" + process.arch;
  const layout = {
    "win32-x64": ["win-unpacked/HUHU.exe", "win-unpacked/resources", ["exe"]],
    "darwin-arm64": ["mac-arm64/HUHU.app/Contents/MacOS/HUHU", "mac-arm64/HUHU.app/Contents/Resources", ["dmg"]],
    "linux-x64": ["linux-unpacked/huhu", "linux-unpacked/resources", ["AppImage", "deb"]],
  }[target];
  if (!layout) return t.skip("No release target for " + target);
  const [binary, directory, suffixes] = layout;
  const { cpSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const { f, app, asar } = await asarFixture(t);
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
  const git = (...args) => execFileSync("git", args, { cwd: f.root, env, encoding: "utf8" }).trim();
  git("init", "-q");
  git(
    "-c",
    "user.name=HUHU fixture",
    "-c",
    "user.email=fixture@invalid.local",
    "-c",
    "commit.gpgSign=false",
    "commit",
    "-qm",
    "packaging fixture",
    "--allow-empty",
  );
  const commit = git("rev-parse", "HEAD");
  const { version } = JSON.parse(readFileSync(path.join(app, "package.json"), "utf8"));
  const release = path.join(f.root, "apps/desktop/release");
  const resources = path.join(release, directory);
  f.write(f.root, "package.json", JSON.stringify({ version }));
  f.write(app, "out/build-info.json", JSON.stringify({ version, commit }));
  f.write(release, binary, "fixture");
  cpSync(f.desktop, path.join(f.root, "apps/desktop/out/renderer"), { recursive: true });
  cpSync(f.web, path.join(f.root, "apps/web/dist"), { recursive: true });
  cpSync(f.web, path.join(resources, "web"), { recursive: true });
  await writeArchive(asar.createPackage(app, path.join(resources, "app.asar")));
  function pair(source, destination) {
    f.write(f.root, source, "fixture");
    f.write(resources, destination, "fixture");
  }
  for (const provider of ["codex", "claude", "pi", "agy"])
    pair("plugins/homecli/src/engine/" + provider + "-dispatch-helper.cjs", provider + "-dispatch/helper.cjs");
  for (const name of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) pair(name, name);
  for (const name of ["huhu", "huhu.cmd"]) pair("apps/desktop/resources/bin/" + name, "bin/" + name);
  pair("apps/cli/dist/cli.mjs", "cli/cli.mjs");
  pair("examples/plugins/sample/index.js", "plugins/sample/index.js");
  pair("apps/desktop/resources/demo-vault/demo.md", "demo-vault/demo.md");
  pair("apps/desktop/dist/skills/demo/SKILL.md", "skills/demo/SKILL.md");
  const sums = suffixes.map((suffix) => {
    const name = "HUHU-" + version + "-" + target + "." + suffix;
    f.write(release, name, "fixture");
    return createHash("sha256").update("fixture").digest("hex") + "  " + name;
  });
  f.write(release, "SHA256SUMS-" + target + ".txt", sums.join("\n") + "\n");
  const cli = path.join(import.meta.dirname, "verify-release-packaging.mjs");
  const run = () => {
    const result = spawnSync(process.execPath, [cli, target], {
      cwd: f.root,
      env: { ...env, GITHUB_SHA: commit },
      encoding: "utf8",
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    return result;
  };
  const valid = run();
  assert.equal(valid.status, 0, valid.stderr);
  const receipt = path.join(f.root, "test-results", "release-packaging-" + target + ".json");
  const verified = JSON.parse(readFileSync(receipt, "utf8"));
  assert.equal(verified.commit, commit);
  assert.deepEqual(verified.extraResourceFiles, { plugins: 1, demo: 1, skills: 1 });
  rmSync(receipt);
  for (const destination of ["codex-dispatch/helper.cjs", "skills/demo/SKILL.md"]) {
    f.write(resources, destination, "changed");
    const drift = run();
    assert.equal(drift.status, 1, drift.stderr);
    assert.match(drift.stderr, /extraResource differs:/);
    assert.ok(drift.stderr.includes(path.normalize(destination)), drift.stderr);
    assert.equal(existsSync(receipt), false);
    f.write(resources, destination, "fixture");
  }
});
