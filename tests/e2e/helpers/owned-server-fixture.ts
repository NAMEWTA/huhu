import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { accessSync, constants, lstatSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { coreSockets, stopScopedCore } from "./core-cleanup.js";
import { ownedFileDigest, ownedPackagedCoreEndpoint } from "./owned-packaged-plan.js";
import { readFileSync } from "node:fs";
import { requireReleaseRun } from "../../../scripts/release-run-context.ts";

const laneRef = "refs/heads/qa/workbench-delivery-a24-owned-installers-20261225";
const hcVersion = "0.1.23";
const hcDigest = "10efdba04b80f46be9c13a68fc28f9293084456f778f60c49f1ed0e4e6eedbee";
type ServerFixtureLabel = "first" | "journey3";

function isInside(parent: string, child: string) {
  const relative = path.relative(parent, child);
  return Boolean(relative && relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative));
}
function canonicalDirectory(file: string) {
  assert.ok(path.isAbsolute(file));
  assert.equal(realpathSync(file), file);
  const stat = lstatSync(file, { bigint: true });
  assert.ok(stat.isDirectory() && !stat.isSymbolicLink());
  return stat;
}
function ownPrivateDirectory(file: string) {
  const stat = canonicalDirectory(file);
  assert.equal(stat.uid, BigInt(process.getuid!()));
  assert.equal(stat.mode & 0o077n, 0n);
  return stat;
}
function strictLane() {
  assert.equal(process.platform, "linux");
  assert.equal(process.arch, "x64");
  const e = process.env;
  if (e.HUHU_RELEASE_OWNED_SERVER !== undefined) {
    assert.equal(e.HUHU_RELEASE_OWNED_SERVER, "1");
    assert.equal(e.HUHU_A24_OWNED_SERVER, undefined);
    const commit = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 15_000,
    }).trim();
    const version = JSON.parse(readFileSync("package.json", "utf8")).version;
    requireReleaseRun(e, process, commit, version, "linux-server", "server-linux-amd64");
    const runner = realpathSync(e.RUNNER_TEMP!);
    const reportRoot = e.HUHU_RELEASE_SERVER_ROOT!;
    const parent = path.join(reportRoot, "s");
    ownPrivateDirectory(reportRoot);
    ownPrivateDirectory(parent);
    assert.ok(isInside(runner, reportRoot));
    assert.equal(path.basename(reportRoot), "rs-" + e.GITHUB_RUN_ID + "-" + e.GITHUB_RUN_ATTEMPT);
    assert.equal(realpathSync(tmpdir()), parent);
    return { e, parent, reportRoot };
  }
  assert.equal(e.HUHU_A24_OWNED_SERVER, "1");
  assert.equal(e.GITHUB_ACTIONS, "true");
  assert.equal(e.RUNNER_ENVIRONMENT, "github-hosted");
  assert.equal(e.RUNNER_OS, "Linux");
  assert.equal(e.GITHUB_EVENT_NAME, "push");
  assert.equal(e.GITHUB_REF, laneRef);
  assert.equal(e.GITHUB_REPOSITORY?.toLowerCase(), "namewta/huhu");
  assert.equal(e.HUHU_A24_TARGET, "server-linux-amd64");
  assert.match(e.HUHU_A24_PRODUCT_SHA ?? "", /^[a-f0-9]{40}$/u);
  assert.equal(e.GITHUB_SHA, e.HUHU_A24_PRODUCT_SHA);
  assert.equal(
    execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 15_000,
    }).trim(),
    e.HUHU_A24_PRODUCT_SHA,
  );
  const runner = realpathSync(e.RUNNER_TEMP!);
  const reportRoot = e.HUHU_QA_REPORT_DIR!;
  const parent = e.HUHU_QA_SCRATCH_DIR!;
  ownPrivateDirectory(reportRoot);
  ownPrivateDirectory(parent);
  assert.ok(isInside(runner, reportRoot) && path.join(reportRoot, "s") === parent);
  assert.equal(realpathSync(tmpdir()), parent);
  assert.equal(process.cwd(), e.HUHU_QA_PRODUCT_DIR);
  return { e, parent, reportRoot };
}

export function ownedServerMode() {
  const value = process.env.HUHU_RELEASE_OWNED_SERVER ?? process.env.HUHU_A24_OWNED_SERVER;
  if (value === undefined) return false;
  assert.equal(value, "1");
  strictLane();
  return true;
}

export async function verifiedOwnedServerHc() {
  const { e, reportRoot } = strictLane();
  const binary = path.join(reportRoot, "hc-0.1.23", "hc");
  assert.equal(e.HUHU_HOMECLI_HC_BIN, binary);
  assert.equal(e.HUHU_RELEASE_HC_SHA256 ?? e.HUHU_A24_HC_SHA256, hcDigest);
  assert.equal(e.HUHU_RELEASE_HC_VERSION ?? e.HUHU_A24_HC_VERSION, hcVersion);
  ownPrivateDirectory(path.dirname(binary));
  accessSync(binary, constants.X_OK);
  assert.equal(await ownedFileDigest(binary), hcDigest);
  return binary;
}

export interface OwnedServerFixture {
  readonly scratch: string;
  readonly runtime: string;
  readonly socket: string;
  readonly rootIdentity: { readonly device: string; readonly inode: string };
  readonly runtimeIdentity: { readonly device: string; readonly inode: string };
}
const identity = (s: ReturnType<typeof ownPrivateDirectory>) => ({
  device: String(s.dev),
  inode: String(s.ino),
});
export function allocateOwnedServerFixture(label: ServerFixtureLabel): OwnedServerFixture {
  const { parent, reportRoot } = strictLane();
  assert.ok(label === "first" || label === "journey3");
  const scratch = mkdtempSync(path.join(parent, "v"));
  const info = ownPrivateDirectory(scratch);
  assert.equal(path.dirname(scratch), parent);
  assert.match(path.basename(scratch), /^v[A-Za-z0-9]{6}$/u);
  const runtime = path.join(scratch, "r");
  mkdirSync(runtime, { mode: 0o700 });
  const runtimeInfo = ownPrivateDirectory(runtime);
  const socket = ownedPackagedCoreEndpoint(runtime, "linux", randomUUID().replaceAll("-", ""));
  assert.equal(lstatSync(socket, { throwIfNoEntry: false }), undefined);
  // The supervisor reads only these exact registry identities after the entire
  // stage has drained. Retaining the roots in-test prevents deleting live state.
  const rootIdentity = identity(info);
  writeFileSync(
    path.join(reportRoot, "server-fixture-" + label + ".json"),
    JSON.stringify({ protocol: 1, label, basename: path.basename(scratch), ...rootIdentity }) + "\n",
    { flag: "wx", mode: 0o600 },
  );
  return { scratch, runtime, socket, rootIdentity, runtimeIdentity: identity(runtimeInfo) };
}

export function ownedServerEnvironment(fixture: OwnedServerFixture, binary: string) {
  assert.deepEqual(identity(ownPrivateDirectory(fixture.scratch)), fixture.rootIdentity);
  assert.deepEqual(identity(ownPrivateDirectory(fixture.runtime)), fixture.runtimeIdentity);
  assert.equal(path.join(fixture.runtime, "hc.sock"), fixture.socket);
  for (const folder of ["config", "data", "cache"]) {
    mkdirSync(path.join(fixture.scratch, folder), { mode: 0o700 });
  }
  return {
    TMPDIR: fixture.scratch,
    TMP: fixture.scratch,
    TEMP: fixture.scratch,
    XDG_RUNTIME_DIR: fixture.runtime,
    XDG_CONFIG_HOME: path.join(fixture.scratch, "config"),
    XDG_DATA_HOME: path.join(fixture.scratch, "data"),
    XDG_CACHE_HOME: path.join(fixture.scratch, "cache"),
    HC_SOCKET: fixture.socket,
    HUHU_HOMECLI_HC_BIN: binary,
  };
}

export async function stopOwnedServerCore(fixture: OwnedServerFixture, binary: string, env: NodeJS.ProcessEnv) {
  assert.deepEqual(identity(ownPrivateDirectory(fixture.scratch)), fixture.rootIdentity);
  assert.deepEqual(identity(ownPrivateDirectory(fixture.runtime)), fixture.runtimeIdentity);
  assert.equal(fixture.socket, path.join(fixture.runtime, "hc.sock"));
  assert.equal(env.HC_SOCKET, fixture.socket);
  assert.equal(env.XDG_RUNTIME_DIR, fixture.runtime);
  assert.equal(await verifiedOwnedServerHc(), binary);
  // No process enumeration or server-status PID lookups: only the exact newly
  // allocated endpoint and its private holder sockets. Outer subreaper proves
  // native descendants are gone, independently of this normal CLI response.
  if (coreSockets(fixture.socket).length) await stopScopedCore(binary, env, fixture.socket);
  assert.deepEqual(coreSockets(fixture.socket), []);
}
