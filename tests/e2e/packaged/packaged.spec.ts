import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
/* oxlint-disable typescript/no-explicit-any */
import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { execFile, execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { seedIslandNotices } from "../helpers/notification-island.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import type { AgentSettingsFile } from "../../../plugins/homecli/src/shared/settings.js";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import type { FileDocument, FileSession } from "../../../plugins/ssh/src/shared/files.js";
import type { ForwardRule, ForwardRun } from "../../../plugins/ssh/src/shared/forwarding.js";
import {
  candidateCommit,
  checkPackagedBuild,
  candidateEnvironment,
  candidatePackage,
  confirmCandidate,
  disposeCandidate,
  expectNoVectorResources,
} from "../helpers/candidate-package.js";
import { candidateCoreEndpoint, withFixtureCleanup, withFixtureDeadline } from "../helpers/candidate-desktop.js";
import { stopLocalHost } from "../helpers/public-workbench.js";
import { webFixtureTest, widgetTests } from "../helpers/web-widget-fixture.js";
import { coreSockets, stopScopedCore } from "../helpers/core-cleanup.js";
import {
  OwnedDesktopProcesses,
  finishOwnedFixtureCore,
  assertOwnedRuntimeDrained,
} from "../helpers/owned-desktop-close.js";
import { HerdrClient } from "../../../packages/herdr-client/src/client.js";
import { setTimeout as waitOwned } from "node:timers/promises";
import {
  readOwnedPackagedPlan,
  verifyOwnedRunningPayload,
  verifyOwnedVaultPath,
  fixtureSocketBudget,
  ownedPackagedCoreEndpoint,
  ownedPackagedCorePresent,
  type OwnedPackagedPlan,
} from "../helpers/owned-packaged-plan.js";
import { stopVaultCore, isolatedRuntimeDisplayArgs } from "../helpers/launch.js";
import { desktopCall, sshTool } from "../ssh/workbench.js";

/**
 * 打包后的 E2E 子集（release.md §5）：对安装/解包后的可执行文件运行。
 * 用法：HUHU_PACKAGED_EXE=<可执行文件> pnpm e2e:packaged
 * （Linux 解包目录：apps/desktop/release/linux-unpacked/huhu；CI 需要 xvfb-run。）
 */
// Strict mode retains its own extraction until the independent hosted owner proves drainage.
test.afterAll(async () => {
  if (!strictOwned) await disposeCandidate();
});

const EXE = process.env["HUHU_PACKAGED_EXE"];
const strictOwned = process.env["HUHU_PACKAGED_OWNED_ACCEPTANCE"] === "1";
const strictCredentialSelection = strictOwned && process.env["HUHU_PACKAGED_OWNED_SELECTION"] === "credentials";
if (process.env["HUHU_PACKAGED_OWNED_PLAN"] && !strictOwned)
  throw new Error("strict packaged plan cannot silently fall back to the legacy fixture");
let owned: ReturnType<typeof readOwnedPackagedPlan> | undefined;
const ownedPlan = () => (owned ??= readOwnedPackagedPlan());
const releaseCredentialAcceptance = process.env["HUHU_PACKAGED_RELEASE_CREDENTIAL_ACCEPTANCE"] === "1";
const candidateAcceptance =
  process.env["HUHU_PACKAGED_CREDENTIAL_ACCEPTANCE"] === "1" || process.env["HUHU_PACKAGED_SSH_ACCEPTANCE"] === "1";
const localWidgetAcceptance =
  process.platform === "win32" &&
  !strictOwned &&
  !releaseCredentialAcceptance &&
  !candidateAcceptance &&
  process.env["HUHU_WEB_TERMINAL_WIDGET_ACCEPTANCE"] === "1";
test.skip(
  !EXE && !candidateAcceptance && !releaseCredentialAcceptance && !strictOwned,
  "需要 HUHU_PACKAGED_EXE 指向打包后的可执行文件",
);

function assertReleaseCredentialEnvironment(plan?: OwnedPackagedPlan) {
  expect(candidateAcceptance, "Linux AppImage acceptance and native release acceptance cannot be combined").toBe(false);
  expect(process.env["GITHUB_ACTIONS"]).toBe("true");
  expect(process.env["RUNNER_ENVIRONMENT"]).toBe("github-hosted");
  expect(["win32", "darwin"]).toContain(process.platform);
  expect(process.env["RUNNER_OS"]).toBe(process.platform === "darwin" ? "macOS" : "Windows");
  expect(process.arch).toBe(process.platform === "darwin" ? "arm64" : "x64");
  expect(process.env["HUHU_RELEASE_CREDENTIAL_TARGET"]).toBe(
    process.platform === "darwin" ? "darwin-arm64" : "win32-x64",
  );
  expect(process.env["HUHU_CANDIDATE_GIT_SHA"]).toMatch(/^[a-f0-9]{40}$/u);
  const root = realpathSync(process.env["HUHU_RELEASE_CREDENTIAL_ROOT"]!);
  expect(realpathSync(tmpdir())).toBe(root);
  expect(statSync(root).isDirectory()).toBe(true);
  const expected =
    plan?.presentation === "installed"
      ? plan.executable.path!
      : path.resolve(
          process.platform === "darwin"
            ? "apps/desktop/release/mac-arm64/HUHU.app/Contents/MacOS/HUHU"
            : "apps/desktop/release/win-unpacked/HUHU.exe",
        );
  if (plan) {
    expect(plan.selection).toBe("credentials");
    expect(plan.credentialBackend).toBe("vault");
  }
  expect(realpathSync(EXE!)).toBe(realpathSync(expected));
  if (process.platform === "darwin") expect(statSync(root).mode & 0o077).toBe(0);
}

async function confirmPackagedApplication(app: ElectronApplication, page: Page) {
  const running = await app.evaluate(({ app }) => ({
    packaged: app.isPackaged,
    executable: process.execPath,
    resources: process.resourcesPath,
    platform: process.platform,
    arch: process.arch,
    version: app.getVersion(),
  }));
  expect(running.packaged).toBe(true);
  expect(realpathSync(running.executable)).toBe(realpathSync(EXE!));
  const resources =
    process.platform === "darwin"
      ? path.resolve(path.dirname(EXE!), "../Resources")
      : path.resolve(path.dirname(EXE!), "resources");
  expect(realpathSync(running.resources)).toBe(realpathSync(resources));
  expect(running.platform).toBe(process.platform);
  expect(running.arch).toBe(process.arch);
  expect(page.url()).toMatch(/^huhu-app:\/\/workbench(?:\/|$)/u);
  expect(await page.evaluate(() => window.huhuHost.appInfo())).toMatchObject({
    commit: process.env["HUHU_CANDIDATE_GIT_SHA"]!.slice(0, 12),
    version: running.version,
  });
}

async function finishOwnedDefaultPackagedCore(
  runtime: string,
  env: NodeJS.ProcessEnv,
  registry: OwnedDesktopProcesses,
) {
  const endpoint = candidateCoreEndpoint(env);
  const relative = path.relative(runtime, endpoint);
  if (!relative || relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative))
    throw new Error("packaged default Core is outside the actual private runtime");
  const limit = AbortSignal.timeout(8_000);
  const stat = lstatSync(endpoint, { throwIfNoEntry: false });
  if (stat) {
    if (
      !stat.isSocket() ||
      stat.uid !== process.getuid?.() ||
      realpathSync.native(path.dirname(endpoint)) !== path.dirname(endpoint)
    )
      throw new Error("packaged default Core socket is not owned and canonical");
    const client = new HerdrClient({ endpoint });
    try {
      await client.connect(limit);
      registry.capture();
      const identity = await client.call<{ pid: number; holders: { pid: number }[] }>("server.status", {}, limit);
      if (
        !registry.owns(identity.pid) ||
        !Array.isArray(identity.holders) ||
        identity.holders.some(({ pid }) => !registry.owns(pid))
      )
        throw new Error("packaged default Core does not identify this launch's registered processes");
      const result = await client.call<{ stopped: boolean }>("server.stop", {}, limit);
      if (result.stopped !== true) throw new Error("packaged default Core did not acknowledge stop");
    } finally {
      client.close();
    }
  }
  // A holder without a proven server never authorizes launching or signaling a process.
  while (coreSockets(endpoint).length) await waitOwned(50, undefined, { signal: limit });
}
async function closeOwnedLinuxPackaged(
  app: ElectronApplication,
  vault: string,
  runtime: string,
  env: NodeJS.ProcessEnv,
  registry?: OwnedDesktopProcesses,
  enginePid?: number,
) {
  if (!registry) {
    await app.close();
    throw new Error("packaged launch identity unavailable; hosted owner must establish drainage");
  }
  const failures: unknown[] = [];
  try {
    registry.capture();
    const pids = await app.evaluate(({ app }) => app.getAppMetrics().map(({ pid }) => pid));
    registry.registerAppMetrics(pids);
    if (enginePid && !registry.owns(enginePid))
      throw new Error("actual fixture Engine PID is not in its registered launch chain");
  } catch (error) {
    failures.push(error);
  }
  try {
    await app.close();
  } catch (error) {
    failures.push(error);
  }
  try {
    await finishOwnedFixtureCore(vault, runtime, registry);
  } catch (error) {
    failures.push(error);
  }
  try {
    await finishOwnedDefaultPackagedCore(runtime, env, registry);
  } catch (error) {
    failures.push(error);
  }
  try {
    await registry.waitForExit();
    if (enginePid && registry.owns(enginePid)) throw new Error("actual fixture Engine did not stop");
    assertOwnedRuntimeDrained(runtime);
  } catch (error) {
    failures.push(error);
  } finally {
    registry.dispose();
  }
  if (failures.length) throw new AggregateError(failures, "strict packaged close not fully verified");
}

/** The strict non-Linux default endpoint was absent before launch and was
 * handed only to this fixture. This is a scoped normal shutdown, not a PID
 * or global process search. The fresh Windows Job / Darwin created group
 * separately establishes its own drainage. */
async function closeOwnedNonLinuxDefaultCore(endpoint: string) {
  if (!(await ownedPackagedCorePresent(endpoint))) {
    if (process.platform !== "win32" && coreSockets(endpoint).length)
      throw new Error("private Core holder remains without its server");
    return;
  }
  const deadline = AbortSignal.timeout(8_000);
  const client = new HerdrClient({ endpoint });
  try {
    await client.connect(deadline);
    const identity = await client.call<{ pid: number; holders: { pid: number }[] }>("server.status", {}, deadline);
    if (
      !Number.isSafeInteger(identity.pid) ||
      identity.pid <= 0 ||
      !Array.isArray(identity.holders) ||
      identity.holders.some(({ pid }) => !Number.isSafeInteger(pid) || pid <= 0)
    )
      throw new Error("private Core endpoint did not identify its actual server");
    const result = await client.call<{ stopped: boolean }>("server.stop", {}, deadline);
    if (result.stopped !== true) throw new Error("private Core did not acknowledge stop");
  } finally {
    client.close();
  }
  while ((await ownedPackagedCorePresent(endpoint)) || (process.platform !== "win32" && coreSockets(endpoint).length))
    await waitOwned(50, undefined, { signal: deadline });
}

function removeFixtureDirectory(directory: string) {
  rmSync(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}

async function start(
  suppliedVault?: string,
  options: { plugins?: Readonly<Record<string, boolean>> } = {},
): Promise<{
  app: ElectronApplication;
  page: Page;
  vault: string;
  env: Record<string, string>;
  call(cap: string, input?: unknown): Promise<any>;
  stop(): Promise<void>;
}> {
  let vault = suppliedVault ?? mkdtempSync(path.join(tmpdir(), "huhu-pk-"));
  const selected = strictOwned ? await ownedPlan() : undefined;
  const plan = selected?.plan;
  const strictLinux = strictOwned && process.platform === "linux";
  if (plan) {
    verifyOwnedVaultPath(selected!.context.root, vault);
    expect(plan.selection === "credentials").toBe(strictCredentialSelection);
    if (plan.selection === "stock") {
      expect(candidateAcceptance || releaseCredentialAcceptance).toBe(false);
      expect(plan.presentation).not.toBe("appimage");
    } else if (plan.presentation === "appimage") {
      expect(candidateAcceptance && !releaseCredentialAcceptance).toBe(true);
    } else if (process.platform === "linux") {
      expect(candidateAcceptance || releaseCredentialAcceptance).toBe(false);
      expect(plan.presentation).toBe("installed");
    } else expect(releaseCredentialAcceptance && !candidateAcceptance).toBe(true);
  }
  if (releaseCredentialAcceptance) assertReleaseCredentialEnvironment(plan);
  // Isolate the host installer and Core from the test runner’s user directories.
  seedPluginPreferences(vault, options.plugins ?? {});
  if (strictOwned) vault = realpathSync.native(vault);
  const profile = mkdtempSync(path.join(tmpdir(), strictOwned ? "p" : "huhu-pk-profile-"));
  const strictRuntime = strictLinux ? realpathSync.native(mkdtempSync(path.join(path.dirname(vault), "r"))) : undefined;
  if (strictRuntime && !fixtureSocketBudget(strictRuntime))
    throw new Error("packaged fixture runtime exceeds 103-byte Unix socket budget");
  const env: Record<string, string> = {
    ...candidateEnvironment(),
    HUHU_VAULT: vault,
    HOME: path.join(profile, "home"),
    USERPROFILE: path.join(profile, "home"),
    ...(process.platform === "win32"
      ? { LOCALAPPDATA: path.join(profile, "localappdata"), APPDATA: path.join(profile, "appdata") }
      : {}),
    XDG_RUNTIME_DIR: strictRuntime ?? path.join(profile, "runtime"),
    XDG_CONFIG_HOME: path.join(profile, "config"),
    XDG_DATA_HOME: path.join(profile, "data"),
    XDG_STATE_HOME: path.join(profile, "state"),
    XDG_CACHE_HOME: path.join(profile, "cache"),
    CODEX_HOME: path.join(profile, "codex"),
    CLAUDE_CONFIG_DIR: path.join(profile, "claude"),
    PI_CODING_AGENT_DIR: path.join(profile, "pi"),
    PI_CODING_AGENT_SESSION_DIR: path.join(profile, "pi-sessions"),
  };
  for (const directory of [
    "home",
    "localappdata",
    "appdata",
    "runtime",
    "config",
    "data",
    "state",
    "cache",
    "codex",
    "claude",
    "pi",
    "pi-sessions",
  ])
    mkdirSync(path.join(profile, directory), { mode: 0o700 });
  const strictCore = strictOwned
    ? ownedPackagedCoreEndpoint(
        realpathSync.native(env.XDG_RUNTIME_DIR!),
        process.platform,
        randomUUID().replaceAll("-", ""),
      )
    : undefined;
  if (strictCore) {
    if (await ownedPackagedCorePresent(strictCore)) throw new Error("strict packaged Core endpoint already in use");
    env.HC_SOCKET = strictCore;
  }
  const executablePath = candidateAcceptance ? (await candidatePackage()).executablePath : EXE!;
  const app = await electron.launch({
    executablePath,
    args: [
      "--no-sandbox",
      "--user-data-dir=" + path.join(profile, "desktop"),
      ...(strictLinux ? isolatedRuntimeDisplayArgs(env) : []),
    ],
    env,
  });
  let registry: OwnedDesktopProcesses | undefined;
  let page: Page;
  let ep: Awaited<ReturnType<typeof window.huhuHost.engine>>;
  try {
    if (strictLinux) {
      const pid = app.process().pid;
      if (!pid) throw new Error("strict packaged launch handle unavailable");
      registry = new OwnedDesktopProcesses(vault, pid);
    }
    page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    if (candidateAcceptance) await confirmCandidate(app, page);
    if (releaseCredentialAcceptance) await confirmPackagedApplication(app, page);
    if (plan) {
      const running = await app.evaluate(({ app }) => ({
        packaged: app.isPackaged,
        executable: process.execPath,
        resources: process.resourcesPath,
        platform: process.platform,
        arch: process.arch,
        version: app.getVersion(),
      }));
      await verifyOwnedRunningPayload(plan, running, realpathSync.native(executablePath));
      expect(page.url()).toMatch(/^huhu-app:\/\/workbench(?:\/|$)/u);
      expect(await page.evaluate(() => window.huhuHost.appInfo())).toMatchObject({
        commit: plan.commit.slice(0, 12),
        version: plan.version,
      });
    }
    const resources = await app.evaluate(() => process.resourcesPath);
    expect(existsSync(path.join(resources, "herdr"))).toBe(false);
    ep = await page.evaluate(() => window.huhuHost.engine());
  } catch (error) {
    if (strictOwned) {
      try {
        if (strictRuntime) await closeOwnedLinuxPackaged(app, vault, strictRuntime, env, registry);
        else {
          await app.close();
          if (strictCore) await closeOwnedNonLinuxDefaultCore(strictCore);
        }
      } catch (cleanup) {
        throw new AggregateError([error, cleanup], "strict packaged start and close incomplete");
      }
    } else if (localWidgetAcceptance) {
      try {
        await withFixtureDeadline(15_000, () => app.close());
        await stopVaultCore(vault, env);
        if (!suppliedVault) removeFixtureDirectory(vault);
        removeFixtureDirectory(profile);
      } catch (cleanup) {
        throw new AggregateError([error, cleanup], "Windows 解包应用启动失败且回收未完成");
      }
    }
    throw error;
  }
  const call = (capability: string, input: unknown = {}) =>
    page.evaluate(
      async ([e, cap, inp]) => {
        const r = await fetch(`${e.baseUrl}/api/v1/call`, {
          method: "POST",
          headers: { authorization: `Bearer ${e.host.token}`, "content-type": "application/json" },
          body: JSON.stringify({
            capability: cap,
            input: inp,
            requestId: crypto.randomUUID(),
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        return r.json();
      },
      [ep, capability, input] as const,
    );
  return {
    app,
    page,
    vault,
    env,
    call,
    stop: async () => {
      // 退出后 Engine 进程必须在 10 秒内消失（Herdr Core 允许保留）
      const runtime = path.join(vault, ".huhu", "runtime");
      let pid = 0;
      try {
        const d = readdirSync(runtime)[0];
        if (d) {
          const descriptor = path.join(runtime, d, "engine.json");
          if (strictOwned) {
            const info = lstatSync(descriptor);
            if (!info.isFile() || info.nlink !== 1 || realpathSync.native(descriptor) !== descriptor)
              throw new Error("strict owned Engine descriptor differs");
          }
          pid = Number(readFileSync(descriptor, "utf8").match(/"pid":(\d+)/)?.[1]);
        }
      } catch {
        // 没有端点描述：Engine 已自行清理
      }
      if (strictRuntime) {
        await closeOwnedLinuxPackaged(app, vault, strictRuntime, env, registry, pid > 0 ? pid : undefined);
        expect(pid, "没有找到 Engine 端点描述，无法检查退出").toBeGreaterThan(0);
        rmSync(vault, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
        rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
        rmSync(strictRuntime, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
        return; // never enters the legacy Linux global scan
      }
      if (strictOwned) {
        const appPids = await app.evaluate(({ app }) => app.getAppMetrics().map(({ pid }) => pid));
        expect(appPids, "strict owned Engine must be observed by this actual Electron launch").toContain(pid);
      }
      await app.close();
      expect(pid, "没有找到 Engine 端点描述，无法检查退出").toBeGreaterThan(0);
      if (pid > 0) {
        const deadline = Date.now() + 10_000;
        const alive = () => {
          try {
            process.kill(pid, 0);
            return true;
          } catch {
            return false;
          }
        };
        while (alive() && Date.now() < deadline) await new Promise((r) => setTimeout(r, 200));
        expect(alive(), "Engine 进程在退出后 10 秒内仍存在").toBe(false);
      }
      await stopVaultCore(vault, env);
      if (strictOwned) {
        if (!strictCore) throw new Error("strict packaged Core endpoint was not allocated");
        await closeOwnedNonLinuxDefaultCore(strictCore);
        if (process.platform !== "win32") assertOwnedRuntimeDrained(realpathSync.native(env.XDG_RUNTIME_DIR!));
      } else if (process.platform !== "win32") {
        const installedCore = path.join(env["HOME"]!, ".local/bin/hc");
        await stopScopedCore(existsSync(installedCore) ? installedCore : "hc", env, candidateCoreEndpoint(env));
      }
      // Windows 上 Herdr Core 等后台进程可能还占着 Vault 里的文件（EPERM）：重试，仍不行就留给系统清理
      try {
        removeFixtureDirectory(vault);
        removeFixtureDirectory(profile);
      } catch (e) {
        if (strictOwned || localWidgetAcceptance || process.platform !== "win32") throw e;
      }
    },
  };
}

// The hosted stock and credential selections keep their own inventory.
if (localWidgetAcceptance) {
  const webTest = webFixtureTest(async (identity, plugins) => {
    const commit = candidateCommit();
    expect(realpathSync(EXE!)).toBe(realpathSync("apps/desktop/release/win-unpacked/HUHU.exe"));
    const desktop = await start(undefined, { plugins: { tasks: true, notes: true, ...plugins } });
    let verified = false;
    return withFixtureCleanup(async () => {
      await confirmPackagedApplication(desktop.app, desktop.page);
      const archive = path.join(path.dirname(EXE!), "resources/app.asar");
      const build = checkPackagedBuild(archive, commit);
      expect(build.version).toBe(await desktop.app.evaluate(({ app }) => app.getVersion()));
      await test.info().attach(identity, {
        contentType: "application/json",
        body: JSON.stringify({
          commit: build.commit,
          version: build.version,
          platform: process.platform,
          arch: process.arch,
          presentation: "win-unpacked",
        }),
      });
      verified = true;
      return {
        page: desktop.page,
        env: desktop.env,
        close: () =>
          withFixtureCleanup(
            () => withFixtureDeadline(6_000, () => stopLocalHost(desktop.page)),
            [["关闭 Windows 解包版并核对引擎退出", desktop.stop]],
          ),
      };
    }, [
      [
        "回收未通过身份检查的解包版",
        async () => {
          if (!verified) await desktop.stop();
        },
      ],
    ]);
  });
  webTest.use({ trace: "off", screenshot: "off", video: "off" });
  for (const { title, run } of widgetTests) webTest(title, run);
}

test("打包后：通知从顶部中央展开，关闭回焦并读回已读状态", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-pk-island-"));
  seedIslandNotices(vault);
  const s = await start(vault);
  try {
    const trigger = s.page.getByTestId("window-titlebar").getByTestId("bell");
    const panel = s.page.getByTestId("notification-panel");
    await expect(trigger).toHaveAccessibleName("通知，2 条未读");
    await trigger.click();
    await expect(panel.getByTestId("notice-item")).toHaveCount(3);
    for (const target of [trigger, panel]) {
      await expect
        .poll(() =>
          target.evaluate((node) => {
            const box = node.getBoundingClientRect();
            return Math.abs(box.left + box.width / 2 - innerWidth / 2);
          }),
        )
        .toBeLessThan(1);
    }
    await panel.screenshot({ path: test.info().outputPath("island.png"), animations: "disabled" });
    await s.page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.press("Enter");
    await panel.getByRole("button", { name: "全部标为已读" }).click();
    await expect(panel.locator('[data-read="true"]')).toHaveCount(3);
    await panel.getByRole("button", { name: "关闭通知" }).click();
    await expect(trigger).toHaveAccessibleName("通知，0 条未读");
    expect((await s.call("notifications.list", { unreadOnly: true })).data).toEqual([]);
  } finally {
    await s.stop();
  }
});

test("打包后：创建笔记并保存；新建任务并勾选；导出数据包", async () => {
  const s = await start();
  try {
    const note = await s.call("notes.create", { name: "打包冒烟" });
    expect(note.ok).toBe(true);
    const cur = await s.call("notes.read", { path: note.data.path });
    expect(
      (
        await s.call("notes.save", {
          path: note.data.path,
          text: "# 打包冒烟\n\n正文\n",
          expectedVersion: cur.data.version,
        })
      ).ok,
    ).toBe(true);
    expect(readFileSync(path.join(s.vault, note.data.path), "utf8")).toContain("正文");

    const task = await s.call("tasks.create", { title: "打包后的任务" });
    expect(task.ok).toBe(true);
    const done = await s.call("tasks.setStatus", {
      id: task.data.id,
      status: "completed",
      expectedVersion: task.data.version,
    });
    expect(done.data.status).toBe("completed");

    const out = path.join(mkdtempSync(path.join(tmpdir(), "huhu-pk-out-")), "导出.zip");
    const exp = await s.call("vault.exportPackage", { dest: out });
    expect(exp.ok, JSON.stringify(exp)).toBe(true);
    expect(existsSync(out)).toBe(true);
    rmSync(path.dirname(out), { recursive: true, force: true });
  } finally {
    await s.stop();
  }
});

test("打包后：无随包 HC 的 Space 首次准备宿主并启动同一 shell 会话", async () => {
  const s = await start(undefined, { plugins: { homecli: true } });
  try {
    const health = await s.call("health.run", {});
    expect(health.ok).toBe(true);
    // Vault 根目录启动时已有默认 Space
    const spaces = await s.call("homecli.workspaces.local.list", {});
    const space = { data: spaces.data[0] };
    expect(space.data, JSON.stringify(spaces)).toBeTruthy();
    const sess = await s.call("homecli.sessions.launch", {
      spaceId: space.data.id,
      spaceRevision: space.data.revision,
      provider: "shell",
      requestId: "packaged-shell-1",
    });
    if (!sess.ok) {
      const rtStatus = await s.call("homecli.runtime.status", {});
      throw new Error(
        `homecli.sessions.launch failed: ${JSON.stringify(sess)}; runtime.status=${JSON.stringify(rtStatus)}`,
      );
    }
    expect(sess.ok, JSON.stringify(sess)).toBe(true);
    await expect
      .poll(async () => (await s.call("homecli.runtime.coreStatus", {})).data?.state, { timeout: 15_000 })
      .toBe("connected");
    // 终端：经 WebSocket 发送 echo，读到输出（验证宿主 HC 的 PTY 与桥接）
    const ep = await s.page.evaluate(() => window.huhuHost.engine());
    const out = await s.page.evaluate(
      async ([e, id]) =>
        new Promise<string>((resolve) => {
          const ws = new WebSocket(`${e.baseUrl.replace(/^http/, "ws")}/ws/terminal/${id}?cols=80&rows=24`, [
            `bearer.${e.host.token}`,
          ]);
          ws.binaryType = "arraybuffer";
          let text = "";
          // Windows 的 shell 是 PowerShell（启动 / PSReadLine 初始化更慢，输入太早会被吞）：等久一点，并用 PowerShell 的写法
          const win = /Windows/i.test(navigator.userAgent);
          ws.onopen = () =>
            setTimeout(
              () =>
                ws.send(
                  new TextEncoder().encode(
                    win ? 'Write-Output ("packaged-" + (20+22))\r' : "echo packaged-$((20+22))\n",
                  ),
                ),
              win ? 5000 : 800,
            );
          ws.onmessage = (m) => {
            if (typeof m.data !== "string") text += new TextDecoder().decode(m.data as ArrayBuffer);
            if (text.includes("packaged-42")) {
              ws.close();
              resolve(text);
            }
          };
          setTimeout(() => resolve(text), 25_000);
        }),
      [ep, sess.data.id] as const,
    );
    expect(out).toContain("packaged-42");
    await s.call("homecli.sessions.kill", { id: sess.data.id });
  } finally {
    await s.stop();
  }
});

test("打包后：CLI 版本、离线操作手册、Vault 自带技能与 vault.info", async () => {
  const s = await start();
  try {
    // 随包命令行的位置：Windows / Linux 在可执行文件旁的 resources/bin；macOS 在 HUHU.app/Contents/Resources/bin
    const resources = await s.app.evaluate(() => process.resourcesPath);
    expectNoVectorResources(resources, path.join(resources, "app.asar"));
    const bin = path.join(resources, "bin", process.platform === "win32" ? "huhu.cmd" : "huhu");
    expect(existsSync(bin)).toBe(true);
    // Node 不允许不经 shell 直接 spawn .cmd（EINVAL）
    const run = (args: string[]) =>
      execFileSync(process.platform === "win32" ? `"${bin}"` : bin, args, {
        env: s.env,
        encoding: "utf8",
        timeout: 30_000,
        ...(process.platform === "win32" ? { shell: true } : {}),
      });
    const info = await s.page.evaluate(() => window.huhuHost.appInfo());
    const version = run(["--version"]).trim();
    expect(version).toBe(info.version);
    const manual = run(["--skill"]);
    for (const rel of [
      "huhu-guide/SKILL.md",
      "huhu-guide/references/cli.md",
      "huhu-guide/references/mcp.md",
      "huhu-dev/agents/openai.yaml",
      "huhu-dev/assets/meeting-notes/main.mjs",
    ]) {
      const asset = readFileSync(path.join(resources, "skills", rel));
      expect(readFileSync(path.join(s.vault, ".agents/skills", rel))).toEqual(asset);
      if (rel.startsWith("huhu-guide/")) expect(manual).toContain(asset.toString("utf8"));
    }
    expect((await s.call("gateway.update", { capability: "vault.info", exposed: true })).ok).toBe(true);
    const out = run([
      "call",
      "vault.info",
      "--vault",
      process.platform === "win32" ? `"${s.vault}"` : s.vault,
      "--json",
    ]);
    expect(JSON.parse(out).ok).toBe(true);
  } finally {
    await s.stop();
  }
});

test("打包后：看板两张卡片移除取消与整板保存回读", async () => {
  test.setTimeout(180_000);
  const { cardSettingsJourney } = await import("../helpers/dashboard-card-settings.js");
  const { app, page, stop } = await start(undefined, { plugins: { tasks: true, notes: true } });
  try {
    await cardSettingsJourney(page, "打包版", app);
  } finally {
    await stop();
  }
});

test("打包后：原生监听发现外部笔记，工作台改名后按新路径回读", async () => {
  const s = await start();
  try {
    const previous = "外部写入.md";
    const next = "原生监听 改名.md";
    const query = "WatcherProbe" + randomUUID().replaceAll("-", "");
    const text = "# 外部笔记\n\n" + query + "\n";
    const health = await s.call("health.run");
    expect(health.ok).toBe(true);
    expect(health.data.checks).toContainEqual(expect.objectContaining({ id: "watcher", status: "ok" }));
    const visible = async () => {
      const result = await s.call("vault.search", { query });
      expect(result.ok).toBe(true);
      return result.data.hits.map((hit: { path: string }) => hit.path);
    };
    expect(await visible()).toEqual([]);
    writeFileSync(path.join(s.vault, previous), text, { flag: "wx" });
    await expect.poll(visible, { timeout: 15_000 }).toEqual([previous]);
    const move = await s.call("notes.rename", { path: previous, newName: next });
    expect(move).toMatchObject({ ok: true, data: { moved: { [previous]: next } } });
    await expect.poll(visible, { timeout: 15_000 }).toEqual([next]);
    expect(existsSync(path.join(s.vault, previous))).toBe(false);
    expect(readFileSync(path.join(s.vault, next), "utf8")).toBe(text);
    expect(await s.call("notes.read", { path: next })).toMatchObject({ ok: true, data: { text } });
  } finally {
    await s.stop();
  }
});

test("打包后：SSH 连接回环主机、读回测试文件并在退出后回收", async () => {
  const password = randomUUID();
  const marker = `packaged-ssh-${randomUUID()}`;
  const remotePath = "/home/test/packaged.txt";
  const content = "打包后的 SFTP 文本\n";
  let shellInput = "";
  const server = await startFakeSsh({
    password,
    onInteractiveShell(channel) {
      channel.write("packaged-shell-ready\r\n");
      channel.on("data", (data: Buffer) => {
        shellInput += data.toString();
        if (shellInput.endsWith("\r")) channel.write(`echo ${shellInput.trim()}\r\n`);
      });
    },
  });
  server.fs.files.set(remotePath, Buffer.from(content));
  async function probePort(port: number) {
    const probe = createServer();
    await new Promise<void>((resolve, reject) => {
      probe.once("error", reject);
      probe.listen(port, "127.0.0.1", resolve);
    });
    const address = probe.address();
    await new Promise<void>((resolve, reject) => probe.close((error) => (error ? reject(error) : resolve())));
    if (!address || typeof address === "string") throw new Error("Expected a TCP listener");
    return address.port;
  }
  try {
    const listenPort = await probePort(0);
    const { page, stop } = await start(undefined, { plugins: { ssh: true } });
    try {
      const call = <T>(capability: string, input?: unknown) => desktopCall<T>(page, capability, input);
      const { hostId } = await call<{ hostId: string }>("ssh.hosts.configure", {
        name: "打包 SSH 主机",
        host: "127.0.0.1",
        port: server.port,
        user: "fixture",
        authKind: "password",
        expectedRevision: null,
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [{ purpose: "password", action: "replace", value: password }],
      });
      await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
      const created = await call<{ id: string; generation: number }>("ssh.workspace.runs.start", {
        name: "打包 SSH 工作区",
        layout: { kind: "one" },
        panes: [{ hostId }],
      });
      expect(created.generation).toBe(1);
      await test.step("从工作区模板选择创建回执对应的首代运行", async () => {
        await sshTool(page, "工作区模板");
        const library = page.getByTestId("ssh-workspace-library");
        await expect(library).toBeVisible();
        await library.getByRole("button", { name: /打包 SSH 工作区.*代次 1/ }).click();
      });
      const run = page.getByTestId("ssh-workspace-run");
      await expect(run).toHaveAttribute("data-run-id", created.id);
      await expect(run).toHaveAttribute("data-generation", String(created.generation));
      await expect(run).toContainText(server.fingerprint);
      await run.getByRole("button", { name: "信任并连接", exact: true }).click();
      const pane = run.getByTestId("ssh-workspace-run-pane");
      const terminal = pane.getByTestId("terminal-view");
      await terminal.scrollIntoViewIfNeeded();
      await expect(terminal.locator(".xterm-rows")).toContainText("packaged-shell-ready");
      await terminal.locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText(marker);
      await page.keyboard.press("Enter");
      await expect(terminal.locator(".xterm-rows")).toContainText(`echo ${marker}`);
      const shellId = await pane.getAttribute("data-session-id");
      expect(shellId).toBeTruthy();
      const { fileSessionId } = await call<FileSession>("ssh.fileSessions.open", { hostId, shellId });
      const document = await call<FileDocument>("ssh.fileSessions.document.open", { fileSessionId, path: remotePath });
      expect(document).toMatchObject({ path: remotePath, text: content });
      const rule = await call<ForwardRule>("ssh.forwarding.rules.save", {
        name: "打包 SSH 监听",
        hostId,
        mode: "socks5",
        listenPort,
        resume: false,
      });
      await call("ssh.forwarding.runs.start", { id: rule.id, expectedRevision: rule.revision });
      await expect
        .poll(
          async () =>
            (await call<ForwardRun[]>("ssh.forwarding.runs.list")).find(({ ruleId }) => ruleId === rule.id)?.state,
        )
        .toBe("running");
      await expect(probePort(listenPort)).rejects.toMatchObject({ code: "EADDRINUSE" });
      await call("ssh.disconnect", { hostId });
    } finally {
      await stop();
    }
    await expect.poll(() => server.closed()).toBe(server.conns.length);
    await expect(probePort(listenPort)).resolves.toBe(listenPort);
  } finally {
    await server.close();
  }
});

test("打包后：自动化发生、运行抽屉与任务详情使用同一笔派遣", async () => {
  const { page, call, vault, stop } = await start(undefined, {
    plugins: { homecli: true, automations: true, tasks: true },
  });
  try {
    const spaces = await call("homecli.workspaces.local.list");
    expect(spaces.ok).toBe(true);
    const [space] = spaces.data as { id: string }[];
    expect(space).toBeDefined();
    const spaceId = space!.id;
    const runtime = await call("homecli.runtime.settings.get");
    expect(runtime.ok).toBe(true);
    const { settings } = runtime.data as { settings: AgentSettingsFile };
    // An installed executable makes the new-session task eligible for the scan. The
    // custom arguments prevent controlled Codex launch before any session is started.
    expect(
      await call("homecli.runtime.settings.update", {
        expectedRevision: settings.revision,
        defaultAgent: settings.defaultAgent,
        agents: { ...settings.agents, codex: { command: process.execPath, args: ["--help"] } },
      }),
    ).toMatchObject({ ok: true });
    const created = await call("tasks.agent.create", {
      title: "打包后的原任务",
      body: "检查自动化受理和受控启动失败的投影",
      execution: { spaceId, provider: "codex", target: { mode: "new" } },
    });
    expect(created).toMatchObject({ ok: true, data: { type: "agent", status: "open" } });
    const taskId = created.data.id as string;
    const missing = await call("tasks.agent.create", {
      title: "打包后原会话已不可用的任务",
      body: "只发送给选定的原会话",
      execution: { spaceId, target: { mode: "existing", sessionId: "missing-packaged-test-session" } },
    });
    expect(missing).toMatchObject({ ok: true, data: { type: "agent", status: "open" } });
    const missingId = missing.data.id as string;
    await page.getByRole("button", { name: "自动化", exact: true }).first().click();
    await page.getByRole("button", { name: "新建计划", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "新建计划" });
    await editor.getByRole("combobox", { name: "动作", exact: true }).selectOption("tasks.dispatch.scan");
    await editor.getByRole("combobox", { name: "触发方式", exact: true }).selectOption({ label: "高级 Cron" });
    await editor.getByLabel("Cron 表达式", { exact: true }).fill("0 0 1 1 *");
    await editor.getByRole("combobox", { name: "保存后", exact: true }).selectOption("enabled");
    await editor.getByRole("button", { name: "预览计划" }).click();
    await expect(editor.getByText("候选任务（1）")).toBeVisible();
    await expect(editor).toContainText("打包后的原任务");
    await expect(editor.getByRole("listitem").filter({ hasText: "打包后原会话已不可用的任务" })).toContainText(
      "session_unavailable",
    );
    const list = () =>
      call("automations.plans.list", { actionId: "tasks.dispatch.scan", managementKind: "user", limit: 20 });
    expect(await list()).toMatchObject({ ok: true, data: { plans: [] } });
    await editor.getByRole("button", { name: "保存计划" }).click();
    await expect(editor).toBeHidden();
    const listed = await list();
    expect(listed).toMatchObject({ ok: true, data: { plans: [{ intent: "enabled" }] } });
    const { planId } = listed.data.plans[0];
    const inspector = page.getByTestId("rule-detail");
    await inspector.getByRole("button", { name: "立即运行", exact: true }).click();
    await page.getByRole("dialog", { name: "立即运行" }).getByRole("button", { name: "确认立即运行" }).click();
    await expect
      .poll(async () => (await call("tasks.dispatch.list", { taskId })).data, { timeout: 25_000 })
      .toMatchObject([{ dispatchId: expect.stringMatching(/^scan-/), state: "blocked", reason: "target_unsupported" }]);
    const [{ runId }] = (await call("tasks.dispatch.list", { taskId })).data;
    expect(await call("tasks.dispatch.list", { taskId: missingId })).toMatchObject({ ok: true, data: [] });
    const history = await call("automations.plans.history", { planId, limit: 20 });
    expect(history).toMatchObject({ ok: true, data: { occurrences: [{ timing: { trigger: "manual" } }] } });
    const [{ operationRef, occurrenceId }] = history.data.occurrences;
    const receipt = await call("tasks.automation.receipt", { operationRef });
    expect(receipt).toMatchObject({
      ok: true,
      data: {
        skipped: [{ taskId: missingId, reason: "session-unavailable" }],
        executions: [{ receipt: { taskId, runId } }],
      },
    });
    await inspector.getByRole("button", { name: "查看触发记录" }).click();
    const row = page.locator(`tr[data-occurrence-id="${occurrenceId}"]`);
    await row.hover();
    await row.getByRole("button", { name: /^查看触发记录/ }).click();
    const occurrence = page.getByTestId("occurrence-detail");
    await expect(occurrence).toHaveAttribute("data-operation-ref", operationRef);
    await expect(occurrence.getByRole("button", { name: /打包后的原任务/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await page
      .getByRole("navigation", { name: "自动化导航" })
      .getByRole("button", { name: "运行结果", exact: true })
      .click();
    await page.getByTestId("run-row").getByRole("button", { name: "打包后的原任务", exact: true }).click();
    const drawer = page
      .getByTestId("run-detail")
      .and(page.getByRole("dialog", { name: "打包后的原任务", exact: true }));
    await expect(drawer.locator("[data-run-id]")).toHaveAttribute("data-run-id", runId);
    await expect(drawer).toContainText("此 Agent 或会话目标不支持受控派遣");
    await drawer.getByRole("button", { name: "打开原任务" }).click();
    const detail = page
      .getByTestId("task-detail")
      .and(page.getByRole("region", { name: "任务详情 打包后的原任务", exact: true }));
    await expect(detail.getByTestId("managed-task-run")).toHaveAttribute("data-run-id", runId);
    expect((await call("tasks.read", { id: taskId })).data.status).toBe("open");
    expect((await call("tasks.read", { id: missingId })).data.status).toBe("open");
    expect((await call("homecli.sessions.list", { spaceId })).data).toEqual([]);
    expect(existsSync(path.join(vault, ".huhu/automations/task-runs"))).toBe(false);
  } finally {
    await stop();
  }
});

test("打包后：CLI 与 HTTP MCP 逐项授权，Safe 锁定期间读取邮件并恢复新格式备份", async () => {
  test.skip(
    strictOwned ? !strictCredentialSelection : !EXE && process.env["HUHU_PACKAGED_CREDENTIAL_ACCEPTANCE"] !== "1",
    "本轮安装包未选择资料库凭据旅程",
  );
  test.setTimeout(120_000);
  if (releaseCredentialAcceptance)
    assertReleaseCredentialEnvironment(strictOwned ? (await ownedPlan()).plan : undefined);
  const fixture = mkdtempSync(path.join(tmpdir(), "huhu-pk-credentials-"));
  const password = randomUUID();
  const imap = await openImapFixture({
    acceptPassword: (candidate) => candidate === password,
    message: {
      uidValidity: 41,
      uid: 2,
      subject: "Backup fixture",
      source: "From: sender@example.invalid\r\nSubject: Backup fixture\r\n\r\nReadable body",
    },
  });
  const desktop = async (app: Awaited<ReturnType<typeof start>>, capability: string, input?: unknown) => {
    const result = await app.call(capability, input);
    expect(result, [capability, result.error?.code].filter(Boolean).join(" ")).toMatchObject({ ok: true });
    return result.data;
  };
  let app: Awaited<ReturnType<typeof start>> | undefined;
  try {
    const source = (app = await start(mkdtempSync(path.join(fixture, "vault-")), {
      plugins: { mail: true, safe: true, versioning: true, mcp: true },
    }));
    const resources = await source.app.evaluate(() => process.resourcesPath);
    const windows = process.platform === "win32";
    const bin = windows ? await source.app.evaluate(() => process.execPath) : path.join(resources, "bin", "huhu");
    // The shipped Windows .cmd launcher delegates to these exact Electron/CLI
    // paths and environment. Invoke the packaged CLI with argv directly for
    // JSON inputs instead of introducing shell-dependent quoting. The existing
    // packaged CLI smoke test still executes huhu.cmd itself.
    const cliEntry = windows ? [path.join(resources, "cli", "cli.mjs")] : [];
    if (windows) expect(existsSync(path.join(resources, "bin", "huhu.cmd"))).toBe(true);
    const cliEnv = windows
      ? {
          ...source.env,
          ELECTRON_RUN_AS_NODE: "1",
          HUHU_BUNDLED_SKILLS_DIR: path.join(resources, "skills"),
          HUHU_ENGINE_ENTRY: path.join(resources, "app.asar", "out", "main", "engine.js"),
          HUHU_WEB_ASSETS_DIR: path.join(resources, "web"),
        }
      : source.env;
    const run = promisify(execFile);
    const cli = async (...args: string[]) => {
      const output = await run(bin, [...cliEntry, ...args, "--vault", source.vault, "--json"], {
        env: cliEnv,
        encoding: "utf8",
        timeout: 30_000,
      }).catch((failure: unknown) => {
        if (
          failure &&
          typeof failure === "object" &&
          "stdout" in failure &&
          typeof failure.stdout === "string" &&
          failure.stdout.trim()
        )
          return { stdout: failure.stdout };
        throw failure;
      });
      return JSON.parse(output.stdout);
    };
    const cliCall = (capability: string, input: unknown = {}, intent?: string) =>
      cli("call", capability, "--input-json", JSON.stringify(input), ...(intent ? ["--intent-key", intent] : []));
    const cliTools = async () => (await cli("capabilities", "list")).data.map(({ name }: { name: string }) => name);

    const ep = await source.page.evaluate(() => window.huhuHost.engine());
    const url = `${ep.baseUrl}/mcp`;
    const { token } = await desktop(source, "access.keys.create", { purpose: "tool", name: "候选包本机夹具" });
    expect((await mcpRequest(url, token, mcpRpc("tools/list"))).status).toBe(404);
    await desktop(source, "gateway.mcp.update", { enabled: true });
    const session = await openMcpSession(url, token);
    const rpc = async (method: string, input: unknown = {}) => {
      const response = await mcpRequest(url, token, mcpRpc(method, input), session);
      expect(response.status).toBe(200);
      return (await response.json()).result;
    };
    const mcpTools = async () =>
      (await rpc("tools/list")).tools.map(({ name }: { name: string }) => name.replaceAll("_", "."));
    const mcpCall = async (capability: string, input: unknown) => {
      const value = await rpc("tools/call", { name: capability.replaceAll(".", "_"), arguments: input });
      return value.isError
        ? { ok: false, error: JSON.parse(value.content[0].text) }
        : { ok: true, data: value.structuredContent.data };
    };
    expect(await cliTools()).toEqual([]);
    expect(await mcpTools()).toEqual([]);

    const changeAccess = (capability: string, exposed: boolean) =>
      desktop(source, "gateway.update", { capability, exposed });
    const { setupId } = await desktop(source, "mail.accounts.testConnection", {
      requestId: randomUUID(),
      password,
      settings: {
        provider: "custom_imap",
        email: "backup-fixture@example.invalid",
        label: "候选包邮箱",
        auth: "password",
        imap: { host: "127.0.0.1", port: imap.port, security: "none" },
        smtp: { host: "", port: 587, security: "starttls" },
        smtpEnabled: false,
      },
    });
    const { accountId } = await desktop(source, "mail.accounts.save", { setupId, folders: ["INBOX"] });
    const { accounts: mailAccounts } = await desktop(source, "mail.accounts.list");
    const { revision } = mailAccounts.find((entry: { accountId: string }) => entry.accountId === accountId);
    const safePassword = randomUUID();
    const accounts = Array.from({ length: 3 }, (_, n) => ({ account: `备份账号 ${n + 1}`, password: randomUUID() }));
    await desktop(source, "safe.setup", { password: safePassword });
    const safeSession = await desktop(source, "safe.status");
    const { tagId } = await desktop(source, "safe.tags.create", {
      session: safeSession,
      expectedRevision: 0,
      name: "候选包标签",
      color: "purple",
    });
    const { entryId, accountIds } = await desktop(source, "safe.entries.create", {
      session: safeSession,
      expectedRevision: 1,
      name: "候选包恢复",
      accounts,
      tagIds: [tagId],
    });
    await desktop(source, "safe.lock");
    expect(await desktop(source, "safe.status")).toMatchObject({ locked: true });

    const refresh = "mail.sync.refresh";
    const request = () => ({ accountId, folder: "INBOX", expectedRevision: revision, requestId: randomUUID() });
    const logins = () => imap.commands.filter((command) => command === "LOGIN").length;
    const closed = { ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } };
    expect(await cliCall(refresh, request())).toMatchObject(closed);
    await changeAccess(refresh, true);
    expect(await cliTools()).toEqual([refresh]);
    expect(await mcpTools()).toEqual([refresh]);
    for (const invoke of [cliCall, mcpCall]) {
      const before = logins();
      expect(await invoke(refresh, request())).toMatchObject({
        ok: true,
        data: { message: { localMessageId: expect.any(String) } },
      });
      expect(logins()).toBeGreaterThan(before);
    }
    await changeAccess(refresh, false);
    expect(await cliCall(refresh, request())).toMatchObject(closed);
    expect(await mcpCall(refresh, request())).toMatchObject(closed);
    expect(await desktop(source, "safe.status")).toMatchObject({ locked: true });

    await changeAccess("vault.exportPackage", true);
    await changeAccess("vault.importPackage", true);
    const packageId = randomUUID();
    const exported = await cliCall("vault.exportPackage", { packageId }, randomUUID());
    expect(exported).toMatchObject({ ok: true, data: { sha256: expect.stringMatching(/^[a-f0-9]{64}$/u) } });
    const archive = exported.data;
    const keys = ".huhu/module-credential-keys/";
    const values = ".huhu/module-credential-values/";
    const shared = readFileSync(archive.path);
    expect(archive.sha256).toBe(createHash("sha256").update(shared).digest("hex"));
    expect(shared.includes(keys)).toBe(false);
    expect(shared.includes(values)).toBe(false);
    const imported = await cliCall(
      "vault.importPackage",
      { packageId, restoreId: randomUUID(), expectedSha256: archive.sha256 },
      randomUUID(),
    );
    expect(imported).toMatchObject({ ok: true, data: { vaultId: expect.any(String), targetDir: expect.any(String) } });
    expect(imported.data.vaultId).not.toBe(ep.vaultId);
    expect(path.relative(fixture, imported.data.targetDir)).not.toMatch(/^(?:\.\.|\/)/u);
    expect(existsSync(path.join(imported.data.targetDir, keys))).toBe(false);
    expect(existsSync(path.join(imported.data.targetDir, values))).toBe(false);

    const zipPath = path.join(fixture, "backup.zip");
    const targetDir = path.join(fixture, "restored");
    const backup = await desktop(source, "vault.exportPackage", { dest: zipPath, purpose: "backup" });
    const bytes = readFileSync(zipPath);
    expect(backup.sha256).toBe(createHash("sha256").update(bytes).digest("hex"));
    expect(bytes.includes(keys)).toBe(true);
    expect(bytes.includes(values)).toBe(true);
    const migrated = await desktop(source, "vault.importPackage", { zipPath, targetDir });
    expect(migrated.targetDir).toBe(targetDir);
    expect(migrated.vaultId).not.toBe(ep.vaultId);
    await source.stop();
    app = undefined;

    // The external package carries domain data. Plugin activation preferences belong to the source vault.
    expect(existsSync(path.join(imported.data.targetDir, ".huhu", "plugins.json"))).toBe(false);
    const restored = (app = await start(imported.data.targetDir));
    for (const id of ["mail", "safe"]) {
      expect(await desktop(restored, "plugins.setEnabled", { id, enabled: true })).toMatchObject({
        desiredEnabled: true,
        runtimeState: "active",
      });
    }
    expect(await desktop(restored, "mail.accounts.list")).toMatchObject({
      accounts: [{ accountId, authState: { "account-password": "needs-reconfiguration" } }],
    });
    await desktop(restored, "safe.unlock", { password: safePassword });
    const restoredSession = await desktop(restored, "safe.status");
    expect(await desktop(restored, "safe.entries.get", { session: restoredSession, entryId })).toMatchObject({
      tagIds: [tagId],
      accounts: accounts.map(({ account }) => ({ account })),
    });
    for (const [index, id] of (accountIds as string[]).entries()) {
      expect(
        await desktop(restored, "safe.accounts.reveal", { session: restoredSession, entryId, accountId: id }),
      ).toMatchObject({ password: accounts[index]?.password });
    }
    await restored.stop();
    app = undefined;

    // A full backup must authenticate under its new Vault ID with a fresh app profile.
    const portable = (app = await start(targetDir));
    expect(portable.env["HOME"]).not.toBe(source.env["HOME"]);
    expect((await portable.page.evaluate(() => window.huhuHost.engine())).vaultId).toBe(migrated.vaultId);
    expect(await desktop(portable, "safe.status")).toMatchObject({ locked: true });
    const { accounts: recovered } = await desktop(portable, "mail.accounts.list");
    expect(recovered).toMatchObject([{ accountId, authState: { "account-password": "configured" } }]);
    const before = logins();
    expect(await desktop(portable, refresh, { ...request(), expectedRevision: recovered[0].revision })).toMatchObject({
      message: { localMessageId: expect.any(String) },
    });
    expect(logins()).toBeGreaterThan(before);
    expect(await desktop(portable, "safe.status")).toMatchObject({ locked: true });
  } finally {
    try {
      await app?.stop();
    } finally {
      await imap.close();
      rmSync(fixture, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
    }
  }
});
