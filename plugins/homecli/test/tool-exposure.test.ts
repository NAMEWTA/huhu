import { fixtureEntry, writeWebFixture } from "../../../packages/kernel/test/fixtures/web-assets.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CapabilityResult } from "@huhu/contracts";
import { HerdrClient } from "@huhu/herdr-client";
import { VaultFiles } from "@huhu/vault";
import { afterEach, expect, test, vi } from "vitest";
import { run } from "../../../apps/cli/src/main.js";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { mcpRequest, mcpRpc, openRecoverableMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import type { DetectInfo } from "../src/engine/detect.js";
import { agentToolDescriptors, HerdrCore, SessionsService } from "../src/engine/index.js";
import { launchHash, type Terminal } from "../src/engine/launch-binding.js";
import { WaitingWatcher } from "../src/engine/waiting.js";
import { agentById } from "../src/shared/catalog.js";
import { emptyLayout, type WorkspaceLaunchView, type WorkspaceView } from "../src/shared/workspace-layout.js";
import type { Space } from "../src/shared/space.js";
import type { WorktreeLocation } from "../src/engine/project-worktrees.js";

const roots: string[] = [];
const engines = new Set<RunningEngine>();
const noExposure = { ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } };
const closed = [
  "homecli.runtime.catalog.refresh",
  "homecli.workspaces.targets",
  "homecli.runs.dispatch",
  "homecli.runs.inspect",
  "homecli.runs.answer",
  "homecli.runs.answer.inspect",
  "homecli.runs.stop",
  "homecli.runs.stop.inspect",
];
const entries = ["CLI", "HTTP MCP"] as const;
type Entry = (typeof entries)[number];
let historyHome: string;

vi.mock("@huhu/plugin-homecli/engine", async (original) => {
  const agent = await original<typeof import("../src/engine/index.js")>();
  return {
    ...agent,
    apply: ((ctx, api, opts) =>
      agent.apply(ctx, api, { ...opts, history: { home: historyHome, env: {} } })) satisfies typeof agent.apply,
  };
});

afterEach(async () => {
  for (const engine of engines) await engine.shutdown();
  engines.clear();
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

function scratch() {
  const base = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-agent-tools-")));
  roots.push(base);
  return base;
}

async function start(vaultPath: string, create: boolean, desktopUserData?: string, webAssetsDir?: string) {
  historyHome = path.dirname(vaultPath);
  if (create) seedPluginPreferences(vaultPath, { homecli: true, mcp: true });
  const engine = await boot({
    vaultPath,
    create,
    ...(webAssetsDir && { webAssetsDir }),
    ...(desktopUserData && {
      desktopUserData,
      moduleCredentialProtection: {
        read: () => Promise.reject(Error("fixture protected keyring")),
        create: () => Promise.reject(Error("fixture protected keyring")),
        remove: () => Promise.reject(Error("fixture protected keyring")),
      },
    }),
  });
  engines.add(engine);
  return engine;
}

test("四种入口共享 homecli 能力与 Space 修订，撤权后拒绝原意图和旧名", { timeout: 60_000 }, async () => {
  const base = scratch();
  const vault = path.join(base, "vault");
  const assets = path.join(base, "web");
  const root = path.join(base, "project");
  for (const directory of [vault, assets, root]) mkdirSync(directory);
  writeWebFixture(assets, fixtureEntry("homecli fixture"));
  const engine = await start(vault, true, undefined, assets);
  const { manage, tool: cli, token, configure } = await gateway(engine, "CLI");
  const mcp = await external("HTTP MCP", engine, token);
  const capability = "homecli.workspaces.local.save";
  const retired = "agent.spaces.save";
  const denied = { ok: false, error: { code: "CAPABILITY_NOT_FOUND" } };
  await configure(capability, true);

  const desktopOrigin = `http://127.0.0.1:${engine.port}`;
  const desktopHeaders = { authorization: `Bearer ${engine.rendererToken}` };
  const listener = unwrap(
    await manage<{ addresses: { url: string }[] }>("host.configure", { enabled: true, bind: "127.0.0.1", port: 0 }),
  );
  const origin = listener.addresses[0]!.url;
  const key = unwrap(
    await manage<{ id: string; token: string }>("access.keys.create", { name: "HomeCLI 工作台", purpose: "web" }),
  );
  const joined = await fetch(`${origin}/api/v1/session`, {
    method: "POST",
    headers: { origin, authorization: `Bearer ${key.token}` },
  });
  expect(joined.status).toBe(204);
  const webHeaders = { origin, cookie: joined.headers.get("set-cookie")!.split(";")[0]! };
  const web = (name: string, input: unknown, key = randomUUID()) =>
    fetch(`${origin}/api/v1/call`, {
      method: "POST",
      headers: { ...webHeaders, "content-type": "application/json" },
      body: JSON.stringify({ capability: name, input, requestId: randomUUID(), idempotencyKey: key }),
    });
  const catalogue = async (origin: string, headers: Record<string, string>) => {
    const response = await fetch(`${origin}/api/v1/capabilities`, { headers });
    expect(response.status).toBe(200);
    return (await response.json()) as { name: string; plugin: string; input: unknown; output: unknown }[];
  };
  const fromDesktop = await catalogue(desktopOrigin, desktopHeaders);
  const fromWeb = await catalogue(origin, webHeaders);
  const descriptor = fromDesktop.find(({ name }) => name === capability);
  expect(descriptor).toMatchObject({ plugin: "homecli", input: { type: "object" }, output: { type: "object" } });
  expect(fromWeb.find(({ name }) => name === capability)).toEqual(descriptor);
  for (const list of [
    fromDesktop.map(({ name }) => name),
    fromWeb.map(({ name }) => name),
    await cli.list(),
    await mcp.list(),
  ]) {
    expect(list).toContain(capability);
    expect(list.some((name) => name.startsWith("agent."))).toBe(false);
  }

  const saved = unwrap(await manage<Space>(capability, { name: "Desktop", root }));
  const changed = (space: Space, name: string) => ({ id: space.id, name, root, expectedRevision: space.revision });
  const webEdit = changed(saved, "Invited Web");
  const webIntent = randomUUID();
  const byWeb = unwrap<Space>((await (await web(capability, webEdit, webIntent)).json()) as CapabilityResult<Space>);
  const cliEdit = changed(byWeb, "CLI");
  const cliIntent = randomUUID();
  const byCli = unwrap(await cli.call<Space>(capability, cliEdit, cliIntent));
  const mcpEdit = changed(byCli, "HTTP MCP");
  const mcpIntent = randomUUID();
  const byMcp = unwrap(await mcp.call<Space>(capability, mcpEdit, mcpIntent));
  expect(byMcp).toMatchObject({ id: saved.id, name: "HTTP MCP", root, revision: saved.revision + 3 });
  expect(await mcp.call(capability, mcpEdit, mcpIntent)).toMatchObject({ ok: true, data: byMcp });
  expect(await manage(capability, changed(saved, "Stale"))).toMatchObject({
    ok: false,
    error: { code: "VERSION_CONFLICT" },
  });
  expect(await cli.call(capability, { name: "Missing root" }, randomUUID())).toMatchObject({
    ok: false,
    error: { code: "INVALID_INPUT" },
  });
  expect(await manage(retired, webEdit)).toMatchObject(denied);
  expect(await (await web(retired, webEdit)).json()).toMatchObject(denied);
  expect(await cli.call(retired, cliEdit, cliIntent)).toMatchObject(denied);
  expect(await mcp.call(retired, mcpEdit, mcpIntent)).toMatchObject(denied);

  await configure(capability, false);
  expect(await cli.call(capability, cliEdit, cliIntent)).toMatchObject(noExposure);
  expect(await mcp.call(capability, mcpEdit, mcpIntent)).toMatchObject(noExposure);
  expect(unwrap(await manage("access.keys.revoke", { id: key.id }))).toEqual({ revoked: true });
  expect((await web(capability, webEdit, webIntent)).status).toBe(401);
  expect(unwrap(await manage("plugins.setEnabled", { id: "homecli", enabled: false }))).toMatchObject({
    runtimeState: "inactive",
  });
  expect(await manage(capability, changed(byMcp, "Disabled"))).toMatchObject({
    ok: false,
    error: { code: "PLUGIN_DISABLED" },
  });
});

async function stop(engine: RunningEngine) {
  await engine.shutdown();
  engines.delete(engine);
}

function unwrap<T>(result: CapabilityResult<T>): T {
  if (!result.ok) throw Error(JSON.stringify(result.error));
  return result.data;
}

function desktop(engine: RunningEngine) {
  return async <T = unknown>(capability: string, input: unknown = {}) =>
    (await engine.dispatcher.call("desktop", {
      capability,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
      input,
    })) as CapabilityResult<T>;
}

async function external(entry: Entry, engine: RunningEngine, token: string, recovery?: string) {
  if (entry === "CLI") {
    const cli = async <T>(...args: string[]) => {
      const output: string[] = [];
      await run([...args, "--vault", engine.vault.root, "--json"], {
        out: (line) => output.push(line),
        err: (line) => output.push(line),
      });
      return JSON.parse(output.join("")) as CapabilityResult<T>;
    };
    return {
      call: <T = unknown>(name: string, input: unknown, key?: string) =>
        cli<T>("call", name, "--input-json", JSON.stringify(input), ...(key ? ["--intent-key", key] : [])),
      list: async () => unwrap(await cli<{ name: string }[]>("capabilities", "list")).map(({ name }) => name),
      recovery: undefined,
    };
  }
  const endpoint = `http://127.0.0.1:${engine.port}/mcp`;
  const session = await openRecoverableMcpSession(endpoint, token, recovery);
  const rpc = async (method: string, params: unknown) => {
    const response = await mcpRequest(endpoint, token, mcpRpc(method, params), session.handle);
    expect(response.status).toBe(200);
    return (await response.json()) as {
      result?: {
        tools?: { name: string; inputSchema: unknown }[];
        isError?: boolean;
        content?: { text: string }[];
        structuredContent?: { data: unknown; opId?: string };
      };
      error?: { code: number; message: string; data?: Extract<CapabilityResult<unknown>, { ok: false }>["error"] };
    };
  };
  return {
    call: async <T = unknown>(name: string, input: unknown, key?: string): Promise<CapabilityResult<T>> => {
      const { result, error } = await rpc("tools/call", {
        name: name.replaceAll(".", "_"),
        arguments: input,
        ...(key && { _meta: { "huhu.dev/intent-key": key } }),
      });
      if (error?.data) return { ok: false, error: error.data };
      if (!result) throw Error(JSON.stringify(error));
      if (result.isError) return { ok: false, error: JSON.parse(result.content![0]!.text) };
      return {
        ok: true,
        data: result.structuredContent?.data as T,
        ...(result.structuredContent?.opId && { opId: result.structuredContent.opId }),
      };
    },
    list: async () =>
      (await rpc("tools/list", {})).result!.tools!.map(({ name, inputSchema }) => {
        expect(inputSchema).toMatchObject({ type: expect.any(String) });
        return name.replaceAll("_", ".");
      }),
    recovery: session.recovery,
  };
}

async function gateway(engine: RunningEngine, entry: Entry) {
  const manage = desktop(engine);
  const { token } = unwrap(
    await manage<{ token: string }>("access.keys.create", { purpose: "tool", name: "agent-tools-fixture" }),
  );
  unwrap(await manage("gateway.mcp.update", { enabled: true }));
  const tool = await external(entry, engine, token);
  const configure = async (capability: string, exposed: boolean) =>
    unwrap(await manage<{ revision: number }>("gateway.update", { capability, exposed }));
  const receipts = new Map<string, { input: unknown; key: string; completion: CapabilityResult<unknown> }>();

  async function withTool<T>(id: string, input: unknown, check: (key: string | undefined) => Promise<T>, key?: string) {
    expect(await tool.list()).not.toContain(id);
    expect(await tool.call(id, input, key)).toMatchObject(noExposure);
    const open = await configure(id, true);
    expect(await tool.list()).toContain(id);
    const result = await check(key);
    if (key) {
      const completion = await tool.call(id, input, key);
      expect(completion).toMatchObject({ ok: true, opId: expect.any(String) });
      receipts.set(id, { input, key, completion });
    }
    expect((await configure(id, false)).revision).toBe(open.revision + 1);
    expect(await tool.list()).not.toContain(id);
    expect(await tool.call(id, input, key)).toMatchObject(noExposure);
    return result;
  }
  async function reopen(desktopUserData?: string) {
    for (const id of receipts.keys()) await configure(id, true);
    await stop(engine);
    const reopened = await start(engine.vault.root, false, desktopUserData);
    const restored = await external(entry, reopened, token, tool.recovery);
    const before = snapshot(reopened.vault.root);
    for (const [id, { input, key, completion }] of receipts)
      expect(await restored.call(id, input, key)).toEqual(completion);
    expect(snapshot(reopened.vault.root)).toEqual(before);
    return { reopened, restored };
  }
  return { manage, tool, token, configure, withTool, reopen };
}

function coreFixture() {
  let document = { version: 0, value: null as unknown };
  let generation = 0;
  let dropRun = false;
  const terminals: Terminal[] = [];
  const rpc = vi.fn(async (method: string, input: Record<string, unknown>) => {
    switch (method) {
      case "hello":
        return { generation: 1, core: { id: "fixture-core" } };
      case "server.status":
        return { version: "fixture", core: { id: "fixture-core" }, pid: generation + 1 };
      case "doc.get":
        return document;
      case "doc.set":
        expect(input.version).toBe(document.version);
        document = { version: document.version + 1, value: input.value };
        return { version: document.version };
      case "terminal.list":
        return { terminals: [...terminals] };
      case "terminal.run": {
        const terminal: Terminal = {
          address: `fixture/t${terminals.length + 1}`,
          cwd: input.cwd as string,
          labels: input.labels as Record<string, string>,
          state: "live",
          pid: terminals.length + 1,
          created_ms: 101,
          finished_ms: null,
          exit_code: null,
        };
        if (input.argv) terminal.argv = input.argv as string[];
        terminals.push(terminal);
        if (dropRun) {
          dropRun = false;
          throw Error("fixture lost Core acknowledgement");
        }
        return terminal;
      }
      case "terminal.read":
        return { text: "fixture terminal output" };
      case "terminal.kill": {
        const terminal = terminals.find(({ address }) => address === input.terminal);
        expect(terminal).toBeDefined();
        Object.assign(terminal!, { state: "finished", finished_ms: 102, exit_code: 0 });
        return {};
      }
      case "terminal.interrupt":
      case "terminal.send":
        return {};
      default:
        throw Error(method);
    }
  });
  const client = { call: rpc } as unknown as HerdrClient;
  const ensure = vi.spyOn(HerdrCore.prototype, "ensure").mockResolvedValue(client);
  const peek = vi.spyOn(HerdrCore.prototype, "peek").mockResolvedValue(client);
  const connected = vi.spyOn(HerdrCore.prototype, "connected", "get").mockReturnValue(client);
  const restart = vi.spyOn(HerdrCore.prototype, "stop").mockImplementation(async () => {
    generation++;
  });
  vi.spyOn(WaitingWatcher.prototype, "poke").mockImplementation(() => {});
  return { rpc, ensure, peek, connected, restart, terminals, loseRunAnswer: () => (dropRun = true) };
}

function snapshot(root: string) {
  const dir = path.join(root, ".huhu", "homecli");
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => [
      path.join(entry.parentPath, entry.name),
      readFileSync(path.join(entry.parentPath, entry.name), "utf8"),
    ])
    .sort();
}

const keyFor = (id: string) => `fixture-${id.replaceAll(".", "-")}`;
const selectedSpace = (space: Space) => ({ spaceId: space.id, spaceRevision: space.revision });
const rootSpace = async (manage: ReturnType<typeof desktop>, root: string) =>
  unwrap(await manage<Space[]>("homecli.workspaces.local.list")).find(({ root: dir }) => dir === root)!;

test.each(entries)(
  "%s 默认关闭 Agent 目录，保持内部工具不可选并逐项验证无副作用读取",
  { timeout: 60_000 },
  async (entry) => {
    // Engine startup retries its own named-pipe subscription on Windows.
    // Suppress only that first start so all connections made by reads remain observable.
    const watcherStart = vi.spyOn(WaitingWatcher.prototype, "start").mockImplementationOnce(() => {});
    const fixture = scratch();
    const root = path.join(fixture, "vault");
    mkdirSync(root);
    const engine = await start(root, true, fixture);
    const { manage, tool, withTool } = await gateway(engine, entry);
    const space = await rootSpace(manage, root);
    const selection = selectedSpace(space);
    const known = unwrap(
      await manage<
        { name: string; plugin: string; exposable: boolean; exposed: boolean; scope: string; risk?: string }[]
      >("capabilities.list", { includeInactive: true }),
    ).filter(({ plugin }) => plugin === "homecli");
    expect(await tool.list()).toEqual([]);
    expect(known.every(({ exposed }) => !exposed)).toBe(true);
    const bulk = known.filter(({ exposable }) => exposable).map(({ name }) => ({ capability: name, exposed: true }));
    expect(bulk).toHaveLength(agentToolDescriptors.filter(({ exposable }) => exposable).length);
    expect(
      unwrap(await manage<{ targets: unknown[] }>("gateway.policy.preview", { changes: bulk })).targets,
    ).toHaveLength(bulk.length);
    for (const name of closed) {
      expect(known.find((item) => item.name === name)?.exposable).toBe(false);
      expect(await tool.call(name, {})).toMatchObject(noExposure);
      expect(await manage("gateway.policy.preview", { changes: [{ capability: name, exposed: true }] })).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT" },
      });
    }
    expect(known.filter(({ scope, risk }) => scope === "read" && risk === "high").length).toBeGreaterThan(1);
    expect(known.find(({ name }) => name === "homecli.workspaces.local.list")).toMatchObject({ risk: "normal" });
    expect(known.find(({ name }) => name === "homecli.sessions.output")).toMatchObject({ risk: "high" });

    const secret = "fixture-secret-env-value";
    unwrap(
      await manage("homecli.runtime.settings.update", {
        expectedRevision: 0,
        defaultAgent: "claude",
        agents: { claude: { args: [secret], env: { FIXTURE_SECRET: secret } } },
      }),
    );
    writeFileSync(path.join(root, "fixture.txt"), "fixture body");
    execFileSync("git", ["init", "--quiet", root]);
    unwrap(await manage("homecli.workspaces.review.diff", { spaceId: space.id }));
    unwrap(await manage("homecli.workspaces.local.worktree.list", selection));
    expect(watcherStart).toHaveBeenCalledTimes(1);
    watcherStart.mockClear();
    const ensure = vi.spyOn(HerdrCore.prototype, "ensure");
    const peek = vi.spyOn(HerdrCore.prototype, "peek");
    const dial = vi.spyOn(HerdrClient.prototype, "connect");
    const poke = vi.spyOn(WaitingWatcher.prototype, "poke");
    const reconcile = vi.spyOn(SessionsService.prototype, "reconcile");
    const read = async <T = unknown>(id: string, input: unknown, check: (result: CapabilityResult<T>) => void) =>
      withTool(id, input, async () => {
        const before = snapshot(root);
        const writes = vi.spyOn(VaultFiles.prototype, "write");
        try {
          const result = await tool.call<T>(id, input);
          check(result);
          expect(snapshot(root)).toEqual(before);
          expect(writes).not.toHaveBeenCalled();
        } finally {
          writes.mockRestore();
        }
      });
    await read("homecli.workspaces.local.list", {}, (r) =>
      expect(r).toMatchObject({
        ok: true,
        data: expect.arrayContaining([expect.objectContaining({ id: space.id, root })]),
      }),
    );
    await read("homecli.runtime.settings.get", {}, (r) => {
      expect(r).toMatchObject({ ok: true, data: { settings: { revision: 1, agents: { claude: {} } } } });
      expect(JSON.stringify(r)).not.toContain(secret);
    });
    await read(
      "homecli.sessions.resolveLaunch",
      { agentId: "claude", mode: "headless", preview: true, prompt: secret },
      (r) => {
        expect(r).toMatchObject({ ok: true, data: { argv: ["…"], env: {} } });
        expect(JSON.stringify(r)).not.toContain(secret);
      },
    );
    await read("homecli.sessions.list", { spaceId: space.id }, (r) => expect(r).toMatchObject({ ok: true, data: [] }));
    await read("homecli.runtime.coreStatus", {}, (r) =>
      expect(r).toMatchObject({ ok: true, data: { state: process.platform === "win32" ? "unavailable" : "idle" } }),
    );
    await read("homecli.layout.local.get", { spaceId: space.id }, (r) => {
      if (process.platform === "win32") expect(r).toMatchObject({ ok: false, error: { code: "HERDR_UNAVAILABLE" } });
      else expect(r).toMatchObject({ ok: true, data: { version: 0 } });
    });
    await read("homecli.workspaces.local.files.list", { ...selection, directory: "" }, (r) =>
      expect(r).toMatchObject({ ok: true }),
    );
    await read("homecli.workspaces.local.files.open", { ...selection, path: "fixture.txt" }, (r) =>
      expect(r).toMatchObject({ ok: true, data: { kind: "text", text: "fixture body" } }),
    );
    await read("homecli.workspaces.local.files.open", { ...selection, path: ".huhu/vault.json" }, (r) =>
      expect(r).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } }),
    );
    await read("homecli.workspaces.review.diff", selection, (r) =>
      expect(r).toMatchObject({
        ok: true,
        data: {
          isRepo: true,
          observedAt: expect.any(String),
          files: expect.arrayContaining([expect.objectContaining({ path: "fixture.txt" })]),
        },
      }),
    );
    await read("homecli.workspaces.local.worktree.list", selection, (r) =>
      expect(r).toMatchObject({ ok: true, data: { repository: root, observedAt: expect.any(String) } }),
    );
    await read("homecli.history.local.list", { spaceId: space.id }, (r) =>
      expect(r).toMatchObject({ ok: true, data: { entries: [] } }),
    );
    await read("homecli.sessions.environments.list", {}, (r) =>
      expect(r).toMatchObject({ ok: true, data: { profiles: [] } }),
    );
    for (const spy of [watcherStart, ensure, peek, dial, poke, reconcile]) expect(spy).not.toHaveBeenCalled();
  },
);

type SessionView = {
  id: string;
  requestId: string;
  generation: string;
  revision: string;
  state: string;
};

test("桌面和已授权的自动化调用在普通终端入口保留会话回执", async () => {
  const root = scratch();
  const core = coreFixture();
  const engine = await start(root, true);
  const manage = desktop(engine);
  const selection = selectedSpace(await rootSpace(manage, root));
  for (const caller of ["desktop", "plugin:automations"] as const) {
    const input = { ...selection, provider: "shell", shell: "sh", command: "echo ordinary", requestId: randomUUID() };
    const call = () =>
      engine.dispatcher.call(caller, {
        capability: "homecli.sessions.launch",
        input,
        requestId: randomUUID(),
        idempotencyKey: input.requestId,
      });
    const first = unwrap(await call());
    expect(first).toMatchObject({ requestId: input.requestId, state: "running", spaceId: selection.spaceId });
    expect(unwrap(await call())).toEqual(first);
  }
  const runs = core.rpc.mock.calls.filter(([method]) => method === "terminal.run");
  expect(runs).toHaveLength(2);
  for (const [, payload] of runs) expect(payload).toMatchObject({ argv: ["sh", "-c", "echo ordinary"], cwd: root });
});

type EnvironmentChoice = { id: string; revision: string };

const fixtureTheme = "huhu-fixture-theme-apricot";
const themeProfile = (provider: "shell" | "claude") => ({
  name: "界面主题测试",
  provider,
  ordinary: [{ name: "HUHU_FIXTURE_THEME", value: fixtureTheme }],
  expectedRevision: null,
});

async function saveTheme(
  manage: ReturnType<typeof desktop>,
  input: Omit<ReturnType<typeof themeProfile>, "expectedRevision"> & { id?: string; expectedRevision: string | null },
) {
  const { id, revision } = unwrap(await manage<EnvironmentChoice>("homecli.sessions.environments.save", input));
  return { id, revision };
}

test("桌面以配置标识直接启动 Shell 并在工作区启动 Agent，重放核对配置和版本", async () => {
  const fixture = scratch();
  const root = path.join(fixture, "vault");
  mkdirSync(root);
  const core = coreFixture();
  const engine = await start(root, true, fixture);
  const manage = desktop(engine);
  const selection = selectedSpace(await rootSpace(manage, root));
  const shell = themeProfile("shell");
  const shellTheme = await saveTheme(manage, shell);
  const secondShellTheme = await saveTheme(manage, shell);
  const shellInput = { ...selection, provider: "shell", requestId: randomUUID(), environment: shellTheme };
  const launchShell = (input = shellInput) => manage<SessionView>("homecli.sessions.launch", input);
  const [shellResult, concurrent] = await Promise.all([launchShell(), launchShell()]);
  const first = unwrap(shellResult);
  expect(unwrap(concurrent)).toEqual(first);
  const newShellRevision = await saveTheme(manage, {
    ...shell,
    id: shellTheme.id,
    expectedRevision: shellTheme.revision,
  });
  expect(unwrap(await launchShell())).toEqual(first);
  for (const environment of [secondShellTheme, newShellRevision]) {
    expect(await launchShell({ ...shellInput, environment })).toMatchObject({
      ok: false,
      error: { code: "IDEMPOTENCY_MISMATCH" },
    });
  }
  expect(await launchShell({ ...shellInput, requestId: randomUUID() })).toMatchObject({
    ok: false,
    error: { code: "VERSION_CONFLICT" },
  });
  expect(
    await manage("homecli.sessions.environments.save", { ...shell, protectedNames: ["HUHU_FIXTURE_PROTECTED"] }),
  ).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });

  const agentArgs = ["--fixture-theme"];
  const agentEnv = { HUHU_FIXTURE_THEME: "default-theme", HUHU_FIXTURE_BASE: "base-theme" };
  unwrap(
    await manage("homecli.runtime.settings.update", {
      expectedRevision: 0,
      defaultAgent: "claude",
      agents: { claude: { command: process.execPath, args: agentArgs, env: agentEnv } },
    }),
  );
  const agent = themeProfile("claude");
  const agentTheme = await saveTheme(manage, agent);
  const secondAgentTheme = await saveTheme(manage, agent);
  const { version } = unwrap(await manage<WorkspaceView>("homecli.layout.local.get", { spaceId: selection.spaceId }));
  const workspaceInput = {
    ...selection,
    provider: "claude",
    requestId: randomUUID(),
    baseVersion: version,
    target: { kind: "tab" },
    environment: agentTheme,
  };
  const launchWorkspace = (input = workspaceInput) =>
    manage<WorkspaceLaunchView>("homecli.sessions.launchInWorkspace", input);
  expect(await launchWorkspace({ ...workspaceInput, environment: secondShellTheme })).toMatchObject({
    ok: false,
    error: { code: "VERSION_CONFLICT" },
  });
  const workspace = unwrap(await launchWorkspace());
  expect(workspace.placement).toEqual({ tab: expect.any(String), leaf: expect.any(String) });
  const newAgentRevision = await saveTheme(manage, {
    ...agent,
    id: agentTheme.id,
    expectedRevision: agentTheme.revision,
  });
  expect(unwrap(await launchWorkspace())).toEqual(workspace);
  for (const environment of [secondAgentTheme, newAgentRevision]) {
    expect(await launchWorkspace({ ...workspaceInput, environment })).toMatchObject({
      ok: false,
      error: { code: "IDEMPOTENCY_MISMATCH" },
    });
  }
  for (const [capability, input] of [
    ["homecli.sessions.launch", shellInput],
    ["homecli.sessions.launchInWorkspace", workspaceInput],
  ] as const) {
    const outcome = await engine.dispatcher.call("web:fixture", {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
    });
    expect(outcome).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
    const invalid = { ...input, requestId: randomUUID(), environment: { ...input.environment, approval: true } };
    expect(await manage(capability, invalid)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  }
  const automated = await engine.dispatcher.call("plugin:automations", {
    capability: "homecli.sessions.launch",
    input: { ...shellInput, requestId: randomUUID() },
    requestId: randomUUID(),
    idempotencyKey: randomUUID(),
  });
  expect(automated).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
  const runs = core.rpc.mock.calls.filter(([method]) => method === "terminal.run");
  expect(runs).toHaveLength(2);
  expect(runs[0]?.[1]).toMatchObject({ cwd: root, env: { HUHU_FIXTURE_THEME: fixtureTheme } });
  expect(runs[0]?.[1]).not.toHaveProperty("argv");
  expect(runs[1]?.[1]).toMatchObject({
    argv: [process.execPath, ...agentArgs],
    cwd: root,
    env: { ...agentEnv, HUHU_FIXTURE_THEME: fixtureTheme },
  });
  const stateDir = path.join(engine.vault.stateDir, "homecli");
  for (const [id, requestId] of [
    [first.id, shellInput.requestId],
    [workspace.sessionId, workspaceInput.requestId],
  ]) {
    expect(readFileSync(path.join(stateDir, "sessions", "hc", id + ".json"), "utf8")).not.toContain(fixtureTheme);
    expect(
      readFileSync(path.join(stateDir, "sessions", "launch-requests", launchHash(requestId) + ".json"), "utf8"),
    ).not.toContain(fixtureTheme);
  }
  expect(JSON.stringify([first, workspace])).not.toContain(fixtureTheme);
});

const realHc = process.env["HUHU_HOMECLI_HC_BIN"] ?? "";
test.skipIf(process.platform !== "linux" || !existsSync(realHc))(
  "桌面普通主题进入真实私有 HC 的交互 Shell",
  { timeout: 60_000 },
  async () => {
    const fixture = scratch();
    const root = path.join(fixture, "vault");
    mkdirSync(root);
    const core = new HerdrCore({
      bin: realHc,
      vaultId: randomUUID(),
      machineId: "fixture",
      runtimeDir: path.join(fixture, "core"),
    });
    vi.stubEnv("HUHU_HOMECLI_CORE_ENDPOINT", core.endpoint);
    vi.stubEnv("HUHU_HOMECLI_CORE_SESSION", "huhu");
    try {
      const client = await core.ensure();
      const engine = await start(root, true, fixture);
      const manage = desktop(engine);
      const selection = selectedSpace(await rootSpace(manage, root));
      const environment = await saveTheme(manage, themeProfile("shell"));
      const input = { ...selection, provider: "shell", shell: "sh", requestId: randomUUID(), environment };
      const capability = "homecli.sessions.launch";
      const { id, terminalId } = unwrap(await manage<{ id: string; terminalId: string }>(capability, input));
      const found = await client.call<{ terminals: Terminal[] }>("terminal.list", { labels: { "huhu.session": id } });
      expect(found.terminals).toMatchObject([{ address: terminalId, argv: ["sh"], cwd: root }]);
      await client.call("terminal.send", { terminal: terminalId, text: 'printf "%s\\n" "$HUHU_FIXTURE_THEME"' });
      await expect
        .poll(async () => unwrap(await manage<{ text: string }>("homecli.sessions.output", { id })).text)
        .toContain(fixtureTheme);
      expect(unwrap(await manage(capability, input))).toMatchObject({ id, terminalId });
      unwrap(await manage("homecli.sessions.kill", { id }));
      await stop(engine);
    } finally {
      vi.unstubAllEnvs();
      await core.stop({ requireConfirmation: true });
    }
  },
);

test.each(entries)("%s 核对会话、布局和审查的当前对象代次，同意图只执行一次", { timeout: 60_000 }, async (entry) => {
  const fixture = scratch();
  const root = path.join(fixture, "vault");
  mkdirSync(root);
  const core = coreFixture();
  const engine = await start(root, true);
  const { manage, tool, configure, withTool, token, reopen } = await gateway(engine, entry);
  const space = await rootSpace(manage, root);
  const selection = selectedSpace(space);
  const launch = { ...selection, provider: "shell", requestId: "original-fixture-launch" };
  const calls = (method: string) => core.rpc.mock.calls.filter(([name]) => name === method).length;
  const once = async <T>(id: string, input: unknown, measure?: () => number) =>
    withTool(
      id,
      input,
      async (key) => {
        const before = measure?.();
        expect(await tool.call(id, input)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
        const [one, two] = await Promise.all([tool.call<T>(id, input, key), tool.call<T>(id, input, key)]);
        expect(two).toEqual(one);
        expect(one).toMatchObject({ ok: true, opId: expect.any(String) });
        if (before !== undefined) expect(measure?.()).toBe(before + 1);
        return unwrap(one);
      },
      keyFor(id),
    );

  const sess = await withTool("homecli.sessions.launch", launch, async () => {
    const environment = { id: randomUUID(), revision: randomUUID() };
    expect(await tool.call("homecli.sessions.launch", { ...launch, environment })).toMatchObject({
      ok: false,
      error: { code: "PERMISSION_DENIED" },
    });
    core.loseRunAnswer();
    const [first, second] = await Promise.all([
      tool.call<SessionView>("homecli.sessions.launch", launch),
      tool.call<SessionView>("homecli.sessions.launch", launch),
    ]);
    const live = unwrap(first);
    expect(second).toMatchObject({ ok: true, data: { id: live.id, state: "running" } });
    expect(live).toMatchObject({ state: "running", requestId: launch.requestId });
    expect(await tool.call("homecli.sessions.launch", { ...launch, provider: "claude" })).toMatchObject({
      ok: false,
      error: { code: "IDEMPOTENCY_MISMATCH" },
    });
    return live;
  });
  expect(calls("terminal.run")).toBe(1);
  const scope = { ...selection, id: sess.id, generation: sess.generation };
  const recovery = { ...scope, requestId: launch.requestId };
  await withTool("homecli.sessions.recover", recovery, async () => {
    expect(await tool.call("homecli.sessions.recover", recovery)).toMatchObject({
      ok: true,
      data: { id: sess.id, state: "running" },
    });
    if (entry === "HTTP MCP") {
      const other = await external(entry, engine, token);
      expect(await other.call("homecli.sessions.recover", recovery)).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
    }
  });
  expect(calls("terminal.run")).toBe(1);
  const peekBefore = core.peek.mock.calls.length;
  const ensureBefore = core.ensure.mock.calls.length;
  const pokeBefore = vi.mocked(WaitingWatcher.prototype.poke).mock.calls.length;
  await withTool("homecli.sessions.output", scope, async () => {
    const before = snapshot(root);
    expect(await tool.call("homecli.sessions.output", { id: sess.id })).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    });
    expect(await tool.call("homecli.sessions.output", { ...selection, id: sess.id })).toMatchObject({
      ok: false,
      error: { code: "VERSION_CONFLICT" },
    });
    expect(await tool.call("homecli.sessions.output", scope)).toMatchObject({
      ok: true,
      data: { complete: true, text: "fixture terminal output" },
    });
    expect(await tool.call("homecli.sessions.output", { ...scope, spaceId: "wrong-space" })).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    });
    expect(await tool.call("homecli.sessions.output", { ...scope, generation: "old" })).toMatchObject({
      ok: false,
      error: { code: "VERSION_CONFLICT" },
    });
    expect(snapshot(root)).toEqual(before);
  });
  const view = await withTool("homecli.layout.local.get", { spaceId: space.id }, async () =>
    unwrap(await tool.call<WorkspaceView>("homecli.layout.local.get", { spaceId: space.id })),
  );
  expect(core.peek).toHaveBeenCalledTimes(peekBefore);
  expect(core.ensure).toHaveBeenCalledTimes(ensureBefore);
  expect(WaitingWatcher.prototype.poke).toHaveBeenCalledTimes(pokeBefore);
  expect(calls("terminal.read")).toBe(1);

  const renamed = await once<SessionView>("homecli.sessions.rename", {
    ...scope,
    name: "new fixture name",
    expectedRevision: sess.revision,
  });
  expect(renamed.revision).not.toBe(sess.revision);
  expect(renamed).toMatchObject({ name: "new fixture name" });
  const saved = await once<WorkspaceView>(
    "homecli.layout.local.save",
    { ...selection, baseVersion: view.version, layout: emptyLayout(space.id) },
    () => calls("doc.set"),
  );
  const workspaceLaunch = {
    ...selection,
    provider: "shell",
    requestId: "workspace-fixture-launch",
    baseVersion: saved.version,
    target: { kind: "tab" },
  };
  const attached = await withTool("homecli.sessions.launchInWorkspace", workspaceLaunch, async () => {
    const environment = { id: randomUUID(), revision: randomUUID() };
    expect(await tool.call("homecli.sessions.launchInWorkspace", { ...workspaceLaunch, environment })).toMatchObject({
      ok: false,
      error: { code: "PERMISSION_DENIED" },
    });
    type Attached = { sessionId: string; workspace: WorkspaceView; placement: { tab: string; leaf: string } };
    const [one, two] = await Promise.all([
      tool.call<Attached>("homecli.sessions.launchInWorkspace", workspaceLaunch),
      tool.call<Attached>("homecli.sessions.launchInWorkspace", workspaceLaunch),
    ]);
    expect(two).toEqual(one);
    return unwrap(one);
  });
  expect(calls("terminal.run")).toBe(2);
  const close = {
    ...selection,
    selection: { kind: "pane", ...attached.placement },
    baseVersion: attached.workspace.version,
    confirmation: "untrusted",
  };
  await withTool("homecli.layout.local.close", close, async () => {
    expect(await tool.call("homecli.layout.local.close", close, "blocked-termination")).toMatchObject(noExposure);
  });
  expect(calls("terminal.kill")).toBe(0);
  for (const retired of ["homecli.sessions.environments.preview", "homecli.sessions.launchProtected"]) {
    expect(agentToolDescriptors.some(({ name }) => name === retired)).toBe(false);
  }
  expect(calls("terminal.run")).toBe(2);

  writeFileSync(path.join(root, "review.txt"), "line one\n");
  execFileSync("git", ["init", "--quiet", root]);
  unwrap(await manage("homecli.workspaces.review.diff", { spaceId: space.id }));
  await configure("homecli.workspaces.review.diff", true);
  const { diffRevision } = unwrap(
    await tool.call<{ diffRevision: string }>("homecli.workspaces.review.diff", selection),
  );
  await configure("homecli.workspaces.review.diff", false);
  const commentScope = {
    ...selection,
    sessionId: sess.id,
    expectedRevision: renamed.revision,
    generation: sess.generation,
  };
  const text = "fixture private review body";
  const comment = await once<{ id: string }>("homecli.workspaces.review.comment.add", {
    ...commentScope,
    path: "review.txt",
    line: 1,
    side: "new",
    text,
    diffRevision,
  });
  expect(JSON.stringify(comment)).not.toContain(text);
  const interim = await withTool("homecli.sessions.list", { spaceId: space.id }, async () =>
    unwrap(await tool.call<SessionView[]>("homecli.sessions.list", { spaceId: space.id })).find(
      ({ id }) => id === sess.id,
    )!,
  );
  await withTool("homecli.workspaces.review.comments", commentScope, async () =>
    expect(await tool.call("homecli.workspaces.review.comments", commentScope)).toMatchObject({
      ok: true,
      data: [expect.objectContaining({ id: comment.id, text })],
    }),
  );
  const send = { ...commentScope, commentIds: [comment.id], expectedRevision: interim.revision };
  await withTool(
    "homecli.workspaces.review.send",
    send,
    async (key) => {
      expect(
        await tool.call("homecli.workspaces.review.send", { ...send, dryRun: true }, "review-fixture-preview"),
      ).toMatchObject({ ok: true, data: { sent: 0 } });
      expect(calls("terminal.send")).toBe(0);
      const [first, second] = await Promise.all([
        tool.call("homecli.workspaces.review.send", send, key),
        tool.call("homecli.workspaces.review.send", send, key),
      ]);
      expect(second).toEqual(first);
      expect(first).toMatchObject({ ok: true, data: { sent: 1 } });
      expect(JSON.stringify(first)).not.toContain(text);
      expect(
        await tool.call("homecli.workspaces.review.send", { ...send, commentIds: ["different"] }, key),
      ).toMatchObject({ ok: false, error: { code: "IDEMPOTENCY_MISMATCH" } });
    },
    keyFor("homecli.workspaces.review.send"),
  );
  expect(calls("terminal.send")).toBe(1);
  const latest = await withTool("homecli.sessions.list", { spaceId: space.id }, async () =>
    unwrap(await tool.call<SessionView[]>("homecli.sessions.list", { spaceId: space.id })).find(
      ({ id }) => id === sess.id,
    )!,
  );
  await once("homecli.workspaces.review.comment.delete", {
    ...commentScope,
    expectedRevision: latest.revision,
    commentId: comment.id,
  });
  expect(unwrap(await manage("homecli.workspaces.review.comments", { sessionId: sess.id }))).toEqual([]);
  await once("homecli.sessions.interrupt", scope, () => calls("terminal.interrupt"));
  expect(core.rpc.mock.calls.find(([method]) => method === "terminal.interrupt")?.[1]).toMatchObject({ timeout: 2 });
  await once("homecli.sessions.kill", scope, () => calls("terminal.kill"));
  expect(calls("terminal.kill")).toBe(1);

  const beforeRestart = core.restart.mock.calls.length;
  const started = await once<{ coreId: string; pid: number }>(
    "homecli.runtime.coreRestart",
    { expectedCoreId: "fixture-core", expectedPid: 1 },
    () => core.restart.mock.calls.length,
  );
  expect(started).toMatchObject({ coreId: "fixture-core", pid: 2 });
  expect(core.restart).toHaveBeenCalledTimes(beforeRestart + 1);
  for (const id of ["homecli.sessions.launch", "homecli.sessions.list"]) await configure(id, true);
  const actions = core.rpc.mock.calls.length;
  const { restored } = await reopen();
  expect(core.rpc).toHaveBeenCalledTimes(actions);
  const replay = await restored.call("homecli.sessions.launch", launch);
  if (entry === "CLI") expect(replay).toMatchObject({ ok: true, data: { id: sess.id } });
  else expect(replay).toMatchObject({ ok: false, error: { code: "INTERNAL", details: { outcome: "unknown" } } });
  expect(await restored.call("homecli.sessions.list", { spaceId: space.id })).toMatchObject({
    ok: true,
    data: expect.arrayContaining([expect.objectContaining({ id: sess.id })]),
  });
  expect(calls("terminal.run")).toBe(2);
});

test.each(entries)(
  "%s 外部设置回执脱敏，Space 与环境变更并发及重开仍只生效一次",
  { timeout: 60_000 },
  async (entry) => {
    const fixture = scratch();
    const root = path.join(fixture, "vault");
    const sub = path.join(root, "new-space");
    mkdirSync(sub, { recursive: true });
    const engine = await start(root, true, fixture);
    const { manage, tool, withTool, reopen } = await gateway(engine, entry);
    const twice = async <T>(id: string, input: unknown, key?: string) => {
      const [one, two] = await Promise.all([tool.call<T>(id, input, key), tool.call<T>(id, input, key)]);
      expect(two).toEqual(one);
      expect(one).toMatchObject({ ok: true, opId: expect.any(String) });
      return unwrap(one);
    };

    const spaceInput = { name: "tool space", root: sub };
    const space = await withTool(
      "homecli.workspaces.local.save",
      spaceInput,
      async (key) => {
        expect(
          await tool.call("homecli.workspaces.local.save", { name: "off-scope", root: fixture }, "off-scope-space"),
        ).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
        expect(await tool.call("homecli.workspaces.local.save", spaceInput)).toMatchObject({
          ok: false,
          error: { code: "INVALID_INPUT" },
        });
        const saved = await twice<Space>("homecli.workspaces.local.save", spaceInput, key);
        expect(await tool.call("homecli.workspaces.local.save", { ...spaceInput, name: "other" }, key)).toMatchObject({
          ok: false,
          error: { code: "IDEMPOTENCY_MISMATCH" },
        });
        expect(
          await tool.call("homecli.workspaces.local.save", { ...spaceInput, id: saved.id }, "missing-space-rev"),
        ).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
        return saved;
      },
      keyFor("homecli.workspaces.local.save"),
    );
    expect(unwrap(await manage<Space[]>("homecli.workspaces.local.list")).filter(({ root }) => root === sub)).toEqual([
      space,
    ]);

    const deletion = { id: space.id, expectedRevision: space.revision };
    await withTool(
      "homecli.workspaces.local.delete",
      deletion,
      async (key) => {
        expect(
          await tool.call("homecli.workspaces.local.delete", { ...deletion, expectedRevision: 2 }, "old-space-delete"),
        ).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
        await twice("homecli.workspaces.local.delete", deletion, key);
      },
      keyFor("homecli.workspaces.local.delete"),
    );
    expect(unwrap(await manage<Space[]>("homecli.workspaces.local.list")).some(({ id }) => id === space.id)).toBe(
      false,
    );

    const value = "fixture-value-must-not-enter-receipts";
    const env = {
      name: "fixture profile",
      provider: "shell",
      ordinary: [{ name: "FIXTURE_VALUE", value }],
      expectedRevision: null,
    };
    const profile = await withTool(
      "homecli.sessions.environments.save",
      env,
      async (key) => {
        const saved = await twice<{ id: string; revision: string }>("homecli.sessions.environments.save", env, key);
        expect(saved).toMatchObject({ ordinary: [{ name: "FIXTURE_VALUE" }] });
        expect(JSON.stringify(saved)).not.toContain(value);
        return saved;
      },
      keyFor("homecli.sessions.environments.save"),
    );
    await withTool("homecli.sessions.environments.list", {}, async () => {
      const list = await tool.call("homecli.sessions.environments.list", {});
      expect(list).toMatchObject({
        ok: true,
        data: { profiles: [expect.objectContaining({ id: profile.id, ordinary: [{ name: "FIXTURE_VALUE" }] })] },
      });
      expect(JSON.stringify(list)).not.toContain(value);
    });
    const remove = { id: profile.id, expectedRevision: profile.revision };
    await withTool(
      "homecli.sessions.environments.remove",
      remove,
      (key) => twice("homecli.sessions.environments.remove", remove, key),
      keyFor("homecli.sessions.environments.remove"),
    );
    expect(unwrap(await manage("homecli.sessions.environments.list"))).toMatchObject({ profiles: [] });

    const setting = {
      expectedRevision: 0,
      defaultAgent: "claude",
      agents: { claude: { env: { FIXTURE_VALUE: value }, args: [value] } },
    };
    const id = "homecli.runtime.settings.update";
    const key = keyFor(id);
    const changed = await withTool(
      id,
      setting,
      async () => {
        expect(
          await tool.call(
            id,
            { ...setting, agents: { codex: { command: path.join(root, "no-such-program") } } },
            "bad-setting-command",
          ),
        ).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
        const result = await twice(id, setting, key);
        expect(result).toMatchObject({ revision: 1, agents: { claude: {} } });
        expect(JSON.stringify(result)).not.toContain(value);
        return result;
      },
      key,
    );
    const { reopened, restored } = await reopen(fixture);
    expect(await restored.call(id, setting, key)).toMatchObject({ ok: true, data: changed });
    expect(unwrap(await desktop(reopened)("homecli.runtime.settings.get"))).toMatchObject({
      settings: { revision: 1, agents: { claude: { env: { FIXTURE_VALUE: value } } } },
    });
    const runtime = reopened.vault.runtimeDir;
    for (const name of readdirSync(runtime).filter((name) => name.endsWith(".ndjson") || name.includes("operation"))) {
      if (
        !readdirSync(runtime, { withFileTypes: true })
          .find((entry) => entry.name === name)
          ?.isFile()
      )
        continue;
      expect(readFileSync(path.join(runtime, name), "utf8")).not.toContain(value);
    }
  },
);

test.each(entries)("%s Agent 可用性只读取脱敏缓存，只有工作台刷新启动探针", { timeout: 60_000 }, async (entry) => {
  const fixture = scratch();
  const vault = path.join(fixture, "vault");
  mkdirSync(vault);
  const engine = await start(vault, true);
  const { manage, tool, withTool } = await gateway(engine, entry);
  const win = process.platform === "win32";
  const command = path.join(fixture, win ? "fixture-claude.cmd" : "fixture-claude");
  const probe = path.join(fixture, "version-probe.log");
  writeFileSync(
    command,
    win
      ? `@echo off\r\necho %~1>>"${probe}"\r\necho fixture-version\r\n`
      : `#!/bin/sh\nprintf '%s\\n' "$1" >> "${probe}"\nprintf 'fixture-version\\n'\n`,
    { mode: 0o755 },
  );
  unwrap(
    await manage("homecli.runtime.settings.update", {
      expectedRevision: 0,
      defaultAgent: "claude",
      agents: { claude: { command }, codex: { enabled: false }, pi: { enabled: false } },
    }),
  );
  const capability = "homecli.runtime.catalog.detect";
  const view = { id: "claude", installed: true };
  const read = () => manage(capability);
  const passive = unwrap(await read());
  expect(passive).toEqual(
    expect.arrayContaining([expect.objectContaining({ ...view, path: command, via: "override" })]),
  );
  expect(readdirSync(fixture)).not.toContain(path.basename(probe));
  const ensure = vi.spyOn(HerdrCore.prototype, "ensure");
  await withTool(capability, {}, async () => {
    const before = unwrap(await tool.call(capability, {}));
    expect(before).toEqual(expect.arrayContaining([expect.objectContaining(view)]));
    expect(await tool.call("homecli.runtime.catalog.refresh", {})).toMatchObject(noExposure);
    expect(readdirSync(fixture)).not.toContain(path.basename(probe));
    const refreshed = unwrap(await manage<DetectInfo[]>("homecli.runtime.catalog.refresh"));
    expect(refreshed).toContainEqual(expect.objectContaining({ ...view, path: command, version: "fixture-version" }));
    expect(unwrap(await read())).toEqual(
      refreshed.map((entry) => ({ ...entry, models: agentById(entry.id)?.options.models ?? [] })),
    );
    const external = unwrap(await tool.call(capability, {}));
    expect(external).toEqual(
      refreshed.map(({ id, displayName, installed, skipped, headless, detectedAt }) => ({
        id,
        displayName,
        installed,
        skipped,
        headless,
        detectedAt,
      })),
    );
    expect(JSON.stringify(external)).not.toMatch(/fixture-version|fixture-claude|override/);
    expect(readFileSync(probe, "utf8").trim().split(/\r?\n/)).toEqual(["--version", "--help"]);
    expect(ensure).not.toHaveBeenCalled();
  });
});

test("桌面读取历史时拒绝列表核对后原地追加的同一 Pi 会话", { timeout: 60_000 }, async () => {
  const fixture = scratch();
  const root = path.join(fixture, "vault");
  const history = path.join(fixture, ".pi", "agent", "sessions", "--project--");
  mkdirSync(history, { recursive: true });
  const source = path.join(history, "original.jsonl");
  const nativeSessionId = "fixture-native-id";
  writeFileSync(source, JSON.stringify({ type: "session", version: 3, id: nativeSessionId, cwd: root }) + "\n");
  coreFixture();
  const manage = desktop(await start(root, true));
  unwrap(
    await manage("homecli.runtime.settings.update", {
      expectedRevision: 0,
      defaultAgent: null,
      agents: {
        pi: { enabled: false },
        claude: { enabled: false },
        codex: { enabled: false },
        agy: { enabled: false },
      },
    }),
  );
  const space = await rootSpace(manage, root);
  const query = { spaceId: space.id, provider: "pi" };
  const { entries } = unwrap(
    await manage<{ entries: { historyId: string; revision: string }[] }>("homecli.history.local.list", query),
  );
  const reference = {
    ...query,
    nativeSessionId,
    historyId: entries[0]!.historyId,
    historyRevision: entries[0]!.revision,
  };
  expect(await manage("homecli.history.local.read", reference)).toMatchObject({ ok: true });
  appendFileSync(
    source,
    JSON.stringify({ type: "message", id: "new", parentId: null, message: { role: "user", content: "新修订" } }) + "\n",
  );
  expect(await manage("homecli.history.local.read", reference)).toMatchObject({
    ok: false,
    error: { code: "VERSION_CONFLICT" },
  });
  expect(await manage("homecli.history.local.pin", { ...reference, pinned: true })).toMatchObject({
    ok: false,
    error: { code: "VERSION_CONFLICT" },
  });
});

test.each(entries)("%s Pi 历史绑定指定 Space 和来源版本，重开按原启动回读", { timeout: 60_000 }, async (entry) => {
  const fixture = scratch();
  const root = path.join(fixture, "vault");
  const project = path.join(root, "project");
  const otherDirectory = path.join(root, "other");
  const history = path.join(fixture, ".pi", "agent", "sessions", "--project--");
  for (const directory of [project, otherDirectory, history]) mkdirSync(directory, { recursive: true });
  const source = path.join(history, "source.jsonl");
  const second = path.join(history, "second.jsonl");
  const journal = (nativeId: string, title: string) =>
    [
      { type: "session", version: 3, id: nativeId, cwd: project },
      {
        type: "message",
        id: "prompt",
        parentId: null,
        message: { role: "user", content: [{ type: "text", text: title }] },
      },
    ]
      .map((row) => JSON.stringify(row))
      .join("\n") + "\n";
  const bytes = journal("fixture-native-id", "Original history text");
  writeFileSync(source, bytes);
  writeFileSync(second, journal("fixture-second-id", "Second history text"));
  const core = coreFixture();
  const engine = await start(root, true);
  const { manage, tool, token, configure, withTool } = await gateway(engine, entry);
  const space = unwrap(await manage<Space>("homecli.workspaces.local.save", { name: "Source", root: project }));
  const other = unwrap(await manage<Space>("homecli.workspaces.local.save", { name: "Other", root: otherDirectory }));
  const bin = process.platform === "win32" ? path.join(fixture, "fixture-pi.cmd") : path.join(fixture, "fixture-pi");
  const description =
    process.platform === "win32"
      ? "@echo off\r\necho   --session PATH\r\n"
      : "#!/bin/sh\nprintf '  --session PATH\\n'\n";
  writeFileSync(bin, description, { mode: 0o755 });
  unwrap(
    await manage("homecli.runtime.settings.update", {
      expectedRevision: 0,
      defaultAgent: "pi",
      agents: { pi: { command: bin } },
    }),
  );
  const selection = selectedSpace(space);
  const query = { spaceId: space.id, provider: "pi" };
  unwrap(await manage("homecli.runtime.catalog.refresh"));
  expect(unwrap(await manage("homecli.history.local.list", query))).toMatchObject({
    entries: expect.arrayContaining([
      expect.objectContaining({ canResume: true, canFork: false, forkBlocked: "当前 Pi CLI 未报告支持原生历史分支" }),
    ]),
  });
  const histories = await withTool("homecli.history.local.list", query, async () => {
    const peek = core.peek.mock.calls.length;
    const rows = unwrap(
      await tool.call<{ entries: Array<{ historyId: string; nativeSessionId: string; revision: string }> }>(
        "homecli.history.local.list",
        query,
      ),
    ).entries;
    expect(rows).toHaveLength(2);
    expect(core.peek).toHaveBeenCalledTimes(peek);
    return rows.map(({ revision, ...row }) => ({ ...query, ...row, historyRevision: revision }));
  });
  const reference = histories.find(({ nativeSessionId }) => nativeSessionId === "fixture-native-id")!;
  const secondReference = histories.find(({ nativeSessionId }) => nativeSessionId === "fixture-second-id")!;
  await withTool("homecli.history.local.read", reference, async () => {
    const saved = snapshot(root);
    expect(await tool.call("homecli.history.local.read", reference)).toMatchObject({
      ok: true,
      data: { messages: [expect.objectContaining({ text: "Original history text" })] },
    });
    expect(await tool.call("homecli.history.local.read", { ...reference, spaceId: other.id })).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    });
    expect(
      await tool.call("homecli.history.local.read", { ...reference, historyRevision: "f".repeat(64) }),
    ).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
    expect(snapshot(root)).toEqual(saved);
  });

  const pin = { ...reference, pinned: true };
  await withTool(
    "homecli.history.local.pin",
    pin,
    async (key) => {
      const [one, two] = await Promise.all([
        tool.call("homecli.history.local.pin", pin, key),
        tool.call("homecli.history.local.pin", pin, key),
      ]);
      expect(one).toMatchObject({ ok: true, data: { pinned: true }, opId: expect.any(String) });
      expect(two).toEqual(one);
    },
    keyFor("homecli.history.local.pin"),
  );
  expect(unwrap(await manage("homecli.history.local.list", query))).toMatchObject({
    entries: expect.arrayContaining([expect.objectContaining({ historyId: reference.historyId, pinned: true })]),
  });
  const launched = {
    ...reference,
    ...selection,
    baseVersion: 0,
    target: { kind: "tab" },
    requestId: "fixture-pi-workspace-launch",
  };
  expect(
    await manage("homecli.history.workspaceLaunch", { ...launched, historyRevision: "f".repeat(64) }),
  ).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(core.terminals).toHaveLength(0);
  const workspace = await withTool("homecli.history.workspaceLaunch", launched, async () => {
    const [one, two] = await Promise.all([
      tool.call<{ sessionId: string; placement: { tab: string; leaf: string } }>(
        "homecli.history.workspaceLaunch",
        launched,
      ),
      tool.call("homecli.history.workspaceLaunch", launched),
    ]);
    expect(two).toEqual(one);
    return unwrap(one);
  });
  await withTool("homecli.history.locate", reference, async () => {
    const peek = core.peek.mock.calls.length;
    const ensure = core.ensure.mock.calls.length;
    expect(await tool.call("homecli.history.locate", reference)).toMatchObject({
      ok: true,
      data: { spaceId: space.id, sessionId: workspace.sessionId, ...workspace.placement },
    });
    expect(core.peek).toHaveBeenCalledTimes(peek);
    expect(core.ensure).toHaveBeenCalledTimes(ensure);
  });
  const location = unwrap(
    await manage<{ sessionId: string; terminalId: string; generation: string }>("homecli.history.locate", reference),
  );
  expect(location).toMatchObject({
    sessionId: workspace.sessionId,
    generation: expect.any(String),
    ...workspace.placement,
  });
  const desktopSessions = unwrap(await manage<SessionView[]>("homecli.sessions.list", { spaceId: space.id }));
  expect(desktopSessions.find(({ id }) => id === workspace.sessionId)).toMatchObject({
    state: "running",
    terminalId: location.terminalId,
    generation: location.generation,
  });

  writeFileSync(source, bytes + "\n");
  await withTool("homecli.history.workspaceLaunch", launched, async () => {
    expect(await tool.call("homecli.history.workspaceLaunch", launched)).toMatchObject({
      ok: true,
      data: { sessionId: workspace.sessionId },
    });
  });

  const resume = { ...secondReference, ...selection, requestId: "fixture-pi-resume" };
  const resumed = await withTool("homecli.history.resume", resume, async () => {
    const [one, two] = await Promise.all([
      tool.call<SessionView>("homecli.history.resume", resume),
      tool.call("homecli.history.resume", resume),
    ]);
    expect(two).toEqual(one);
    return unwrap(one);
  });
  expect(core.terminals).toHaveLength(2);
  for (const id of ["homecli.history.resume", "homecli.sessions.list"]) await configure(id, true);
  await stop(engine);
  const reopened = await start(root, false);
  const restored = await external(entry, reopened, token, tool.recovery);
  const reply = await restored.call("homecli.history.resume", resume);
  if (entry === "CLI") expect(reply).toMatchObject({ ok: true, data: { id: resumed.id } });
  else expect(reply).toMatchObject({ ok: false, error: { code: "INTERNAL", details: { outcome: "unknown" } } });
  expect(await restored.call("homecli.sessions.list", { spaceId: space.id })).toMatchObject({
    ok: true,
    data: expect.arrayContaining([expect.objectContaining({ id: resumed.id })]),
  });
  expect(core.terminals).toHaveLength(2);
  expect(readFileSync(source, "utf8")).toBe(bytes + "\n");
});

test.each(entries)("%s worktree 创建与打开只作用于授权仓库和真实候选目录", { timeout: 60_000 }, async (entry) => {
  const fixture = scratch();
  const root = path.join(fixture, "vault");
  const repository = path.join(root, "repo");
  const destination = path.join(root, "created");
  const linked = path.join(root, "linked");
  const outside = path.join(fixture, "outside");
  for (const directory of [repository, destination, linked, outside]) mkdirSync(directory, { recursive: true });
  const git = (...args: string[]) => execFileSync("git", ["-C", repository, ...args], { encoding: "utf8" }).trim();
  const destinationWorktrees = () =>
    git("worktree", "list", "--porcelain", "-z")
      .split("\0")
      .filter(
        (field) =>
          field.startsWith("worktree ") &&
          path.normalize(field.slice("worktree ".length)) === path.normalize(destination),
      );
  git("init", "--quiet");
  writeFileSync(path.join(repository, "fixture.txt"), "base");
  git("add", "fixture.txt");
  git("-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", "commit", "--quiet", "-m", "base");
  git("worktree", "add", "--quiet", "--detach", linked);
  const engine = await start(root, true);
  const { manage, tool, withTool, reopen } = await gateway(engine, entry);
  const space = unwrap(await manage<Space>("homecli.workspaces.local.save", { name: "Repository", root: repository }));
  const selection = selectedSpace(space);
  const create = { ...selection, dir: destination, branch: "fixture/new" };
  const created = await withTool(
    "homecli.workspaces.local.worktree.create",
    create,
    async (key) => {
      expect(
        await tool.call("homecli.workspaces.local.worktree.create", { ...create, dir: outside }, "outside-worktree"),
      ).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
      const [one, two] = await Promise.all([
        tool.call<WorktreeLocation>("homecli.workspaces.local.worktree.create", create, key),
        tool.call<WorktreeLocation>("homecli.workspaces.local.worktree.create", create, key),
      ]);
      expect(two).toEqual(one);
      return unwrap(one);
    },
    keyFor("homecli.workspaces.local.worktree.create"),
  );
  expect(created).toMatchObject({ ...selection, worktree: { root: destination, branch: create.branch } });
  expect(destinationWorktrees()).toHaveLength(1);
  expect(readdirSync(outside)).toEqual([]);
  const open = { ...selection, root: linked };
  const bound = await withTool(
    "homecli.workspaces.local.worktree.open",
    open,
    async (key) => {
      expect(
        await tool.call("homecli.workspaces.local.worktree.open", { ...open, root: root }, "nonmember-worktree"),
      ).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
      const [one, two] = await Promise.all([
        tool.call<WorktreeLocation>("homecli.workspaces.local.worktree.open", open, key),
        tool.call<WorktreeLocation>("homecli.workspaces.local.worktree.open", open, key),
      ]);
      expect(two).toEqual(one);
      return unwrap(one);
    },
    keyFor("homecli.workspaces.local.worktree.open"),
  );
  expect(bound).toMatchObject({ ...selection, worktree: { root: linked, branch: null, head: expect.any(String) } });
  expect(unwrap(await manage<Space[]>("homecli.workspaces.local.list")).map(({ id }) => id)).toContain(space.id);
  expect(
    unwrap(await manage<Space[]>("homecli.workspaces.local.list")).every(
      ({ root }) => root !== linked && root !== destination,
    ),
  ).toBe(true);
  await reopen();
  expect(destinationWorktrees()).toHaveLength(1);
});
