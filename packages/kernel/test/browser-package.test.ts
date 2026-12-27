import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { unzipSync } from "fflate";
import { assert, expect, test } from "vitest";
import { CapabilityRegistry } from "../src/capabilities/define.js";
import { registerPackageCapabilities } from "../src/capabilities/package.js";
import type { WebSessionPrincipal } from "../src/server/web-sessions.js";
import { publicTransferFixture } from "./fixtures/public-transfer.js";

test("Web 数据包经同一 Vault 导出、独占领取并从服务器或本机恢复", async () => {
  const f = await publicTransferFixture();
  const first = await f.login();
  const second = await f.login();
  const viewers = [first.principal, second.principal];
  const registry = new CapabilityRegistry();
  registerPackageCapabilities(registry, f.vault, {
    browserTransfers: {
      principal: (caller, subject) =>
        viewers.find((entry) => entry.caller === caller && entry.subject === subject) ?? null,
      async dispatch(caller, req, signal, subject) {
        assert(typeof subject === "string" && signal && req.idempotencyKey);
        expect(req.capability).toBe("vault.browserPackage.restore");
        const restore = registry.get(req.capability)!;
        const data = await restore.handler(
          { caller, subject, signal, requestId: req.requestId, idempotencyKey: req.idempotencyKey },
          restore.input.parse(req.input),
        );
        return { ok: true, data };
      },
      issue: (transfer) => f.handles.issue(transfer),
    },
  });
  const call = async <T>(suffix: string, input: unknown, actor: WebSessionPrincipal = first.principal): Promise<T> => {
    const capability = registry.get("vault.browserPackage." + suffix)!;
    return (await capability.handler(
      { caller: actor.caller, subject: actor.subject, requestId: randomUUID(), signal: actor.signal },
      capability.input.parse(input),
    )) as T;
  };
  writeFileSync(path.join(f.vault.root, "联验.md"), "联验普通文档");
  const runtime = path.join(f.vault.root, ".huhu", "automations");
  mkdirSync(runtime, { recursive: true });
  const database = path.join(runtime, "automations.sqlite");
  const sqlite = new DatabaseSync(database);
  try {
    sqlite.exec(
      "PRAGMA journal_mode=DELETE; CREATE TABLE proof(value INTEGER); BEGIN IMMEDIATE; INSERT INTO proof VALUES (1)",
    );
    expect(existsSync(database + "-journal")).toBe(true);

    await expect(call("save", { filename: "../断开.zip" })).rejects.toThrow();
    const saved = await call<{ path: string }>("save", { filename: "主机数据.zip" });
    const local = await call<{ handle: string; size: number }>("download", { filename: "本机数据.zip" });
    const downloadPath = "/api/v1/transfers/" + local.handle;
    expect((await f.request(downloadPath, { headers: { cookie: second.cookie } })).status).toBe(404);
    const response = await f.request(downloadPath, { headers: { cookie: first.cookie } });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-length")).toBe(String(local.size));
    const binary = await response.arrayBuffer();
    expect((await f.request(downloadPath, { headers: { cookie: first.cookie } })).status).toBe(404);
    for (const archive of [unzipSync(new Uint8Array(binary)), unzipSync(readFileSync(saved.path))]) {
      expect(Object.keys(archive).filter((name) => name.includes("automations.sqlite"))).toEqual([]);
      expect(Buffer.from(archive["huhu-package.json"]!).toString("utf8")).not.toContain("automations.sqlite");
      expect(Buffer.from(archive["联验.md"]!).toString("utf8")).toBe("联验普通文档");
    }
    const [choice] = await call<{ filename: string; version: string }[]>("list", {}, second.principal);
    expect(choice?.filename).toBe("主机数据.zip");
    await expect(
      call("restore", { filename: "主机数据.zip", version: "stale", restoreName: "副本" }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    const controller = new AbortController();
    const restoring = call(
      "restore",
      { filename: choice!.filename, version: choice!.version, restoreName: "取消副本" },
      { ...first.principal, signal: controller.signal },
    );
    controller.abort();
    await expect(restoring).rejects.toMatchObject({ name: "AbortError" });
    expect(existsSync(path.join(path.dirname(saved.path), "取消副本"))).toBe(false);
    const server = await call<{ targetDir: string }>("restore", {
      filename: choice!.filename,
      version: choice!.version,
      restoreName: "服务器副本",
    });
    const upload = await call<{ handle: string }>("upload", {
      filename: "本机数据.zip",
      bytes: binary.byteLength,
      restoreName: "上传副本",
    });
    const received = await f.request("/api/v1/transfers/" + upload.handle, {
      method: "PUT",
      headers: { origin: f.origin, cookie: first.cookie, "content-type": "application/octet-stream" },
      body: binary,
    });
    const receipt = (await received.json()) as { ok: boolean; data: { targetDir: string } };
    expect(receipt.ok).toBe(true);
    for (const destination of [server.targetDir, receipt.data.targetDir]) {
      expect(readFileSync(path.join(destination, "联验.md"), "utf8")).toBe("联验普通文档");
      expect(existsSync(path.join(destination, ".huhu", "automations", "automations.sqlite"))).toBe(false);
    }
    expect(readdirSync(f.stagingRoot)).toEqual([]);
    await expect(
      call("restore", { filename: choice!.filename, version: choice!.version, restoreName: "服务器副本" }),
    ).rejects.toThrow("恢复目标已存在");
    const folder = path.dirname(path.dirname(saved.path));
    const abandoned = await call<{ handle: string }>("download", { filename: "未领取数据.zip" });
    expect(readdirSync(folder).some((name) => name.startsWith(".download-"))).toBe(true);
    expect(
      (await f.request("/api/v1/session", { method: "DELETE", headers: { origin: f.origin, cookie: first.cookie } }))
        .status,
    ).toBe(204);
    expect(
      (await f.request("/api/v1/transfers/" + abandoned.handle, { headers: { cookie: second.cookie } })).status,
    ).toBe(404);
    expect(readdirSync(folder).some((name) => name.startsWith(".download-"))).toBe(false);
    expect(existsSync(database + "-journal")).toBe(true);
  } finally {
    sqlite.close();
  }
});
