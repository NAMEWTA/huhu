import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, lstatSync, readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { createConnection } from "node:net";
import path from "node:path";

export type PackagedTarget = "linux-x64" | "darwin-arm64" | "win32-x64";
export type Presentation = "unpacked" | "appimage" | "installed";
export type CredentialBackend = "none" | "secret-service" | "temporary-keychain" | "credential-manager";
interface Asset {
  path: string;
  sha256: string;
}
interface Installation {
  method: "dmg-copy" | "nsis" | "deb";
  root: string;
  packageName?: string;
  packageVersion?: string;
  packageArch?: string;
}
export interface OwnedPackagedPlan {
  protocol: 1;
  commit: string;
  version: string;
  target: PackagedTarget;
  presentation: Presentation;
  credentialBackend: CredentialBackend;
  selection: "stock" | "credentials";
  asset: Asset;
  executable: { path: string | null; sha256: string };
  asarSha256: string;
  installation: Installation | null;
}
export interface OwnedPackagedContext {
  checkout: string;
  root: string;
  runnerTemp: string;
  commit: string;
  version: string;
  platform: NodeJS.Platform;
  arch: string;
}
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const exactKeys = (v: unknown, keys: string[]): v is Record<string, unknown> =>
  isObject(v) && Object.keys(v).sort().join(",") === [...keys].sort().join(",");
const sha = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/u.test(v);
const isInside = (root: string, file: string) => {
  const relative = path.relative(root, file);
  return !!relative && relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative);
};
const canonical = (file: string) => {
  assert.ok(path.isAbsolute(file) && realpathSync.native(file) === file, "owned packaged path is noncanonical");
  return file;
};
function ordinaryFile(file: string) {
  canonical(file);
  const info = lstatSync(file);
  assert.ok(info.isFile() && info.size > 0, "owned packaged file missing");
}
export async function ownedFileDigest(file: string) {
  ordinaryFile(file);
  const hasher = createHash("sha256");
  for await (const chunk of createReadStream(file)) hasher.update(chunk);
  return hasher.digest("hex");
}
function targetFor(platform: NodeJS.Platform, arch: string): PackagedTarget {
  const target =
    platform === "darwin" && arch === "arm64"
      ? "darwin-arm64"
      : platform === "win32" && arch === "x64"
        ? "win32-x64"
        : platform === "linux" && arch === "x64"
          ? "linux-x64"
          : null;
  assert.ok(target, "unsupported owned packaged host");
  return target;
}
function unpackedExecutable(ctx: OwnedPackagedContext, target: PackagedTarget) {
  return path.join(
    ctx.checkout,
    "apps",
    "desktop",
    "release",
    ...(target === "darwin-arm64"
      ? ["mac-arm64", "HUHU.app", "Contents", "MacOS", "HUHU"]
      : target === "win32-x64"
        ? ["win-unpacked", "HUHU.exe"]
        : ["linux-unpacked", "huhu"]),
  );
}
export function packagedResources(executable: string, target: PackagedTarget) {
  return target === "darwin-arm64"
    ? path.resolve(path.dirname(executable), "../Resources")
    : path.join(path.dirname(executable), "resources");
}
/** Fixed shape and paths in explicit current context. The actual receipt is private. */
export function parseOwnedPackagedPlan(value: unknown, ctx: OwnedPackagedContext): OwnedPackagedPlan {
  assert.ok(
    exactKeys(value, [
      "protocol",
      "commit",
      "version",
      "target",
      "presentation",
      "credentialBackend",
      "selection",
      "asset",
      "executable",
      "asarSha256",
      "installation",
    ]),
    "invalid owned packaged plan",
  );
  assert.equal(value.protocol, 1);
  assert.equal(value.commit, ctx.commit);
  assert.match(ctx.commit, /^[a-f0-9]{40}$/u);
  assert.equal(value.version, ctx.version);
  assert.match(ctx.version, /^\d+\.\d+\.\d+$/u);
  const target = targetFor(ctx.platform, ctx.arch);
  assert.equal(value.target, target);
  assert.ok(
    value.presentation === "unpacked" || value.presentation === "appimage" || value.presentation === "installed",
    "unknown presentation kind",
  );
  const presentation = value.presentation;
  assert.ok(value.selection === "stock" || value.selection === "credentials", "unknown packaged selection");
  if (presentation === "appimage")
    assert.equal(value.selection, "credentials", "AppImage candidate scope is the original credential journey");
  assert.ok(presentation !== "appimage" || target === "linux-x64", "AppImage only supports Linux x64");
  const backend =
    target === "linux-x64" ? "secret-service" : target === "darwin-arm64" ? "temporary-keychain" : "credential-manager";
  assert.ok(
    value.credentialBackend === "none" || value.credentialBackend === backend,
    "credential backend differs from actual host",
  );
  assert.ok(
    exactKeys(value.asset, ["path", "sha256"]) && typeof value.asset.path === "string" && sha(value.asset.sha256),
    "invalid release asset",
  );
  const suffix =
    target === "darwin-arm64"
      ? "dmg"
      : target === "win32-x64"
        ? "exe"
        : presentation === "installed"
          ? "deb"
          : "AppImage";
  assert.equal(
    value.asset.path,
    path.join(ctx.checkout, "apps", "desktop", "release", "HUHU-" + ctx.version + "-" + target + "." + suffix),
    "wrong actual release asset path",
  );
  assert.ok(
    exactKeys(value.executable, ["path", "sha256"]) && sha(value.executable.sha256) && sha(value.asarSha256),
    "invalid executable or ASAR digest",
  );
  if (presentation === "appimage") {
    assert.equal(value.executable.path, null, "AppImage extracted path is bound only by the running candidate helper");
    assert.equal(value.installation, null);
  } else if (presentation === "unpacked") {
    assert.equal(value.executable.path, unpackedExecutable(ctx, target), "wrong actual unpacked executable");
    assert.equal(value.installation, null);
  } else {
    assert.ok(
      typeof value.executable.path === "string" && isObject(value.installation),
      "missing installed executable/receipt",
    );
    const method = target === "darwin-arm64" ? "dmg-copy" : target === "win32-x64" ? "nsis" : "deb",
      inst = value.installation;
    assert.ok(
      exactKeys(
        inst,
        method === "deb" ? ["method", "root", "packageName", "packageVersion", "packageArch"] : ["method", "root"],
      ),
      "invalid installation evidence",
    );
    assert.equal(inst.method, method);
    assert.ok(typeof inst.root === "string" && path.isAbsolute(inst.root), "invalid installation directory");
    assert.ok(isInside(inst.root, value.executable.path), "installed executable outside actual installation directory");
    if (method === "deb") {
      assert.ok(
        inst.root.startsWith("/opt/") &&
          inst.root === path.posix.resolve(inst.root) &&
          !inst.root.includes("\\") &&
          path.posix.basename(value.executable.path) === "huhu",
        "unexpected Debian installation location",
      );
      assert.ok(
        typeof inst.packageName === "string" && /^[a-z0-9][a-z0-9+.-]+$/u.test(inst.packageName),
        "invalid actual Debian package name",
      );
      assert.ok(
        typeof inst.packageVersion === "string" && /^[A-Za-z0-9.+:~_-]+$/u.test(inst.packageVersion),
        "invalid actual Debian package version",
      );
      assert.equal(inst.packageArch, "amd64");
      assert.equal(value.executable.path, path.posix.join(inst.root, "huhu"));
    } else {
      assert.ok(isInside(ctx.runnerTemp, inst.root), "installer destination outside disposable runner-owned root");
      const expected =
        method === "nsis"
          ? path.join(inst.root, "HUHU.exe")
          : path.join(inst.root, "HUHU.app", "Contents", "MacOS", "HUHU");
      assert.equal(value.executable.path, expected, "unexpected installed executable location");
    }
  }
  return value as unknown as OwnedPackagedPlan;
}
/** Official disposable runner only; no ordinary developer profile or credential read. */
export async function readOwnedPackagedPlan(
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ plan: OwnedPackagedPlan; context: OwnedPackagedContext }> {
  assert.equal(env.HUHU_PACKAGED_OWNED_ACCEPTANCE, "1", "strict owned packaged mode required");
  assert.equal(env.GITHUB_ACTIONS, "true");
  assert.equal(env.RUNNER_ENVIRONMENT, "github-hosted");
  assert.equal(
    env.RUNNER_OS,
    process.platform === "darwin" ? "macOS" : process.platform === "win32" ? "Windows" : "Linux",
  );
  const checkout = canonical(process.cwd()),
    runnerTemp = canonical(realpathSync.native(env.RUNNER_TEMP!)),
    root = canonical(realpathSync.native(tmpdir()));
  assert.equal(env.HUHU_PACKAGED_OWNED_ROOT, root, "strict profile root differs from actual temporary root");
  const tmpParent = process.platform === "win32" ? runnerTemp : realpathSync.native("/tmp");
  assert.ok(
    path.dirname(root) === tmpParent || path.dirname(root) === runnerTemp,
    "strict profile root not created directly in disposable temp",
  );
  assert.match(path.basename(root), /^(?:a24-|huhu-rc-)[A-Za-z0-9]{6}$/u);
  const info = lstatSync(root);
  assert.ok(info.isDirectory(), "strict profile root not a directory");
  if (process.platform !== "win32") assert.equal(info.mode & 0o077, 0, "strict profile root permissions differ");
  const commit = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: checkout,
    encoding: "utf8",
    timeout: 15000,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  assert.equal(env.GITHUB_SHA, commit, "owned application product differs from actual checkout");
  assert.equal(env.HUHU_CANDIDATE_GIT_SHA, commit);
  const version = JSON.parse(readFileSync(path.join(checkout, "package.json"), "utf8")).version as string;
  const file = path.join(root, "owned-packaged-plan.json");
  assert.equal(env.HUHU_PACKAGED_OWNED_PLAN, file);
  ordinaryFile(file);
  const receiptInfo = lstatSync(file);
  assert.ok(receiptInfo.nlink === 1 && receiptInfo.size <= 32768, "unverified private installed plan shape");
  if (process.platform !== "win32") assert.equal(receiptInfo.mode & 0o077, 0);
  const context = { checkout, root, runnerTemp, commit, version, platform: process.platform, arch: process.arch };
  const plan = parseOwnedPackagedPlan(JSON.parse(readFileSync(file, "utf8")), context);
  assert.equal(env.HUHU_PACKAGED_OWNED_SELECTION, plan.selection);
  assert.notEqual(
    plan.credentialBackend,
    "none",
    "ordinary SSH and credential journeys require a real isolated backend",
  );
  assert.equal(await ownedFileDigest(plan.asset.path), plan.asset.sha256, "actual release asset digest differs");
  if (plan.presentation === "appimage") {
    assert.equal(env.HUHU_PACKAGED_CREDENTIAL_ACCEPTANCE, "1");
    assert.equal(env.HUHU_TASK_JOURNEY_PACKAGE_ARTIFACT, plan.asset.path);
    assert.equal(env.HUHU_TASK_JOURNEY_PACKAGE_SHA, plan.asset.sha256);
  } else {
    assert.equal(env.HUHU_PACKAGED_EXE, plan.executable.path, "actual selected packaged executable differs");
    assert.notEqual(
      env.HUHU_PACKAGED_CREDENTIAL_ACCEPTANCE,
      "1",
      "installed/unpacked mode must not extract another package",
    );
    const executable = plan.executable.path!;
    assert.equal(await ownedFileDigest(executable), plan.executable.sha256);
    assert.equal(
      await ownedFileDigest(path.join(packagedResources(executable, plan.target), "app.asar")),
      plan.asarSha256,
    );
    if (plan.installation) canonical(plan.installation.root);
  }
  if (plan.credentialBackend === "secret-service") assertOwnedSecretService(env);
  return { plan, context };
}

export function assertOwnedSecretService(env: NodeJS.ProcessEnv) {
  assert.ok(
    env.DBUS_SESSION_BUS_ADDRESS && env.HUHU_ACCEPTANCE_DBUS_ADDRESS === env.DBUS_SESSION_BUS_ADDRESS,
    "isolated actual Secret Service session not established",
  );
}

export async function verifyOwnedRunningPayload(
  plan: OwnedPackagedPlan,
  running: {
    packaged: boolean;
    executable: string;
    resources: string;
    platform: string;
    arch: string;
    version: string;
  },
  exactExecutable: string,
) {
  assert.equal(running.packaged, true);
  assert.equal(realpathSync.native(running.executable), canonical(exactExecutable));
  assert.equal(realpathSync.native(running.resources), canonical(packagedResources(exactExecutable, plan.target)));
  assert.equal(running.version, plan.version);
  assert.equal(targetFor(running.platform as NodeJS.Platform, running.arch), plan.target);
  if (plan.executable.path !== null) assert.equal(exactExecutable, plan.executable.path);
  assert.equal(
    await ownedFileDigest(exactExecutable),
    plan.executable.sha256,
    "actual running executable digest differs",
  );
  assert.equal(
    await ownedFileDigest(path.join(running.resources, "app.asar")),
    plan.asarSha256,
    "actual running ASAR digest differs",
  );
}
export function verifyOwnedVaultPath(root: string, vault: string) {
  canonical(root);
  canonical(vault);
  assert.ok(isInside(root, vault) && lstatSync(vault).isDirectory(), "fixture Vault is outside the strict owned root");
}
export function fixtureSocketBudget(runtime: string) {
  return Buffer.byteLength(runtime, "utf8") + 45 <= 103;
}

/** Only this newly allocated profile/fixture runtime. Explicit HC_SOCKET keeps
 * real host-global Core preparation while excluding the host's default pipe. */
export function ownedPackagedCoreEndpoint(runtime: string, platform: NodeJS.Platform, nonce: string) {
  canonical(runtime);
  const stat = lstatSync(runtime);
  assert.ok(stat.isDirectory());
  assert.match(nonce, /^[a-f0-9]{32}$/u);
  if (platform === "win32") return `\\\\.\\pipe\\huhu-a24-${nonce}.sock`;
  assert.ok(platform === "linux" || platform === "darwin");
  assert.equal(stat.mode & 0o077, 0);
  assert.ok(fixtureSocketBudget(runtime), "private packaged Core runtime exceeds Unix socket budget");
  return path.join(runtime, "hc.sock");
}

/** Test only the exact newly allocated endpoint; never enumerate named pipes
 * or other processes. On Windows ENOENT is the only accepted missing witness. */
export async function ownedPackagedCorePresent(endpoint: string): Promise<boolean> {
  if (process.platform !== "win32") {
    const stat = lstatSync(endpoint, { throwIfNoEntry: false });
    if (!stat) return false;
    assert.ok(
      stat.isSocket() &&
        stat.uid === process.getuid?.() &&
        canonical(path.dirname(endpoint)) === path.dirname(endpoint),
      "private packaged Core endpoint differs",
    );
    return true;
  }
  assert.match(endpoint, /^\\\\\.\\pipe\\huhu-a24-[a-f0-9]{32}\.sock$/u);
  return new Promise((resolve, reject) => {
    const socket = createConnection(endpoint);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", (error: NodeJS.ErrnoException) => {
      socket.destroy();
      if (error.code === "ENOENT") resolve(false);
      else reject(new Error("private named pipe presence not established", { cause: error }));
    });
    socket.setTimeout(1000, () => {
      socket.destroy();
      reject(new Error("private named pipe presence timed out"));
    });
  });
}
