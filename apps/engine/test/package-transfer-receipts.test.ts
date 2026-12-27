import { fixtureEntry, writeWebFixture } from "../../../packages/kernel/test/fixtures/web-assets.js";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AccessKeyCreateResult, CapabilityResult, PublicHostStatus } from "@huhu/contracts";
import { assert, expect, test } from "vitest";
import { boot } from "../src/boot.js";

function data<T>(result: CapabilityResult<unknown>): T {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.data as T;
}

test("Web 数据包只按原意图回读落盘结果，上传句柄不是导入成功回执", { timeout: 60000 }, async () => {
  using fixture = mkdtempDisposableSync(path.join(tmpdir(), "huhu-package-receipts-"));
  const vaultPath = path.join(fixture.path, "vault");
  const webAssetsDir = path.join(fixture.path, "web");
  mkdirSync(vaultPath);
  mkdirSync(webAssetsDir);
  writeWebFixture(webAssetsDir, fixtureEntry("Huhu"));
  writeFileSync(path.join(vaultPath, "sample.md"), "local fixture");
  const engine = await boot({ vaultPath, webAssetsDir, create: true });
  try {
    const desktop = async <T>(capability: string, input: object) =>
      data<T>(
        await engine.dispatcher.call("desktop", {
          capability,
          input,
          requestId: randomUUID(),
          idempotencyKey: randomUUID(),
        }),
      );
    const host = await desktop<PublicHostStatus>("host.configure", { enabled: true, bind: "127.0.0.1", port: 0 });
    assert(host.state === "running");
    const origin = `http://127.0.0.1:${host.port}`;
    const key = await desktop<AccessKeyCreateResult>("access.keys.create", { purpose: "web", name: "知识导出测试" });
    const login = await fetch(origin + "/api/v1/session", {
      method: "POST",
      headers: { origin, authorization: "Bearer " + key.token },
    });
    expect(login.status).toBe(204);
    const headers = { origin, cookie: login.headers.get("set-cookie")!.split(";")[0]! };

    const call = async <T>(suffix: string, input: object, intentKey?: string): Promise<T> => {
      const result = await fetch(origin + "/api/v1/call", {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({
          capability: "vault.browserPackage." + suffix,
          input,
          requestId: randomUUID(),
          idempotencyKey: intentKey ?? randomUUID(),
          intentKey,
        }),
      });
      return data<T>((await result.json()) as CapabilityResult<unknown>);
    };
    const lookup = async (suffix: string, intentKey: string, owner = headers) => {
      const query = new URLSearchParams({ capability: "vault.browserPackage." + suffix, intentKey });
      const result = await fetch(origin + "/api/v1/operations?" + query, { headers: owner });
      return (await result.json()) as CapabilityResult<unknown>;
    };
    const archive = { filename: "transfer.zip" };
    const saving = randomUUID();
    const saved = await call<{ path: string; sha256: string }>("save", archive, saving);
    expect(await lookup("save", saving)).toMatchObject({
      ok: true,
      data: { state: "completed", result: { ok: true, data: saved } },
    });
    const [item] = await call<{ filename: string; version: string }[]>("list", {});
    assert(item);
    const source = { filename: item.filename, version: item.version, restoreName: "server-copy" };
    const restoring = randomUUID();
    const copy = await call<{ targetDir: string }>("restore", source, restoring);
    expect(await lookup("restore", restoring)).toMatchObject({
      ok: true,
      data: { state: "completed", result: { ok: true, data: copy } },
    });
    expect(await call("restore", source, restoring)).toEqual(copy);
    const bytes = readFileSync(saved.path);
    const incomplete = await call<{ handle: string }>("upload", {
      ...archive,
      bytes: bytes.length,
      restoreName: "incomplete",
    });
    const rejected = await fetch(origin + "/api/v1/transfers/" + incomplete.handle, {
      method: "PUT",
      headers: { ...headers, "content-type": "application/octet-stream" },
      body: bytes.subarray(1),
    });
    expect(rejected.status).toBe(400);
    expect(await lookup("restore", incomplete.handle)).toMatchObject({
      ok: true,
      data: { state: "failed", result: { ok: false, error: { code: "INVALID_INPUT" } } },
    });
    expect(existsSync(path.join(path.dirname(saved.path), "incomplete"))).toBe(false);
    const { handle } = await call<{ handle: string }>("upload", {
      ...archive,
      bytes: bytes.length,
      restoreName: "uploaded-copy",
    });
    expect(await lookup("restore", handle)).toMatchObject({ ok: false });
    const put = () =>
      fetch(origin + "/api/v1/transfers/" + handle, {
        method: "PUT",
        headers: { ...headers, "content-type": "application/octet-stream" },
        body: bytes,
      });
    // Discard the reply, as when the connection is lost after publishing the folder.
    const response = await put();
    expect(response.status).toBe(200);
    await response.body?.cancel();
    const receipt = data<{ state: string; result: CapabilityResult<unknown> }>(await lookup("restore", handle));
    expect(receipt.state).toBe("completed");
    const restored = data<{ targetDir: string }>(receipt.result);
    expect(path.basename(restored.targetDir)).toBe("uploaded-copy");
    expect(readFileSync(path.join(restored.targetDir, "sample.md"), "utf8")).toBe("local fixture");
    expect((await put()).status).toBe(404);
    const otherKey = await desktop<AccessKeyCreateResult>("access.keys.create", { purpose: "web", name: "独立主体" });
    const other = await fetch(origin + "/api/v1/session", {
      method: "POST",
      headers: { origin, authorization: "Bearer " + otherKey.token },
    });
    expect(other.status).toBe(204);
    expect(
      await lookup("restore", handle, { origin, cookie: other.headers.get("set-cookie")!.split(";")[0]! }),
    ).toMatchObject({ ok: false });
  } finally {
    await engine.shutdown();
  }
});
