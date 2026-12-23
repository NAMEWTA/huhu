import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  PlanListPageSchema,
  PlanMutationResultSchema,
  TASK_AUTOMATION_ACTIONS,
  type CapabilityResult,
} from "../../../packages/contracts/src/index.js";
import type { AgentSettingsFile } from "../../../plugins/homecli/src/shared/settings.js";
import { startCodexResponsesFixture } from "../../../plugins/homecli/test/fixtures/codex-responses.js";
import { withFixtureCleanup } from "./candidate-desktop.js";
import { candidateHostHc } from "./candidate-package.js";
import { isolatedRuntimeDisplayArgs, rmTree, root as desktopRoot, stopVaultCore } from "./launch.js";

export type Call = <T>(capability: string, input?: unknown) => Promise<T>;

export function caller(page: Page): Call {
  return async <T>(capability: string, input: unknown = {}) => {
    const response = (await page.evaluate(
      async ([cap, payload]) => {
        const endpoint = await window.huhuHost.engine();
        const request = await fetch(`${endpoint.baseUrl}/api/v1/call`, {
          method: "POST",
          headers: { authorization: `Bearer ${endpoint.host.token}`, "content-type": "application/json" },
          body: JSON.stringify({
            capability: cap,
            input: payload,
            requestId: crypto.randomUUID(),
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        return request.json();
      },
      [capability, input] as const,
    )) as CapabilityResult<T>;
    if (!response.ok) throw new Error(`${capability}: ${response.error.code} ${response.error.message}`);
    return response.data;
  };
}

export async function pauseDefaultTaskScan(call: Call) {
  const page = PlanListPageSchema.parse(
    await call("automations.plans.list", {
      actionId: TASK_AUTOMATION_ACTIONS.scan,
      managementKind: "builtin",
      sourcePlugin: "tasks",
      limit: 2,
    }),
  );
  expect(page.plans).toHaveLength(1);
  const plan = page.plans[0]!;
  if (plan.intent === "enabled") {
    const result = PlanMutationResultSchema.parse(
      await call("automations.plans.pause", {
        planId: plan.planId,
        expectedRevision: plan.revision,
        intentId: randomUUID(),
      }),
    );
    expect(result.outcome).toBe("completed");
  }
}

export async function withTaskCodex(
  step: NonNullable<NonNullable<Parameters<typeof startCodexResponsesFixture>[0]>["step"]>,
  exercise: (fixture: {
    desktop: { page: Page; vault: string };
    call: Call;
    responses: Awaited<ReturnType<typeof startCodexResponsesFixture>>;
    root: string;
    gate: string;
    env: NodeJS.ProcessEnv;
  }) => Promise<void>,
  {
    requireProvider = false,
    plugins = {},
  }: { requireProvider?: boolean; plugins?: Readonly<Record<string, boolean>> } = {},
) {
  const binary = process.env["HUHU_CODEX_DISPATCH_BIN"];
  test.skip(process.platform !== "linux", "需要 Linux 固定版本的受控 Codex。");
  test.skip(!requireProvider && !binary, "需要配置 HUHU_CODEX_DISPATCH_BIN。");
  if (!binary) throw new Error("请设置 HUHU_CODEX_DISPATCH_BIN，指向受控派遣白名单中的 Codex。");
  const provider = await realpath(binary);
  const coreBin = await candidateHostHc();
  if (!coreBin) throw new Error("任务派遣夹具需要宿主 HC，请将 HUHU_HOMECLI_HC_BIN 设为可执行文件的绝对路径。");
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
  for (const key of [
    "HC_TERMINAL_ID",
    "HC_TERMINAL_SOCKET",
    "HC_SOCKET",
    "HC_SESSION",
    "HC_SCOPE",
    "HUHU_HOMECLI_CORE_ENDPOINT",
    "HUHU_HOMECLI_CORE_SESSION",
  ])
    delete env[key];
  const launchArgs = [desktopRoot, "--no-sandbox", `--user-data-dir=${userData}`, ...isolatedRuntimeDisplayArgs(env)];
  let app: ElectronApplication | undefined;
  try {
    await mkdir(runtime, { mode: 0o700 });
    for (const directory of [home, interactiveHome, vault, userData, gate]) await mkdir(directory, { mode: 0o700 });
    seedPluginPreferences(vault, { homecli: true, ...plugins });
    await mkdir(path.join(config, "huhu"), { recursive: true });
    await writeFile(path.join(config, "huhu", "dispatch-limits.json"), JSON.stringify({ active: 2, retained: 8 }));
    responses = await startCodexResponsesFixture({ step });
    await writeFile(path.join(home, "config.toml"), responses.config, { mode: 0o600 });
    app = await electron.launch({
      args: launchArgs,
      env: Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined)),
    });
    const page = await app.firstWindow();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const call = caller(page);
    await pauseDefaultTaskScan(call);
    const { settings } = await call<{ settings: AgentSettingsFile }>("homecli.runtime.settings.get");
    await call("homecli.runtime.settings.update", {
      ...settings,
      expectedRevision: settings.revision,
      agents: {
        ...settings.agents,
        codex: { ...settings.agents["codex"], command: provider, env: { CODEX_HOME: home } },
      },
    });
    await exercise({ desktop: { page, vault }, call, responses, root, gate, env });
  } finally {
    await withFixtureCleanup(async () => {}, [
      ["关闭桌面", () => app?.close()],
      ["关闭隔离 Core", () => stopVaultCore(vault, env)],
      ["关闭回环模型", () => responses?.close()],
      ["清理受控资料目录", () => rmTree(root)],
    ]);
  }
}
