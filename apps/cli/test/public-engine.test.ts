import { fixtureEntry, writeWebFixture } from "../../../packages/kernel/test/fixtures/web-assets.js";
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createServer as createTlsServer } from "node:https";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CapabilityResultSchema } from "@huhu/contracts";
import {
  CapabilityRegistry,
  Dispatcher,
  GatewayAudit,
  GatewayTokens,
  IdempotencyStore,
  OperationReceipts,
  PublicHostConfigService,
  TokenTable,
  WebSessions,
  bearerFrom,
  createPublicCapabilityHttpHandler,
  createPublicHostHttpHandler,
  createPublicWebSessionHttp,
  defineCapability,
  type PublicHostStatus,
  type WebSessionGeneration,
} from "@huhu/kernel";
import { Vault, endpointRootBinding } from "@huhu/vault";
import { expect, onTestFinished, test } from "vitest";
import { z } from "zod";
import { closeHttp, listenHttp } from "../../../packages/kernel/src/server/listen-http.js";

const cliRequire = createRequire(import.meta.url);
const tsx = pathToFileURL(cliRequire.resolve("tsx")).href;
const bin = path.resolve(import.meta.dirname, "../src/bin.ts");
const capability = "fixture.write";
const hiddenCapability = "fixture.hidden";
const transferId = "fixture-transfer";
const bytes = Buffer.from("远程 CLI 文件");
const digest = createHash("sha256").update(bytes).digest("hex");

function cli(
  cwd: string,
  args: string[],
  credentials: { accessKey?: string; cliToken?: string; caFile?: string } = {},
) {
  const env = { ...process.env };
  delete env["HUHU_ACCESS_KEY"];
  delete env["HUHU_CLI_TOKEN"];
  if (credentials.accessKey !== undefined) env["HUHU_ACCESS_KEY"] = credentials.accessKey;
  if (credentials.cliToken !== undefined) env["HUHU_CLI_TOKEN"] = credentials.cliToken;
  if (credentials.caFile !== undefined) env["NODE_EXTRA_CA_CERTS"] = credentials.caFile;
  return new Promise<{ code: number; out: string; err: string }>((resolve, reject) => {
    execFile(process.execPath, ["--import", tsx, bin, ...args], { cwd, env, timeout: 10_000 }, (error, out, err) => {
      const code = error ? error.code : 0;
      if (typeof code !== "number") return reject(new Error(`CLI 进程没有正常退出（${code ?? error?.signal}）`));
      resolve({ code, out, err });
    });
  });
}

function noCredentials(result: { out: string; err: string }, ...values: string[]) {
  expect(values.some((value) => `${result.out}${result.err}`.includes(value))).toBe(false);
}

async function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-cli-public-"));
  const assetRoot = path.join(root, "web");
  const client = path.join(root, "client");
  const vaultRoot = path.join(root, "vault");
  for (const directory of [assetRoot, client, vaultRoot]) mkdirSync(directory);
  writeWebFixture(assetRoot, fixtureEntry("Fixture workbench"));
  const vault = await Vault.open(vaultRoot, { create: true });
  const vaultInstance = JSON.stringify([vault.id, endpointRootBinding(vault.root)]);
  let publicHost: PublicHostConfigService | undefined;
  let sessionStore: WebSessions | undefined;
  onTestFinished(async () => {
    try {
      await publicHost?.close();
    } finally {
      try {
        sessionStore?.close();
        await vault.close();
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  });
  const tokens = new TokenTable();
  const keys = new GatewayTokens(path.join(vault.stateDir, "gateways.json"), tokens);
  const tool = keys.create({ name: "CLI Tool fixture", purpose: "tool" }).token;
  const web = keys.create({ name: "CLI Web fixture", purpose: "web" }).token;
  const privateToken = tokens.issue("cli");
  const sessions = new WebSessions({
    vaultId: vault.id,
    vaultInstance,
    authenticateKey: (bearer) => keys.authenticateKey(bearer),
    policy: {
      ttlMs: 20_000,
      maxSessionsPerKey: 2,
      maxSessions: 4,
      failuresPerAddress: { attempts: 3, windowMs: 2_000 },
      failuresGlobal: { attempts: 6, windowMs: 1_000 },
    },
  });
  sessionStore = sessions;
  const registry = new CapabilityRegistry();
  let writes = 0;
  registry.register(
    defineCapability({
      name: capability,
      plugin: "fixture",
      scope: "write",
      input: z.object({ value: z.string() }),
      output: z.object({ value: z.string(), count: z.number() }),
      exposable: true,
      defaultExposed: false,
      idempotency: "durable",
      externalIntentRequired: true,
      handler: (_context, input) => ({ value: input.value, count: ++writes }),
    }),
  );
  registry.register(
    defineCapability({
      name: hiddenCapability,
      plugin: "fixture",
      scope: "read",
      input: z.object({}),
      output: z.string(),
      exposable: true,
      defaultExposed: false,
      handler: () => "unexposed",
    }),
  );
  const transfers: { name: string; input: unknown }[] = [];
  const upload = { transferId, maxBytes: 1024, chunkBytes: 128 };
  const replies = {
    "ssh.transfers.upload.start": { ...upload, offset: 0 },
    "ssh.transfers.upload.chunk": { ...upload, offset: bytes.length },
    "ssh.transfers.upload.complete": { transferId, size: bytes.length, sha256: digest },
    "ssh.sftp.download": {
      dataBase64: bytes.toString("base64"),
      size: bytes.length,
      nextOffset: bytes.length,
      revision: digest,
      sha256: digest,
      eof: true,
      fileSha256: digest,
    },
    "ssh.transfers.upload.cancel": { cancelled: true },
  };
  for (const [name, reply] of Object.entries(replies)) {
    registry.register(
      defineCapability({
        name,
        plugin: "ssh",
        scope: name === "ssh.sftp.download" ? "read" : "write",
        input: z.unknown(),
        output: z.unknown(),
        exposable: true,
        defaultExposed: false,
        handler: (_context, input) => {
          transfers.push({ name, input });
          return reply;
        },
      }),
    );
  }
  const choices = Object.fromEntries([capability, ...Object.keys(replies)].map((name) => [name, true]));
  const dispatcher = new Dispatcher({
    registry,
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    operations: {
      ledger: new OperationReceipts(path.join(vault.runtimeDir, "fixture-operations.ndjson")),
      vaultInstance,
    },
    isPluginEnabled: () => true,
    toolAccess: () => ({ state: "ready", revision: 0, choices }),
    grantedPermissions: () => [],
    pluginOrigin: () => "external",
  });
  const requests: { path: string | undefined; auth: "tool" | "private" | "other" }[] = [];
  let redirect: string | undefined;
  let sessionGeneration: WebSessionGeneration | undefined;
  const webSessions = createPublicWebSessionHttp({
    vaultInstance,
    generation: (id) => (sessionGeneration?.generation === id ? sessionGeneration : undefined),
    dispatcher,
    hostVersion: "fixture-host",
    webVersion: "fixture-web",
  });
  const capabilities = createPublicCapabilityHttpHandler({ dispatcher, tokens, webSessions });
  const publicRoutes = (hostStatus: () => PublicHostStatus) =>
    createPublicHostHttpHandler({
      assetRoot,
      hostStatus,
      enginePhase: () => "ready",
      webSessions,
      handlers: {
        capabilities(req, res, ingress) {
          const bearer = bearerFrom(req.headers.authorization);
          requests.push({
            path: req.url,
            auth: bearer === tool ? "tool" : bearer === privateToken ? "private" : "other",
          });
          if (redirect) return res.writeHead(307, { location: redirect }).end();
          capabilities(req, res, ingress);
        },
      },
    });
  const service = new PublicHostConfigService(vault, {
    assetRoot,
    handler: publicRoutes((): PublicHostStatus => service.status()),
    onBound(_server, id) {
      const generation = sessions.openGeneration(id);
      sessionGeneration = generation;
      return () => {
        generation.close();
        sessionGeneration = undefined;
      };
    },
  });
  publicHost = service;
  const config = { enabled: true, bind: "127.0.0.1", port: 0 };
  const first = await service.start("required", config);
  if (first.state !== "running") throw new Error("Public Host did not start");
  const origin = `http://localhost:${first.port}`;
  expect((await service.configure({ ...config, port: first.port, publicOrigin: origin })).state).toBe("running");
  const run = async (args: string[], accessKey?: string) => {
    const result = await cli(client, [...args, "--engine", origin, "--json"], {
      ...(accessKey !== undefined && { accessKey }),
      cliToken: privateToken,
    });
    noCredentials(result, tool, web, privateToken);
    return result;
  };
  return {
    client,
    origin,
    tool,
    web,
    privateToken,
    publicRoutes,
    hostStatus: () => service.status(),
    requests,
    transfers,
    run,
    setRedirect: (target: string) => {
      redirect = target;
    },
  };
}

function value(result: Awaited<ReturnType<typeof cli>>) {
  expect(result.err).toBe("");
  return CapabilityResultSchema.parse(JSON.parse(result.out));
}

test("公开 call、operation 和 capabilities 走真实 CLI 并保留原持久回执和 Tool 权限", { timeout: 25_000 }, async () => {
  const { run, tool, requests } = await fixture();
  const discovered = await run(["capabilities", "list"], tool);
  expect(discovered.code).toBe(0);
  expect(value(discovered)).toMatchObject({
    ok: true,
    data: expect.arrayContaining([expect.objectContaining({ name: capability, durableIntent: true })]),
  });
  expect(discovered.out.includes(hiddenCapability)).toBe(false);

  const intent = randomUUID();
  const call = ["call", capability, "--input-json", '{"value":"retained"}', "--intent-key", intent];
  const first = await run(call, tool);
  expect(first.code).toBe(0);
  const accepted = value(first);
  if (!accepted.ok || !accepted.opId) throw new Error("Expected an operation receipt");
  expect(accepted.data).toEqual({ value: "retained", count: 1 });
  const retry = await run(call, tool);
  expect(retry.code).toBe(0);
  expect(value(retry)).toEqual(accepted);
  for (const lookup of [[accepted.opId], ["--capability", capability, "--intent-key", intent]]) {
    const operation = await run(["operation", ...lookup], tool);
    expect(operation.code).toBe(0);
    expect(value(operation)).toMatchObject({
      ok: true,
      data: { operationId: accepted.opId, state: "completed", result: accepted },
    });
  }
  const hidden = await run(["call", hiddenCapability], tool);
  expect(hidden.code).toBe(1);
  expect(value(hidden)).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  expect(requests.every(({ auth }) => auth === "tool")).toBe(true);
  expect(requests.map(({ path }) => path?.split("?", 1)[0])).toEqual([
    "/api/v1/capabilities",
    "/api/v1/call",
    "/api/v1/call",
    "/api/v1/operations",
    "/api/v1/operations",
    "/api/v1/call",
  ]);
});

test("SSH 上传、下载和取消沿同一公开入口传输分块、摘要和回执", { timeout: 25_000 }, async () => {
  const { client, run, tool, transfers, requests } = await fixture();
  const session = "fixture-file-session";
  const source = "source.bin";
  const destination = "destination.bin";
  const remote = "/home/fixture/remote.bin";
  const intent = randomUUID();
  writeFileSync(path.join(client, source), bytes);

  const uploaded = await run(["ssh", "upload", source, remote, "--session", session, "--intent-key", intent], tool);
  expect(uploaded.code).toBe(0);
  expect(value(uploaded)).toEqual({ ok: true, data: { transferId, size: bytes.length, sha256: digest } });
  const downloaded = await run(["ssh", "download", remote, destination, "--session", session], tool);
  expect(downloaded.code).toBe(0);
  expect(value(downloaded)).toMatchObject({ ok: true, data: { size: bytes.length, sha256: digest } });
  expect(await readFile(path.join(client, destination))).toEqual(bytes);
  const cancelled = await run(["ssh", "cancel-upload", transferId], tool);
  expect(cancelled.code).toBe(0);
  expect(value(cancelled)).toMatchObject({ ok: true, data: { cancelled: true } });
  expect(transfers).toMatchObject([
    {
      name: "ssh.transfers.upload.start",
      input: {
        fileSessionId: session,
        remotePath: remote,
        intentKey: intent,
        size: bytes.length,
        sourceSha256: digest,
      },
    },
    {
      name: "ssh.transfers.upload.chunk",
      input: { transferId, offset: 0, dataBase64: bytes.toString("base64"), sha256: digest },
    },
    { name: "ssh.transfers.upload.complete", input: { transferId, size: bytes.length, sha256: digest } },
    { name: "ssh.sftp.download", input: { fileSessionId: session, remotePath: remote, offset: 0 } },
    { name: "ssh.transfers.upload.cancel", input: { transferId } },
  ]);
  expect(requests.every(({ auth }) => auth === "tool")).toBe(true);
});

test("公开入口缺 Key 不联网，拒绝错误用途或失效 Key 后不尝试本机 token", { timeout: 25_000 }, async () => {
  const { run, web, origin, requests } = await fixture();
  const args = ["capabilities", "list"];
  const missing = await run(args);
  expect(missing).toMatchObject({ code: 3, out: "", err: expect.stringContaining("HUHU_ACCESS_KEY") });
  expect(requests).toEqual([]);
  for (const rejected of [web, randomUUID()]) {
    const result = await run(args, rejected);
    noCredentials(result, rejected);
    expect(result.code).toBe(1);
    expect(value(result)).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED", message: "未授权" } });
  }
  expect(requests.map(({ auth }) => auth)).toEqual(["other", "other"]);
  const login = await fetch(`${origin}/api/v1/session`, {
    method: "POST",
    headers: { origin, authorization: `Bearer ${web}` },
    signal: AbortSignal.timeout(3_000),
  });
  expect(login.status).toBe(204);
  expect(login.headers.has("set-cookie")).toBe(true);
});

test("重定向后的另一个受控 origin 没有收到请求，原回环隧道只读取私有 token", { timeout: 25_000 }, async () => {
  const { run, tool, client, privateToken, requests, setRedirect } = await fixture();
  let hits = 0;
  let tunnelAuthorized = false;
  const target = createServer((req, res) => {
    hits++;
    tunnelAuthorized = bearerFrom(req.headers.authorization) === privateToken;
    res.writeHead(tunnelAuthorized ? 200 : 401, { "content-type": "application/json" }).end(
      tunnelAuthorized
        ? "[]"
        : JSON.stringify({
            ok: false,
            error: {
              code: "PERMISSION_DENIED",
              message: "未授权",
              retryable: false,
              details: { outcome: "rejected" },
            },
          }),
    );
  });
  const { port } = await listenHttp(target, "127.0.0.1", 0);
  onTestFinished(() => closeHttp(target));
  const tunnel = `http://127.0.0.1:${port}`;
  setRedirect(`${tunnel}/api/v1/capabilities`);
  for (const args of [
    ["capabilities", "list"],
    ["call", hiddenCapability],
  ]) {
    const refused = await run(args, tool);
    expect(refused).toMatchObject({ code: 3, out: "", err: expect.stringContaining("无法连接 Engine") });
  }
  expect(requests.map(({ auth }) => auth)).toEqual(["tool", "tool"]);
  expect(hits).toBe(0);

  const args = ["capabilities", "list", "--engine", tunnel, "--json"];
  const missing = await cli(client, args, { accessKey: tool });
  expect(missing).toMatchObject({ code: 3, out: "", err: expect.stringContaining("HUHU_CLI_TOKEN") });
  expect(hits).toBe(0);
  const legacy = await cli(client, args, { accessKey: tool, cliToken: privateToken });
  noCredentials(legacy, tool, privateToken);
  expect(legacy.code).toBe(0);
  expect(value(legacy)).toEqual({ ok: true, data: [] });
  expect(hits).toBe(1);
  expect(tunnelAuthorized).toBe(true);
});

test("HTTPS 即使使用 127.0.0.1 也按公开 origin 读取 Tool Key", { timeout: 15_000 }, async () => {
  const { client, tool, privateToken, publicRoutes, hostStatus } = await fixture();
  const tlsFixtures = path.resolve(import.meta.dirname, "../../../plugins/mail/test/fixtures");
  const cert = path.join(tlsFixtures, "loopback-cert.pem");
  let publicOrigin: string | undefined;
  const handler = publicRoutes(() => {
    const host = hostStatus();
    return host.state === "running" && publicOrigin
      ? { ...host, publicOrigin }
      : { requested: null, state: "starting" };
  });
  const target = createTlsServer(
    { cert: readFileSync(cert), key: readFileSync(path.join(tlsFixtures, "loopback-key.pem")) },
    handler,
  );
  const { port } = await listenHttp(target, "127.0.0.1", 0);
  publicOrigin = `https://127.0.0.1:${port}`;
  onTestFinished(() => closeHttp(target));
  const result = await cli(client, ["capabilities", "list", "--engine", publicOrigin, "--json"], {
    accessKey: tool,
    cliToken: privateToken,
    caFile: cert,
  });
  noCredentials(result, tool, privateToken);
  expect(result.code).toBe(0);
  expect(value(result)).toMatchObject({
    ok: true,
    data: expect.arrayContaining([expect.objectContaining({ name: capability })]),
  });
});

test("六个实际命令的帮助显示两种凭据，Commander 拒绝同时选择 Vault 和公开 origin", { timeout: 25_000 }, async () => {
  const { client, origin, tool, requests } = await fixture();
  for (const command of [
    ["call"],
    ["operation"],
    ["capabilities", "list"],
    ["ssh", "upload"],
    ["ssh", "download"],
    ["ssh", "cancel-upload"],
  ]) {
    const help = await cli(client, [...command, "--help"]);
    expect(help.code).toBe(0);
    for (const option of ["--engine <origin>", "HUHU_ACCESS_KEY", "HUHU_CLI_TOKEN"]) expect(help.out).toContain(option);
  }
  const invalid = await cli(client, ["call", capability, "--engine", origin, "--vault", client], { accessKey: tool });
  expect(invalid).toMatchObject({ code: 2, out: "", err: expect.stringContaining("--vault") });
  const invalidOrigins = ["/api/v1/call", "/.", "?", "#"].map((suffix) => origin + suffix);
  invalidOrigins.push(origin.replace("://", "://user:password@"), origin.replace("http:", "ftp:"));
  for (const invalidOrigin of invalidOrigins) {
    const result = await cli(client, ["capabilities", "list", "--engine", invalidOrigin], { accessKey: tool });
    expect(result).toMatchObject({ code: 3, out: "", err: expect.stringContaining("HTTP(S) 根 origin") });
  }
  expect(requests).toEqual([]);
});
