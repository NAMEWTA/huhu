import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, realpathSync, rmSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import {
  parseOwnedPackagedPlan,
  assertOwnedSecretService,
  verifyOwnedRunningPayload,
  verifyOwnedVaultPath,
  fixtureSocketBudget,
  ownedPackagedCoreEndpoint,
  ownedPackagedCorePresent,
} from "../tests/e2e/helpers/owned-packaged-plan.ts";
const sha = (x) => createHash("sha256").update(x).digest("hex");
const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});
function fixture(platform, arch, presentation) {
  const root = realpathSync.native(mkdtempSync(path.join(tmpdir(), "a24-proof-")));
  roots.push(root);
  const checkout = path.join(root, "product"),
    runnerTemp = root,
    profile = path.join(root, "profile");
  mkdirSync(profile);
  const version = "0.0.23",
    commit = "a".repeat(40),
    target = platform === "win32" ? "win32-x64" : platform === "darwin" ? "darwin-arm64" : "linux-x64";
  const rel = path.join(checkout, "apps", "desktop", "release");
  mkdirSync(rel, { recursive: true });
  const suffix =
    target === "win32-x64"
      ? "exe"
      : target === "darwin-arm64"
        ? "dmg"
        : presentation === "installed"
          ? "deb"
          : "AppImage";
  const asset = path.join(rel, "HUHU-" + version + "-" + target + "." + suffix);
  writeFileSync(asset, "synthetic installer only");
  let executable,
    installation = null,
    resources;
  if (presentation === "unpacked")
    executable =
      target === "win32-x64"
        ? path.join(rel, "win-unpacked", "HUHU.exe")
        : target === "darwin-arm64"
          ? path.join(rel, "mac-arm64", "HUHU.app", "Contents", "MacOS", "HUHU")
          : path.join(rel, "linux-unpacked", "huhu");
  else if (presentation === "installed") {
    const ir = path.join(root, "install");
    mkdirSync(ir);
    installation = { method: target === "win32-x64" ? "nsis" : "dmg-copy", root: ir };
    executable =
      target === "win32-x64" ? path.join(ir, "HUHU.exe") : path.join(ir, "HUHU.app", "Contents", "MacOS", "HUHU");
  } else executable = path.join(profile, "appimage-extracted", "huhu");
  resources =
    target === "darwin-arm64"
      ? path.resolve(path.dirname(executable), "../Resources")
      : path.join(path.dirname(executable), "resources");
  mkdirSync(path.dirname(executable), { recursive: true });
  mkdirSync(resources, { recursive: true });
  writeFileSync(executable, "synthetic executable");
  writeFileSync(path.join(resources, "app.asar"), "synthetic ASAR");
  const ctx = { root: profile, checkout, runnerTemp, commit, version, platform, arch };
  const plan = {
    protocol: 1,
    commit,
    version,
    target,
    presentation,
    selection: presentation === "appimage" ? "credentials" : "stock",
    credentialBackend: "none",
    asset: { path: asset, sha256: sha("synthetic installer only") },
    executable: { path: presentation === "appimage" ? null : executable, sha256: sha("synthetic executable") },
    asarSha256: sha("synthetic ASAR"),
    installation,
  };
  return {
    plan,
    ctx,
    executable,
    resources,
    profile,
    running: { packaged: true, executable, resources, platform, arch, version },
  };
}
test("real synthetic installed Windows and mac payloads remain distinct from assets and actual executable/ASAR bytes", async () => {
  for (const [p, a] of [
    ["win32", "x64"],
    ["darwin", "arm64"],
  ]) {
    const f = fixture(p, a, "installed");
    const plan = parseOwnedPackagedPlan(f.plan, f.ctx);
    assert.equal(plan.presentation, "installed");
    await verifyOwnedRunningPayload(plan, f.running, f.executable);
  }
});
test("real synthetic unpacked and AppImage shapes separate and actual extracted run bound", async () => {
  for (const presentation of ["unpacked", "appimage"]) {
    const f = fixture("linux", "x64", presentation);
    const plan = parseOwnedPackagedPlan(f.plan, f.ctx);
    await verifyOwnedRunningPayload(plan, f.running, f.executable);
    await assert.rejects(() => verifyOwnedRunningPayload(plan, { ...f.running, packaged: false }, f.executable));
  }
});
test("different actual source, arch, presentation, package path and digest are never accepted", () => {
  const f = fixture("win32", "x64", "installed");
  for (const modify of [
    (p) => (p.commit = "b".repeat(40)),
    (p) => (p.target = "darwin-arm64"),
    (p) => (p.presentation = "appimage"),
    (p) => (p.asset.path += ".other"),
    (p) => (p.executable.sha256 = "invalid"),
    (p) => (p.installation.method = "deb"),
    (p) => (p.credentialBackend = "secret-service"),
    (p) => (p.executable.path = f.ctx.checkout),
  ]) {
    const value = structuredClone(f.plan);
    modify(value);
    assert.throws(() => parseOwnedPackagedPlan(value, f.ctx));
  }
});
test("same-size changed installed actual ASAR and wrong runtime version fail", async () => {
  const f = fixture("darwin", "arm64", "installed");
  const plan = parseOwnedPackagedPlan(f.plan, f.ctx);
  await assert.rejects(() => verifyOwnedRunningPayload(plan, { ...f.running, version: "0.0.22" }, f.executable));
  writeFileSync(path.join(f.resources, "app.asar"), "synthetic ASAr");
  await assert.rejects(() => verifyOwnedRunningPayload(plan, f.running, f.executable));
});
test("actual own fixture directory accepted; unrelated sibling and byte-overlong runtime refused", () => {
  const f = fixture("linux", "x64", "unpacked");
  const own = path.join(f.profile, "vault");
  mkdirSync(own);
  verifyOwnedVaultPath(f.profile, own);
  assert.throws(() => verifyOwnedVaultPath(f.profile, f.ctx.checkout));
  assert.equal(fixtureSocketBudget("/" + "x".repeat(57)), true);
  assert.equal(fixtureSocketBudget("/" + "x".repeat(58)), false);
  assert.equal(fixtureSocketBudget("/" + "字".repeat(20)), false);
});
test("Debian plan demands real package status metadata shape and installed /opt path, not arbitrary unwrapped asset", () => {
  const f = fixture("linux", "x64", "unpacked");
  const p = structuredClone(f.plan);
  p.presentation = "installed";
  p.asset.path = path.join(f.ctx.checkout, "apps/desktop/release/HUHU-0.0.23-linux-x64.deb");
  p.executable.path = "/opt/HUHU/huhu";
  p.installation = {
    method: "deb",
    root: "/opt/HUHU",
    packageName: "huhu",
    packageVersion: "0.0.23",
    packageArch: "amd64",
  };
  assert.equal(parseOwnedPackagedPlan(p, f.ctx).installation.method, "deb");
  for (const root of ["/OPT/HUHU", "/opt/../outside", "/opt/team\\app", "/opt/HUHU/.."]) {
    const wrong = structuredClone(p);
    wrong.installation.root = root;
    wrong.executable.path = root + "/huhu";
    assert.throws(() => parseOwnedPackagedPlan(wrong, f.ctx));
  }
  p.installation.packageArch = "arm64";
  assert.throws(() => parseOwnedPackagedPlan(p, f.ctx));
});

test("strict packaged Core uses a private per-launch endpoint, not the default host pipe", async () => {
  const f = fixture("linux", "x64", "unpacked");
  const runtime = path.join(f.profile, "runtime");
  mkdirSync(runtime, { mode: 0o700 });
  const nonce = "ab".repeat(16);
  const win = ownedPackagedCoreEndpoint(runtime, "win32", nonce);
  assert.equal(win, "\\\\.\\pipe\\huhu-a24-" + nonce + ".sock");
  assert.notEqual(win, ownedPackagedCoreEndpoint(runtime, "win32", "cd".repeat(16)));
  assert.throws(() => ownedPackagedCoreEndpoint(runtime, "win32", "bad"));
  const unix = path.join(runtime, "hc.sock");
  if (fixtureSocketBudget(runtime)) assert.equal(ownedPackagedCoreEndpoint(runtime, "linux", nonce), unix);
  else assert.throws(() => ownedPackagedCoreEndpoint(runtime, "linux", nonce));
  if (process.platform !== "win32") {
    assert.equal(await ownedPackagedCorePresent(unix), false);
    writeFileSync(unix, "ordinary synthetic file");
    await assert.rejects(() => ownedPackagedCorePresent(unix));
  }
});

test("the standalone Node smoke runner can load the owned process registry", async () => {
  const { OwnedDesktopProcesses } = await import("../tests/e2e/helpers/owned-desktop-close.ts");
  assert.equal(typeof OwnedDesktopProcesses, "function");
});

test("only the isolated Secret Service session created for this launch is accepted", () => {
  const bus = "unix:path=/fixture/owned";
  assert.throws(() => assertOwnedSecretService({}), /Secret Service/);
  assert.throws(() => assertOwnedSecretService({ DBUS_SESSION_BUS_ADDRESS: bus }), /Secret Service/);
  assert.throws(
    () => assertOwnedSecretService({ DBUS_SESSION_BUS_ADDRESS: bus, HUHU_ACCEPTANCE_DBUS_ADDRESS: "unix:path=/other" }),
    /Secret Service/,
  );
  assertOwnedSecretService({ DBUS_SESSION_BUS_ADDRESS: bus, HUHU_ACCEPTANCE_DBUS_ADDRESS: bus });
});
