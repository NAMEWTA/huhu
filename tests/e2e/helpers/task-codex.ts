import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { mkdir, mkdtemp, readdir, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CapabilityResult } from "../../../packages/contracts/src/index.js";
import { HerdrCore } from "../../../packages/herdr-client/src/herdr-core.js";
import { machineId } from "../../../packages/vault/src/vault.js";
import type { AgentSettingsFile } from "../../../plugins/homecli/src/shared/settings.js";
import { startCodexResponsesFixture } from "../../../plugins/homecli/test/fixtures/codex-responses.js";
import { fixtureCoreCli } from "../../../plugins/homecli/test/fixtures/core-cli.js";
import { withFixtureCleanup } from "./candidate-desktop.js";
import { rmTree, root as desktopRoot } from "./launch.js";

export type Call = <T>(capability: string, input?: unknown) => Promise<T>;

export function caller(page: Page): Call {
  return async <T>(capability: string, input: unknown = {}) => {
    const response = (await page.evaluate(
      async ([cap, payload]) => {
        const endpoint = await window.huhuHost.engine();
        const request = await fetch(`${endpoint.baseUrl}/api/v1/call`, {
          method: "POST",
          headers: { authorization: `Bearer ${endpoint.token}`, "content-type": "application/json" },
          body: JSON.stringify({ capability: cap, input: payload, requestId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() }),
        });
        return request.json();
      },
      [capability, input] as const,
    )) as CapabilityResult<T>;
    if (!response.ok) throw new Error(`${capability}: ${response.error.code} ${response.error.message}`);
    return response.data;
  };
}

export async function pauseRules(call: Call) {
  for (const rule of await call<{ id: string; version: string; data: { enabled: boolean } }[]>("automations.list")) {
    if (rule.data.enabled) await call("automations.setEnabled", { id: rule.id, enabled: false, expectedVersion: rule.version });
  }
}

export async function stopFixtureCore(coreBin: string, runtime: string, env: NodeJS.ProcessEnv, vaultId?: string) {
  let endpoints: string[];
  if (process.platform === "win32") {
    if (!vaultId) return;
    endpoints = [new HerdrCore({ bin: coreBin, vaultId, machineId: machineId(), runtimeDir: runtime }).endpoint];
  } else {
    const entries = await readdir(runtime).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    endpoints = entries.filter((name) => /^huhu-[a-z0-9]{8}-[a-z0-9]{4}\.sock$/u.test(name)).map((name) => path.join(runtime, name));
  }
  for (const endpoint of endpoints) {
    const core = fixtureCoreCli(coreBin, { ...env, HC_SESSION: "huhu", HC_SOCKET: endpoint });
    expect(core("server", "stop").status).toBe(0);
  }
}

export async function withTaskCodex(
  step: NonNullable<NonNullable<Parameters<typeof startCodexResponsesFixture>[0]>["step"]>,
  exercise: (fixture: { desktop: { page: Page; vault: string }; call: Call; responses: Awaited<ReturnType<typeof startCodexResponsesFixture>>; root: string; gate: string; env: NodeJS.ProcessEnv }) => Promise<void>,
  { requireProvider = false } = {},
) {
  const binary = process.env["HUHU_CODEX_DISPATCH_BIN"];
  test.skip(process.platform !== "linux", "需要 Linux 固定版本的受控 Codex。");
  test.skip(!requireProvider && !binary, "需要配置 HUHU_CODEX_DISPATCH_BIN。");
  if (!binary) throw new Error("请设置 HUHU_CODEX_DISPATCH_BIN，指向受控派遣白名单中的 Codex。");
  const provider = await realpath(binary);
  const coreBin = process.env["HUHU_HOMECLI_HC_BIN"] || "hc";
  const root = await realpath(await mkdtemp(path.join(tmpdir(), "huhu-task-journey-")));
  const home = path.join(root, "provider");
  const interactiveHome = path.join(root, "interactive-codex");
  const config = path.join(root, "config");
  const vault = path.join(root, "vault");
  const userData = path.join(root, "desktop");
  const runtime = path.join(root, "runtime");
  const gate = path.join(root, "ack");
  let responses: Awaited<ReturnType<typeof startCodexResponsesFixture>> | undefined;
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HUHU_VAULT: vault,
    HUHU_HOMECLI_HC_BIN: coreBin,
    HUHU_HOMECLI_ISOLATED_CORE: "1",
    HUHU_CODEX_DISPATCH_HOME: home,
    HUHU_CODEX_DISPATCH_BIN: provider,
    // The controlled profile must be disjoint from the Engine's ambient interactive profile.
    CODEX_HOME: interactiveHome,
    CLAUDE_CONFIG_DIR: path.join(root, "claude"),
    PI_CODING_AGENT_DIR: path.join(root, "pi"),
    PI_CODING_AGENT_SESSION_DIR: path.join(root, "pi", "sessions"),
    ANTIGRAVITY_CLI_HOME: path.join(root, "agy"),
    XDG_CONFIG_HOME: config,
    XDG_RUNTIME_DIR: runtime,
    HUHU_E2E_TASK_RECEIPT_ACK_GATE: gate,
  };
  for (const key of ["WAYLAND_DISPLAY", "WAYLAND_SOCKET", "XDG_SESSION_TYPE", "EGL_PLATFORM", "ELECTRON_OZONE_PLATFORM_HINT"]) delete env[key];
  for (const key of ["HC_TERMINAL_ID", "HC_TERMINAL_SOCKET", "HC_SOCKET", "HC_SESSION", "HC_SCOPE", "HUHU_HOMECLI_CORE_ENDPOINT", "HUHU_HOMECLI_CORE_SESSION"]) delete env[key];
  const launchArgs = [desktopRoot, "--no-sandbox", `--user-data-dir=${userData}`];
  if (process.platform === "linux" && env.DISPLAY) launchArgs.push("--ozone-platform=x11");
  let app: ElectronApplication | undefined;
  let vaultId: string | undefined;
  try {
    await mkdir(runtime, { mode: 0o700 });
    for (const directory of [home, interactiveHome, vault, userData, gate]) await mkdir(directory, { mode: 0o700 });
    await mkdir(path.join(config, "huhu"), { recursive: true });
    await writeFile(path.join(config, "huhu", "dispatch-limits.json"), JSON.stringify({ active: 2, retained: 8 }));
    responses = await startCodexResponsesFixture({ step });
    await writeFile(path.join(home, "config.toml"), responses.config, { mode: 0o600 });
    app = await electron.launch({ args: launchArgs, env: Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined)) });
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = caller(page);
    ({ id: vaultId } = await call<{ id: string }>("vault.info"));
    await pauseRules(call);
    const { settings } = await call<{ settings: AgentSettingsFile }>("homecli.runtime.settings.get");
    await call("homecli.runtime.settings.update", {
      ...settings,
      expectedRevision: settings.revision,
      agents: { ...settings.agents, codex: { ...settings.agents["codex"], command: provider, env: { CODEX_HOME: home } } },
    });
    await exercise({ desktop: { page, vault }, call, responses, root, gate, env });
  } finally {
    await withFixtureCleanup(async () => {}, [
      ["关闭桌面", () => app?.close()],
      ["关闭隔离 Core", () => stopFixtureCore(coreBin, runtime, env, vaultId)],
      ["关闭回环模型", () => responses?.close()],
      ["清理受控资料目录", () => rmTree(root)],
    ]);
  }
}
