import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { ownedFileDigest, fixtureSocketBudget } from "../tests/e2e/helpers/owned-packaged-plan.ts";
import { OwnedDesktopProcesses } from "../tests/e2e/helpers/owned-desktop-close.ts";
import { requireReleaseRun } from "./release-run-context.ts";

// Preserve both original smoke witnesses, using only this job's newly
// allocated fixture and known launch handles. Never use a developer profile.
const e = process.env;
const mode = process.argv[2];
assert.ok(mode === "appimage" || mode === "cli");
assert.equal(process.argv.length, 3);
const checkout = realpathSync.native(process.cwd());
const commit = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
  cwd: checkout,
  stdio: ["ignore", "pipe", "pipe"],
  timeout: 15000,
}).trim();
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
requireReleaseRun(e, process, commit, version, "package", "linux-x64");
const verified = JSON.parse(readFileSync("test-results/release-packaging-linux-x64.json", "utf8"));
assert.equal(verified.commit, commit);
assert.equal(verified.version, version);
assert.equal(verified.target, "linux-x64");
const assetName = "HUHU-" + version + "-linux-x64.AppImage";
const matches = verified.assets.filter((a) => a.name === assetName);
assert.equal(matches.length, 1);
const artifact = path.join(checkout, "apps/desktop/release", assetName),
  assetSha = matches[0].sha256;
assert.equal(await ownedFileDigest(artifact), assetSha);
const root = realpathSync.native(mkdtempSync(path.join(realpathSync.native("/tmp"), "a24-s-")));
const vault = path.join(root, "vault"),
  runtime = path.join(root, "r"),
  profile = path.join(root, "desktop");
for (const f of [
  vault,
  runtime,
  profile,
  ...["home", "config", "data", "state", "cache", "codex", "claude", "pi", "pi-sessions"].map((n) =>
    path.join(root, n),
  ),
])
  mkdirSync(f, { mode: 0o700 });
assert.ok(fixtureSocketBudget(runtime));
const env = {
  PATH: e.PATH,
  LANG: "C.UTF-8",
  GIO_USE_VFS: "local",
  HOME: path.join(root, "home"),
  USERPROFILE: path.join(root, "home"),
  XDG_RUNTIME_DIR: runtime,
  XDG_CONFIG_HOME: path.join(root, "config"),
  XDG_DATA_HOME: path.join(root, "data"),
  XDG_STATE_HOME: path.join(root, "state"),
  XDG_CACHE_HOME: path.join(root, "cache"),
  TMPDIR: root,
  TMP: root,
  TEMP: root,
  CODEX_HOME: path.join(root, "codex"),
  CLAUDE_CONFIG_DIR: path.join(root, "claude"),
  PI_CODING_AGENT_DIR: path.join(root, "pi"),
  PI_CODING_AGENT_SESSION_DIR: path.join(root, "pi-sessions"),
  HUHU_VAULT: vault,
  HUHU_DESKTOP_USER_DATA: profile,
  HC_SOCKET: path.join(runtime, "hc.sock"),
};
assert.equal(lstatSync(env.HC_SOCKET, { throwIfNoEntry: false }), undefined);
const metrics = {
  appimageRuntimeReady: false,
  cliVersion: false,
  cliSkill: false,
  desktopInitialized: false,
  normalCliEngineStopped: false,
  cliStartedEngine: false,
  cliVaultInfo: false,
  fixtureGroupDrained: false,
  knownFixtureProcessesDrained: false,
};
const result = { protocol: 1, commit, version, target: "linux-x64", mode, assetName, assetSha256: assetSha, metrics };
function ordinaryFile(f) {
  const st = lstatSync(f, { throwIfNoEntry: false });
  if (!st) return false;
  assert.ok(st.isFile() && st.nlink === 1 && realpathSync.native(f) === f);
  return true;
}
function findDescriptor() {
  const dir = path.join(vault, ".huhu", "runtime");
  if (!lstatSync(dir, { throwIfNoEntry: false })) return null;
  assert.ok(realpathSync.native(dir) === dir && lstatSync(dir).isDirectory());
  const candidates = [];
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    if (!item.isDirectory()) continue;
    const p = path.join(dir, item.name, "engine.json");
    if (!ordinaryFile(p)) continue;
    const stat = lstatSync(p);
    assert.ok(stat.size > 0 && stat.size <= 65536);
    const d = JSON.parse(readFileSync(p, "utf8"));
    assert.ok(Number.isSafeInteger(d.pid) && d.pid > 0);
    candidates.push({ pid: d.pid });
  }
  assert.ok(candidates.length <= 1, "ambiguous Engine descriptor in newly created synthetic Vault");
  return candidates[0] ?? null;
}
function cli(binary, args) {
  return execFileSync(binary, args, {
    cwd: vault,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30000,
    maxBuffer: 8 * 1024 * 1024,
  }).trim();
}
async function waitUntil(predicate, ms) {
  const start = performance.now();
  while (performance.now() - start <= ms) {
    const value = predicate();
    if (value) return { value, ms: performance.now() - start };
    await delay(100);
  }
  throw Error("original smoke deadline exceeded");
}
async function launch(executable, args, witness, timeout) {
  const child = spawn(
    "/usr/bin/xvfb-run",
    ["-a", executable, ...args, "--no-sandbox", "--ozone-platform=x11", "--user-data-dir=" + profile],
    { cwd: root, env, detached: true, stdio: ["ignore", "ignore", "ignore"] },
  );
  await once(child, "spawn");
  const exited = once(child, "exit");
  const pid = child.pid;
  assert.ok(pid > 0);
  let registry;
  const handleLive = () => child.exitCode === null && child.signalCode === null;
  const groupGone = () => {
    try {
      process.kill(-pid, 0);
      return false;
    } catch (error) {
      if (error?.code === "ESRCH") return true;
      throw error;
    }
  };
  const close = async ({ deferDrain = false } = {}) => {
    // Signal only the dedicated group while its actual child leader is live.
    // No numeric/group signal is sent after that child has exited.
    if (handleLive()) {
      if (registry) {
        registry.capture();
        if (!registry.owns(pid)) throw Error("actual owned smoke group leader identity changed");
        process.kill(-pid, "SIGTERM");
      } else {
        // Constructor failure leaves only the actual child handle eligible.
        child.kill("SIGTERM");
      }
    }
    if (handleLive()) {
      let timer;
      try {
        await Promise.race([
          exited,
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(Error("owned smoke group did not naturally finish")), 8000);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    }
    if (!deferDrain) {
      if (registry) {
        try {
          await registry.waitForExit();
          metrics.knownFixtureProcessesDrained = true;
        } finally {
          registry.dispose();
        }
      }
      assert.ok(groupGone(), "actual owned smoke process group still exists");
      metrics.fixtureGroupDrained = true;
    }
  };
  try {
    registry = new OwnedDesktopProcesses(vault, pid);
    const observed = await waitUntil(() => {
      if (!handleLive()) throw Error("actual AppImage/desktop exited before its original smoke witness");
      registry.capture();
      if (witness === "engine") {
        const d = findDescriptor();
        return d && registry.owns(d.pid) ? d : null;
      }
      return ordinaryFile(path.join(vault, ".huhu/vault.json"));
    }, timeout);
    return { registry, close, groupGone, witnessMs: observed.ms };
  } catch (error) {
    try {
      await close();
    } catch (cleanup) {
      throw new AggregateError([error, cleanup], "owned startup/close incomplete");
    }
    throw error;
  }
}
if (mode === "appimage") {
  // Original smoke actually invokes AppImage --appimage-extract-and-run, not
  // a supplied independent binary, and has twenty one-second polling attempts.
  const started = await launch(artifact, ["--appimage-extract-and-run"], "engine", 20000);
  metrics.appimageRuntimeReady = true;
  result.startupMs = started.witnessMs;
  await started.close();
} else {
  const extracted = path.join(root, "extract");
  mkdirSync(extracted, { mode: 0o700 });
  execFileSync(artifact, ["--appimage-extract"], { cwd: extracted, env, stdio: "ignore", timeout: 120000 });
  const payload = path.join(extracted, "squashfs-root"),
    executable = path.join(payload, "huhu"),
    asar = path.join(payload, "resources/app.asar");
  assert.equal(await ownedFileDigest(executable), verified.executable.sha256);
  assert.equal(await ownedFileDigest(asar), verified.asar.sha256);
  const bin = path.join(payload, "resources/bin/huhu");
  assert.equal(cli(bin, ["--version"]), version);
  metrics.cliVersion = true;
  const manual = cli(bin, ["--skill"]);
  for (const required of ["huhu-guide/SKILL.md", "huhu-guide/references/cli.md", "huhu-guide/references/mcp.md"])
    assert.ok(manual.includes(required));
  metrics.cliSkill = true;
  const app = await launch(executable, [], "vault", 25000);
  metrics.desktopInitialized = true;
  result.startupMs = app.witnessMs;
  const failures = [];
  try {
    await app.close({ deferDrain: true });
    cli(bin, ["engine", "stop", "--vault", vault]);
    await app.registry.waitForExit();
    metrics.knownFixtureProcessesDrained = true;
    assert.ok(app.groupGone());
    metrics.fixtureGroupDrained = true;
    assert.equal(findDescriptor(), null, "ordinary desktop Engine was not stopped before CLI auto-start");
    metrics.normalCliEngineStopped = true;
    const gateway = path.join(vault, ".huhu", "gateway");
    mkdirSync(gateway, { recursive: true, mode: 0o700 });
    assert.equal(realpathSync.native(gateway), gateway);
    const file = path.join(gateway, "tool-access.json");
    let policy = { formatVersion: 1, revision: 0, choices: {} };
    if (ordinaryFile(file)) policy = JSON.parse(readFileSync(file, "utf8"));
    assert.ok(policy.choices && typeof policy.choices === "object" && !Array.isArray(policy.choices));
    policy.choices["vault.info"] = true;
    writeFileSync(file, JSON.stringify(policy), { flag: ordinaryFile(file) ? "w" : "wx", mode: 0o600 });
    const info = JSON.parse(cli(bin, ["call", "vault.info", "--vault", vault, "--json"]));
    assert.equal(info.ok, true);
    metrics.cliVaultInfo = true;
    const fresh = await waitUntil(findDescriptor, 10000);
    assert.ok(fresh.value.pid > 0);
    metrics.cliStartedEngine = true;
  } catch (error) {
    failures.push(error);
  }
  try {
    app.registry.dispose();
  } catch (error) {
    failures.push(error);
  }
  try {
    cli(bin, ["engine", "stop", "--vault", vault]);
    assert.equal(findDescriptor(), null);
  } catch (error) {
    failures.push(error);
  }
  if (failures.length > 1) throw new AggregateError(failures, "CLI smoke and private cleanup incomplete");
  if (failures.length) throw failures[0];
}
assert.equal(await ownedFileDigest(artifact), assetSha);
result.originalSmokeQualified = true;
writeFileSync(
  path.join(checkout, "test-results", "release-linux-smoke-" + mode + ".json"),
  JSON.stringify(result, null, 2) + "\n",
  { flag: "wx", mode: 0o600 },
);
// Private root is retained until the independent hosted subreaper proves all
// owned descendants, including the CLI's actual auto-started Engine, have drained.
