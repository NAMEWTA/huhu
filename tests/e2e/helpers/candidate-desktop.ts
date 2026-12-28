import type { PluginStatus } from "../../../packages/contracts/src/plugin-status.js";
import { _electron as electron, expect, test, type ElectronApplication } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { HerdrClient } from "../../../packages/herdr-client/src/client.js";
import { hostCoreEndpoint } from "../../../packages/herdr-client/src/herdr-core.js";
import { endpointRootBinding } from "../../../packages/vault/src/identity.js";
import { machineId } from "../../../packages/vault/src/vault-metadata.js";
import { AGENT_CATALOG } from "../../../plugins/homecli/src/shared/catalog.js";
import { emptyAgentSettings } from "../../../plugins/homecli/src/shared/settings.js";
import { fixtureProcessRunning } from "../../../plugins/homecli/test/fixtures/core-cli.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { candidateEnvironment, candidateHostHc, candidatePackage, confirmCandidate } from "./candidate-package.js";
import { coreSockets, stopScopedCore } from "./core-cleanup.js";

type CleanupStep = readonly [label: string, run: () => unknown];

export async function withFixtureDeadline<T>(timeout: number, run: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`夹具操作超过 ${timeout} ms`)), timeout);
  });
  try {
    return await Promise.race([run(), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

export async function withFixtureCleanup<T>(body: () => Promise<T>, steps: readonly CleanupStep[]): Promise<T> {
  let outcome: { ok: true; value: T } | { ok: false; error: unknown };
  try {
    outcome = { ok: true, value: await body() };
  } catch (error) {
    outcome = { ok: false, error };
  }

  const failures: { stage: string; code?: string }[] = [];
  for (const [label, run] of steps) {
    try {
      await run();
    } catch (error) {
      // Report only known errno values from errors that may contain fixture data.
      const code = (error as NodeJS.ErrnoException | null)?.code;
      failures.push({
        stage: label,
        ...((code === "ENOENT" || code === "EACCES" || code === "EPERM" || code === "EBUSY") && { code }),
      });
    }
  }
  if (failures.length) {
    try {
      await withFixtureDeadline(2_000, () =>
        test
          .info()
          .attach("fixture-cleanup-errors", { body: JSON.stringify(failures), contentType: "application/json" }),
      );
    } catch {
      failures.push({ stage: "写入清理附件" });
    }
  }
  if (!outcome.ok) throw outcome.error;
  if (failures.length) throw new Error(`夹具清理失败：${failures.map(({ stage }) => stage).join("、")}`);
  return outcome.value;
}

async function withCoreSocket<T>(
  endpoint: string,
  work: (client: HerdrClient, deadline: AbortSignal) => Promise<T>,
): Promise<T> {
  const socket = lstatSync(endpoint);
  if (!socket.isSocket() || socket.uid !== process.getuid?.()) throw new Error("Core socket 不属于本夹具用户");
  const client = new HerdrClient({ endpoint });
  const deadline = AbortSignal.timeout(8_000);
  try {
    await client.connect(deadline);
    return await work(client, deadline);
  } finally {
    client.close();
  }
}

function processExecutable(pid: number) {
  if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error("无效的进程 PID");
  return readlinkSync(`/proc/${pid}/exe`);
}

async function readCoreIdentity(client: HerdrClient, endpoint: string, executable: string, deadline: AbortSignal) {
  const status = await client.call<{ pid: number; core: { id: string }; holders: { pid: number }[] }>(
    "server.status",
    {},
    deadline,
  );
  const executablePath = processExecutable(status.pid);
  expect(executablePath).toBe(executable);
  if (typeof status.core?.id !== "string" || !status.core.id || !Array.isArray(status.holders))
    throw new Error("Core 实例或 holder 证据缺失");
  const holderPids = status.holders.map(({ pid }) => pid);
  if (holderPids.some((pid) => !Number.isSafeInteger(pid) || pid <= 0)) throw new Error("无效的 holder PID");
  return {
    pid: status.pid,
    coreIdHash: createHash("sha256").update(status.core.id).digest("hex"),
    endpoint,
    executablePath,
    holderPids,
  };
}

export function candidateCoreEndpoint(env: NodeJS.ProcessEnv) {
  const runtime = env["XDG_RUNTIME_DIR"];
  if (!runtime || !path.isAbsolute(runtime)) throw new Error("候选夹具缺少隔离的 Core 运行目录");
  const endpoint = hostCoreEndpoint(env, "linux", process.getuid?.());
  const relative = path.relative(runtime, endpoint);
  if (!relative || relative === ".." || relative.startsWith("../") || path.isAbsolute(relative))
    throw new Error("Core socket 不在候选夹具的运行目录中");
  return endpoint;
}

export async function stopCandidateCore(env: NodeJS.ProcessEnv, executable: string) {
  const endpoint = candidateCoreEndpoint(env);
  let pids: number[] = [];
  try {
    if (existsSync(endpoint)) {
      pids = await withCoreSocket(endpoint, async (client, deadline) => {
        const core = await readCoreIdentity(client, endpoint, executable, deadline);
        return [core.pid, ...core.holderPids];
      });
    }
  } finally {
    await stopScopedCore(executable, env, endpoint);
  }
  await expect
    .poll(() => ({ pids: pids.filter(fixtureProcessRunning), sockets: coreSockets(endpoint) }), { timeout: 10_000 })
    .toEqual({ pids: [], sockets: [] });
}

export async function openCandidateDesktop(options: {
  identityAttachment: string;
  vault?: string;
  importPackage?: string;
  prepareVault?: (vault: string) => void;
  disableProviderDetection?: boolean;
}) {
  const coreExecutable = await candidateHostHc();
  // Keep this path short for Unix holder sockets and outside the wrapper's exit trap.
  const directory = mkdtempSync(path.join("/tmp", "hc-d-"));
  const vault = options.vault ?? path.join(directory, "vault");
  const runtime = path.join(directory, "runtime");
  const userData = path.join(directory, "desktop");
  const machine = machineId();
  const descriptor = path.join(vault, ".huhu", "runtime", machine, "engine.json");
  const env: Record<string, string> = {
    ...candidateEnvironment(),
    HOME: path.join(directory, "home"),
    XDG_RUNTIME_DIR: runtime,
    XDG_CONFIG_HOME: path.join(directory, "config"),
    XDG_DATA_HOME: path.join(directory, "data"),
    XDG_STATE_HOME: path.join(directory, "state"),
    XDG_CACHE_HOME: path.join(directory, "cache"),
    HUHU_VAULT: vault,
    ...(coreExecutable && { HUHU_HOMECLI_HC_BIN: coreExecutable }),
  };
  let app: ElectronApplication | undefined;
  let desktopPid: number | undefined;
  let candidate: Awaited<ReturnType<typeof candidatePackage>> | undefined;
  let engine: Awaited<ReturnType<typeof readEngine>> | undefined;
  let core: Awaited<ReturnType<typeof readCoreIdentity>> | undefined;
  const corePids = new Set<number>();
  let stopped: boolean | undefined;
  let opened = false;

  async function readEngine() {
    if (!app || !desktopPid || !candidate) throw new Error("未取得候选桌面进程");
    let data: { pid: number; port: number; vaultId: string; rootBinding: string; startedAt: string };
    try {
      data = JSON.parse(readFileSync(descriptor, "utf8"));
    } catch {
      throw new Error("无法读取本 Vault 的 Engine 描述");
    }
    const { pid, port, vaultId, rootBinding, startedAt } = data;
    if (
      rootBinding !== endpointRootBinding(vault) ||
      !/^vault-[a-z0-9]{8,}$/u.test(vaultId) ||
      !Number.isSafeInteger(port) ||
      port < 1 ||
      port > 65_535 ||
      typeof startedAt !== "string"
    )
      throw new Error("Engine 描述与本 Vault 不符");
    const executablePath = processExecutable(pid);
    expect(executablePath).toBe(candidate.executablePath);
    // Chromium can rewrite its original argv/environment memory; procfs is not a runtime environment API.
    const owner = await withFixtureDeadline(5_000, () =>
      app!.evaluate(
        ({ app }, enginePid) => ({
          pid: process.pid,
          userData: app.getPath("userData"),
          runtime: process.env["XDG_RUNTIME_DIR"],
          processes: app
            .getAppMetrics()
            .filter(({ pid }) => pid === enginePid)
            .map(({ pid, type, name, creationTime }) => ({ pid, type, name, creationTime })),
        }),
        pid,
      ),
    );
    expect(owner.pid).toBe(desktopPid);
    expect(owner.userData).toBe(userData);
    expect(owner.runtime).toBe(runtime);
    expect(pid).not.toBe(desktopPid);
    expect(owner.processes).toHaveLength(1);
    const owned = owner.processes[0]!;
    expect(owned).toMatchObject({ pid, type: "Utility", name: "huhu-engine" });
    expect(Number.isFinite(owned.creationTime) && owned.creationTime > 0).toBe(true);
    const startHash = createHash("sha256").update(startedAt).digest("hex");
    return {
      pid,
      desktopPid,
      creationTime: owned.creationTime,
      startHash,
      endpoint: `http://127.0.0.1:${port}`,
      vaultId,
      executablePath,
      descriptor,
    };
  }

  const coreEndpoint = candidateCoreEndpoint(env);
  const coreResidue = () => ({ pids: [...corePids].filter(fixtureProcessRunning), sockets: coreSockets(coreEndpoint) });
  const coreGone = () => {
    const { pids, sockets } = coreResidue();
    return pids.length === 0 && sockets.length === 0;
  };
  const captureCore = async (client: HerdrClient, endpoint: string, deadline: AbortSignal) => {
    if (!coreExecutable) throw new Error("未取得宿主 HC 路径，请为候选验收准备官方 HC");
    const observed = await readCoreIdentity(client, endpoint, coreExecutable, deadline);
    corePids.add(observed.pid);
    for (const pid of observed.holderPids) corePids.add(pid);
    if (core && (core.pid !== observed.pid || core.coreIdHash !== observed.coreIdHash))
      throw new Error("Core 实例已变化");
    core = observed;
    return observed;
  };
  const confirmCore = async () => {
    return withCoreSocket(coreEndpoint, (client, deadline) => captureCore(client, coreEndpoint, deadline));
  };
  const close = async () => {
    await withFixtureCleanup(async () => {}, [
      [
        "核对关闭前的 Engine 描述",
        async () => {
          if (!app || (engine && (!fixtureProcessRunning(engine.desktopPid) || !existsSync(descriptor)))) return;
          const current = await readEngine();
          if (engine) expect(current).toEqual(engine);
          else engine = current;
        },
      ],
      [
        "记录关闭前的 Core 与 holder",
        async () => {
          if (!existsSync(coreEndpoint) || (core && !fixtureProcessRunning(core.pid))) return;
          const knownCore = core;
          try {
            await confirmCore();
          } catch (error) {
            if (!knownCore || !coreGone()) throw error;
          }
        },
      ],
      [
        "关闭 Electron",
        async () => {
          if (desktopPid !== undefined && !fixtureProcessRunning(desktopPid)) return;
          const runningApp = app;
          const child = runningApp?.process();
          if (runningApp && child && child.exitCode === null && child.signalCode === null) {
            await withFixtureDeadline(12_000, () => runningApp.close());
          }
        },
      ],
      [
        "核对桌面与 Engine 退出",
        async () => {
          const pids = [desktopPid, engine?.pid].filter((pid): pid is number => pid !== undefined);
          await expect.poll(() => pids.filter(fixtureProcessRunning), { timeout: 10_000 }).toEqual([]);
        },
      ],
      [
        "核对 Engine 描述已移除",
        () => {
          if (app) expect(lstatSync(descriptor, { throwIfNoEntry: false }), "Vault 中仍有 Engine 描述").toBeUndefined();
        },
      ],
      [
        "停止本夹具的 Core 与 holder",
        async () => {
          if (!coreSockets(coreEndpoint).length) return;
          if (!coreExecutable) throw new Error("未取得宿主 HC 路径");
          stopped = await stopScopedCore(coreExecutable, env, coreEndpoint);
        },
      ],
      [
        "核对 Core 与 holder 退出",
        async () => {
          await expect.poll(coreResidue, { timeout: 10_000 }).toEqual({ pids: [], sockets: [] });
        },
      ],
      [
        "记录清理证据",
        async () => {
          const { pids, sockets } = coreResidue();
          await withFixtureDeadline(2_000, () =>
            test.info().attach(`${options.identityAttachment}-cleanup`, {
              body: JSON.stringify({
                profile: directory,
                vault,
                descriptor,
                engine,
                core,
                stopped,
                desktopPid,
                liveEnginePids: engine && fixtureProcessRunning(engine.pid) ? [engine.pid] : [],
                liveCorePids: pids,
                sockets,
              }),
              contentType: "application/json",
            }),
          );
        },
      ],
    ]);
    await withFixtureCleanup(async () => {}, [
      [
        "删除已确认退出的夹具目录",
        () =>
          withFixtureDeadline(17_000, () =>
            rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }),
          ),
      ],
    ]);
  };

  return withFixtureCleanup(async () => {
    for (const name of ["vault", "home", "runtime", "desktop", "config", "data", "state", "cache"]) {
      mkdirSync(path.join(directory, name), { mode: 0o700 });
    }
    options.prepareVault?.(vault);
    const disabledProviders = options.disableProviderDetection ? AGENT_CATALOG.map(({ id }) => id) : [];
    if (disabledProviders.length > 0) {
      const agentsDir = path.join(vault, ".huhu", "homecli");
      mkdirSync(agentsDir, { recursive: true, mode: 0o700 });
      const settings = emptyAgentSettings();
      for (const id of disabledProviders) settings.agents[id] = { enabled: false };
      writeFileSync(path.join(agentsDir, "agents.json"), JSON.stringify(settings), { flag: "wx", mode: 0o600 });
    }
    candidate = await candidatePackage();
    if (options.importPackage) delete env["HUHU_VAULT"];
    app = await electron.launch({
      executablePath: candidate.executablePath,
      args: ["--no-sandbox", `--user-data-dir=${userData}`],
      env,
    });
    desktopPid = app.process().pid;
    const page = await app.firstWindow();
    if (options.importPackage) {
      await expect(page.getByTestId("vault-launch")).toBeVisible();
      await app.evaluate(
        ({ dialog }, paths) => {
          dialog.showOpenDialog = (async () => ({
            canceled: false,
            filePaths: [paths.shift() ?? ""],
          })) as typeof dialog.showOpenDialog;
        },
        [options.importPackage, vault],
      );
      await page.getByTestId("vault-import").click();
    }
    await engineReady(page);
    engine = await readEngine();
    const homecliActive =
      disabledProviders.length > 0 &&
      (await call<PluginStatus[]>(page, "plugins.list", {})).some(
        ({ id, runtimeState }) => id === "homecli" && runtimeState === "active",
      );
    if (homecliActive) {
      const catalog = await withFixtureDeadline(5_000, () =>
        call<{ id: string; installed: boolean; skipped?: boolean }[]>(page, "homecli.runtime.catalog.detect", {}),
      );
      expect(catalog.map(({ id, installed, skipped }) => ({ id, installed, skipped }))).toEqual(
        disabledProviders.map((id) => ({ id, installed: false, skipped: true })),
      );
    }
    const confirmEngine = async () => {
      const current = await readEngine();
      expect(current).toEqual(engine);
      const endpoint = await page.evaluate(async () => {
        const { baseUrl, vaultId } = await window.huhuHost.engine();
        return { baseUrl, vaultId };
      });
      expect(endpoint).toEqual({ baseUrl: current.endpoint, vaultId: current.vaultId });
      return current;
    };
    const confirmRestartedEngine = async (previousPid: number) => {
      expect(previousPid).toBe(engine?.pid);
      await expect.poll(() => fixtureProcessRunning(previousPid)).toBe(false);
      const replacement = await readEngine();
      expect(replacement.pid).not.toBe(previousPid);
      expect(replacement.vaultId).toBe(engine?.vaultId);
      engine = replacement;
      return confirmEngine();
    };
    const identity = await confirmEngine();
    const proof = await confirmCandidate(app, page);
    await test.info().attach(options.identityAttachment, {
      body: JSON.stringify({
        ...proof,
        profile: directory,
        vault,
        engine: identity,
        ...(disabledProviders.length > 0 && { disabledProviders }),
      }),
      contentType: "application/json",
    });
    opened = true;
    return {
      app,
      page,
      vault,
      env,
      resources: candidate.resources,
      close,
      confirmEngine,
      confirmRestartedEngine,
      confirmCore,
    };
  }, [
    [
      "清理启动失败的候选桌面",
      async () => {
        if (!opened) await close();
      },
    ],
  ]);
}
