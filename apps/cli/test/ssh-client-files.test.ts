import { seedPluginPreferences } from "../../engine/test/fixtures/plugin-preferences.js";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CapabilityResult } from "@huhu/contracts";
import { boot } from "@huhu/engine";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, test } from "vitest";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import type { PublicProbeStatus } from "../../../plugins/ssh/src/engine/public-probes.js";

const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

type Invoke = <T = unknown>(capability: string, input?: object) => Promise<CapabilityResult<T>>;
type Probe = ReturnType<typeof PublicProbeStatus.parse>;

function data<T>(result: CapabilityResult<T>): T {
  if (!result.ok) throw new Error(result.error.code + ": " + result.error.message);
  return result.data;
}

function startCli(root: string, endpoint: string, token: string, args: string[], input?: object) {
  const entry = path.resolve(import.meta.dirname, "../src/bin.ts");
  const processArgs = [
    "--import",
    pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href,
    entry,
    ...args,
    "--engine",
    endpoint,
    "--json",
    ...(input ? ["--input-file", "-"] : []),
  ];
  const child = spawn(process.execPath, processArgs, {
    cwd: root,
    env: { ...process.env, HUHU_CLI_TOKEN: token },
    stdio: ["pipe", "pipe", "pipe"],
    timeout: 20_000,
  });
  let out = "";
  let errors = "";
  child.stdout.setEncoding("utf8").on("data", (text) => (out += text));
  child.stderr.setEncoding("utf8").on("data", (text) => (errors += text));
  child.stdin.end(input ? JSON.stringify(input) : undefined);
  const done = new Promise<{ code: number | null; signal: NodeJS.Signals | null; out: string; errors: string }>(
    (resolve, reject) => {
      child.once("error", reject);
      child.once("close", (code, signal) => resolve({ code, signal, out, errors }));
    },
  );
  return { child, done };
}

async function cli(...args: Parameters<typeof startCli>) {
  const { code, signal, out, errors } = await startCli(...args).done;
  try {
    return { code, signal, value: JSON.parse(out) as CapabilityResult<unknown>, errors };
  } catch {
    throw new Error("CLI did not return a structured result, exit: " + code + ", stderr: " + errors);
  }
}

test("SSH client files use the CLI process file system and MCP bounded blocks", { timeout: 90_000 }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-ssh-client-files-"));
  const vaultPath = path.join(root, "engine");
  const device = path.join(root, "device");
  const clientRoot = path.join(root, "cli-client");
  await Promise.all([mkdir(vaultPath), mkdir(device), mkdir(clientRoot)]);
  const password = randomUUID();
  let mutateOffset: ((offset: number) => void) | undefined;
  const remote = await startFakeSsh({
    password,
    waitReadFile: (name, offset) => {
      if (name.endsWith("/CLI 验收.bin")) mutateOffset?.(offset);
      return undefined;
    },
  });
  seedPluginPreferences(vaultPath, { ssh: true, mcp: true });
  const engine = await boot({
    vaultPath,
    desktopUserData: device,
    moduleCredentialProtection: new TestProtection(device),
    create: true,
  });
  const endpoint = "http://127.0.0.1:" + engine.port;
  const sdk = new Client({ name: "ssh-client-fixture", version: "1" });
  const second = new Client({ name: "ssh-unrelated-session-fixture", version: "1" });
  try {
    const caller =
      (token: string): Invoke =>
      async <T>(capability: string, input: object = {}) => {
        const response = await fetch(endpoint + "/api/v1/call", {
          method: "POST",
          headers: { authorization: "Bearer " + token, "content-type": "application/json" },
          body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
        });
        return (await response.json()) as CapabilityResult<T>;
      };
    const desktop = caller(engine.rendererToken);
    const cliApi = caller(engine.cliToken);
    const { hostId } = data(
      await desktop<{ hostId: string }>("ssh.hosts.configure", {
        name: "Synthetic SSH file destination",
        host: "127.0.0.1",
        port: remote.port,
        user: "fixture",
        authKind: "password",
        expectedRevision: null,
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [{ purpose: "password", action: "replace", value: password }],
      }),
    );
    const names = [
      "ssh.resources.host.get",
      "ssh.connect",
      "ssh.resources.connection.get",
      "ssh.resources.trust.decide",
      "ssh.disconnect",
      "ssh.fileSessions.open",
      "ssh.fileSessions.close",
      "ssh.sftp.download",
      "ssh.transfers.upload.start",
      "ssh.transfers.upload.chunk",
      "ssh.transfers.upload.complete",
      "ssh.transfers.upload.cancel",
    ];
    const changes = names.map((capability) => ({ capability, exposed: true }));
    const resources = { "ssh.hosts": [hostId] };
    const draft = data(
      await desktop<{ revision: number; catalogRevision: string }>("gateway.policy.preview", { changes, resources }),
    );
    data(
      await desktop("gateway.policy.update", {
        changes,
        resources,
        expectedRevision: draft.revision,
        catalogRevision: draft.catalogRevision,
      }),
    );

    async function openFileSession(invoke: Invoke) {
      const { routeRevision } = data(await invoke<{ routeRevision: string }>("ssh.resources.host.get", { hostId }));
      const route = { hostId, routeRevision };
      const { attemptId } = data(
        await invoke<{ attemptId: string }>("ssh.connect", { ...route, intentKey: randomUUID() }),
      );
      const connection = { ...route, attemptId };
      const read = async () => data(await invoke<Probe>("ssh.resources.connection.get", { hostId, attemptId }));
      await expect.poll(async () => ["waiting", "connected"].includes((await read()).state)).toBe(true);
      const state = await read();
      if (state.state === "waiting")
        data(await invoke("ssh.resources.trust.decide", { ...connection, ...state.prompt, accept: true }));
      await expect.poll(async () => (await read()).state).toBe("connected");
      const { fileSessionId } = data(
        await invoke<{ fileSessionId: string }>("ssh.fileSessions.open", { ...connection, intentKey: randomUUID() }),
      );
      return { fileSessionId, connection };
    }

    // The CLI starts in a separate workspace and never opens the Engine's Vault.
    const list = await cli(clientRoot, endpoint, engine.cliToken, ["capabilities", "list"]);
    expect(list).toMatchObject({
      code: 0,
      value: { data: expect.arrayContaining(names.map((name) => expect.objectContaining({ name }))) },
    });
    const local = await openFileSession(cliApi);
    const remotePath = "/home/test/CLI 验收.bin";
    const payload = Buffer.alloc(2 * 1024 * 1024 + 11, 233);
    payload.writeUInt32BE(0x00ff0110, payload.length - 4);
    const file = path.join(clientRoot, "源 文件.bin");
    await writeFile(file, payload);
    const start = {
      fileSessionId: local.fileSessionId,
      remotePath,
      size: payload.length,
      intentKey: randomUUID(),
      sourceSha256: sha(payload),
    };
    const { transferId, chunkBytes } = data(
      await cliApi<{ transferId: string; chunkBytes: number }>("ssh.transfers.upload.start", start),
    );
    const first = payload.subarray(0, chunkBytes);
    const block = { transferId, offset: 0, dataBase64: first.toString("base64"), sha256: sha(first) };
    const receipt = await cliApi("ssh.transfers.upload.chunk", block);
    expect(await cliApi("ssh.transfers.upload.chunk", block)).toEqual(receipt);
    expect(data(receipt)).toMatchObject({ offset: chunkBytes });
    const altered = Buffer.from(payload);
    altered[altered.length - 1] = 9;
    await writeFile(file, altered);
    const args = [
      "ssh",
      "upload",
      "源 文件.bin",
      remotePath,
      "--session",
      local.fileSessionId,
      "--intent-key",
      start.intentKey,
    ];
    expect(await cli(clientRoot, endpoint, engine.cliToken, args)).toMatchObject({
      code: 1,
      value: { ok: false, error: { code: "IDEMPOTENCY_MISMATCH" } },
    });
    expect(remote.fs.files.has(remotePath)).toBe(false);
    await writeFile(file, payload);
    const uploaded = await cli(clientRoot, endpoint, engine.cliToken, args);
    expect(uploaded).toMatchObject({
      code: 0,
      value: { ok: true, data: { transferId, sha256: sha(payload), size: payload.length } },
    });
    expect(sha(remote.fs.files.get(remotePath)!)).toBe(sha(payload));
    const download = ["ssh", "download", remotePath, "客户端 回读.bin", "--session", local.fileSessionId];
    expect(await cli(clientRoot, endpoint, engine.cliToken, download)).toMatchObject({
      code: 0,
      value: { ok: true, data: { sha256: sha(payload), size: payload.length } },
    });
    expect(sha(await readFile(path.join(clientRoot, "客户端 回读.bin")))).toBe(sha(payload));
    expect(await cli(clientRoot, endpoint, engine.cliToken, download)).toMatchObject({
      code: 1,
      value: { ok: false, error: { code: "NAME_CONFLICT" } },
    });
    const fixedTimestamp = 1_701_234_567;
    remote.fs.timestamps.set(remotePath, fixedTimestamp);
    let sameMetadataMutation = false;
    mutateOffset = (offset) => {
      if (offset < chunkBytes) return;
      mutateOffset = undefined;
      sameMetadataMutation = true;
      remote.fs.files.set(remotePath, Buffer.alloc(payload.length, 52));
    };
    const changed = await cli(clientRoot, endpoint, engine.cliToken, [...download, "--overwrite"]);
    expect(sameMetadataMutation).toBe(true);
    expect(changed).toMatchObject({
      code: 1,
      value: { ok: false, error: { code: "VERSION_CONFLICT", message: expect.stringContaining("整文件摘要不符") } },
    });
    expect(await readFile(path.join(clientRoot, "客户端 回读.bin"))).toEqual(payload);
    expect((await readdir(clientRoot)).some((name) => name.startsWith(".huhu-download-"))).toBe(false);

    const cancel = { ...start, remotePath: "/home/test/cancelled.bin", intentKey: randomUUID() };
    const cancelled = data(await cliApi<{ transferId: string }>("ssh.transfers.upload.start", cancel));
    data(await cliApi("ssh.transfers.upload.chunk", { ...block, transferId: cancelled.transferId }));
    expect(
      await cli(clientRoot, endpoint, engine.cliToken, ["ssh", "cancel-upload", cancelled.transferId]),
    ).toMatchObject({ code: 0, value: { ok: true, data: { cancelled: true } } });
    expect(remote.fs.files.has(cancel.remotePath)).toBe(false);

    data(await desktop("gateway.mcp.update", { enabled: true }));
    const { token } = data(
      await desktop<{ token: string }>("access.keys.create", { purpose: "tool", name: "SSH SDK fixture" }),
    );
    const transport = () =>
      new StreamableHTTPClientTransport(new URL(endpoint + "/mcp"), {
        requestInit: { headers: { authorization: "Bearer " + token } },
      });
    await sdk.connect(transport());
    await second.connect(transport());
    const named = (id: string) => id.replaceAll(".", "_");
    expect((await sdk.listTools()).tools).toEqual(
      expect.arrayContaining(names.map((name) => expect.objectContaining({ name: named(name) }))),
    );
    const mcp =
      (client: Client): Invoke =>
      async <T>(capability: string, input: object = {}) => {
        const result = await client.callTool({ name: named(capability), arguments: input as Record<string, unknown> });
        if (!result.isError) return { ok: true, data: (result.structuredContent as { data: T }).data };
        const error = (result.content as { text: string }[])[0]!;
        return { ok: false, error: JSON.parse(error.text) };
      };
    const invoke = mcp(sdk);
    const mcpFiles = await openFileSession(invoke);
    const mcpPath = "/home/test/MCP 验收.bin";
    const mcpStart = { ...start, fileSessionId: mcpFiles.fileSessionId, remotePath: mcpPath, intentKey: randomUUID() };
    const upload = data(
      await invoke<{ transferId: string; chunkBytes: number }>("ssh.transfers.upload.start", mcpStart),
    );
    expect(await mcp(second)("ssh.transfers.upload.chunk", { ...block, transferId: upload.transferId })).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    });
    for (let offset = 0; offset < payload.length; offset += upload.chunkBytes) {
      const bytes = payload.subarray(offset, offset + upload.chunkBytes);
      const input = { transferId: upload.transferId, offset, dataBase64: bytes.toString("base64"), sha256: sha(bytes) };
      expect(data(await invoke("ssh.transfers.upload.chunk", input))).toMatchObject({ offset: offset + bytes.length });
    }
    expect(
      data(
        await invoke("ssh.transfers.upload.complete", {
          transferId: upload.transferId,
          size: payload.length,
          sha256: sha(payload),
        }),
      ),
    ).toMatchObject({ sha256: sha(payload) });
    const whole = createHash("sha256");
    let expectedRevision: string | undefined;
    let offset = 0;
    let fileSha256: string | undefined;
    while (true) {
      const page = data(
        await invoke<{
          dataBase64: string;
          size: number;
          sha256: string;
          revision: string;
          nextOffset: number;
          eof: boolean;
          fileSha256?: string;
        }>("ssh.sftp.download", {
          fileSessionId: mcpFiles.fileSessionId,
          remotePath: mcpPath,
          offset,
          transferId: randomUUID(),
          ...(expectedRevision && { expectedRevision }),
        }),
      );
      const bytes = Buffer.from(page.dataBase64, "base64");
      expect(bytes.length).toBeLessThanOrEqual(upload.chunkBytes);
      expect(page).toMatchObject({ size: bytes.length, sha256: sha(bytes), nextOffset: offset + bytes.length });
      whole.update(bytes);
      expectedRevision = page.revision;
      offset = page.nextOffset;
      if (page.eof) {
        fileSha256 = page.fileSha256;
        break;
      }
    }
    expect(fileSha256).toBe(sha(payload));
    expect(whole.digest("hex")).toBe(fileSha256);
    const empty = "/home/test/empty-download.bin";
    remote.fs.files.set(empty, Buffer.alloc(0));
    expect(
      data(
        await invoke("ssh.sftp.download", {
          fileSessionId: mcpFiles.fileSessionId,
          remotePath: empty,
          transferId: randomUUID(),
        }),
      ),
    ).toMatchObject({
      eof: true,
      size: 0,
      dataBase64: "",
      fileSha256: sha(Buffer.alloc(0)),
    });
    const askEnginePath = {
      fileSessionId: mcpFiles.fileSessionId,
      remotePath: mcpPath,
      localPath: path.join(vaultPath, "private-test.bin"),
    };
    expect(await invoke("ssh.sftp.download", askEnginePath)).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    await expect(readFile(askEnginePath.localPath)).rejects.toMatchObject({ code: "ENOENT" });
    data(await invoke("ssh.fileSessions.close", { fileSessionId: mcpFiles.fileSessionId, intentKey: randomUUID() }));
    data(await invoke("ssh.disconnect", mcpFiles.connection));
    data(await cliApi("ssh.fileSessions.close", { fileSessionId: local.fileSessionId, intentKey: randomUUID() }));
    data(await cliApi("ssh.disconnect", local.connection));
  } finally {
    await Promise.all([sdk.close(), second.close()]);
    await engine.shutdown();
    await remote.close();
    await rm(root, { recursive: true, force: true });
  }
});

test.skipIf(process.platform !== "linux")(
  "SSH download handles SIGINT while fetching a second page and removes staged bytes before exit",
  { timeout: 25_000 },
  async () => {
    const root = await mkdtemp(path.join(tmpdir(), "huhu-ssh-sigint-"));
    const target = path.join(root, "destination");
    const original = Buffer.from("keep the same destination");
    let sawRequest!: () => void;
    let sawDisconnect!: () => void;
    const requested = new Promise<void>((resolve) => {
      sawRequest = resolve;
    });
    const disconnected = new Promise<void>((resolve) => {
      sawDisconnect = resolve;
    });
    const endpoint = createServer((request, response) => {
      void (async () => {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const { input } = JSON.parse(Buffer.concat(chunks).toString());
        if (input.offset !== 0) {
          response.once("close", sawDisconnect);
          sawRequest();
          return;
        }
        const chunk = Buffer.alloc(256 * 1024, 76);
        response.setHeader("Content-Type", "application/json");
        response.end(
          JSON.stringify({
            ok: true,
            data: {
              dataBase64: chunk.toString("base64"),
              size: chunk.length,
              nextOffset: chunk.length,
              eof: false,
              revision: "a".repeat(64),
              sha256: sha(chunk),
            },
          }),
        );
      })().catch((error: unknown) => response.destroy(error instanceof Error ? error : undefined));
    });
    let running: ReturnType<typeof startCli> | undefined;
    try {
      await writeFile(target, original);
      endpoint.listen(0, "127.0.0.1");
      await once(endpoint, "listening");
      const address = endpoint.address();
      if (!address || typeof address === "string") throw new Error("Missing fixture port");
      running = startCli(root, "http://127.0.0.1:" + address.port, "only-fixture", [
        "ssh",
        "download",
        "/remote.bin",
        target,
        "--session",
        randomUUID(),
        "--overwrite",
      ]);
      await Promise.race([
        requested,
        running.done.then(() => {
          throw new Error("CLI exited before requesting the held page");
        }),
      ]);
      const staging = (await readdir(root)).find((name) => name.startsWith(".huhu-download-"));
      expect(staging).toBeDefined();
      expect((await readFile(path.join(root, staging!, "download"))).length).toBe(256 * 1024);
      expect(running.child.kill("SIGINT")).toBe(true);
      const outcome = await running.done;
      expect(await readdir(root)).toEqual(["destination"]);
      expect(await readFile(target)).toEqual(original);
      expect(outcome).toMatchObject({ code: 130, signal: null });
      expect(JSON.parse(outcome.out)).toMatchObject({
        ok: false,
        error: { message: expect.stringContaining("下载已取消") },
      });
      await disconnected;
    } finally {
      running?.child.kill();
      endpoint.closeAllConnections();
      await new Promise<void>((resolve) => endpoint.close(() => resolve()));
      await running?.done.catch(() => undefined);
      await rm(root, { recursive: true, force: true });
    }
  },
);
