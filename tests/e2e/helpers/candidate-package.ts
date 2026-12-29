import { expect, type ElectronApplication, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readdirSync } from "node:fs";
import { chmod, copyFile, mkdtemp, realpath, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { discoverHc } from "../../../plugins/homecli/src/engine/hc-host-runtime.js";

export async function candidateHostHc() {
  const configured = process.env["HUHU_HOMECLI_HC_BIN"];
  const hc = await discoverHc({
    ...(configured && { configured }),
    home: homedir(),
    env: process.env,
    platform: process.platform,
    signal: AbortSignal.timeout(8000),
  });
  return hc ? await realpath(hc.path) : undefined;
}

async function digest(file: string) {
  const hash = createHash("sha256");
  for await (const bytes of createReadStream(file)) hash.update(bytes);
  return hash.digest("hex");
}

export function candidateCommit() {
  const commit = process.env["HUHU_CANDIDATE_GIT_SHA"];
  if (!commit || !/^[a-f0-9]{40}$/u.test(commit)) throw new Error("需要本次候选的完整提交号");
  return commit;
}

export function checkPackagedBuild(archive: string, commit: string) {
  const { extractFile } = desktopAsar();
  const build = JSON.parse(extractFile(archive, "out/build-info.json").toString("utf8")) as {
    commit: string;
    version: string;
  };
  expect(build.commit).toBe(commit);
  return build;
}

function desktopAsar() {
  const desktopRequire = createRequire(new URL("../../../apps/desktop/package.json", import.meta.url));
  const builderRequire = createRequire(desktopRequire.resolve("electron-builder"));
  const libraryRequire = createRequire(builderRequire.resolve("app-builder-lib"));
  return libraryRequire("@electron/asar") as {
    extractFile(file: string, entry: string): Buffer;
    listPackage(file: string): string[];
  };
}

export function expectNoVectorResources(directory: string, archive?: string) {
  const retired = /(?:^|[\\/])(?:knowledge-vector|sqlite-vec(?:[-.@][^\\/]*)?|vec0\.(?:so|dll|dylib))(?:[\\/]|$)/iu;
  const matches = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => retired.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name));
  if (archive)
    matches.push(
      ...desktopAsar()
        .listPackage(archive)
        .filter((entry) => retired.test(entry)),
    );
  expect(matches, "发行物包含已移除的向量资源").toEqual([]);
}

async function extractCandidate() {
  expect(process.platform).toBe("linux");
  expect(process.arch).toBe("x64");
  const profile = process.env["HUHU_ACCEPTANCE_PROFILE_ROOT"];
  expect(profile, "use scripts/accept-linux-candidate.sh for a private bus and profile").toBeTruthy();
  const profileStat = await stat(profile!);
  expect(profileStat.isDirectory()).toBe(true);
  expect(profileStat.mode & 0o077).toBe(0);
  expect(process.env["DBUS_SESSION_BUS_ADDRESS"]).toBeTruthy();
  expect(process.env["HUHU_ACCEPTANCE_DBUS_ADDRESS"]).toBe(process.env["DBUS_SESSION_BUS_ADDRESS"]);
  const artifact = await realpath(process.env["HUHU_TASK_JOURNEY_PACKAGE_ARTIFACT"]!);

  const commit = candidateCommit();
  const directory = await mkdtemp(path.join(tmpdir(), "huhu-candidate-"));
  candidateDirectory = directory;
  const snapshot = path.join(directory, "candidate.AppImage");
  await copyFile(artifact, snapshot);
  await chmod(snapshot, 0o500);
  const sha = await digest(snapshot);
  expect(sha).toBe(process.env["HUHU_TASK_JOURNEY_PACKAGE_SHA"]);
  await promisify(execFile)(snapshot, ["--appimage-extract"], {
    cwd: directory,
    env: candidateEnvironment(),
    maxBuffer: 16 * 1024 * 1024,
  });
  // The executable is derived from these exact artifact bytes, never supplied independently.
  const executablePath = await realpath(path.join(directory, "squashfs-root", "huhu"));
  expect(executablePath).toBe(path.join(directory, "squashfs-root", "huhu"));
  const resources = path.join(path.dirname(executablePath), "resources");
  const archive = path.join(resources, "app.asar");
  const build = checkPackagedBuild(archive, commit);
  expect(existsSync(path.join(resources, "herdr"))).toBe(false);
  for (const retired of ["agent-pty", "protected-launch"])
    expect(existsSync(path.join(resources, retired))).toBe(false);
  const files = [
    executablePath,
    archive,
    path.join(resources, "codex-dispatch/helper.cjs"),
    path.join(resources, "bin/huhu"),
    path.join(resources, "cli/cli.mjs"),
  ];
  for (const file of files) expect(await realpath(file)).toBe(file);
  const hashes = Object.fromEntries(
    await Promise.all([snapshot, ...files].map(async (file) => [path.relative(directory, file), await digest(file)])),
  );
  return { directory, artifact, sha, commit: build.commit, version: build.version, executablePath, resources, hashes };
}

let candidateDirectory: string | undefined;
let candidate: ReturnType<typeof extractCandidate> | undefined;
export function candidatePackage() {
  return (candidate ??= extractCandidate());
}

export async function disposeCandidate() {
  if (candidateDirectory) await rm(candidateDirectory, { recursive: true, force: true });
  candidateDirectory = undefined;
  candidate = undefined;
}

export async function confirmCandidate(app: ElectronApplication, page: Page) {
  const expected = await candidatePackage();
  for (const [file, sha] of Object.entries(expected.hashes))
    expect(await digest(path.join(expected.directory, file))).toBe(sha);
  const running = await app.evaluate(({ app }) => ({
    packaged: app.isPackaged,
    executable: process.execPath,
    resources: process.resourcesPath,
    platform: process.platform,
    arch: process.arch,
    version: app.getVersion(),
  }));
  expect(running).toEqual({
    packaged: true,
    executable: expected.executablePath,
    resources: expected.resources,
    platform: "linux",
    arch: "x64",
    version: expected.version,
  });
  expect(page.url()).toMatch(/^huhu-app:\/\/workbench(?:\/|$)/u);
  expect(await page.evaluate(() => window.huhuHost.appInfo())).toMatchObject({ commit: expected.commit.slice(0, 12) });
  return { ...expected, running };
}

/** Only display, tooling and the caller's isolated D-Bus session cross into a fixture. */
export function candidateEnvironment(): Record<string, string> {
  const env: Record<string, string> = {};
  const keys = [
    "PATH",
    "DISPLAY",
    "XAUTHORITY",
    "DBUS_SESSION_BUS_ADDRESS",
    "LANG",
    "LC_ALL",
    "TZ",
    "HUHU_CODEX_DISPATCH_BIN",
    ...(process.platform === "win32"
      ? [
          "SystemRoot",
          "SystemDrive",
          "WINDIR",
          "ComSpec",
          "PATHEXT",
          "TEMP",
          "TMP",
          "ProgramData",
          "ProgramFiles",
          "ProgramFiles(x86)",
          "ProgramW6432",
          "CommonProgramFiles",
          "USERNAME",
          "USERDOMAIN",
          "OS",
          "NUMBER_OF_PROCESSORS",
          "PROCESSOR_ARCHITECTURE",
          "PROCESSOR_ARCHITEW6432",
          "PSModulePath",
        ]
      : []),
  ];
  for (const key of keys) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  return env;
}
