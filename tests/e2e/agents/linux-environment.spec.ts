import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { _electron as electron, expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { HerdrClient } from "../../../packages/herdr-client/src/client.js";
import { candidateCoreEndpoint, stopCandidateCore } from "../helpers/candidate-desktop.js";
import { candidateEnvironment, candidateHostHc, candidatePackage, confirmCandidate, disposeCandidate } from "../helpers/candidate-package.js";
import { root as desktopRoot, rmTree } from "../helpers/launch.js";

const probeSource = readFileSync(new URL("../helpers/interactive-terminal-probe.mjs", import.meta.url), "utf8");
const node = realpathSync(process.execPath);
const probeArgs = ["--fixture-check", "ordinary theme"];
const packaged = !!process.env["HUHU_TASK_JOURNEY_PACKAGE_ARTIFACT"];
const proofName = "HUHU_AGENT_FIXTURE_PROOF";
const plainName = "HUHU_AGENT_FIXTURE_PLAIN";

interface Observation {
  event: "ready" | "resized" | "keyboard" | "paste" | "quiet" | "interrupt" | "input";
  tty: boolean[];
  pid: number;
  columns: number;
  rows: number;
  plainMatched: boolean;
  hasCredentialVariable: boolean;
}
interface Session {
  id: string;
  requestId: string;
  state: string;
  terminalId: string | null;
  exitCode?: number;
}
interface Profile {
  id: string;
  revision: string;
  name: string;
}
interface Reply<T> {
  ok: boolean;
  data: T;
  error?: { code: string; message: string };
}

test.skip(process.platform !== "linux" || process.arch !== "x64", "需要 Linux x64");
test.afterAll(disposeCandidate);

function writeProbe(program: string) {
  writeFileSync(program, "#!" + node + "\n" + probeSource, { mode: 0o700 });
}

async function startDesktop() {
  const coreExecutable = await candidateHostHc();
  if (!coreExecutable) throw new Error("Linux Agent 验收需要官方 HC");
  const directory = mkdtempSync(path.join(tmpdir(), "huhu-agent-e2e-"));
  for (const dir of ["vault", "home", "runtime", "desktop", "config", "data", "state", "cache"]) {
    mkdirSync(path.join(directory, dir), { mode: 0o700 });
  }
  seedPluginPreferences(path.join(directory, "vault"), { homecli: true, safe: true, mcp: true });
  const provider = "codex";
  const program = path.join(directory, "agent.mjs");
  const proof = path.join(directory, "proof.jsonl");
  writeProbe(program);
  const env = {
    ...candidateEnvironment(),
    // The test configures its own agent executable. A host version-manager shim
    // cannot resolve its installation from this fixture's empty HOME.
    PATH: "/usr/bin:/bin",
    HUHU_HOMECLI_HC_BIN: coreExecutable,
    HOME: path.join(directory, "home"),
    XDG_RUNTIME_DIR: path.join(directory, "runtime"),
    XDG_CONFIG_HOME: path.join(directory, "config"),
    XDG_DATA_HOME: path.join(directory, "data"),
    XDG_STATE_HOME: path.join(directory, "state"),
    XDG_CACHE_HOME: path.join(directory, "cache"),
    SHELL: "/bin/sh",
    HUHU_VAULT: path.join(directory, "vault"),
    DBUS_SESSION_BUS_ADDRESS: "unix:path=" + path.join(directory, "unavailable-bus"),
  };
  const cleanCore = async () => {
    await stopCandidateCore(env, coreExecutable);
    rmTree(directory);
  };
  const args = ["--no-sandbox", "--user-data-dir=" + path.join(directory, "desktop")];
  try {
    const app = packaged ? await electron.launch({ executablePath: (await candidatePackage()).executablePath, args, env }) : await electron.launch({ args: [desktopRoot, ...args], env });
    try {
      const page = await app.firstWindow();
      await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
      if (packaged) await confirmCandidate(app, page);
      const settings = await call<{ settings: { revision: number } }>(page, "homecli.runtime.settings.get", {});
      await call(page, "homecli.runtime.settings.update", { expectedRevision: settings.settings.revision, defaultAgent: provider, agents: { [provider]: { command: program, args: probeArgs } } });
      return {
        app,
        page,
        proof,
        program,
        endpoint: candidateCoreEndpoint(env),
        close: async () => {
          try {
            await app.close();
          } finally {
            await cleanCore();
          }
        },
      };
    } catch (error) {
      await app.close();
      throw error;
    }
  } catch (error) {
    await cleanCore();
    throw error;
  }
}

async function call<T>(page: Page, capability: string, input: unknown): Promise<T> {
  const reply = await page.evaluate(
    async ({ capability, input }) => {
      const endpoint = await window.huhuHost.engine();
      const response = await fetch(endpoint.baseUrl + "/api/v1/call", {
        method: "POST",
        headers: { authorization: "Bearer " + endpoint.host.token, "content-type": "application/json" },
        body: JSON.stringify({ capability, input, requestId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() }),
      });
      return (await response.json()) as Reply<T>;
    },
    { capability, input },
  );
  if (!reply.ok) throw new Error(`${capability} ${reply.error?.code} ${reply.error?.message}`);
  return reply.data;
}

function observe(proof: string): Observation[] {
  if (!existsSync(proof)) return [];
  // A resize may be written while Playwright is reading the previous observations.
  return readFileSync(proof, "utf8")
    .split("\n")
    .slice(0, -1)
    .map((line) => JSON.parse(line) as Observation);
}

async function currentSession(page: Page): Promise<Session> {
  const sessions = () => call<Session[]>(page, "homecli.sessions.list", {});
  await expect.poll(async () => (await sessions()).filter(({ state }) => state === "running")).toHaveLength(1);
  return (await sessions()).find(({ state }) => state === "running")!;
}

function sessionPane(page: Page, id: string) {
  return page.getByTestId("workspace-pane").and(page.locator('[data-session-id="' + id + '"]'));
}

async function coreCall<T>(endpoint: string, method: string, params: Record<string, unknown>) {
  const client = new HerdrClient({ endpoint });
  const signal = AbortSignal.timeout(8_000);
  try {
    await client.connect(signal);
    return await client.call<T>(method, params, signal);
  } finally {
    client.close();
  }
}

test("Linux 普通 Agent 环境可编辑并在保护服务缺席时进入真实 Core", async () => {
  test.setTimeout(120_000);
  const desk = await startDesktop();
  try {
    const { app, page, proof, program, endpoint } = desk;
    const openWorkbench = () => page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const launcher = page.getByRole("dialog", { name: "新建会话" });
    const openLauncher = () => page.getByRole("button", { name: "新建会话", exact: true }).click();
    const start = async () => {
      await launcher.getByRole("button", { name: "启动会话", exact: true }).click();
      await expect(page.locator('dialog[open][data-testid="launch-menu"]')).toHaveCount(0);
    };
    const typeLine = async (text: string) => {
      await page.keyboard.type(text);
      await page.keyboard.press("Enter");
    };
    const sessionState = async (id: string) => (await call<Session[]>(page, "homecli.sessions.list", {})).find((session) => session.id === id);
    const appOutput = async (id: string) => (await call<{ text: string }>(page, "homecli.sessions.output", { id })).text;

    // Exercise the normal default Shell path before configuring a profile.
    await openWorkbench();
    await openLauncher();
    await launcher.getByRole("radio", { name: "Shell", exact: true }).check();
    await start();
    const shell = await currentSession(page);
    const shellTerminal = sessionPane(page, shell.id).getByTestId("terminal-view");
    await expect(shellTerminal).toHaveAttribute("data-state", "open");
    const shellInput = shellTerminal.locator(".xterm-helper-textarea");
    await shellInput.focus();
    await expect(shellInput).toBeFocused();
    await typeLine('printf "fixture:no-profile=%s\\n" "$' + '{HUHU_AGENT_FIXTURE_PLAIN-unset}"');
    await expect.poll(() => appOutput(shell.id)).toContain("fixture:no-profile=unset");
    await typeLine("exit 0");
    await expect.poll(() => sessionState(shell.id)).toMatchObject({ state: "exited", exitCode: 0 });

    await page.getByRole("button", { name: "设置", exact: true }).first().click();
    await page.getByTestId("settings-nav-homecli").click();
    const settings = page.getByTestId("homecli-environment-settings");
    const profileName = "Linux 普通实测";
    await settings.getByRole("button", { name: "新建启动环境", exact: true }).click();
    const create = page.getByRole("dialog", { name: "新建启动环境", exact: true });
    await create.getByLabel("环境名称", { exact: true }).fill(profileName);
    await create.getByRole("combobox", { name: "智能体", exact: true }).selectOption({ value: "codex", label: "Codex" });
    for (const [index, [name, value]] of (
      [
        [proofName, proof],
        [plainName, "original"],
      ] as const
    ).entries()) {
      await create.getByRole("button", { name: "添加普通变量", exact: true }).click();
      const row = create.getByRole("group", { name: `普通变量 ${index + 1}`, exact: true });
      await row.getByLabel("变量名", { exact: true }).fill(name);
      await row.getByLabel("变量值", { exact: true }).fill(value);
    }
    await create.getByRole("button", { name: "保存启动环境", exact: true }).click();
    await expect(create).toBeHidden();
    await settings.getByRole("button", { name: "编辑启动环境 " + profileName, exact: true }).press("Enter");
    const edit = page.getByRole("dialog", { name: "编辑启动环境", exact: true });
    const ordinaryValue = edit.getByRole("group", { name: "普通变量 2", exact: true }).getByLabel("变量值", { exact: true });
    await expect(ordinaryValue).toHaveValue("original");
    await ordinaryValue.fill("fixture-ordinary");
    await edit.getByRole("button", { name: "保存启动环境", exact: true }).click();
    await expect(edit).toBeHidden();
    const { profiles } = await call<{ profiles: Profile[] }>(page, "homecli.sessions.environments.list", {});
    const profile = profiles.find(({ name }) => name === profileName)!;

    await openWorkbench();
    await openLauncher();
    await launcher.getByRole("radio", { name: "Codex", exact: true }).check();
    await launcher.getByText("启动选项", { exact: true }).press("Enter");
    await launcher.getByRole("combobox", { name: "启动环境", exact: true }).selectOption(profile.id);
    await expect(launcher).not.toContainText("fixture-ordinary");
    expect(existsSync(proof)).toBe(false);
    await start();
    await expect.poll(() => observe(proof).find(({ event }) => event === "ready")).toMatchObject({ tty: [true, true, true], plainMatched: true, hasCredentialVariable: false });
    const started = observe(proof).find(({ event }) => event === "ready")!;
    expect(started.columns).toBeGreaterThan(0);
    expect(started.rows).toBeGreaterThan(0);

    const session = await currentSession(page);
    const terminal = sessionPane(page, session.id).getByTestId("terminal-view");
    const screen = terminal.locator(".xterm-screen");
    const input = terminal.locator(".xterm-helper-textarea");
    const terminalInfo = () => coreCall<{ argv: string[]; pid: number; created_ms: number; state: string }>(endpoint, "terminal.get", { terminal: session.terminalId });
    const coreStatus = () => coreCall<{ core: { id: string }; pid: number }>(endpoint, "server.status", {});
    const coreOutput = async () => {
      const frame = await coreCall<{ text?: string; history?: string; screen?: string }>(endpoint, "terminal.read", { terminal: session.terminalId, lines: 300 });
      return frame.text ?? [frame.history, frame.screen].filter(Boolean).join("\n");
    };
    const engineOutput = () => appOutput(session.id);
    const actual = await terminalInfo();
    const originalCore = await coreStatus();
    expect(actual).toMatchObject({ argv: [program, ...probeArgs], pid: started.pid, state: "live" });
    const processArgv = readFileSync("/proc/" + started.pid + "/cmdline", "utf8")
      .split("\0")
      .slice(0, -1);
    expect(processArgv).toEqual([node, program, ...probeArgs]);
    expect(actual.argv.join("\n") + "\n" + processArgv.join("\n")).not.toMatch(/huhu-agent-pty|protected-launch-helper/);

    await expect(screen).toContainText("fixture:environment fixture-ordinary");
    await expect(screen).toContainText("fixture:command>");
    expect(observe(proof).filter(({ event }) => event !== "ready" && event !== "resized")).toEqual([]);
    await expect.poll(engineOutput).toContain("fixture:environment fixture-ordinary");
    await expect.poll(coreOutput).toContain("fixture:environment fixture-ordinary");

    await input.focus();
    await expect(input).toBeFocused();
    await page.keyboard.type("fixture-keyboard");
    await expect(screen).toContainText("fixture:command> fixture-keyboard");
    await page.keyboard.press("Enter");
    await expect.poll(engineOutput).toContain("fixture:keyboard-accepted");
    await input.evaluate((target) => {
      const data = new DataTransfer();
      data.setData("text/plain", "fixture-paste");
      target.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await page.keyboard.press("Enter");
    await expect.poll(engineOutput).toContain("fixture:paste-accepted");

    await typeLine("hide");
    await expect(screen).toContainText("fixture:no-echo>");
    await typeLine("fixture-quiet-input");
    await expect.poll(engineOutput).toContain("fixture:quiet-accepted");
    const quietText = await screen.textContent();
    for (const text of [quietText, await engineOutput(), await coreOutput()]) expect(text).not.toContain("fixture-quiet-input");
    expect(observe(proof).map(({ event }) => event)).toEqual(expect.arrayContaining(["keyboard", "paste", "quiet"]));

    await page.keyboard.press("Control+c");
    await expect.poll(engineOutput).toContain("fixture:interrupt-accepted");
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      const [width, height] = win.getSize();
      win.setSize(width > 1000 ? 920 : 1180, height > 720 ? 680 : 800);
    });
    await expect.poll(() => observe(proof).some(({ event, columns, rows }) => event === "resized" && (columns !== started.columns || rows !== started.rows))).toBe(true);

    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await expect.poll(terminalInfo).toMatchObject({ pid: actual.pid, state: "live" });
    await openWorkbench();
    await expect(screen).toContainText("fixture:quiet-accepted");

    const engineProcesses = () =>
      app.evaluate(({ app }) =>
        app
          .getAppMetrics()
          .filter(({ type, name }) => type === "Utility" && name === "huhu-engine")
          .map(({ pid }) => pid),
      );
    const previous = await engineProcesses();
    expect(previous).toHaveLength(1);
    process.kill(previous[0]!, "SIGKILL");
    const restart = page.getByRole("button", { name: "重启引擎", exact: true });
    await expect(restart).toBeVisible({ timeout: 10_000 });
    await restart.click();
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 30_000 });
    const replacement = await engineProcesses();
    expect(replacement).toHaveLength(1);
    expect(replacement[0]).not.toBe(previous[0]);
    await openWorkbench();
    const restartedCore = await coreStatus();
    expect({ id: restartedCore.core.id, pid: restartedCore.pid }).toEqual({ id: originalCore.core.id, pid: originalCore.pid });
    await expect.poll(terminalInfo).toMatchObject({ pid: actual.pid, created_ms: actual.created_ms, argv: actual.argv, state: "live" });
    await expect.poll(() => sessionState(session.id)).toMatchObject({ terminalId: session.terminalId, state: "running" });
    await expect.poll(engineOutput).toContain("fixture:environment fixture-ordinary");
    await expect(screen).toContainText("fixture:quiet-accepted");
    await input.focus();
    await typeLine("q");
    await expect.poll(() => sessionState(session.id)).toMatchObject({ terminalId: session.terminalId, state: "exited", exitCode: 17 });
    expect(observe(proof).filter(({ event }) => event === "ready")).toHaveLength(1);
    expect(observe(proof).filter(({ event }) => event === "input")).toHaveLength(1);
  } finally {
    await desk.close();
  }
});
