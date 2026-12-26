import { fixtureEntry, writeWebFixture } from "../../../packages/kernel/test/fixtures/web-assets.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AccessKeyCreateResult, CapabilityResult, PublicHostStatus } from "@huhu/contracts";
import * as vault from "@huhu/vault";
import { assert, expect, test, vi } from "vitest";
import { boot } from "../src/boot.js";

const granted = { path: "Alpha.md", text: "# Alpha\nFirst project", scope: { scopeId: "scope-alpha" } };
const other = { path: "Bravo.md", text: "# Bravo title\nSecond project", scope: { scopeId: "scope-bravo" } };

function data<T>(result: CapabilityResult<unknown>): T {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.data as T;
}

function inspectPackage(bytes: Uint8Array, count: number, both: boolean) {
  const entries = vault.readBoundedZip(bytes, {
    archiveBytes: 8_388_608,
    entryBytes: 4_194_304,
    totalBytes: 16_777_216,
    entries: 512,
  });
  const manifest = JSON.parse(
    Buffer.from(entries.get(vault.PACKAGE_MANIFEST)!).toString("utf8"),
  ) as vault.PackageManifest;
  const paths = manifest.files.map((file) => file.path).sort();
  expect(paths).toHaveLength(count);
  expect([...entries.keys()].sort()).toEqual([...paths, vault.PACKAGE_MANIFEST].sort());
  expect(Buffer.from(entries.get(granted.path)!).toString("utf8")).toBe(granted.text);
  if (both) {
    expect(Buffer.from(entries.get(other.path)!).toString("utf8")).toBe(other.text);
  } else {
    expect(entries.has(other.path)).toBe(false);
    for (const content of entries.values())
      expect(Buffer.from(content).toString("utf8")).not.toMatch(/Bravo|Second project/);
  }
  return paths;
}

test(
  "受邀 Web 主体按范围保存和下载知识包，快照变化时停止发布和领取",
  { timeout: process.platform === "win32" ? 60_000 : 15_000 },
  async () => {
    using fixture = mkdtempDisposableSync(path.join(tmpdir(), "huhu-knowledge-package-"));
    const vaultPath = path.join(fixture.path, "vault");
    const webAssetsDir = path.join(fixture.path, "web");
    mkdirSync(vaultPath);
    mkdirSync(webAssetsDir);
    writeWebFixture(webAssetsDir, fixtureEntry("Huhu"));
    for (const source of [granted, other]) writeFileSync(path.join(vaultPath, source.path), source.text);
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
      const request = async (action: "save" | "download", filename: string) => {
        const response = await fetch(origin + "/api/v1/call", {
          method: "POST",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({
            capability: "vault.browserPackage." + action,
            input: { filename },
            requestId: randomUUID(),
            idempotencyKey: randomUUID(),
          }),
        });
        expect(response.status).toBe(200);
        return (await response.json()) as CapabilityResult<unknown>;
      };
      const transfer = (handle: string) => fetch(origin + "/api/v1/transfers/" + handle, { headers });
      const save = async (name: string) => data<{ path: string; files: number }>(await request("save", name));
      const download = async (name: string) => data<{ handle: string; files: number }>(await request("download", name));

      for (const source of [granted, other]) {
        await desktop("knowledge.sources.configure", {
          registration: { kind: "vault", path: source.path },
          expectedRevision: "r0",
          scope: source.scope,
          permissions: { recall: true, export: true },
        });
      }
      const authorize = (expectedRevision: string, exportBoth: boolean) =>
        desktop<{ revision: string }>("knowledge.policy.update", {
          expectedRevision,
          grants: [
            { subject: key.id, scope: granted.scope, purposes: ["export"] },
            { subject: key.id, scope: other.scope, purposes: exportBoth ? ["recall", "export"] : ["recall"] },
          ],
        });
      const partial = await authorize("r0", false);
      const resources = { "knowledge.scopes": [granted.scope.scopeId, other.scope.scopeId] };
      const preview = await desktop<{ revision: number; catalogRevision: string }>("gateway.policy.preview", {
        resources,
      });
      await desktop("gateway.policy.update", {
        resources,
        expectedRevision: preview.revision,
        catalogRevision: preview.catalogRevision,
      });

      const saved = await save("partial.zip");
      const allowed = inspectPackage(readFileSync(saved.path), saved.files, false);
      const local = await download("partial.zip");
      const response = await transfer(local.handle);
      expect(response.status).toBe(200);
      expect(inspectPackage(new Uint8Array(await response.arrayBuffer()), local.files, false)).toEqual(allowed);

      const full = await authorize(partial.revision, true);
      const both = await save("both.zip");
      expect(inspectPackage(readFileSync(both.path), both.files, true)).toEqual([...allowed, other.path].sort());
      const pending = await download("pending.zip");

      // 在 Engine 捕获快照之后撤权，再交给真实 ZIP 写入器，避免用定时器猜测导出进度。
      const writePackage = vault.exportPackage;
      const exporting = vi.spyOn(vault, "exportPackage").mockImplementationOnce(async (...args) => {
        await authorize(full.revision, false);
        return writePackage(...args);
      });
      try {
        expect(await request("save", "revoked.zip")).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
        expect((await transfer(pending.handle)).status).toBe(403);

        // 通过主体检查并登记哈希后，已获准的正文也可能在 ZIP 读取前被改写。
        exporting.mockImplementationOnce((root, dest, options) =>
          writePackage(root, dest, {
            ...options,
            includeFile(relative) {
              const included = options!.includeFile!(relative);
              if (included && relative === granted.path)
                writeFileSync(path.join(root, relative), "Changed before compression");
              return included;
            },
          }),
        );
        expect(await request("save", "changed.zip")).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
      } finally {
        exporting.mockRestore();
      }
      expect(readdirSync(path.dirname(saved.path)).sort()).toEqual(["both.zip", "partial.zip"]);
    } finally {
      await engine.shutdown();
    }
  },
);
