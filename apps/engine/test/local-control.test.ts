import { randomUUID } from "node:crypto";
import { request } from "node:http";
import path from "node:path";
import { tmpdir } from "node:os";
import { errors } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { startLocalControl } from "../src/local-control.js";

vi.mock("@huhu/vault", () => ({ engineControlSocket: (binding: string) => binding }));
test("本机控制通道返回 400 和 409 标准信封", async () => {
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
  const send = (method: string) =>
    new Promise<{ status: number | undefined; body: unknown }>((resolve, reject) => {
      const req = request(
        {
          socketPath,
          method,
          path: "/access/keys",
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
      req.end(method === "POST" ? "{}" : undefined);
    });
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
