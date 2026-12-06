import { _electron as electron, type ElectronApplication, type Page } from "@playwright/test";
import { accessSync, constants, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { HerdrCore } from "../../../packages/herdr-client/src/herdr-core.js";
import { machineId } from "../../../packages/vault/src/vault.js";
import { stopScopedCore, stopVaultProcesses } from "./core-cleanup.js";

/** Bind each case's explicit choices to its own unopened Vault. */
export function withPluginChoices(choices: Readonly<Record<string, boolean>>, prepareVault?: (vault: string) => void): (vault: string) => void {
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
  const endpoint = process.platform === "win32" ? core.endpoint : path.join(env.XDG_RUNTIME_DIR ?? env.TMPDIR ?? env.TMP ?? env.TEMP ?? "/tmp", path.basename(core.endpoint));
  await stopScopedCore(core.executable() ?? bin, { ...env, ...core.commandEnvironment() }, endpoint);
}

export function linuxProtectedPtyEnvironment(): { HUHU_AGENT_PTY_HOST: string } {
  const helper = process.env["HUHU_AGENT_PTY_HOST"] ?? path.resolve(root, "../../native/agent-pty/bin/huhu-agent-pty");
  try {
    accessSync(helper, constants.X_OK);
  } catch (cause) {
    throw new Error("请将 HUHU_AGENT_PTY_HOST 指向已构建且可执行的 Linux 原生 PTY helper", { cause });
  }
  return { HUHU_AGENT_PTY_HOST: helper };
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
  return { ANTIGRAVITY_CLI_HOME: dir("agy"), CLAUDE_CONFIG_DIR: dir("claude"), CODEX_HOME: dir("codex"), PI_CODING_AGENT_DIR: pi, PI_CODING_AGENT_SESSION_DIR: path.join(pi, "sessions") };
}

/** 继承的环境之上覆盖隔离的 Agent 历史目录：运行者自己的 CODEX_HOME 等不得让应用扫描真实历史。用例需要的目录经 extraEnv 再覆盖。 */
export function testEnv(): Record<string, string | undefined> {
  return { ...process.env, ...isolatedHistory(), HUHU_HOMECLI_ISOLATED_CORE: "1" };
}

/** A private runtime directory cannot resolve the inherited Wayland socket. */
export function isolatedRuntimeDisplayArgs(env: NodeJS.ProcessEnv): string[] {
  for (const key of ["WAYLAND_DISPLAY", "WAYLAND_SOCKET", "XDG_SESSION_TYPE", "EGL_PLATFORM", "ELECTRON_OZONE_PLATFORM_HINT"]) delete env[key];
  return process.platform === "linux" && env.DISPLAY ? ["--ozone-platform=x11"] : [];
}

export function electronEnvironment(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined));
}

/** 以临时 Vault 启动桌面应用；返回应用、首个窗口与清理函数。 */
export async function openApp(extraEnv: NodeJS.ProcessEnv = {}, prepareVault?: (vault: string) => void, applicationRoot = root): Promise<{ app: ElectronApplication; page: Page; vault: string; close(): Promise<void> }> {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-e2e-"));
  let env: NodeJS.ProcessEnv | undefined;
  let app: ElectronApplication | undefined;
  let page: Page;
  try {
    prepareVault?.(vault);
    clearProfileZoom();
    env = { ...testEnv(), HUHU_VAULT: vault, ...(existsSync(HERDR) ? { HUHU_HOMECLI_HC_BIN: HERDR } : {}), ...extraEnv };
    const displayArgs = extraEnv.XDG_RUNTIME_DIR === undefined ? [] : isolatedRuntimeDisplayArgs(env);
    app = await electron.launch({ args: [applicationRoot, "--no-sandbox", USER_DATA_ARG, ...displayArgs], env: electronEnvironment(env) });
    page = await app.firstWindow();
  } catch (error) {
    await app?.close().catch(() => {});
    await stopVaultCore(vault, env).catch((cleanup) => {
      throw new AggregateError([error, cleanup], "桌面启动失败且 Vault 清理未完成");
    });
    rmTree(vault);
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
      await Promise.all(application.windows().map((window) => window.unrouteAll({ behavior: "ignoreErrors" }).catch(() => undefined)));
      try {
        await application.close();
      } finally {
        await stopVaultCore(vault, env);
        rmTree(vault);
      }
    },
  };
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
