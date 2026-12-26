import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { expect, test as base } from "@playwright/test";
import { z } from "zod";
import {
  AccessKeyCreateResultSchema,
  CapabilityResultSchema,
  PublicHostStatusSchema,
} from "../../../packages/contracts/src/index.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const project = path.resolve(import.meta.dirname, "../../..");
const cliEntry = path.join(project, "apps/cli/src/bin.ts");
const cli = ["--import", createRequire(cliEntry).resolve("tsx"), cliEntry];
type Output = { code: number; stdout: string; stderr: string };
function runCli(env: NodeJS.ProcessEnv, args: string[]) {
  return new Promise<Output>((resolve, reject) => {
    execFile(process.execPath, [...cli, ...args], { env, cwd: project, timeout: 20_000 }, (error, stdout, stderr) => {
      if (error && typeof error.code !== "number") return reject(new Error("CLI 未能正常退出"));
      resolve({ code: typeof error?.code === "number" ? error.code : 0, stdout, stderr });
    });
  });
}
function json(output: Output) {
  if (output.code !== 0) throw new Error("CLI 未成功：" + output.code);
  return JSON.parse(output.stdout);
}

async function startResident(vault: string, env: NodeJS.ProcessEnv) {
  const args = ["serve", "--vault", vault, "--listen", "127.0.0.2:0"];
  const child = spawn(process.execPath, [...cli, ...args], { env, cwd: project, stdio: ["ignore", "pipe", "pipe"] });
  const exit = once(child, "close");
  child.stderr.resume();
  const lines = createInterface({ input: child.stdout });
  const deadline = setTimeout(() => child.kill("SIGKILL"), 30_000);
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    const timeout = setTimeout(() => child.kill("SIGKILL"), 10_000);
    try {
      return (await exit)[0];
    } finally {
      clearTimeout(timeout);
    }
  }
  try {
    for await (const line of lines) {
      if (!line.startsWith("{")) continue;
      const ready = JSON.parse(line);
      if (ready.type !== "ready") continue;
      expect(ready.pid).toBe(child.pid);
      return { stop, pid: ready.pid as number, vaultId: ready.vaultId as string };
    }
    throw new Error("前台服务退出时仍未报告 ready");
  } catch (error) {
    await stop();
    throw error;
  } finally {
    clearTimeout(deadline);
    lines.close();
    child.stdout.resume();
  }
}

async function fixture(directory: string) {
  const vault = path.join(directory, "vault");
  const home = path.join(directory, "home");
  mkdirSync(vault);
  mkdirSync(home, { mode: 0o700 });
  const env = {
    HOME: home,
    PATH: process.env.PATH,
    LANG: "C.UTF-8",
    HUHU_STATE_DIR: path.join(directory, "state"),
    HUHU_WEB_ASSETS_DIR: path.join(project, "apps/web/dist"),
  };
  expect(existsSync(env.HUHU_STATE_DIR)).toBe(false);
  const service = await startResident(vault, env);
  const local = async (...args: string[]) => json(await runCli(env, [...args, "--vault", vault, "--json"]));
  try {
    expect(statSync(env.HUHU_STATE_DIR).mode & 0o777).toBe(0o700);
    const status = PublicHostStatusSchema.parse(await local("host", "status"));
    if (status.state !== "running") throw new Error("本机控制端没有看到已启动的公开监听");
    const origin = status.addresses[0]!.url;
    const issue = async (purpose: "web" | "tool") =>
      AccessKeyCreateResultSchema.extend({ url: z.url().optional() }).parse(
        await local("access", "create", "--name", purpose, "--purpose", purpose),
      );
    const remote = (key: string | undefined, args: string[], target = origin) =>
      runCli({ ...env, ...(key && { HUHU_ACCESS_KEY: key }) }, [...args, "--engine", target, "--json"]);
    return { ...service, vault, origin, local, issue, remote, env };
  } catch (error) {
    await service.stop();
    throw error;
  }
}

const test = base.extend<{ resident: Awaited<ReturnType<typeof fixture>> }>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright requires fixture dependency destructuring.
  resident: async ({}, use) => {
    const dir = mkdtempSync(path.join(tmpdir(), "huhu-headless-e2e-"));
    try {
      const resident = await fixture(dir);
      try {
        await use(resident);
      } finally {
        expect(await resident.stop()).toBe(0);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
});
test.skip(process.platform !== "linux", "Linux 前台服务");
test.use({ trace: "off", screenshot: "off", video: "off" });
test.setTimeout(120_000);

test("同一 writer 和两种 Key", async ({ resident }) => {
  const { vault, env, origin, issue, local } = resident;
  expect(await local("access", "list")).toEqual([]);
  expect((await fetch(origin + "/access/keys")).status).toBe(404);
  const desktop = await openApp({ HUHU_VAULT: vault });
  try {
    await engineReady(desktop.page);
    expect(await desktop.page.evaluate(async () => (await window.huhuHost.engine()).vaultId)).toBe(resident.vaultId);
    expect(await local("engine", "status")).toMatchObject({ mode: "resident", pid: resident.pid });
    const duplicate = await runCli(env, ["serve", "--vault", vault, "--listen", "127.0.0.2:0"]);
    expect(duplicate.code).toBe(1);
    expect(duplicate.stdout.includes('"type":"ready"')).toBe(false);
    const [web, tool] = await Promise.all([issue("web"), issue("tool")]);
    expect(new URL(web.url!).hash === "#key=" + web.token).toBe(true);
    const keys = await call<{ id: string; purpose: string }[]>(desktop.page, "access.keys.list", {});
    expect(keys.map(({ id }) => id).sort()).toEqual([web.id, tool.id].sort());
    expect(keys.every((key) => !("token" in key))).toBe(true);
    const login = () =>
      fetch(origin + "/api/v1/session", { method: "POST", headers: { origin, authorization: "Bearer " + web.token } });
    expect((await login()).status).toBe(204);
    expect(await local("access", "revoke", web.id)).toEqual({ revoked: true });
    expect((await login()).status).toBe(401);
  } finally {
    await desktop.close();
  }
  expect(await local("engine", "status")).toMatchObject({ mode: "resident", pid: resident.pid });
  expect(await local("host", "configure", "--disable")).toMatchObject({ state: "stopped", reason: "disabled" });
  expect(await local("host", "configure", "--enable")).toMatchObject({ state: "running" });

  const incomplete = path.join(path.dirname(vault), "missing-assets-vault");
  mkdirSync(incomplete);
  const failed = await runCli({ ...env, HUHU_WEB_ASSETS_DIR: path.join(path.dirname(vault), "absent-web") }, [
    "serve",
    "--vault",
    incomplete,
    "--listen",
    "127.0.0.2:0",
  ]);
  expect(failed.code).toBe(1);
  expect(failed.stdout.includes('"type":"ready"')).toBe(false);
  expect(existsSync(path.join(incomplete, ".huhu", "writer.lock"))).toBe(false);
  expect(json(await runCli(env, ["engine", "status", "--vault", incomplete, "--json"]))).toEqual({ state: "stopped" });
});

test("远程 CLI 的回执与重定向", async ({ resident }) => {
  const capability = "tasks.create";
  const desktop = await openApp({ HUHU_VAULT: resident.vault });
  try {
    await engineReady(desktop.page);
    await call(desktop.page, "gateway.update", { capability, exposed: true });
  } finally {
    await desktop.close();
  }
  const { token } = await resident.issue("tool");
  const intent = randomUUID();
  const args = [
    "call",
    capability,
    "--intent-key",
    intent,
    "--input-json",
    JSON.stringify({ type: "human", title: "CLI 回执验证" }),
  ];
  const accepted = CapabilityResultSchema.parse(json(await resident.remote(token, args)));
  if (!accepted.ok || !accepted.opId) throw new Error("任务创建未返回操作回执");
  expect(json(await resident.remote(token, args))).toEqual(accepted);
  expect(json(await resident.remote(token, ["operation", accepted.opId]))).toMatchObject({
    ok: true,
    data: { operationId: accepted.opId, state: "completed", result: accepted },
  });
  expect((await resident.remote(undefined, ["capabilities", "list"])).code).toBe(3);
  const web = await resident.issue("web");
  const rejected = await resident.remote(web.token, ["capabilities", "list"]);
  expect(rejected.code).toBe(1);
  expect(JSON.parse(rejected.stdout)).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });

  let hits = 0;
  const destination = createServer((_req, res) => {
    hits++;
    res.writeHead(204).end();
  });
  destination.listen(0, "127.0.0.2");
  await once(destination, "listening");
  try {
    const address = destination.address();
    if (!address || typeof address === "string") throw new Error("目标端口不可用");
    const redirect = createServer((_req, res) =>
      res.writeHead(307, { location: "http://127.0.0.2:" + address.port }).end(),
    );
    redirect.listen(0, "127.0.0.2");
    await once(redirect, "listening");
    try {
      const source = redirect.address();
      if (!source || typeof source === "string") throw new Error("重定向端口不可用");
      expect((await resident.remote(token, ["capabilities", "list"], "http://127.0.0.2:" + source.port)).code).toBe(3);
      expect(hits).toBe(0);
    } finally {
      await new Promise<void>((done) => redirect.close(() => done()));
    }
  } finally {
    await new Promise<void>((done) => destination.close(() => done()));
  }
});
