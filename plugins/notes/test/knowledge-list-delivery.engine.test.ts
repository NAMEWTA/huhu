import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AccessKeyCreateResult, CapabilityResult, PublicHostStatus, VaultListOutput } from "@huhu/contracts";
import { assert, expect, test, vi } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { writeWebFixture } from "../../../packages/kernel/test/fixtures/web-assets.js";

async function openWorkbench(root: string) {
  const vaultPath = path.join(root, "vault");
  const desktopUserData = path.join(root, "desktop");
  const webAssetsDir = path.join(root, "web");
  mkdirSync(vaultPath);
  mkdirSync(desktopUserData);
  writeWebFixture(webAssetsDir);
  const engine = await boot({
    vaultPath,
    desktopUserData,
    webAssetsDir,
    moduleCredentialProtection: new TestProtection(desktopUserData),
    create: true,
  });
  try {
    // Exercise the installed knowledgeAccessState, including its live
    // allowUnregistered check on a Vault with no published knowledge.
    const desktop = <T = unknown>(capability: string, input: object) =>
      engine.dispatcher.call("desktop", {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      }) as Promise<CapabilityResult<T>>;
    const host = await desktop<PublicHostStatus>("host.configure", { enabled: true, bind: "127.0.0.1", port: 0 });
    assert(host.ok && host.data.state === "running");
    const origin = "http://127.0.0.1:" + host.data.port;
    const key = await desktop<AccessKeyCreateResult>("access.keys.create", { name: "文件树测试", purpose: "web" });
    assert(key.ok);
    const session = await fetch(origin + "/api/v1/session", {
      method: "POST",
      headers: { origin, authorization: "Bearer " + key.data.token },
    });
    expect(session.status).toBe(204);
    const cookie = session.headers.get("set-cookie")!.split(";", 1)[0]!;
    const web = async <T = unknown>(capability: string, input: object) => {
      const response = await fetch(origin + "/api/v1/call", {
        method: "POST",
        headers: { origin, cookie, "content-type": "application/json" },
        body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
      });
      expect(response.status, capability).toBe(200);
      return (await response.json()) as CapabilityResult<T>;
    };
    return {
      engine,
      desktop,
      web,
      subject: key.data.id,
      put(relative: string, text: string) {
        const target = path.join(vaultPath, relative);
        mkdirSync(path.dirname(target), { recursive: true });
        writeFileSync(target, text);
      },
      [Symbol.asyncDispose]: () => engine.shutdown(),
    };
  } catch (error) {
    await engine.shutdown();
    throw error;
  }
}

test("B06 真实 Web 末页列举后前页文件失权，两种目录入口均拒绝旧计数，重列只统计仍获准的文件", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-list-scope-"));
  await using f = await openWorkbench(dir.path);
  const first = "Docs/A.md";
  const last = "Docs/B.md";
  f.put(last, "仍可阅读");
  for (const options of [{}, { purpose: "workbench-files" }]) {
    f.put(first, "普通文档");
    const page = { ...options, dir: "Docs", limit: 1 };
    const start = await f.web<VaultListOutput>("vault.list", page);
    assert(start.ok);
    expect(start.data).toMatchObject({ entries: [{ path: first }], nextCursor: "1:A.md" });
    const next = { ...page, cursor: start.data.nextCursor };
    expect(await f.web("vault.list", next)).toMatchObject({
      ok: true,
      data: { entries: [{ path: last }], total: 2, counts: { files: 2, dirs: 0 } },
    });
    // The kernel lists synchronously. Change only the earlier entry after
    // enumeration, before the asynchronous result is projected for delivery.
    const dispatch = f.engine.dispatcher.call.bind(f.engine.dispatcher);
    const observed = vi
      .spyOn(f.engine.dispatcher, "call")
      .mockImplementationOnce((caller, request, signal, subject) => {
        const pending = dispatch(caller, request, signal, subject);
        f.put(first, "huhu://knowledge/memory/old\n");
        return pending;
      });
    try {
      const stale = await f.web("vault.list", next);
      expect(observed.mock.calls[0]?.[0]).toMatch(/^web:/);
      expect(observed.mock.calls[0]?.[3]).toBe(f.subject);
      expect(stale).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
      expect(stale).not.toHaveProperty("data");
    } finally {
      observed.mockRestore();
    }
    expect(await f.web("vault.readFile", { path: first })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    for (const input of [next, page]) {
      const current = await f.web<VaultListOutput>("vault.list", input);
      assert(current.ok);
      expect(current.data).toMatchObject({ entries: [{ path: last }], total: 1, counts: { files: 1, dirs: 0 } });
      expect(current.data).not.toHaveProperty("nextCursor");
    }
  }
}, 60_000);

test("B06 真实 Web 非拥有者不能从专用或通用入口读取根 .agents，桌面与普通同前缀路径保持原授权", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-web-agents-"));
  await using f = await openWorkbench(dir.path);
  const folder = ".agents/personal";
  const file = folder + "/SKILL.md";
  const sibling = ".agents-extra/普通.md";
  const text = "local skill fixture";
  f.put(file, text);
  f.put(sibling, "普通文档");
  for (const options of [{ purpose: "workbench-files" }, { includeProtected: true }]) {
    const root = await f.web<VaultListOutput>("vault.list", { ...options, dir: "" });
    assert(root.ok);
    expect(root.data.entries.map(({ path }) => path)).toContain(".agents-extra");
    expect(root.data.entries.map(({ path }) => path)).not.toContain(".agents");
    expect(await f.web("vault.list", { ...options, dir: folder })).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    });
    const owner = await f.desktop<VaultListOutput>("vault.list", { ...options, dir: folder });
    assert(owner.ok);
    expect(owner.data.entries).toMatchObject([{ path: file, protected: "agents" }]);
    expect(owner.data.entries[0]?.agentsAccess).toBe(options.purpose ? "text" : undefined);
  }
  for (const capability of [
    "vault.agents.readText",
    "vault.agents.inspectPreview",
    "vault.readFile",
    "vault.readBinary",
    "vault.readRange",
  ]) {
    const input = capability === "vault.readRange" ? { path: file, offset: 0, length: 4 } : { path: file };
    const denied = await f.web(capability, input);
    expect(denied, capability).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(denied).not.toHaveProperty("data");
    expect(JSON.stringify(denied)).not.toContain(text);
  }
  expect(await f.web("vault.readFile", { path: sibling })).toMatchObject({ ok: true, data: { text: "普通文档" } });
  expect(await f.desktop("vault.readFile", { path: file })).toMatchObject({ ok: true, data: { text } });
  expect(await f.desktop("vault.agents.readText", { path: file })).toMatchObject({
    ok: true,
    data: { text, readOnly: true, origin: "unmanaged" },
  });
}, 60_000);
