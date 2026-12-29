import { randomUUID } from "node:crypto";
import { request } from "node:http";
import path from "node:path";
import { tmpdir } from "node:os";
import { errors } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { startLocalControl } from "../src/local-control.js";

vi.mock("@huhu/vault", () => ({ engineControlSocket: (binding: string) => binding }));
function fixture() {
  const instance = randomUUID();
  const socketPath =
    process.platform === "win32" ? "\\\\.\\pipe\\huhu-" + instance : path.join(tmpdir(), "huhu-" + instance + ".sock");
  const endpoint = {
    instance,
    rootBinding: socketPath,
    cliToken: "test",
    pid: 1,
    port: 1234,
    vaultId: "v",
    startedAt: "now",
    mode: "temporary" as const,
  };
  const send = (method: string, pathname = "/access/keys") =>
    new Promise<{ status: number | undefined; body: unknown }>((resolve, reject) => {
      const req = request(
        {
          socketPath,
          method,
          path: pathname,
          headers: {
            authorization: "Bearer test",
            "x-huhu-engine-instance": instance,
            "content-type": "application/json",
          },
        },
        (res) => {
          let data = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            data += chunk;
          });
          res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
        },
      );
      req.on("error", reject);
      req.end(method === "POST" && pathname === "/access/keys" ? "{}" : undefined);
    });
  return { endpoint, send };
}

test("本机控制通道返回 400 和 409 标准信封", async () => {
  const { endpoint, send } = fixture();
  const conflict = errors.versionConflict("current");
  const fail = () => {
    throw conflict;
  };
  const stop = await startLocalControl(
    endpoint,
    "renderer",
    () => {},
    async () => {},
    { keys: { list: fail, create: fail, revoke: fail }, host: { status: fail, configure: fail } },
  );
  try {
    expect(await send("POST")).toMatchObject({
      status: 400,
      body: { ok: false, error: { code: "INVALID_INPUT", retryable: false } },
    });
    expect(await send("GET")).toEqual({ status: 409, body: { ok: false, error: conflict.toJSON() } });
  } finally {
    await stop();
  }
});

test.each(["success", "failed", "stop"])("本机重连必须等技能同步，失败或关停不返回渲染令牌 %s", async (scenario) => {
  const { endpoint, send } = fixture();
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started!: () => void;
  const entered = new Promise<void>((resolve) => {
    started = resolve;
  });
  const shutdown = vi.fn();
  const sync = vi.fn(async () => {
    started();
    await pending;
    if (scenario === "failed") throw new Error("synthetic failure");
  });
  const close = await startLocalControl(endpoint, "renderer", shutdown, sync);
  const { cliToken: _token, ...status } = endpoint;
  const received = vi.fn();
  const response = send("POST", "/attach").then((reply) => {
    received();
    return reply;
  });
  try {
    expect(await Promise.race([entered.then(() => "sync"), response.then(() => "response")])).toBe("sync");
    // A round trip on the same server lets an early response reach the client.
    expect(await send("GET", "/status")).toEqual({ status: 200, body: { status } });
    expect(received).not.toHaveBeenCalled();
    if (scenario === "stop") expect(await send("POST", "/stop")).toEqual({ status: 200, body: { status } });
    release();
    const reply = await response;
    if (scenario === "success") {
      expect(reply).toEqual({ status: 200, body: { status, rendererToken: "renderer" } });
    } else {
      expect(reply.status).toBe(503);
      expect(reply.body).toMatchObject({
        ok: false,
        error: { code: scenario === "failed" ? "INTERNAL" : errors.engineClosing().code },
      });
      expect(reply.body).not.toHaveProperty("rendererToken");
      expect(reply.body).not.toHaveProperty("status");
    }
    if (scenario === "stop") {
      expect(shutdown).toHaveBeenCalledOnce();
      expect(await send("POST", "/attach")).toEqual({
        status: 503,
        body: { ok: false, error: errors.engineClosing().toJSON() },
      });
    } else expect(shutdown).not.toHaveBeenCalled();
    expect(sync).toHaveBeenCalledOnce();
  } finally {
    release();
    await close();
    await Promise.allSettled([response]);
  }
});
