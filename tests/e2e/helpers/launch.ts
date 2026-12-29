import { _electron as electron, type ElectronApplication, type Page } from "@playwright/test";
import type { ChildProcess } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { HerdrCore } from "../../../packages/herdr-client/src/herdr-core.js";
import { machineId } from "../../../packages/vault/src/vault-metadata.js";
import { stopScopedCore, stopVaultProcesses } from "./core-cleanup.js";
import { assertOwnedRuntimeDrained, finishOwnedFixtureCore, OwnedDesktopProcesses } from "./owned-desktop-close.js";
import {
  assertNoUnverifiedCoreDirectory,
  createOwnedRestartLifecycle,
  waitForOwnedChildExit,
} from "./owned-restartable-fixture.js";

/** Bind each case's explicit choices to its own unopened Vault. */
export function withPluginChoices(
  choices: Readonly<Record<string, boolean>>,
  prepareVault?: (vault: string) => void,
): (vault: string) => void {
  return (vault) => {
    seedPluginPreferences(vault, choices);
    prepareVault?.(vault);
  };
}

/** 删除临时目录：Windows 上 Herdr Core 等后台进程可能还占着里面的文件（EPERM / EBUSY），重试几次，仍不行就留给系统清理，不让用例因此失败。 */
export function rmTree(p: string): void {
  try {
    rmSync(p, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch (e) {
    if (process.platform !== "win32") throw e;
  }
}

/** Simulate an accepting OS trash on the Electron main-process channel. */
export async function stubSystemTrash(app: ElectronApplication, directory: string): Promise<void> {
  await app.evaluate(({ shell }, target) => {
    const fs = process.getBuiltinModule("node:fs") as typeof import("node:fs");
    const path = process.getBuiltinModule("node:path") as typeof import("node:path");
    fs.mkdirSync(target, { recursive: true });
    shell.trashItem = async (file) => fs.renameSync(file, path.join(target, path.basename(file)));
  }, directory);
}

export const root = path.resolve(import.meta.dirname, "../../../apps/desktop");
// A14 reads the desktop and its two sibling Web projections from the same build.
export const workbenchBuildRoot = process.env["HUHU_U0_DESKTOP_APP"] ?? root;
const HERDR = process.env["HUHU_HOMECLI_HC_BIN"] ?? "";

export async function stopVaultCore(vault: string, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (process.platform === "linux") return stopVaultProcesses(vault);
  const machine = machineId();
  const runtimeDir = path.join(vault, ".huhu", "runtime", machine, "herdr");
  if (!existsSync(runtimeDir)) return;
  const { id: vaultId } = JSON.parse(readFileSync(path.join(vault, ".huhu", "vault.json"), "utf8")) as { id: string };
  const bin = env.HUHU_HOMECLI_HC_BIN || "hc";
  const core = new HerdrCore({ bin, vaultId, machineId: machine, runtimeDir });
  const endpoint =
    process.platform === "win32"
      ? core.endpoint
      : path.join(env.XDG_RUNTIME_DIR ?? env.TMPDIR ?? env.TMP ?? env.TEMP ?? "/tmp", path.basename(core.endpoint));
  await stopScopedCore(core.executable() ?? bin, { ...env, ...core.commandEnvironment() }, endpoint);
}

let historyRoot: string | undefined;
/**
 * Empty per-worker native history profiles. Without them the Engine scans the developer's real
 * ~/.codex, ~/.claude and ~/.pi history, which makes history and dashboard timing depend on the host.
 * They override the inherited environment (a runner started from Codex exports CODEX_HOME); a test override still wins.
 */
function isolatedHistory(privateRoot?: string): Record<string, string> {
  const history = privateRoot ?? (historyRoot ??= mkdtempSync(path.join(tmpdir(), "huhu-e2e-history-")));
  const dir = (name: string) => {
    const target = path.join(history, name);
    mkdirSync(target, { recursive: true });
    return target;
  };
  const pi = dir("pi");
  return {
    ANTIGRAVITY_CLI_HOME: dir("agy"),
    CLAUDE_CONFIG_DIR: dir("claude"),
    CODEX_HOME: dir("codex"),
    PI_CODING_AGENT_DIR: pi,
    PI_CODING_AGENT_SESSION_DIR: path.join(pi, "sessions"),
  };
}

/** 继承的环境之上覆盖隔离的 Agent 历史目录：运行者自己的 CODEX_HOME 等不得让应用扫描真实历史。用例需要的目录经 extraEnv 再覆盖。 */
export function testEnv(): Record<string, string | undefined> {
  return { ...process.env, ...isolatedHistory(), HUHU_HOMECLI_ISOLATED_CORE: "1" };
}

/** A private runtime directory cannot resolve the inherited Wayland socket. */
export function isolatedRuntimeDisplayArgs(env: NodeJS.ProcessEnv): string[] {
  for (const key of [
    "WAYLAND_DISPLAY",
    "WAYLAND_SOCKET",
    "XDG_SESSION_TYPE",
    "EGL_PLATFORM",
    "ELECTRON_OZONE_PLATFORM_HINT",
  ])
    delete env[key];
  return process.platform === "linux" && env.DISPLAY ? ["--ozone-platform=x11"] : [];
}

export function electronEnvironment(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined));
}

type DesktopSession = { app: ElectronApplication; page: Page; vault: string; close(): Promise<void> };
type PrivateDirectory = { path: string; device: bigint; inode: bigint };
type LaunchTarget = {
  strict: boolean;
  restartable: boolean;
  privateProfile: boolean;
  canonical: string;
  vault: string;
  runtime: string | undefined;
  profile: string | undefined;
  history: string | undefined;
  directories: PrivateDirectory[];
  screenshotCore?: Awaited<ReturnType<typeof import("./screenshot-core.js").reserveScreenshotCore>>;
};

function ownedDirectory(directory: string): PrivateDirectory {
  const info = lstatSync(directory, { bigint: true });
  if (
    !info.isDirectory() ||
    info.isSymbolicLink() ||
    info.ino <= 0n ||
    info.dev < 0n ||
    realpathSync.native(directory) !== directory
  )
    throw new Error("本次夹具私有目录未核验");
  return { path: directory, device: info.dev, inode: info.ino };
}

function verifyPrivateTarget(target: LaunchTarget): void {
  if (!target.restartable) return;
  for (const before of target.directories) {
    const current = ownedDirectory(before.path);
    if (current.device !== before.device || current.inode !== before.inode)
      throw new Error("本次夹具私有目录身份已变化");
  }
}

function fixtureTarget(ownedLinuxClose: boolean, restartable = false, temporary = tmpdir()): LaunchTarget {
  // The existing opt-in Linux contract and the old ordinary profile contract
  // are unchanged. The additional restartable opt-in owns a private profile on
  // every host, including when two fixture applications coexist.
  const strict = ownedLinuxClose && process.platform === "linux";
  const privateProfile = strict || restartable;
  const base = mkdtempSync(path.join(temporary, strict ? "b" : "huhu-e2e-"));
  const canonical = privateProfile ? realpathSync.native(base) : base;
  const vault = privateProfile ? path.join(canonical, "vault") : base;
  const runtime = strict ? path.join(canonical, "r") : undefined;
  const profile = privateProfile ? path.join(canonical, "profile") : undefined;
  const history = restartable ? path.join(canonical, "history") : undefined;
  if (privateProfile) mkdirSync(vault, { mode: 0o700 });
  if (runtime) {
    mkdirSync(runtime, { mode: 0o700 });
    if (Buffer.byteLength(runtime) + 45 > 103) throw new Error("本次夹具私有运行路径过长");
  }
  // Do not modify the prior strict fixture setup on behalf of another caller.
  // Only the new opt-in tracks all directory identities across real restarts.
  if (restartable) {
    mkdirSync(profile!, { mode: 0o700 });
    mkdirSync(history!, { mode: 0o700 });
  }
  const directories = restartable
    ? [canonical, vault, profile!, history!, ...(runtime ? [runtime] : [])].map(ownedDirectory)
    : [];
  return { strict, restartable, privateProfile, canonical, vault, runtime, profile, history, directories };
}

async function finishRestartable(target: LaunchTarget, child: ChildProcess | undefined) {
  if (!target.restartable || !child) throw new Error("本次夹具关闭身份未核验");
  await waitForOwnedChildExit(child);
  verifyPrivateTarget(target);
  if (target.strict) return;
  if (target.screenshotCore) return target.screenshotCore.finish();
  // Mail does not enable HomeCLI. On these hosts there is no proof of a
  // surviving Core descendants identity, so never infer a pipe or stop it.
  // Host-level actual descendant drainage remains independently mandatory.
  assertNoUnverifiedCoreDirectory(target.vault, machineId());
}

/** 以临时 Vault 启动桌面应用；返回应用、首个窗口与清理函数。 */
export async function openApp(
  extraEnv: NodeJS.ProcessEnv = {},
  prepareVault?: (vault: string) => void,
  applicationRoot = root,
  ownedLinuxClose = false,
): Promise<DesktopSession> {
  return launchFixtureSession(fixtureTarget(ownedLinuxClose), extraEnv, prepareVault, applicationRoot, true);
}

async function launchFixtureSession(
  target: LaunchTarget,
  extraEnv: NodeJS.ProcessEnv,
  prepareVault: ((vault: string) => void) | undefined,
  applicationRoot: string,
  disposeOnClose: boolean,
): Promise<DesktopSession> {
  const { strict, privateProfile, canonical, vault, runtime, profile, history } = target;
  verifyPrivateTarget(target);
  let owned: OwnedDesktopProcesses | undefined;
  let env: NodeJS.ProcessEnv | undefined;
  let app: ElectronApplication | undefined;
  let child: ChildProcess | undefined;
  let page: Page;

  // First-window failure and normal close must drain the same launch. A failed
  // close or Core check does not discharge the other ownership checks.
  async function closeOwned(application: ElectronApplication, failures: unknown[]) {
    if (target.screenshotCore) {
      try {
        await target.screenshotCore.capture(application);
      } catch (error) {
        failures.push(error);
      }
    }
    try {
      await application.close();
    } catch (error) {
      failures.push(error);
    }
    if (owned && runtime) {
      try {
        await finishOwnedFixtureCore(vault, runtime, owned);
      } catch (error) {
        failures.push(error);
      }
      try {
        await owned.waitForExit();
        assertOwnedRuntimeDrained(runtime);
      } catch (error) {
        failures.push(error);
      } finally {
        owned.dispose();
      }
    }
    try {
      if (target.restartable) await finishRestartable(target, child);
      // Linux registration can fail after launch. The child handle is still
      // ours to wait on, but gives no authority to stop a guessed Core.
      else if (child && !owned) await waitForOwnedChildExit(child);
    } catch (error) {
      failures.push(error);
    } finally {
      target.screenshotCore?.release();
    }
  }

  try {
    prepareVault?.(vault);
    verifyPrivateTarget(target);
    if (!privateProfile) clearProfileZoom();
    env = {
      ...(history ? process.env : testEnv()),
      HUHU_VAULT: vault,
      ...(existsSync(HERDR) ? { HUHU_HOMECLI_HC_BIN: HERDR } : {}),
      ...extraEnv,
      ...(history && { ...isolatedHistory(history), HUHU_HOMECLI_ISOLATED_CORE: "1" }),
      ...(privateProfile && { HUHU_VAULT: vault }),
      ...(runtime && { XDG_RUNTIME_DIR: runtime, HUHU_VAULT: vault }),
    };
    const displayArgs = extraEnv.XDG_RUNTIME_DIR === undefined && !runtime ? [] : isolatedRuntimeDisplayArgs(env);
    app = await electron.launch({
      args: [applicationRoot, "--no-sandbox", profile ? "--user-data-dir=" + profile : USER_DATA_ARG, ...displayArgs],
      env: electronEnvironment(env),
    });
    if (strict || target.restartable) {
      // Playwright drops the process() dispatcher on close. Bind the child
      // before firstWindow(), including when reopening this private profile.
      child = app.process();
      if (!child?.pid || !Number.isSafeInteger(child.pid) || child.pid < 1)
        throw new Error("本次夹具 Electron 启动身份未核验");
      if (strict) owned = new OwnedDesktopProcesses(vault, child.pid);
    }
    page = await app.firstWindow();
  } catch (error) {
    if (strict || target.restartable) {
      if (!app) throw error;
      const failures: unknown[] = [];
      await closeOwned(app, failures);
      if (!failures.length && disposeOnClose && owned && runtime) {
        try {
          rmTree(canonical);
        } catch (cleanup) {
          failures.push(cleanup);
        }
      }
      if (failures.length) throw new AggregateError([error, ...failures], "桌面启动失败且本次夹具清理未完成");
    } else {
      await app?.close().catch(() => {});
      await stopVaultCore(vault, env).catch((cleanup) => {
        throw new AggregateError([error, cleanup], "桌面启动失败且 Vault 清理未完成");
      });
      if (disposeOnClose) rmTree(vault);
    }
    throw error;
  }
  const application = app;
  return {
    app: application,
    page,
    vault,
    close: async () => {
      verifyPrivateTarget(target);
      // Quit flushes through the Engine HTTP API. A route left by the test would hold those calls
      // while Playwright closes the context, and the desktop correctly keeps the window open.
      await Promise.all(
        application.windows().map((window) => window.unrouteAll({ behavior: "ignoreErrors" }).catch(() => undefined)),
      );
      if (strict) {
        if (!owned || !runtime) throw new Error("本次夹具关闭身份未核验");
        const failures: unknown[] = [];
        try {
          owned.capture();
          // Official metrics of this launched app only; the known child chain
          // is also retained across an eventual orphan reparent.
          const pids = await application.evaluate(({ app }) => app.getAppMetrics().map(({ pid }) => pid));
          owned.registerAppMetrics(pids);
        } catch (error) {
          failures.push(error);
        }
        await closeOwned(application, failures);
        if (failures.length) throw new AggregateError(failures, "本次夹具自然关闭未完整核验");
        if (disposeOnClose) rmTree(canonical);
      } else if (target.restartable) {
        const failures: unknown[] = [];
        await closeOwned(application, failures);
        if (failures.length) throw new AggregateError(failures, "本次夹具实际关闭未完整核验");
      } else {
        try {
          await application.close();
        } finally {
          verifyPrivateTarget(target);
          await stopVaultCore(vault, env);
          if (disposeOnClose) rmTree(vault);
        }
      }
    },
  };
}

function disposePrivateTarget(target: LaunchTarget) {
  verifyPrivateTarget(target);
  // Unlike the historical generic Windows temporary cleanup, this
  // affirmative owner must not report success when its own root remains.
  rmSync(target.canonical, { recursive: true, maxRetries: 10, retryDelay: 300 });
  if (existsSync(target.canonical)) throw new Error("本次夹具私有根未全部清理");
}

/** A private screenshot gallery may start the real isolated HomeCLI Core.
 * The Mail restart contract stays separate and never authorizes a Core stop. */
export async function openScreenshotApp(prepareVault: (vault: string) => void) {
  // The per-user macOS temporary path can exceed the Unix holder socket budget.
  const target = fixtureTarget(true, true, process.platform === "darwin" ? "/tmp" : tmpdir());
  const directory = (name: string) => {
    const folder = path.join(target.canonical, name);
    mkdirSync(folder, { mode: 0o700 });
    target.directories.push(ownedDirectory(folder));
    return folder;
  };
  const home = directory("home");
  const env: NodeJS.ProcessEnv = {
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: home,
    GIT_CONFIG_GLOBAL: path.join(home, ".gitconfig"),
  };
  prepareVault(target.vault);
  verifyPrivateTarget(target);
  if (!target.strict) {
    const runtime = process.platform === "win32" ? undefined : directory("r");
    if (runtime) {
      if (Buffer.byteLength(runtime) + 45 > 103) throw new Error("截图夹具私有运行路径过长");
      env.XDG_RUNTIME_DIR = runtime;
    }
    const { reserveScreenshotCore } = await import("./screenshot-core.js");
    target.screenshotCore = await reserveScreenshotCore(target.vault, runtime, () => verifyPrivateTarget(target));
  }
  const session = await launchFixtureSession(target, env, undefined, root, false);
  return {
    page: session.page,
    async close() {
      await session.close();
      disposePrivateTarget(target);
    },
  };
}

/** A single private fixture may park/reopen its own app, never a caller-supplied
 * Vault, profile, runtime or PID. Failure retains that fixture and its evidence. */
export async function openRestartableOwnedApp(
  extraEnv: NodeJS.ProcessEnv = {},
  prepareVault?: (vault: string) => void,
  applicationRoot = root,
) {
  const target = fixtureTarget(true, true);
  const ownEnv = { ...extraEnv };
  const initial = await launchFixtureSession(target, ownEnv, prepareVault, applicationRoot, false);
  const lifetime = createOwnedRestartLifecycle(
    initial,
    () => launchFixtureSession(target, ownEnv, undefined, applicationRoot, false),
    (session) => session.close(),
    () => disposePrivateTarget(target),
  );
  return {
    app: initial.app,
    page: initial.page,
    vault: initial.vault,
    park: lifetime.park,
    async reopen() {
      const session = await lifetime.reopen();
      return { app: session.app, page: session.page };
    },
    close: lifetime.close,
  };
}

/** Explicit strict close for the selected ordinary fixture; does not scan the system process list. */
export function openOwnedApp(
  extraEnv: NodeJS.ProcessEnv = {},
  prepareVault?: (vault: string) => void,
  applicationRoot = root,
) {
  return openApp(extraEnv, prepareVault, applicationRoot, true);
}

/**
 * Chromium 把每个来源的缩放级别存进共享 userData 的 Preferences；放大过的用例会让后面的用例以 1.5× 打开、
 * 布局断点随之改变。每次启动前清掉保存的缩放，需要缩放的用例自己设置。
 */
export function clearProfileZoom(): void {
  const preferences = path.join(USER_DATA_DIR, "Preferences");
  try {
    const profile = JSON.parse(readFileSync(preferences, "utf8")) as { partition?: { per_host_zoom_levels?: unknown } };
    if (!profile.partition?.per_host_zoom_levels) return;
    delete profile.partition.per_host_zoom_levels;
    writeFileSync(preferences, JSON.stringify(profile));
  } catch {
    /* 还没有 Preferences（首次启动）就没有可清的缩放 */
  }
}

/** 本进程内共享的独立 userData 参数（relaunch 同一用例仍共享状态，与默认行为一致；不同 worktree / 进程互不抢单实例锁）。 */
const USER_DATA_DIR = path.join(tmpdir(), `huhu-ud-${process.pid}`);
export const USER_DATA_ARG = `--user-data-dir=${USER_DATA_DIR}`;
