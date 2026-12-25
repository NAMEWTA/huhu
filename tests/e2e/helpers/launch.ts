import { _electron as electron, type ElectronApplication, type Page } from "@playwright/test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { HerdrCore } from "../../../packages/herdr-client/src/herdr-core.js";
import { machineId } from "../../../packages/vault/src/vault.js";
import { stopScopedCore, stopVaultProcesses } from "./core-cleanup.js";
import { assertOwnedRuntimeDrained, finishOwnedFixtureCore, OwnedDesktopProcesses } from "./owned-desktop-close.js";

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
function isolatedHistory(): Record<string, string> {
  historyRoot ??= mkdtempSync(path.join(tmpdir(), "huhu-e2e-history-"));
  const dir = (name: string) => {
    const target = path.join(historyRoot!, name);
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

/** 以临时 Vault 启动桌面应用；返回应用、首个窗口与清理函数。 */
export async function openApp(
  extraEnv: NodeJS.ProcessEnv = {},
  prepareVault?: (vault: string) => void,
  applicationRoot = root,
  ownedLinuxClose = false,
): Promise<{ app: ElectronApplication; page: Page; vault: string; close(): Promise<void> }> {
  // Only an explicitly opted-in Linux case uses the strict fixture-owned
  // lifecycle. Other established launch paths retain their own existing contract.
  const strict = ownedLinuxClose && process.platform === "linux";
  // A strict fixture must leave room for its Unix Core holder suffix.
  // mkdtemp still adds six random bytes, inside the caller's owned scratch.
  const base = mkdtempSync(path.join(tmpdir(), strict ? "b" : "huhu-e2e-"));
  const canonical = strict ? realpathSync.native(base) : base;
  const vault = strict ? path.join(canonical, "vault") : base;
  const runtime = strict ? path.join(canonical, "r") : undefined;
  if (runtime) {
    mkdirSync(vault, { mode: 0o700 });
    mkdirSync(runtime, { mode: 0o700 });
    if (Buffer.byteLength(runtime) + 45 > 103) throw new Error("本次夹具私有运行路径过长");
  }
  let owned: OwnedDesktopProcesses | undefined;
  let env: NodeJS.ProcessEnv | undefined;
  let app: ElectronApplication | undefined;
  let page: Page;
  try {
    prepareVault?.(vault);
    if (!strict) clearProfileZoom();
    env = {
      ...testEnv(),
      HUHU_VAULT: vault,
      ...(existsSync(HERDR) ? { HUHU_HOMECLI_HC_BIN: HERDR } : {}),
      ...extraEnv,
      ...(runtime && { XDG_RUNTIME_DIR: runtime, HUHU_VAULT: vault }),
    };
    const displayArgs = extraEnv.XDG_RUNTIME_DIR === undefined && !runtime ? [] : isolatedRuntimeDisplayArgs(env);
    app = await electron.launch({
      args: [
        applicationRoot,
        "--no-sandbox",
        strict ? "--user-data-dir=" + path.join(canonical, "profile") : USER_DATA_ARG,
        ...displayArgs,
      ],
      env: electronEnvironment(env),
    });
    if (strict) {
      const pid = app.process().pid;
      if (pid === undefined) throw new Error("本次夹具 Electron 启动身份未核验");
      owned = new OwnedDesktopProcesses(vault, pid);
    }
    page = await app.firstWindow();
  } catch (error) {
    await app?.close().catch(() => {});
    if (strict) {
      // Without an actual launched root there is no authority to look for or
      // stop unrelated processes. The hosted owner will report any survivor.
      if (!owned || !runtime) throw error;
      try {
        await finishOwnedFixtureCore(vault, runtime, owned);
        await owned.waitForExit();
        assertOwnedRuntimeDrained(runtime);
        rmTree(canonical);
      } catch (cleanup) {
        throw new AggregateError([error, cleanup], "桌面启动失败且本次夹具清理未完成");
      } finally {
        owned.dispose();
      }
    } else {
      await stopVaultCore(vault, env).catch((cleanup) => {
        throw new AggregateError([error, cleanup], "桌面启动失败且 Vault 清理未完成");
      });
      rmTree(vault);
    }
    throw error;
  }
  const application = app;
  return {
    app: application,
    page,
    vault,
    close: async () => {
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
        try {
          await application.close();
        } catch (error) {
          failures.push(error);
        }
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
        if (failures.length) throw new AggregateError(failures, "本次夹具自然关闭未完整核验");
        rmTree(canonical);
      } else {
        try {
          await application.close();
        } finally {
          await stopVaultCore(vault, env);
          rmTree(vault);
        }
      }
    },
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
