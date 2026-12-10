import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { chromium, expect, test } from "@playwright/test";
import { z } from "zod";
import { AccessKeyCreateResultSchema, CapabilityResultSchema, PublicHostStatusSchema, WebBootstrapSchema } from "../../../packages/contracts/src/index.js";
import { engineControlSocket, engineEndpointPath, probeEngine, readEngineEndpoint } from "../../../packages/vault/src/engine-endpoint.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";

test.use({ trace: "off", screenshot: "off", video: "off" });
const root = path.resolve(import.meta.dirname, "../../..");
const version: string = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
const packageName = `HUHU-${version}-server-linux-amd64`;
const Ready = z.strictObject({ type: z.literal("ready"), pid: z.int().positive(), vaultId: z.string(), addresses: z.array(z.url()).nonempty() });
const Created = AccessKeyCreateResultSchema.extend({ url: z.url().optional() });

async function start(executable: string, env: NodeJS.ProcessEnv, vault: string, args: string[]) {
  const child = spawn(executable, ["serve", "--vault", vault, ...args], { env, cwd: env.HOME, stdio: ["ignore", "pipe", "pipe"] });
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
  const scratch = mkdtempSync(path.join(tmpdir(), "hh-pkg-"));
  const archive = process.env.HUHU_SERVER_ARCHIVE ?? path.join(root, "apps/server/dist", packageName + ".tar.gz");
  const prefix = path.join(scratch, packageName);
  const executable = path.join(prefix, "bin/huhu");
  const vault = path.join(scratch, "vault");
  const state = path.join(scratch, "state");
  const env = { PATH: "/usr/bin:/bin", HOME: path.join(scratch, "home"), LANG: "C.UTF-8", HUHU_STATE_DIR: state };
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
    expect(cli("--version").stdout.trim()).toBe(version);
    expect(cli("--skill").status).toBe(0);
    for (const file of ["lib/huhu-agent-pty", "lib/protected-launch-helper.cjs", "licenses/agent-pty"]) expect(existsSync(path.join(prefix, file))).toBe(false);
    for (const file of ["bin/node", "knowledge-vector/linux-x64/vec0.so"]) {
      const elf = readFileSync(path.join(prefix, file));
      expect(elf.subarray(1, 4).toString()).toBe("ELF");
      expect(elf.readUInt16LE(18)).toBe(62);
    }
    expect(cli("serve", "--vault", vault, "--listen", "127.0.0.1:0").status).toBe(1);
    expect(cli("host", "init-credentials").status).toBe(0);
    expect(statSync(path.join(state, "credential-root.key")).mode & 0o777).toBe(0o600);
    expect(cli("host", "init-credentials").status).toBe(1);

    host = await start(executable, env, vault, ["--listen", "127.0.0.1:0"]);
    expect(Object.keys(host.ready).sort()).toEqual(["addresses", "pid", "type", "vaultId"]);
    expect(host.ready.pid).toBe(host.pid);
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
    const bootstrap = WebBootstrapSchema.parse(await (await fetch(base + "/api/v1/bootstrap", { headers: { cookie } })).json());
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
    const preview = (await call(localBase, owner, "gateway.policy.preview", { changes })) as { revision: number; catalogRevision: string };
    await call(localBase, owner, "gateway.policy.update", { changes, expectedRevision: preview.revision, catalogRevision: preview.catalogRevision });
    const mcp = base + "/mcp";
    const handle = await openMcpSession(mcp, tool.token);
    const directory = await (await mcpRequest(mcp, tool.token, mcpRpc("tools/list"), handle)).json();
    expect(directory.result.tools.map((entry: { name: string }) => entry.name)).toContain("vault_info");
    const invocation = await (await mcpRequest(mcp, tool.token, mcpRpc("tools/call", { name: "vault_info", arguments: {} }), handle)).json();
    expect(invocation.result.isError).not.toBe(true);
    expect(JSON.stringify(invocation.result)).toContain(bootstrap.vaultId);
    await browser.close();
    browser = undefined;
    const socket = engineControlSocket(descriptor.endpoint.rootBinding);
    expect(await host.stop()).toBe(0);
    host = undefined;
    for (const file of [engineEndpointPath(vault), path.join(vault, ".huhu/writer.lock"), socket]) expect(existsSync(file)).toBe(false);
    host = await start(executable, env, vault, []);
    const resumed = host.ready.addresses[0]!;
    expect(host.ready.vaultId).toBe(bootstrap.vaultId);
    expect((await fetch(resumed + "/api/v1/bootstrap", { headers: { cookie } })).status).toBe(401);
    expect((await fetch(resumed + "/api/v1/session", { method: "POST", headers: { origin: resumed, authorization: "Bearer " + web.token } })).status).toBe(204);
    expect(result("access", "revoke", tool.id).revoked).toBe(true);
    expect(await host.stop()).toBe(0);
    host = undefined;
  } finally {
    try {
      await browser?.close();
    } finally {
      await host?.stop();
      rmSync(scratch, { recursive: true, force: true });
    }
  }
});
