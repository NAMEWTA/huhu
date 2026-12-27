import { seedPluginPreferences } from "../../engine/test/fixtures/plugin-preferences.js";
import {
  issueMcpCredential,
  mcpRequest,
  mcpRpc,
  openMcpSession,
} from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  CapabilityCatalogEntrySchema,
  CapabilityResultSchema,
  HuhuErrorSchema,
  PluginStatusSchema,
  pluginUninstallTarget,
} from "@huhu/contracts";
import { boot, type RunningEngine } from "@huhu/engine";
import { createMcpServer as createSharedMcp, MAX_BODY_BYTES } from "@huhu/kernel";
import { Vault } from "@huhu/vault";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { CallToolResultSchema, ErrorCode, ReadResourceResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, test, vi } from "vitest";
import * as endpoints from "../src/connect.js";
import { run } from "../src/main.js";
import cliPackage from "../package.json" with { type: "json" };

const dirs: string[] = [];
const engines: RunningEngine[] = [];
afterEach(async () => {
  for (const e of engines.splice(0)) await e.shutdown();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = mkdtempSync(path.join(tmpdir(), "huhu-c-"));
  dirs.push(d);
  return d;
};
function capture() {
  const out: string[] = [],
    err: string[] = [];
  return { out, err, io: { out: (s: string) => out.push(s), err: (s: string) => err.push(s) } };
}
const ENGINE_ENTRY = path.resolve(import.meta.dirname, "../../engine/src/main.ts");
async function allowTools(e: RunningEngine, ...names: string[]) {
  for (const capability of names) {
    const response = await fetch(`http://127.0.0.1:${e.port}/api/v1/call`, {
      method: "POST",
      headers: { authorization: `Bearer ${e.rendererToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        capability: "gateway.update",
        input: { capability, exposed: true },
        requestId: `allow-${capability}`,
      }),
    });
    expect(await response.json()).toMatchObject({ ok: true });
  }
}

async function setMcp(e: RunningEngine, enabled: boolean) {
  const response = await fetch(`http://127.0.0.1:${e.port}/api/v1/call`, {
    method: "POST",
    headers: { authorization: `Bearer ${e.rendererToken}`, "content-type": "application/json" },
    body: JSON.stringify({ capability: "gateway.mcp.update", input: { enabled }, requestId: randomUUID() }),
  });
  expect(await response.json()).toMatchObject({ ok: true, data: { enabled } });
}

describe("CLI", () => {
  test("复制的活动端点不允许 CLI 接到源 Vault", async () => {
    const { connect } = await import("../src/connect.js");
    const source = await boot({ vaultPath: tmp(), create: true });
    engines.push(source);
    await allowTools(source, "tasks.create");
    const task = { title: "源 Vault 的合成任务" };
    const made = await source.dispatcher.call("cli", {
      capability: "tasks.create",
      requestId: randomUUID(),
      intentKey: "copy-source-intent",
      input: task,
    });
    if (!made.ok || !made.opId) throw new Error("源 Vault 缺少测试操作");

    const copy = tmp();
    const stale = path.join(copy, path.relative(source.vault.root, source.descriptorPath));
    mkdirSync(path.dirname(stale), { recursive: true });
    copyFileSync(source.descriptorPath, stale);
    copyFileSync(path.join(source.vault.root, ".huhu", "vault.json"), path.join(copy, ".huhu", "vault.json"));
    expect((await connect(source.vault.root)).baseUrl).toBe(`http://127.0.0.1:${source.port}`);
    vi.stubEnv("HUHU_ENGINE_ENTRY", undefined);
    try {
      await expect(connect(copy)).rejects.toThrow("发现记录不属于所选 Vault");
    } finally {
      vi.unstubAllEnvs();
    }
    const copyEngine = await boot({ vaultPath: copy });
    engines.push(copyEngine);
    expect(copyEngine.vault.id).toBe(source.vault.id);
    expect((await connect(copy)).baseUrl).toBe(`http://127.0.0.1:${copyEngine.port}`);
    const looked = capture();
    expect(await run(["operation", made.opId, "--vault", copy, "--json"], looked.io)).toBe(1);
    expect(JSON.parse(looked.out.join(""))).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    const inventory = await source.dispatcher.call("desktop", {
      capability: "tasks.list",
      requestId: randomUUID(),
      input: {},
    });
    expect(inventory).toMatchObject({ ok: true, data: [{ title: task.title }] });
  }, 25_000);

  test("从标准输入读取 UTF-8 JSON 并经真实 CLI 创建任务", async () => {
    const { spawn } = await import("node:child_process");
    const dir = tmp();
    const e = await boot({ vaultPath: dir, create: true });
    engines.push(e);
    await allowTools(e, "tasks.create");
    const tsx = createRequire(import.meta.url).resolve("tsx/cli");
    const cli = spawn(
      process.execPath,
      [
        tsx,
        path.resolve(import.meta.dirname, "../src/bin.ts"),
        "call",
        "tasks.create",
        "--input-file",
        "-",
        "--vault",
        dir,
        "--json",
      ],
      {
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
        timeout: 15_000,
      },
    );
    const closed = new Promise<number | null>((resolve, reject) => {
      cli.once("close", resolve);
      cli.once("error", reject);
    });
    let out = "",
      err = "";
    cli.stdout.setEncoding("utf8").on("data", (text) => (out += text));
    cli.stderr.setEncoding("utf8").on("data", (text) => (err += text));
    cli.stdin.end(Buffer.from('\uFEFF{"title":"从标准输入"}', "utf8"));
    const code = await closed;
    expect(code, err).toBe(0);
    expect(JSON.parse(out)).toMatchObject({ ok: true, data: { title: "从标准输入" } });
  }, 25_000);

  test("受权 CLI 和独立 MCP 会话 复用持久意图，同 Vault 不同身份不能读同一次调用", async () => {
    const vaultPath = tmp();
    seedPluginPreferences(vaultPath, { mcp: true });
    let e = await boot({ vaultPath, create: true });
    engines.push(e);
    await allowTools(e, "tasks.create");
    await setMcp(e, true);
    const key = "stable-intent-fixture";
    const task = { title: "持久调用夹具" };
    const cli = async (...args: string[]) => {
      const output = capture();
      await run([...args, "--vault", vaultPath, "--json"], output.io);
      return CapabilityResultSchema.parse(JSON.parse(output.out.join("")));
    };
    const request = async (route: string, bearer: string, payload?: unknown) => {
      const response = await fetch(`http://127.0.0.1:${e.port}${route}`, {
        method: payload === undefined ? "GET" : "POST",
        headers: {
          authorization: `Bearer ${bearer}`,
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
        },
        ...(payload !== undefined && { body: JSON.stringify(payload) }),
      });
      return await response.json();
    };
    const args = ["call", "tasks.create", "--input-json", JSON.stringify(task), "--intent-key", key];
    const first = await cli(...args);
    if (!first.ok || !first.opId) throw new Error("CLI 未返回持久操作 ID");
    expect(await cli(...args)).toEqual(first);
    const query = `/api/v1/operations?operationId=${first.opId}`;
    expect(await request(query, e.cliToken)).toMatchObject({ ok: true, data: { state: "completed", result: first } });
    const mcpToken = await issueMcpCredential(e);
    expect(await request(query, mcpToken)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await cli("operation", "--capability", "tasks.create", "--intent-key", key)).toMatchObject({
      ok: true,
      data: { state: "completed", result: first },
    });
    const mismatch = await cli(
      "call",
      "tasks.create",
      "--input-json",
      JSON.stringify({ title: "改写输入" }),
      "--intent-key",
      key,
    );
    expect(mismatch).toMatchObject({ ok: false, error: { code: "IDEMPOTENCY_MISMATCH" } });

    const client = new Client({ name: "intent-fixture", version: "1.0" });
    const second = new Client({ name: "second-intent-fixture", version: "1.0" });
    const endpoint = `http://127.0.0.1:${e.port}/mcp`;
    const transport = () =>
      new StreamableHTTPClientTransport(new URL(endpoint), {
        requestInit: { headers: { authorization: `Bearer ${mcpToken}` } },
      });
    try {
      await Promise.all([client.connect(transport()), second.connect(transport())]);
      await client.listTools();
      const params = { name: "tasks_create", arguments: task, _meta: { "huhu.dev/intent-key": key } };
      const firstMcp = CallToolResultSchema.parse(await client.callTool(params));
      expect(await client.callTool(params)).toEqual(firstMcp);
      const firstMcpReceipt = `huhu://operations/${firstMcp.structuredContent?.opId}`;
      expect((await second.readResource({ uri: firstMcpReceipt })).contents[0]).toMatchObject({
        text: expect.stringContaining('"NOT_FOUND"'),
      });
      const secondResult = CallToolResultSchema.parse(await second.callTool(params));
      expect(secondResult.structuredContent).toMatchObject({ opId: expect.any(String) });
      expect(secondResult.structuredContent?.opId).not.toBe(firstMcp.structuredContent?.opId);
      const session = await openMcpSession(endpoint, mcpToken);
      const httpRpc = async (method: string, params: unknown) => {
        const response = await mcpRequest(endpoint, mcpToken, mcpRpc(method, params), session);
        expect(response.status).toBe(200);
        return ((await response.json()) as { result: unknown }).result;
      };
      const http = CallToolResultSchema.parse(await httpRpc("tools/call", params));
      expect(http.structuredContent).toMatchObject({ opId: expect.any(String), data: { title: task.title } });
      const id = http.structuredContent?.opId;
      const firstMcpId = firstMcp.structuredContent?.opId;
      expect(id).not.toBe(firstMcpId);
      expect(id).not.toBe(first.opId);
      expect(firstMcpId).not.toBe(first.opId);
      const resource = await client.readResource({ uri: `huhu://operations/${firstMcpId}` });
      expect(resource.contents[0]).toMatchObject({ text: expect.stringContaining('"state":"completed"') });
      expect((await client.readResource({ uri: `huhu://operations/${id}` })).contents[0]).toMatchObject({
        text: expect.stringContaining('"NOT_FOUND"'),
      });
      const readHttp = async (opId: unknown) =>
        ReadResourceResultSchema.parse(await httpRpc("resources/read", { uri: `huhu://operations/${opId}` }))
          .contents[0];
      expect(await readHttp(id)).toMatchObject({ text: expect.stringContaining('"state":"completed"') });
      expect(await readHttp(firstMcpId)).toMatchObject({ text: expect.stringContaining('"NOT_FOUND"') });
    } finally {
      await Promise.all([client.close(), second.close()]);
    }
    await e.shutdown();
    engines.splice(engines.indexOf(e), 1);
    e = await boot({ vaultPath });
    engines.push(e);
    expect(await cli(...args)).toEqual(first);
    expect(await cli("operation", first.opId)).toMatchObject({ ok: true, data: { state: "completed", result: first } });
  }, 30_000);

  test("同名 MCP 能力改 schema 后重新列举，并验证结构化标量与数组", async () => {
    const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
    let mode: "string" | "array" = "string";
    const server = createSharedMcp(
      {
        list: () => [
          {
            name: "fixture.summary",
            plugin: "fixture",
            scope: "read",
            input: { type: "object" },
            output: mode === "string" ? { type: "string" } : { type: "array", items: { type: "string" } },
          },
        ],
        callTool: async () => ({ ok: true, data: mode === "string" ? "brief" : ["brief"] }),
        call: async () => ({ ok: true, data: null }),
      },
      "1.0.0",
    );
    const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "schema-refresh", version: "1" });
    try {
      await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
      const input = { name: "fixture_summary", arguments: {} };
      expect((await client.listTools()).tools).toMatchObject([
        { name: input.name, outputSchema: { properties: { data: { type: "string" } } } },
      ]);
      expect(await client.callTool(input)).toMatchObject({
        structuredContent: { data: "brief" },
        content: [{ type: "text", text: '"brief"' }],
      });
      mode = "array";
      expect((await client.listTools()).tools).toMatchObject([
        { name: input.name, outputSchema: { properties: { data: { type: "array" } } } },
      ]);
      expect(await client.callTool(input)).toMatchObject({
        structuredContent: { data: ["brief"] },
        content: [{ type: "text", text: '["brief"]' }],
      });
    } finally {
      await client.close();
      await server.close();
    }
  });

  test("--version / --help 不需要 Vault", async () => {
    const c = capture();
    expect(await run(["--version"], c.io)).toBe(0);
    expect(c.out.join("").trim()).toBe(cliPackage.version);
    const h = capture();
    expect(await run(["--help"], h.io)).toBe(0);
    expect(h.out.join("")).toContain("call");
    expect(h.out.join("")).not.toMatch(/\binbox\b/i);
    const removed = capture();
    expect(await run(["inbox", "capture"], removed.io)).toBe(2);
    expect(removed.err.join(" ")).toContain("unknown command");
  });
  test("找不到 Vault → 退出码 3", async () => {
    const c = capture();
    const cwd = process.cwd();
    process.chdir(tmp());
    try {
      expect(await run(["call", "vault.info"], c.io)).toBe(3);
    } finally {
      process.chdir(cwd);
    }
  });
  test("参数错误 → 2", async () => {
    expect(await run(["call", "vault.info", "--input-json", "{bad"], capture().io)).toBe(2);
    expect(await run(["nosuchcommand"], capture().io)).toBe(2);
  });
  test("call 从带 BOM 的 UTF-8 文件发送原 JSON", async () => {
    const dir = tmp();
    const e = await boot({ vaultPath: dir, create: true });
    engines.push(e);
    await allowTools(e, "tasks.create");
    const file = path.join(tmp(), "请求 内容.json");
    writeFileSync(file, `\uFEFF${JSON.stringify({ title: "来自输入文件" })}`);
    const c = capture();
    expect(await run(["call", "tasks.create", "--input-file", file, "--vault", dir, "--json"], c.io)).toBe(0);
    expect(JSON.parse(c.out.join(""))).toMatchObject({ ok: true, data: { title: "来自输入文件" } });
    expect(c.err).toEqual([]);
  });
  test("文件读取、编码、大小和 JSON 错误只输出固定说明，并且在连接前返回 2", async () => {
    const dir = tmp();
    const malformed = path.join(dir, "bad.json");
    const invalidEncoding = path.join(dir, "invalid-utf8.json");
    const oversized = path.join(dir, "large.json");
    const privateMarker = "synthetic-input-error";
    writeFileSync(malformed, `{"fixture":"${privateMarker}"`);
    writeFileSync(invalidEncoding, Buffer.from([0x7b, 0xff, 0x7d]));
    writeFileSync(oversized, "");
    truncateSync(oversized, MAX_BODY_BYTES + 1);
    const cases = [
      [path.join(dir, privateMarker), "无法读取 --input-file 指定的文件"],
      [dir, "--input-file 必须指向普通文件"],
      [invalidEncoding, "--input-file 必须使用 UTF-8 编码"],
      [malformed, "--input-file 不是合法 JSON"],
      [oversized, "--input-file 超过 8 MiB 输入上限"],
    ] as const;
    for (const [file, message] of cases) {
      const c = capture();
      expect(
        await run(
          ["call", "vault.info", "--input-file", file, "--vault", path.join(dir, "missing-vault"), "--json"],
          c.io,
        ),
      ).toBe(2);
      expect(c.out).toEqual([]);
      expect(c.err).toEqual([message]);
    }
  });
  test("call 拒绝同时指定文件和行内输入", async () => {
    const c = capture();
    const file = path.join(tmp(), "missing.json");
    expect(await run(["call", "vault.info", "--input-file", file, "--input-json", "{}", "--json"], c.io)).toBe(2);
    expect(c.out).toEqual([]);
    expect(c.err.join("")).toMatch(/--input-file.*--input-json/);
  });
  test("复用已运行的 Engine：call vault.info --json", async () => {
    const dir = tmp();
    const e = await boot({ vaultPath: dir, create: true });
    engines.push(e);
    await allowTools(e, "vault.info");
    const c = capture();
    expect(await run(["call", "vault.info", "--vault", dir, "--json"], c.io)).toBe(0);
    const parsed = JSON.parse(c.out.join(""));
    expect(parsed).toMatchObject({ ok: true, data: { id: e.vault.id } });
  });
  test("业务错误 → 退出码 1", async () => {
    const dir = tmp();
    const e = await boot({ vaultPath: dir, create: true });
    engines.push(e);
    const c = capture();
    expect(await run(["call", "no.such", "--vault", dir], c.io)).toBe(1);
    expect(c.out.join("")).toContain("CAPABILITY_NOT_FOUND");
  });
  test("同一 Engine 的扩展卸载与复装在目录、CLI 和 HTTP MCP 上一致", async () => {
    const vault = tmp();
    seedPluginPreferences(vault, { mcp: true });
    const e = await boot({ vaultPath: vault, create: true });
    engines.push(e);
    const id = "review-catalog-example";
    const capability = id + ".fixture.read";
    const name = id + "_fixture_read";
    const fixture = (owner: string, claimed: string) => {
      const source = tmp();
      writeFileSync(
        path.join(source, "huhu-plugin.json"),
        JSON.stringify({
          id: owner,
          title: owner,
          description: "",
          version: "1.0.0",
          origin: "external",
          defaultEnabled: true,
          main: "main.mjs",
          contributes: { capabilities: [claimed] },
        }),
      );
      writeFileSync(path.join(source, "main.mjs"), "export function activate() {}\n");
      return source;
    };
    const source = fixture(id, capability);
    const rpc = async (route: string, body: unknown, token = e.rendererToken) => {
      const response = await fetch("http://127.0.0.1:" + e.port + route, {
        method: "POST",
        headers: {
          authorization: "Bearer " + token,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(200);
      return response.json();
    };
    const desktop = async (name: string, input: unknown = {}) =>
      CapabilityResultSchema.parse(
        await rpc("/api/v1/call", { capability: name, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
      );
    const endpoint = `http://127.0.0.1:${e.port}/mcp`;
    const mcpToken = await issueMcpCredential(e);
    let httpSession: string;
    const http = async (method: string, params: unknown = {}) => {
      const response = await mcpRequest(endpoint, mcpToken, mcpRpc(method, params), httpSession);
      expect(response.status).toBe(200);
      return response.json();
    };
    const install = (source: string) => desktop("plugins.install", { source, grants: [] });
    const check = async (availability: string, error: object) => {
      const found = availability !== "not-found";
      const checkError = (actual: { details?: unknown }) => {
        expect.soft(actual).toMatchObject(error);
        if (!found) expect.soft(actual.details).toBeUndefined();
      };
      const checkToolError = (data: unknown) => {
        const reply = CallToolResultSchema.parse(data);
        expect(reply.isError).toBe(true);
        const content = reply.content[0];
        if (content?.type !== "text") throw new Error("MCP 未返回错误文本");
        checkError(HuhuErrorSchema.parse(JSON.parse(content.text)));
      };
      const directory = await desktop("capabilities.list", { includeInactive: true });
      if (!directory.ok) throw new Error(directory.error.message);
      const entry = CapabilityCatalogEntrySchema.array()
        .parse(directory.data)
        .find((entry) => entry.name === capability);
      if (found) expect(entry).toMatchObject({ plugin: id, availability, exposed: false });
      else expect(entry).toBeUndefined();
      expect(await desktop("gateway.check", { capability })).toMatchObject({
        ok: true,
        data: {
          found,
          availability,
          identities: ["cli", "mcp", "http"].map((identity) => ({ identity, allowed: false })),
        },
      });
      const cli = capture();
      expect(await run(["capabilities", "list", "--vault", vault, "--json"], cli.io)).toBe(0);
      expect(JSON.parse(cli.out.join(""))).toMatchObject({ ok: true, data: [] });
      const invocation = capture();
      expect(await run(["call", capability, "--vault", vault, "--json"], invocation.io)).toBe(1);
      const cliReply = CapabilityResultSchema.parse(JSON.parse(invocation.out.join("")));
      if (cliReply.ok) throw new Error("CLI 调用意外成功");
      checkError(cliReply.error);
      expect(await http("tools/list")).toMatchObject({ result: { tools: [] } });
      const httpReply = (await http("tools/call", { name, arguments: {} })) as { result?: unknown };
      if (found) {
        checkToolError(httpReply.result);
      } else {
        expect(httpReply).toMatchObject({
          error: { code: ErrorCode.InvalidParams, data: { ...error, details: { reason: "unknown-entry" } } },
        });
      }
    };
    const missing = { code: "CAPABILITY_NOT_FOUND" };
    const unbound = { ...missing, details: { reason: "handler-missing", plugin: id } };
    {
      expect(await desktop("gateway.mcp.update", { enabled: true })).toMatchObject({ ok: true });
      httpSession = await openMcpSession(endpoint, mcpToken);
      await check("not-found", missing);
      const installed = await install(source);
      if (!installed.ok) throw new Error(installed.error.message);
      const target = pluginUninstallTarget(PluginStatusSchema.parse(installed.data));
      await check("handler-missing", unbound);
      expect(await desktop("plugins.setEnabled", { id, enabled: false })).toMatchObject({ ok: true });
      await check("plugin-disabled", { code: "PLUGIN_DISABLED", details: { plugin: id } });
      expect(await desktop("plugins.uninstall", target)).toMatchObject({ ok: true });
      await check("not-found", missing);
      const conflict = { ok: false, error: { code: "NAME_CONFLICT" } };
      expect.soft(await install(fixture("review-other", capability))).toMatchObject(conflict);
      expect.soft(await install(fixture("review-alias", id + ".fixture_read"))).toMatchObject(conflict);
      await check("not-found", missing);
      expect(await install(source)).toMatchObject({ ok: true });
      expect(await desktop("plugins.setEnabled", { id, enabled: true })).toMatchObject({ ok: true });
      await check("handler-missing", unbound);
    }
  }, 60_000);
  test("无 Engine 时自动启动无界面 Engine，空闲后自行退出", async () => {
    const dir = tmp();
    await (await Vault.open(dir, { create: true })).close();
    process.env["HUHU_ENGINE_ENTRY"] = ENGINE_ENTRY;
    const c = capture();
    // 使用短空闲时间：通过环境变量不可行，这里直接调用 connect 的 idleExitMs
    const { connect } = await import("../src/connect.js");
    const conn = await connect(dir, { idleExitMs: 1500, timeoutMs: 20000 });
    const { discoverCapabilities } = await import("../src/commands/call.js");
    expect(await discoverCapabilities(conn)).toEqual({ ok: true, data: [] });
    void c;
    const v = await Vault.open(dir, { readOnly: true });
    const desc = path.join(v.runtimeDir, "engine.json");
    expect(existsSync(desc)).toBe(true);
    const deadline = Date.now() + 15000;
    while (existsSync(desc) && Date.now() < deadline) await new Promise((r2) => setTimeout(r2, 200));
    expect(existsSync(desc)).toBe(false);
  }, 60000);
  test("S5 CLI 显式转交原始原因，补读版本不替用户确认新增原因", async () => {
    const endpoint = vi
      .spyOn(endpoints, "connectCapabilityEndpoint")
      .mockResolvedValue({ baseUrl: "http://127.0.0.1", token: "fixture" });
    const sent: unknown[] = [];
    const request = vi.spyOn(globalThis, "fetch").mockImplementation(async (_, options) => {
      const body = JSON.parse(String(options?.body));
      sent.push(body);
      return Response.json({ ok: true, data: { version: "current", waitingReasons: ["原项（a）", "新增（c）"] } });
    });
    try {
      const args = ["tasks", "status", "t", "completed", "--confirm-early-completion"];
      expect(await run(args, capture().io)).toBe(2);
      for (const invalid of ["true", "[]", "{", JSON.stringify([""])])
        expect(await run([...args, invalid], capture().io)).toBe(1);
      expect(sent).toEqual([]);
      const reasons = ["原项（a）"];
      expect(await run([...args, JSON.stringify(reasons)], capture().io)).toBe(0);
      expect(sent).toMatchObject([
        { capability: "tasks.read" },
        {
          capability: "tasks.setStatus",
          input: { id: "t", status: "completed", expectedVersion: "current", confirmEarlyCompletion: reasons },
        },
      ]);
      const key = randomUUID();
      expect(
        await run(
          [...args, JSON.stringify(reasons), "--intent-key", key, "--expected-version", "original"],
          capture().io,
        ),
      ).toBe(0);
      expect(sent).toHaveLength(3);
      expect(sent[2]).toMatchObject({
        intentKey: key,
        input: { expectedVersion: "original", confirmEarlyCompletion: reasons },
      });
    } finally {
      request.mockRestore();
      endpoint.mockRestore();
    }
  });
  test("便捷命令：tasks create/status/list、plugins list、capabilities list", async () => {
    const dir = tmp();
    const e = await boot({ vaultPath: dir, create: true });
    engines.push(e);
    const run1 = async (...args: string[]) => {
      const c = capture();
      const code = await run([...args, "--vault", dir, "--json"], c.io);
      return { code, out: JSON.parse(c.out.join("")) as { ok: boolean; data: unknown } };
    };
    const created = await run1("tasks", "create", "--title", "写周报");
    expect(created.code).toBe(1); // 默认不对外开放
    expect((created.out as unknown as { error: { code: string } }).error.code).toBe("CAPABILITY_NOT_EXPOSED");
    expect(await run1("capabilities", "list")).toEqual({ code: 0, out: { ok: true, data: [] } });
    expect((await run1("call", "capabilities.list")).code).toBe(1);
    await allowTools(e, "tasks.create", "tasks.read", "tasks.setStatus", "tasks.list", "plugins.list", "notes.list");
    const create = ["tasks", "create", "--title", "写周报", "--folder", "root", "--intent-key", randomUUID()];
    const created2 = await run1(...create);
    expect(created2.code).toBe(0);
    expect(created2.out.data).toMatchObject({
      type: "human",
      status: "open",
      origin: { kind: "external", caller: "cli" },
    });
    expect(await run1(...create)).toEqual(created2);
    const { id, version } = created2.out.data as { id: string; version: string };
    const complete = ["tasks", "status", id, "completed", "--expected-version", version, "--intent-key", randomUUID()];
    const done = await run1(...complete);
    expect(done.code).toBe(0);
    expect(done.out.data).toMatchObject({ status: "completed", completedAt: expect.any(String) });
    const reopened = await run1("tasks", "status", id, "open");
    expect(reopened.code).toBe(0);
    expect(reopened.out.data).toMatchObject({ id, status: "open", completedAt: null });
    expect(await run1(...complete)).toEqual(done);
    expect(await run1("tasks", "list", "--category", "completed")).toMatchObject({ code: 0, out: { data: [] } });
    const createFolder = async (name: string, parentId: string | null) => {
      const result = await e.dispatcher.call("desktop", {
        capability: "tasks.folders.create",
        input: { name, parentId },
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      });
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error(result.error.message);
      return (result.data as { folder: { id: string } }).folder.id;
    };
    const parent = await createFolder("工作", null);
    const folderId = await createFolder("站点", parent);
    const deploy = await run1("tasks", "create", "--title", "部署清单", "--folder", folderId);
    expect(deploy).toMatchObject({ code: 0, out: { data: { folderId, folderPath: ["工作", "站点"] } } });
    const deployId = (deploy.out.data as { id: string }).id;
    expect(await run1("tasks", "list", "--folder", parent)).toMatchObject({ code: 0, out: { data: [] } });
    expect(
      await run1("tasks", "list", "--folder", parent, "--include-descendants", "--query", "工作 部署"),
    ).toMatchObject({ code: 0, out: { data: [{ title: "部署清单" }] } });
    expect(await run1("tasks", "list", "--folder", "root")).toMatchObject({
      code: 0,
      out: { data: [{ id, folderId: null }] },
    });
    expect(
      await run(
        ["tasks", "create", "--title", "旧参数", "--start-at", "2099-12-02T09:00:00+08:00", "--vault", dir],
        capture().io,
      ),
    ).toBe(2);
    const waiting = await run1(
      "tasks",
      "create",
      "--title",
      "待发布",
      "--prerequisite",
      id,
      "--prerequisite",
      deployId,
    );
    expect(waiting.out.data).not.toHaveProperty("startAt");
    expect(waiting).toMatchObject({
      code: 0,
      out: { data: { readiness: "waiting", prerequisiteIds: [id, deployId].sort() } },
    });
    const waitingId = (waiting.out.data as { id: string }).id;
    expect(await run1("tasks", "list", "--category", "next", "--query", "待发布")).toMatchObject({
      code: 0,
      out: { data: [] },
    });
    expect((await run1("tasks", "status", waitingId, "completed")).code).toBe(1);
    const confirm = ["tasks", "status", waitingId, "completed", "--confirm-early-completion"];
    expect(await run(confirm, capture().io)).toBe(2);
    for (const invalid of ["true", "[]", "{", JSON.stringify(["过期原因"])]) {
      expect((await run1(...confirm, invalid)).code).toBe(1);
    }
    const reasons = (waiting.out.data as { waitingReasons: string[] }).waitingReasons;
    expect(await run1(...confirm, JSON.stringify(reasons))).toMatchObject({
      code: 0,
      out: { data: { status: "completed" } },
    });
    // 不可开放的能力永远不能被网关开放
    const bad = await fetch(`http://127.0.0.1:${e.port}/api/v1/call`, {
      method: "POST",
      headers: { authorization: `Bearer ${e.rendererToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        capability: "gateway.update",
        input: { capability: "access.keys.create", exposed: true },
        requestId: "r",
        idempotencyKey: "key-gw-bad1",
      }),
    });
    expect(((await bad.json()) as { ok: boolean; error: { code: string } }).error.code).toBe("INVALID_INPUT");
    const plugins = await run1("plugins", "list");
    expect(plugins.code).toBe(0);
    expect((plugins.out.data as { id: string }[]).map((p) => p.id)).toEqual(
      expect.arrayContaining(["tasks", "notes", "safe"]),
    );
    const caps = await run1("capabilities", "list");
    expect((caps.out.data as { name: string }[]).map((c) => c.name)).not.toContain("safe.accounts.reveal");
    // Agent 指南：打开 Vault 时自动安装两个自带技能；`huhu --skill` 不需要 Vault
    await vi.waitFor(() =>
      expect(existsSync(path.join(dir, ".agents/skills/huhu-guide/references/mcp.md"))).toBe(true),
    );
    expect(existsSync(path.join(dir, ".agents/skills/huhu-dev/assets/meeting-notes/main.mjs"))).toBe(true);
    const lines: string[] = [];
    expect(await run(["--skill"], { out: (l) => lines.push(l), err: () => undefined })).toBe(0);
    expect(lines.join("\n")).toContain("HUHU Vault 操作指南");
    expect(lines.join("\n")).not.toContain("--start-at");
    for (const flag of [
      "--folder <folderId|root>",
      "--prerequisite <id>",
      "--confirm-early-completion <json>",
      "huhu.dev/intent-key",
    ])
      expect(lines.join("\n")).toContain(flag);
    expect((caps.out.data as { name: string }[]).some((c) => c.name.startsWith("inbox."))).toBe(false);
    expect((await run1("tasks", "list", "--status", "open", "--tag", "周报")).code).toBe(0);
    expect((await run1("notes", "list")).code).toBe(0);
  });
  test("旧服务命令已移除，停用 HTTP MCP 后普通 CLI 仍可读取 Vault", async () => {
    const dir = tmp();
    seedPluginPreferences(dir, { mcp: true });
    const e = await boot({ vaultPath: dir, create: true });
    engines.push(e);
    const endpoint = `http://127.0.0.1:${e.port}/mcp`;
    const token = await issueMcpCredential(e);
    const legacy = capture();
    expect(await run(["mcp", "--vault", dir], legacy.io)).toBe(2);
    expect(legacy.err.join(" ")).toContain("unknown command");
    await setMcp(e, true);
    const session = await openMcpSession(endpoint, token);
    expect(await (await mcpRequest(endpoint, token, mcpRpc("tools/list"), session)).json()).toMatchObject({
      result: { tools: [] },
    });
    await allowTools(e, "vault.info");
    expect(await (await mcpRequest(endpoint, token, mcpRpc("tools/list"), session)).json()).toMatchObject({
      result: { tools: [{ name: "vault_info" }] },
    });
    await setMcp(e, false);
    expect((await mcpRequest(endpoint, token, mcpRpc("tools/list"), session)).status).toBe(404);
    const cli = capture();
    expect(await run(["call", "vault.info", "--vault", dir, "--json"], cli.io)).toBe(0);
    await setMcp(e, true);
    const fresh = await openMcpSession(endpoint, token);
    writeFileSync(path.join(dir, ".huhu/gateway/tool-access.json"), "{invalid");
    expect(await (await mcpRequest(endpoint, token, mcpRpc("tools/list"), fresh)).json()).toMatchObject({
      result: { tools: [] },
    });
    expect(
      await (
        await mcpRequest(endpoint, token, mcpRpc("tools/call", { name: "vault_info", arguments: {} }), fresh)
      ).json(),
    ).toMatchObject({ result: { isError: true } });
  });

  test(
    "ACC-PL-06 MCP：只列出对外开放的能力；调用经 Dispatcher 授权；safe 能力不出现；资源可读",
    async () => {
      const dir = tmp();
      seedPluginPreferences(dir, { mcp: true, safe: true });
      const e = await boot({ vaultPath: dir, create: true });
      engines.push(e);
      await allowTools(e, "vault.info", "tasks.list", "vault.indexEntries", "notes.list", "notes.read", "notes.create");
      await setMcp(e, true);
      const endpoint = `http://127.0.0.1:${e.port}/mcp`;
      const token = await issueMcpCredential(e);
      const client = new Client({ name: "t", version: "1" });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(endpoint), {
          requestInit: { headers: { authorization: `Bearer ${token}` } },
        }),
      );
      const tools = (await client.listTools()).tools.map((t) => t.name);
      expect(tools).toEqual(expect.arrayContaining(["vault_info", "tasks_list"]));
      expect(tools).not.toContain("safe_items_reveal");
      expect(tools).not.toContain("tasks_create"); // 默认不对外
      const info = await client.callTool({ name: "vault_info", arguments: {} });
      expect(JSON.parse((info.content as { text: string }[])[0]?.text ?? "{}")).toMatchObject({ id: e.vault.id });
      expect(info.structuredContent).toMatchObject({ data: { id: e.vault.id } });
      const arrayTool = { name: "tasks_list", arguments: {} };
      const array = await client.callTool(arrayTool);
      expect(array.structuredContent).toEqual({ data: [] });
      const denied = await client.callTool({ name: "tasks_create", arguments: { title: "x" } });
      expect(denied.isError).toBe(true);
      expect(tools.some((name) => name.startsWith("inbox_"))).toBe(false);
      expect(tools).toContain("notes_create");
      expect(await client.callTool({ name: "notes_create", arguments: { name: "来自 MCP" } })).toMatchObject({
        structuredContent: { data: { path: "来自 MCP.md", id: expect.any(String) } },
      });
      const res = await client.readResource({ uri: "huhu://vault/summary" });
      expect(JSON.parse((res.contents[0] as { text: string }).text)).toMatchObject({ id: e.vault.id });
      // 最近笔记、笔记模板与提示词（ACC-PL-05：资源/模板/提示词都经同一授权）
      writeFileSync(path.join(dir, "最近.md"), "# 最近\n\n正文内容\n");
      await vi.waitFor(async () => {
        const recent = JSON.parse(
          ((await client.readResource({ uri: "huhu://notes/recent" })).contents[0] as { text: string }).text,
        ) as { path: string }[];
        expect(recent.map((r) => r.path)).toContain("最近.md");
      });
      const tpl = await client.listResourceTemplates();
      expect(tpl.resourceTemplates.map((t) => t.uriTemplate)).toContain("huhu://notes/{id}");
      const byPath = await client.readResource({ uri: `huhu://notes/${encodeURIComponent("最近.md")}` });
      expect((byPath.contents[0] as { text: string }).text).toContain("正文内容");
      expect((await client.listPrompts()).prompts.map((p) => p.name)).toEqual(
        expect.arrayContaining(["daily-review", "knowledge-synthesis"]),
      );
      const prompt = await client.getPrompt({ name: "knowledge-synthesis", arguments: { topic: "发布" } });
      const guidance = JSON.stringify(prompt.messages);
      for (const term of [
        "发布",
        "tools/list",
        "contractVersion=2",
        "knowledge_context_check",
        "view=auto",
        "limit=5",
        "knowledge_read",
        "只读流程不调用 knowledge_cite",
      ])
        expect(guidance).toContain(term);
      expect(guidance).not.toContain("vault_search");
      await expect(client.getPrompt({ name: "knowledge-synthesis", arguments: {} })).rejects.toThrow();
      await client.close();
    },
    process.platform === "win32" ? 20_000 : 5_000,
  );
});
