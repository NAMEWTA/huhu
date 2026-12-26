import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { chromium, expect, test, type Page } from "@playwright/test";
import { z } from "zod";
import {
  AccessKeyCreateResultSchema,
  CapabilityResultSchema,
  PlanHistoryPageSchema,
  PlanListPageSchema,
  PlanMutationResultSchema,
  PublicHostStatusSchema,
  TASK_AUTOMATION_ACTIONS,
  TaskDispatchViewSchema,
  WebBootstrapSchema,
  type AccessKeyCreateResult,
  type PlanRef,
  type TaskDispatchView,
  type TaskDto,
  type TaskRunSummary,
} from "../../../packages/contracts/src/index.js";
import {
  engineControlSocket,
  engineEndpointPath,
  engineHostControl,
  probeEngine,
  readEngineEndpoint,
} from "../../../packages/vault/src/engine-endpoint.js";
import {
  mcpRequest,
  mcpRpc,
  openMcpSession,
  openRecoverableMcpSession,
  recoveryInitialize,
  recoveryMeta,
} from "../../../packages/kernel/test/fixtures/mcp-http.js";
import type { AgentSettingsFile } from "../../../plugins/homecli/src/shared/settings.js";
import { startCodexResponsesFixture } from "../../../plugins/homecli/test/fixtures/codex-responses.js";
import { stopCandidateCore, withFixtureCleanup } from "../helpers/candidate-desktop.js";
import { candidateHostHc, expectNoVectorResources } from "../helpers/candidate-package.js";
import {
  allocateOwnedServerFixture,
  ownedServerEnvironment,
  ownedServerMode,
  stopOwnedServerCore,
  verifiedOwnedServerHc,
} from "../helpers/owned-server-fixture.js";
import { call as webCall } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", screenshot: "off", video: "off" });
const root = path.resolve(import.meta.dirname, "../../..");
const version: string = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
const packageName = `HUHU-${version}-server-linux-amd64`;
const Ready = z.strictObject({
  type: z.literal("ready"),
  pid: z.int().positive(),
  vaultId: z.string(),
  addresses: z.array(z.url()).nonempty(),
});
const Created = AccessKeyCreateResultSchema.extend({ url: z.url().optional() });

async function start(executable: string, env: NodeJS.ProcessEnv, vault: string, args: string[]) {
  const child = spawn(executable, ["serve", "--vault", vault, ...args], {
    env,
    cwd: env.HOME,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const exited = once(child, "close");
  const lines = createInterface({ input: child.stdout });
  child.stderr.resume();
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    const timer = setTimeout(() => child.kill("SIGKILL"), 20_000);
    try {
      return (await exited)[0];
    } finally {
      clearTimeout(timer);
    }
  }
  const timeout = setTimeout(() => child.kill("SIGKILL"), 30_000);
  try {
    for await (const line of lines) {
      if (!line.startsWith("{")) continue;
      const message = JSON.parse(line);
      if (message.type === "ready") return { pid: child.pid, ready: Ready.parse(message), stop };
    }
    throw new Error("服务包未报告 ready，退出码 " + (await exited)[0]);
  } catch (error) {
    await stop();
    throw error;
  } finally {
    clearTimeout(timeout);
    lines.close();
  }
}

async function call(base: string, headers: Record<string, string>, capability: string, input: unknown) {
  const response = await fetch(base + "/api/v1/call", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
  });
  const result = CapabilityResultSchema.parse(await response.json());
  if (!result.ok) throw new Error(capability + " " + result.error.code);
  return result.data;
}

test("干净服务包首登与重启", async () => {
  test.skip(process.platform !== "linux" || process.arch !== "x64", "本发行物面向 Linux amd64");
  test.setTimeout(150_000);
  const strictOwned = ownedServerMode();
  const ownedHc = strictOwned ? await verifiedOwnedServerHc() : null;
  const owned = strictOwned ? allocateOwnedServerFixture("first") : null;
  const scratch = owned?.scratch ?? mkdtempSync(path.join(tmpdir(), "hh-pkg-"));
  const archive = process.env.HUHU_SERVER_ARCHIVE ?? path.join(root, "apps/server/dist", packageName + ".tar.gz");
  const prefix = path.join(scratch, packageName);
  const executable = path.join(prefix, "bin/huhu");
  const vault = path.join(scratch, "vault");
  const state = path.join(scratch, "state");
  const env = {
    PATH: "/usr/bin:/bin",
    HOME: path.join(scratch, "home"),
    LANG: "C.UTF-8",
    HUHU_STATE_DIR: state,
    ...(owned && ownedHc ? ownedServerEnvironment(owned, ownedHc) : {}),
  };
  function cli(...args: string[]) {
    return spawnSync(executable, args, { env, cwd: env.HOME, encoding: "utf8", timeout: 20_000 });
  }
  function result(...args: string[]) {
    const response = cli(...args, "--vault", vault, "--json");
    if (response.status !== 0) throw new Error("服务包 CLI 失败 " + args.slice(0, 2).join(" "));
    return JSON.parse(response.stdout);
  }
  let host: Awaited<ReturnType<typeof start>> | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    mkdirSync(env.HOME);
    mkdirSync(vault);
    expect(existsSync(archive), "需要本版本的独立服务发行物").toBe(true);
    expect(spawnSync("tar", ["-xzf", archive, "-C", scratch]).status).toBe(0);
    expectNoVectorResources(scratch);
    const dockerIgnore = readFileSync(path.join(prefix, "deploy/Dockerfile.dockerignore"), "utf8");
    expect(dockerIgnore.trim().split(/\r?\n/u)[0]).toBe("**");
    expect(dockerIgnore).not.toMatch(/knowledge-vector|sqlite-vec|vec0/iu);
    const node = readFileSync(path.join(prefix, "bin/node"));
    expect(node.subarray(1, 4).toString()).toBe("ELF");
    expect(node.readUInt16LE(18)).toBe(62);
    expect(cli("--version").stdout.trim()).toBe(version);
    expect(cli("--skill").status).toBe(0);
    for (const file of ["lib/huhu-agent-pty", "lib/protected-launch-helper.cjs", "licenses/agent-pty"])
      expect(existsSync(path.join(prefix, file))).toBe(false);
    const invalidState = path.join(vault, "runtime");
    const invalid = cli("serve", "--vault", vault, "--listen", "127.0.0.1:0", "--state-dir", invalidState);
    expect(invalid.status).toBe(1);
    expect(invalid.stderr).toContain("Vault 外");
    expect(existsSync(invalidState)).toBe(false);
    expect(existsSync(path.join(vault, ".huhu"))).toBe(false);
    expect(existsSync(state)).toBe(false);

    host = await start(executable, env, vault, ["--listen", "127.0.0.1:0"]);
    expect(statSync(state).mode & 0o777).toBe(0o700);
    expect(Object.keys(host.ready).sort()).toEqual(["addresses", "pid", "type", "vaultId"]);
    expect(host.ready.pid).toBe(host.pid);
    expect(realpathSync(`/proc/${host.ready.pid}/exe`)).toBe(realpathSync(path.join(prefix, "bin/node")));
    const environment = readFileSync(`/proc/${host.ready.pid}/environ`, "utf8").split("\0");
    expect(environment.some((entry) => entry.startsWith("HUHU_KNOWLEDGE_VECTOR_RESOURCES="))).toBe(false);
    const status = PublicHostStatusSchema.parse(result("host", "status"));
    if (status.state !== "running") throw new Error("管理口未看到活动监听");
    const base = `http://127.0.0.1:${status.port}`;
    expect(host.ready.addresses).toContain(base);
    expect(await (await fetch(base + "/readyz")).text()).toBe("ready");
    expect((await fetch(base + "/api/v1/bootstrap")).status).toBe(401);
    expect(result("access", "list")).toEqual([]);
    expect(cli("serve", "--vault", vault, "--listen", "127.0.0.1:0").status).toBe(1);
    const web = Created.parse(result("access", "create", "--purpose", "web", "--name", "服务浏览器"));
    const tool = Created.parse(result("access", "create", "--purpose", "tool", "--name", "服务工具"));
    expect(new URL(web.url!).hash.startsWith("#key=")).toBe(true);
    const list = result("access", "list");
    expect(list.map((key: { purpose: string }) => key.purpose).sort()).toEqual(["tool", "web"]);
    expect(list.every((key: object) => !("token" in key))).toBe(true);

    browser = await chromium.launch({ args: ["--no-proxy-server"] });
    const page = await browser.newPage();
    await page.goto(base);
    await page.getByLabel("网页访问密钥", { exact: true }).fill(web.token);
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await expect(page.getByRole("button", { name: "退出登录", exact: true })).toBeVisible();
    const cookies = await page.context().cookies(base);
    const session = cookies.find((entry) => entry.httpOnly);
    if (!session) throw new Error("工作台没有获得 HttpOnly 会话");
    const cookie = `${session.name}=${session.value}`;
    const bootstrap = WebBootstrapSchema.parse(
      await (await fetch(base + "/api/v1/bootstrap", { headers: { cookie } })).json(),
    );
    expect(bootstrap.vaultId).toBe(host.ready.vaultId);
    await call(base, { origin: base, cookie }, "plugins.setEnabled", { id: "mcp", enabled: true });
    await call(base, { origin: base, cookie }, "gateway.mcp.update", { enabled: true });

    // The Vault owner uses the existing authenticated local attachment to select one tool.
    const descriptor = readEngineEndpoint(vault);
    if (descriptor.state !== "running") throw new Error("本机发现记录不存在");
    const local = await probeEngine(descriptor.endpoint, "attach");
    const localBase = "http://127.0.0.1:" + local.status.port;
    const owner = { authorization: "Bearer " + local.rendererToken };
    const changes = [{ capability: "vault.info", exposed: true }];
    const preview = (await call(localBase, owner, "gateway.policy.preview", { changes })) as {
      revision: number;
      catalogRevision: string;
    };
    await call(localBase, owner, "gateway.policy.update", {
      changes,
      expectedRevision: preview.revision,
      catalogRevision: preview.catalogRevision,
    });
    const mcp = base + "/mcp";
    const handle = await openMcpSession(mcp, tool.token);
    const directory = await (await mcpRequest(mcp, tool.token, mcpRpc("tools/list"), handle)).json();
    expect(directory.result.tools.map((entry: { name: string }) => entry.name)).toContain("vault_info");
    const invocation = await (
      await mcpRequest(mcp, tool.token, mcpRpc("tools/call", { name: "vault_info", arguments: {} }), handle)
    ).json();
    expect(invocation.result.isError).not.toBe(true);
    expect(JSON.stringify(invocation.result)).toContain(bootstrap.vaultId);
    await browser.close();
    browser = undefined;
    const socket = engineControlSocket(descriptor.endpoint.rootBinding);
    expect(await host.stop()).toBe(0);
    host = undefined;
    for (const file of [engineEndpointPath(vault), path.join(vault, ".huhu/writer.lock"), socket])
      expect(existsSync(file)).toBe(false);
    host = await start(executable, env, vault, []);
    const resumed = host.ready.addresses[0]!;
    expect(host.ready.vaultId).toBe(bootstrap.vaultId);
    expect((await fetch(resumed + "/api/v1/bootstrap", { headers: { cookie } })).status).toBe(401);
    expect(
      (
        await fetch(resumed + "/api/v1/session", {
          method: "POST",
          headers: { origin: resumed, authorization: "Bearer " + web.token },
        })
      ).status,
    ).toBe(204);
    expect(result("access", "revoke", tool.id).revoked).toBe(true);
    expect(await host.stop()).toBe(0);
    host = undefined;
  } finally {
    try {
      await browser?.close();
    } finally {
      if (owned && ownedHc) {
        try {
          await host?.stop();
        } finally {
          await stopOwnedServerCore(owned, ownedHc, env);
        }
      } else {
        await host?.stop();
        rmSync(scratch, { recursive: true, force: true });
      }
    }
  }
});

function packageControl(vault: string) {
  const descriptor = readEngineEndpoint(vault);
  if (descriptor.state !== "running") throw new Error("发行服务未注册本机管理口");
  return { endpoint: descriptor.endpoint, control: engineHostControl(descriptor.endpoint) };
}

async function loginByFragment(page: Page, origin: string, link: string) {
  const url = new URL(link);
  expect(url.origin).toBe(origin);
  expect(url.hash.startsWith("#key=")).toBe(true);
  // Keep the fragment out of Playwright's navigation step title.
  await page.evaluate((href) => location.replace(href), link);
  await expect(page.getByRole("button", { name: "退出登录", exact: true })).toBeVisible({ timeout: 20_000 });
  expect(new URL(page.url()).hash.length).toBe(0);
  return WebBootstrapSchema.parse(await (await page.request.get(origin + "/api/v1/bootstrap")).json());
}

const scanScope = { actionId: TASK_AUTOMATION_ACTIONS.scan, sourcePlugin: "tasks", limit: 10 };
const runNow = "automations.plans.runNow";

async function preparePackageScan(page: Page, provider: string, home: string) {
  for (const id of ["homecli", "mcp"]) await webCall(page, "plugins.setEnabled", { id, enabled: true });
  const { settings } = await webCall<{ settings: AgentSettingsFile }>(page, "homecli.runtime.settings.get", {});
  await webCall(page, "homecli.runtime.settings.update", {
    ...settings,
    expectedRevision: settings.revision,
    agents: {
      ...settings.agents,
      codex: { ...settings.agents["codex"], command: provider, env: { CODEX_HOME: home } },
    },
  });
  const { plans } = PlanListPageSchema.parse(
    await webCall(page, "automations.plans.list", { ...scanScope, managementKind: "builtin" }),
  );
  expect(plans).toHaveLength(1);
  const builtin = plans[0]!;
  // Keep the automatic interval out of the two manual scans, even across a clock boundary.
  expect(
    await webCall(page, "automations.plans.pause", {
      planId: builtin.planId,
      expectedRevision: builtin.revision,
      intentId: randomUUID(),
    }),
  ).toMatchObject({ outcome: "completed" });
  const created = PlanMutationResultSchema.parse(
    await webCall(page, "automations.plans.createUser", {
      actionId: scanScope.actionId,
      target: builtin.target,
      params: { tags: "journey3", maxConcurrent: 1 },
      trigger: { kind: "once", at: "2099-01-01T00:00:00.000Z" },
      intent: "enabled",
      intentId: randomUUID(),
    }),
  );
  if (created.outcome !== "completed") throw new Error("未能建立受控扫描计划");
  const [space] = await webCall<{ id: string }[]>(page, "homecli.workspaces.local.list", {});
  const task = await webCall<TaskDto>(page, "tasks.agent.create", {
    title: "发行服务重启对账",
    body: "只回复合成结果",
    tags: ["journey3"],
    execution: { spaceId: space!.id, provider: "codex", target: { mode: "new" } },
  });
  const { planId, revision } = created.plan;
  return { plan: { planId, revision }, taskId: task.id };
}

async function exercisePublicScan(
  vault: string,
  page: Page,
  origin: string,
  tool: AccessKeyCreateResult,
  vaultInstance: string,
  plan: PlanRef,
  taskId: string,
) {
  const { control, endpoint } = packageControl(vault);
  const local = await probeEngine(endpoint, "attach");
  const privateBase = "http://127.0.0.1:" + local.status.port;
  expect(privateBase).not.toBe(origin);
  const owner = { authorization: "Bearer " + local.rendererToken };
  const expose = (capability: string) => call(privateBase, owner, "gateway.update", { capability, exposed: true });
  await expose("automations.plans.list");
  await expose("automations.plans.history");
  const resolve = createRequire(new URL("../../../packages/kernel/package.json", import.meta.url)).resolve;
  const { Client } = await import(pathToFileURL(resolve("@modelcontextprotocol/sdk/client/index.js")).href);
  const { StreamableHTTPClientTransport } = await import(
    pathToFileURL(resolve("@modelcontextprotocol/sdk/client/streamableHttp.js")).href
  );
  const client = new Client({ name: "huhu-package-scan", version: "1" });
  let proof: string | undefined;
  const transport = new StreamableHTTPClientTransport(new URL("/mcp", origin), {
    requestInit: { headers: { authorization: "Bearer " + tool.token } },
    // The SDK exposes the transport handle but not the recovery proof from initialize.
    fetch: async (url: URL, init: RequestInit) => {
      const response = await fetch(url, init);
      if (!proof && response.ok && response.headers.has("mcp-session-id"))
        proof = (await response.clone().json()).result._meta[recoveryMeta];
      return response;
    },
  });
  const intent = { planId: plan.planId, expectedRevision: plan.revision, intentId: randomUUID() };
  const scan = { name: "automations_plans_runNow", arguments: intent };
  const names = async () => (await client.listTools()).tools.map(({ name }: { name: string }) => name);
  const history = { name: "automations_plans_history", arguments: { planId: plan.planId, limit: 10 } };
  try {
    await client.connect(transport);
    const handle = transport.sessionId;
    if (!proof || !handle) throw new Error("公开 MCP 未签发会话及恢复证明");
    expect(await names()).not.toContain(scan.name);
    expect(await client.callTool(scan)).toMatchObject({
      isError: true,
      content: [{ text: expect.stringContaining("CAPABILITY_NOT_EXPOSED") }],
    });
    await expose(runNow);
    expect(await names()).toEqual(expect.arrayContaining(["automations_plans_list", history.name, scan.name]));
    const listed = await client.callTool({
      name: "automations_plans_list",
      arguments: { ...scanScope, managementKind: "user" },
    });
    expect(PlanListPageSchema.parse(listed.structuredContent.data).plans).toMatchObject([plan]);
    const admitted = PlanMutationResultSchema.parse((await client.callTool(scan)).structuredContent.data);
    if (admitted.outcome !== "admitted") throw new Error("公开 MCP 扫描未受理");
    const { occurrenceId, operationRef, createdBy } = admitted.occurrence;
    expect(createdBy.slice(0, 2)).toEqual([vaultInstance, "http"]);
    const [entry, instance, credential] = z
      .tuple([z.string(), z.string(), z.string(), z.uuidv4()])
      .parse(JSON.parse(createdBy[2]));
    expect([entry, instance, credential]).toEqual(["mcp-http", vaultInstance, tool.id]);
    expect(admitted.occurrence).toMatchObject({ plan, timing: { trigger: "manual", intentId: intent.intentId } });
    const completed = { occurrenceId, operationRef, phase: "acknowledged", state: "no-change" };
    await expect
      .poll(
        async () => PlanHistoryPageSchema.parse((await client.callTool(history)).structuredContent.data).occurrences,
        { timeout: 20_000 },
      )
      .toContainEqual(expect.objectContaining(completed));
    expect(await webCall(page, "tasks.automation.receipt", { operationRef })).toMatchObject({
      kind: "scan",
      occurrence: { occurrenceId, operationRef, plan },
      pending: false,
      executions: [],
      skipped: [{ taskId, reason: "has-dispatch" }],
    });
    expect((await client.callTool(scan)).structuredContent.data).toEqual(admitted);

    const privateUrl = privateBase + "/mcp";
    const privateHandle = await openMcpSession(privateUrl, tool.token);
    const readHistory = async (session: string) => {
      const response = await mcpRequest(privateUrl, tool.token, mcpRpc("tools/call", history), session);
      expect(response.status).toBe(200);
      return PlanHistoryPageSchema.parse((await response.json()).result.structuredContent.data).occurrences;
    };
    const before = await readHistory(privateHandle);
    expect(before).toHaveLength(2);
    expect(before).toContainEqual(expect.objectContaining(completed));
    // Both listeners share the logical session claim. Only shutdown may free it here.
    expect((await mcpRequest(privateUrl, tool.token, recoveryInitialize(proof))).status).toBe(403);
    const listener = await control.status();
    if (listener.state !== "running") throw new Error("公开监听已提前关闭");
    const config = { bind: listener.bind, port: listener.port };
    expect(await control.configure({ ...config, enabled: false })).toMatchObject({
      state: "stopped",
      reason: "disabled",
    });
    const recovered = await openRecoverableMcpSession(privateUrl, tool.token, proof);
    await expect(fetch(origin + "/readyz", { signal: AbortSignal.timeout(2_000) })).rejects.toMatchObject({
      cause: { code: "ECONNREFUSED" },
    });
    expect(await readHistory(recovered.handle)).toEqual(before);
    expect(await readHistory(privateHandle)).toEqual(before);
    const rebound = await control.configure({ ...config, enabled: true });
    if (rebound.state !== "running") throw new Error("公开监听未恢复");
    expect(rebound.generation).not.toBe(listener.generation);
    expect(rebound.addresses.map(({ url }) => url)).toContain(origin);
    expect((await mcpRequest(origin + "/mcp", tool.token, mcpRpc("tools/list"), handle)).status).toBe(404);
    const fresh = await openMcpSession(origin + "/mcp", tool.token);
    const directory = await (await mcpRequest(origin + "/mcp", tool.token, mcpRpc("tools/list"), fresh)).json();
    expect(directory.result.tools).toContainEqual(expect.objectContaining({ name: scan.name }));
    expect(await readHistory(privateHandle)).toEqual(before);
    return {
      toolKeyId: tool.id,
      intentId: intent.intentId,
      occurrenceId,
      operationRef,
      state: completed.state,
      skipped: "has-dispatch",
      privateSessionPreserved: true,
      publicHandleExpired: true,
    };
  } finally {
    await client.close();
  }
}

test("旅程 3 发行服务同一 Web Key 派遣重启对账与公开 MCP 授权扫描", async () => {
  test.skip(process.platform !== "linux" || process.arch !== "x64", "本发行物面向 Linux amd64");
  test.setTimeout(180_000);
  const binary = process.env.HUHU_CODEX_DISPATCH_BIN;
  test.skip(!binary && !process.env.HUHU_SERVER_ARCHIVE, "受控派遣需要 HUHU_CODEX_DISPATCH_BIN 和宿主 HC");
  if (!binary) throw new Error("指定发行包验收需要 HUHU_CODEX_DISPATCH_BIN");
  const provider = realpathSync(binary);
  const strictOwned = ownedServerMode();
  const hc = strictOwned ? await verifiedOwnedServerHc() : await candidateHostHc();
  if (!hc) throw new Error("请将 HUHU_HOMECLI_HC_BIN 指向宿主 HC");
  const archive = process.env.HUHU_SERVER_ARCHIVE ?? path.join(root, "apps/server/dist", packageName + ".tar.gz");
  const owned = strictOwned ? allocateOwnedServerFixture("journey3") : null;
  const scratch = owned?.scratch ?? mkdtempSync("/tmp/hh-j3-");
  const vault = path.join(scratch, "vault");
  const executable = path.join(scratch, packageName, "bin/huhu");
  // No inherited desktop, HC endpoint, interactive provider profile or credentials.
  const env = {
    PATH: "/usr/bin:/bin",
    LANG: "C.UTF-8",
    HOME: path.join(scratch, "home"),
    TMPDIR: scratch,
    HUHU_STATE_DIR: path.join(scratch, "state"),
    XDG_RUNTIME_DIR: path.join(scratch, "runtime"),
    XDG_CONFIG_HOME: path.join(scratch, "config"),
    XDG_STATE_HOME: path.join(scratch, "xdg-state"),
    CODEX_HOME: path.join(scratch, "interactive"),
    HUHU_CODEX_DISPATCH_HOME: path.join(scratch, "provider"),
    HUHU_CODEX_DISPATCH_BIN: provider,
    HUHU_HOMECLI_HC_BIN: hc,
    ...(owned ? ownedServerEnvironment(owned, hc) : {}),
  };
  const release = Promise.withResolvers<void>();
  const marker = "旅程三原运行已完成";
  let responses: Awaited<ReturnType<typeof startCodexResponsesFixture>> | undefined;
  let host: Awaited<ReturnType<typeof start>> | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  await withFixtureCleanup(async () => {
    for (const dir of [
      vault,
      env.HOME,
      ...(owned ? [] : [env.XDG_RUNTIME_DIR]),
      env.CODEX_HOME,
      env.HUHU_CODEX_DISPATCH_HOME,
    ])
      mkdirSync(dir, { mode: 0o700 });
    expect(spawnSync("tar", ["-xzf", archive, "-C", scratch]).status).toBe(0);
    expect(existsSync(env.HUHU_STATE_DIR)).toBe(false);
    responses = await startCodexResponsesFixture({
      step: async () => {
        await release.promise;
        return { result: marker };
      },
    });
    writeFileSync(path.join(env.HUHU_CODEX_DISPATCH_HOME, "config.toml"), responses.config, { mode: 0o600 });
    host = await start(executable, env, vault, ["--listen", "127.0.0.1:0"]);
    expect(statSync(env.HUHU_STATE_DIR).mode & 0o777).toBe(0o700);
    const { control } = packageControl(vault);
    const web = await control.create({ purpose: "web", name: "派遣浏览器" });
    const tool = await control.create({ purpose: "tool", name: "授权扫描" });
    if (!web.url) throw new Error("缺少 Web Key 登录链接");
    const origin = host.ready.addresses[0]!;
    const originalPid = host.ready.pid;
    browser = await chromium.launch({ args: ["--no-proxy-server"] });
    const context = await browser.newContext();
    const first = await context.newPage();
    const bootstrap = await loginByFragment(first, origin, web.url);
    expect(bootstrap.vaultId).toBe(host.ready.vaultId);
    const principal = [bootstrap.vaultInstance, "web", web.id];
    const { taskId, plan } = await preparePackageScan(first, provider, env.HUHU_CODEX_DISPATCH_HOME);
    const intent = { planId: plan.planId, expectedRevision: plan.revision, intentId: randomUUID() };
    const admitted = PlanMutationResultSchema.parse(await webCall(first, runNow, intent));
    if (admitted.outcome !== "admitted") throw new Error("浏览器派遣未受理");
    const { operationRef, occurrenceId } = admitted.occurrence;
    const occurrence = {
      operationRef,
      occurrenceId,
      plan,
      createdBy: principal,
      timing: { trigger: "manual", intentId: intent.intentId },
    };
    expect(admitted.occurrence).toMatchObject(occurrence);
    const history = async (page: Page) =>
      PlanHistoryPageSchema.parse(await webCall(page, "automations.plans.history", { planId: plan.planId, limit: 10 }))
        .occurrences;
    const dispatches = (page: Page) => webCall<TaskDispatchView[]>(page, "tasks.dispatch.list", { taskId });
    const receipt = (page: Page) => webCall(page, "tasks.automation.receipt", { operationRef });
    const requests = responses.requests;
    await expect.poll(() => requests.length, { timeout: 45_000 }).toBe(1);
    const requestsBeforeRestart = requests.length;
    await expect
      .poll(() => dispatches(first), { timeout: 15_000 })
      .toMatchObject([{ taskId, state: "running", attempt: 1 }]);
    const [dispatch] = await dispatches(first);
    const { dispatchId, runId, attempt } = dispatch!;
    const identity = { taskId, dispatchId, runId, attempt };
    expect(await receipt(first)).toMatchObject({
      kind: "scan",
      occurrence: { operationRef, occurrenceId, plan },
      pending: false,
      executions: [{ receipt: identity }],
    });
    await expect.poll(() => history(first)).toMatchObject([{ ...occurrence, phase: "acknowledged", state: "running" }]);

    // Keep the native turn in flight while the browser disconnects and the writer is replaced.
    await first.close();
    expect(await host.stop()).toBe(0);
    host = await start(executable, env, vault, ["--listen", new URL(origin).host]);
    expect(host.ready.pid).not.toBe(originalPid);
    expect(host.ready.vaultId).toBe(bootstrap.vaultId);
    expect(host.ready.addresses).toContain(origin);
    expect((await context.request.get(origin + "/api/v1/bootstrap")).status()).toBe(401);
    const page = await context.newPage();
    const resumed = await loginByFragment(page, origin, web.url);
    expect(resumed.vaultInstance).toBe(bootstrap.vaultInstance);
    expect(resumed.draftScopeId).toBe(bootstrap.draftScopeId);
    expect(resumed.sessionId === bootstrap.sessionId).toBe(false);
    expect(resumed.generation).not.toBe(bootstrap.generation);
    expect(await webCall(page, runNow, intent)).toEqual(admitted);
    expect(await dispatches(page)).toMatchObject([identity]);
    expect(await receipt(page)).toMatchObject({ executions: [{ receipt: identity }] });
    release.resolve();
    const runs = () => webCall<TaskRunSummary[]>(page, "tasks.runs", { id: taskId });
    await expect.poll(runs, { timeout: 45_000 }).toMatchObject([
      {
        id: runId,
        state: "succeeded",
        executionInput: { dispatchId, attempt },
        result: { kind: "result", delivery: "delivered", receiptId: expect.any(String) },
      },
    ]);
    const receiptId = (await runs())[0]!.result!.receiptId;
    await expect
      .poll(() => history(page), { timeout: 20_000 })
      .toMatchObject([{ ...occurrence, phase: "acknowledged", state: "completed" }]);
    expect(await webCall(page, runNow, intent)).toEqual(admitted);
    expect(await receipt(page)).toMatchObject({
      executions: [{ receipt: identity, run: { id: runId, result: { receiptId } } }],
    });
    const task = await webCall<TaskDto>(page, "tasks.read", { id: taskId });
    const deliveries = task.comments.filter(({ event }) => event === "result");
    expect(deliveries).toMatchObject([{ source: "agent", run: runId, body: marker }]);
    expect(requests).toHaveLength(1);

    await webCall(page, "gateway.mcp.update", { enabled: true });
    expect((await mcpRequest(origin + "/mcp", web.token, recoveryInitialize())).status).toBe(401);
    const mcp = await exercisePublicScan(vault, page, origin, tool, resumed.vaultInstance, plan, taskId);
    expect(mcp.occurrenceId).not.toBe(occurrenceId);
    expect(mcp.operationRef).not.toBe(operationRef);
    const { endpoint } = packageControl(vault);
    const local = await probeEngine(endpoint, "attach");
    const localCall = (capability: string, input: object) =>
      call(
        "http://127.0.0.1:" + local.status.port,
        { authorization: "Bearer " + local.rendererToken },
        capability,
        input,
      );
    const finalDispatches = z.array(TaskDispatchViewSchema).parse(await localCall("tasks.dispatch.list", { taskId }));
    expect(finalDispatches).toMatchObject([identity]);
    expect(await localCall("tasks.runs", { id: taskId })).toMatchObject([{ id: runId, result: { receiptId } }]);
    expect(requests).toHaveLength(1);
    await test.info().attach("journey-3", {
      contentType: "application/json",
      body: JSON.stringify({
        origin,
        originalPid,
        resumedPid: host.ready.pid,
        ...occurrence,
        ...identity,
        receiptId,
        requestsBeforeRestart,
        requestsAfterScan: requests.length,
        dispatches: finalDispatches.length,
        deliveries: deliveries.length,
        mcp,
      }),
    });
    expect(await host.stop()).toBe(0);
    host = undefined;
  }, [
    ["放行合成响应", () => release.resolve()],
    ["关闭浏览器", () => browser?.close()],
    ["停止发行服务", () => host?.stop()],
    ["停止隔离 Core", () => (owned ? stopOwnedServerCore(owned, hc, env) : stopCandidateCore(env, hc))],
    ["关闭回环模型", () => responses?.close()],
    [
      "清理发行包夹具",
      () => {
        if (!owned) rmSync(scratch, { recursive: true, force: true });
      },
    ],
  ]);
});
