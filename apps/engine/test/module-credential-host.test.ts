import { seedPluginPreferences } from "./fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ModuleCredentials } from "@huhu/kernel";
import { exportPackage, importPackage } from "@huhu/vault";
import { unzipSync } from "fflate";
import { assert, expect, test, vi } from "vitest";
import { z } from "zod";
import { homecliDispatchRoots } from "../src/module-credential-host.js";
import { boot, type RunningEngine } from "../src/boot.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";

const definition = { target: "test.invalid" };

function moduleOwner(engine: RunningEngine) {
  assert(engine.moduleCredentialHost);
  return new ModuleCredentials({
    ...engine.moduleCredentialHost,
    vault: engine.vault,
    pluginId: "test.native.module",
    definition: z.strictObject({ target: z.string() }),
    targets: (value) => ({ password: value.target }),
  });
}

test("模块凭据独立于 Safe 锁，跨设备 ZIP 恢复并重新分配资料库 ID 后仍可用", { timeout: 30_000 }, async () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "huhu-module-host-"));
  const desktopUserData = path.join(fixture, "user-data");
  const vaultPath = path.join(fixture, "source");
  const restoredPath = path.join(fixture, "restored");
  const archive = path.join(fixture, "vault.zip");
  const marker = `synthetic-module-${randomUUID()}`;
  let source: RunningEngine | undefined;
  let restored: RunningEngine | undefined;
  mkdirSync(desktopUserData);
  mkdirSync(vaultPath);

  async function safe(engine: RunningEngine, capability: string, input: unknown = {}) {
    const result = await engine.dispatcher.call("desktop", { capability, input, requestId: randomUUID() });
    assert(result.ok);
    return result.data;
  }

  try {
    seedPluginPreferences(vaultPath, { safe: true });
    source = await boot({ vaultPath, desktopUserData, create: true });
    assert(source.moduleCredentialHost);
    const { protection } = source.moduleCredentialHost;
    const probeId = `huhu/test/module-credentials/${randomUUID()}`;
    const probeKey = Buffer.alloc(32, 1);
    await protection.create(probeId, probeKey);
    await expect(protection.create(probeId, Buffer.alloc(32, 2))).rejects.toMatchObject({ reason: "unavailable" });
    await expect(protection.read(probeId)).resolves.toEqual(probeKey);

    await protection.remove(probeId);
    const created = vi.spyOn(protection, "create");
    const vaultId = source.vault.id;
    const { localVaultInstanceId: instanceId } = source.moduleCredentialHost;
    assert(instanceId && source.moduleCredentialHost.localRoot);
    for (const [provider, dir] of Object.entries(homecliDispatchRoots(source.vault, source.moduleCredentialHost))) {
      expect(dir).toBe(path.join(source.vault.runtimeDir, "homecli", provider + "-dispatch", instanceId));
    }
    await safe(source, "safe.setup", { password: "fixture-only-test-safe" });
    await safe(source, "safe.lock");
    expect(await safe(source, "safe.status")).toMatchObject({ initialized: true, locked: true });

    const saved = await moduleOwner(source).save({
      entityId: "fixture",
      expectedRevision: null,
      definition,
      actions: [{ purpose: "password", action: "replace", value: marker }],
    });
    expect(created).toHaveBeenCalledTimes(1);
    const keyId = created.mock.calls[0]![0];
    created.mockRestore();
    expect(saved.authState.password).toBe("configured");
    expect(
      await moduleOwner(source).use("fixture", ["password"], async (_, keys) => keys.get("password") === marker),
    ).toBe(true);

    const manifest = await exportPackage(vaultPath, archive);
    expect(manifest.files.some(({ path: file }) => file.startsWith(".huhu/module-credentials/"))).toBe(true);
    expect(Object.values(unzipSync(readFileSync(archive))).some((bytes) => Buffer.from(bytes).includes(marker))).toBe(
      false,
    );
    for (const folder of ["module-credential-keys", "module-credential-values"]) {
      expect(manifest.files.some(({ path: entry }) => entry.startsWith(".huhu/" + folder + "/"))).toBe(true);
    }
    expect(importPackage(archive, restoredPath, { existingVaultIds: [vaultId] }).vaultId).not.toBe(vaultId);

    await source.shutdown();
    source = await boot({ vaultPath, desktopUserData });
    expect(source.moduleCredentialHost?.localVaultInstanceId).toBe(instanceId);
    expect(await safe(source, "safe.status")).toMatchObject({ initialized: true, locked: true });
    expect(
      await moduleOwner(source).use("fixture", ["password"], async (_, keys) => keys.get("password") === marker),
    ).toBe(true);

    const freshUser = path.join(fixture, "new-device");
    mkdirSync(freshUser);
    restored = await boot({ vaultPath: restoredPath, desktopUserData: freshUser });
    expect(restored.moduleCredentialHost?.localVaultInstanceId).not.toBe(instanceId);
    expect((await moduleOwner(restored).list())[0]).toMatchObject(saved);
    const restoredLogin = () =>
      moduleOwner(restored!).use("fixture", ["password"], async (_, keys) => keys.get("password") === marker);
    await expect(restoredLogin()).resolves.toBe(true);

    const cleared = await moduleOwner(source).save({
      entityId: "fixture",
      expectedRevision: saved.revision,
      definition,
      actions: [{ purpose: "password", action: "clear" }],
    });
    expect(cleared.authState.password).toBe("unconfigured");
    await expect(moduleOwner(source).use("fixture", ["password"], async () => true)).rejects.toMatchObject({
      code: "unconfigured",
    });
    await expect(source.moduleCredentialHost!.protection.read(keyId)).resolves.toBeNull();
    await expect(restoredLogin()).resolves.toBe(true);
  } finally {
    await Promise.all([restored?.shutdown(), source?.shutdown()]);
    rmSync(fixture, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
});

test("设备目录恢复时四种派遣仍能找到原回执，资料库名 homecli 不与控制目录重叠", { timeout: 30_000 }, async () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "huhu-dispatch-overlap-"));
  const vaultPath = path.join(fixture, "homecli");
  mkdirSync(vaultPath);
  let engine: RunningEngine | undefined;
  try {
    engine = await boot({ vaultPath, create: true, moduleCredentialRoot: vaultPath });
    expect(engine.moduleCredentialHost.localRoot).toBeUndefined();
    const roots = homecliDispatchRoots(engine.vault, engine.moduleCredentialHost);
    for (const dir of Object.values(roots)) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, "launch.json"), "fixture");
    }
    await engine.shutdown();
    engine = undefined;
    engine = await boot({ vaultPath, desktopUserData: fixture });
    assert(engine.moduleCredentialHost.localRoot);
    const reopened = homecliDispatchRoots(engine.vault, engine.moduleCredentialHost);
    expect(reopened).toEqual(roots);
    for (const dir of Object.values(reopened)) {
      expect(dir.startsWith(engine.vault.runtimeDir + path.sep)).toBe(true);
      expect(readFileSync(path.join(dir, "launch.json"), "utf8")).toBe("fixture");
    }
  } finally {
    await engine?.shutdown();
    rmSync(fixture, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
});

test("设备目录不可用时凭据仍跟随 Vault，邮件可用且本机授权保持缺席", { timeout: 30_000 }, async () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "huhu-mobile-credentials-"));
  const vaultPath = path.join(fixture, "source");
  const copy = path.join(fixture, "copy");
  const archive = path.join(fixture, "portable.zip");
  const marker = randomUUID();
  mkdirSync(vaultPath);
  seedPluginPreferences(vaultPath, { mail: true });
  let engine: RunningEngine | undefined;
  async function checkHost(host: RunningEngine) {
    assert(host.moduleCredentialHost);
    expect(host.moduleCredentialHost.localRoot).toBeUndefined();
    expect(host.moduleCredentialHost.localVaultInstanceId).toBeUndefined();
    const response = await host.dispatcher.call("desktop", {
      capability: "mail.accounts.list",
      input: {},
      requestId: randomUUID(),
    });
    expect(response).toMatchObject({ ok: true, data: { available: true, accounts: [] } });
  }
  try {
    // A device store inside a Vault is never acceptable, even when the Vault is writable.
    engine = await boot({ vaultPath, create: true, moduleCredentialRoot: vaultPath });
    await checkHost(engine);
    const roots = Object.values(homecliDispatchRoots(engine.vault, engine.moduleCredentialHost));
    expect(new Set(roots).size).toBe(4);
    for (const dir of roots) expect(dir.startsWith(engine.vault.runtimeDir + path.sep)).toBe(true);
    const saved = await moduleOwner(engine).save({
      entityId: "fixture",
      expectedRevision: null,
      definition,
      actions: [{ purpose: "password", action: "replace", value: marker }],
    });
    expect(saved.authState.password).toBe("configured");
    expect(readdirSync(vaultPath)).not.toContain("module-credentials");
    const vaultId = engine.vault.id;
    await exportPackage(vaultPath, archive);
    await engine.shutdown();
    engine = undefined;
    expect(importPackage(archive, copy, { existingVaultIds: [vaultId] }).vaultId).not.toBe(vaultId);
    engine = await boot({ vaultPath: copy });
    await checkHost(engine);
    for (const dir of Object.values(homecliDispatchRoots(engine.vault, engine.moduleCredentialHost))) {
      expect(roots.map((name) => path.basename(name))).not.toContain(path.basename(dir));
    }
    expect(
      await moduleOwner(engine).use("fixture", ["password"], async (_, keys) => keys.get("password") === marker),
    ).toBe(true);
  } finally {
    await engine?.shutdown();
    rmSync(fixture, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
});

test("资料库密钥暂不可用时，取用和重新配置均失败并保留原密文", async () => {
  const fixture = mkdtempSync(path.join(tmpdir(), "huhu-module-unavailable-"));
  const desktopUserData = path.join(fixture, "user-data");
  const vaultPath = path.join(fixture, "vault");
  mkdirSync(desktopUserData);
  mkdirSync(vaultPath);
  const protection = new TestProtection(desktopUserData);
  let engine: RunningEngine | undefined;
  try {
    engine = await boot({ vaultPath, desktopUserData, moduleCredentialProtection: protection, create: true });
    assert(engine.moduleCredentialHost);
    expect(engine.moduleCredentialHost.protection).toBe(protection);
    const owner = moduleOwner(engine);
    const marker = `synthetic-module-${randomUUID()}`;
    const saved = await owner.save({
      entityId: "fixture",
      expectedRevision: null,
      definition,
      actions: [{ purpose: "password", action: "replace", value: marker }],
    });
    const localRoot = path.join(vaultPath, ".huhu", "module-credential-values");
    const ciphertext = () =>
      readdirSync(localRoot, { recursive: true, encoding: "utf8" })
        .filter((file) => file.endsWith(".bin"))
        .map((file) => [file, readFileSync(path.join(localRoot, file))] as const);
    const original = ciphertext();
    expect(original).toHaveLength(1);
    expect(original[0]?.[1].includes(marker)).toBe(false);

    const create = vi.spyOn(protection, "create");
    protection.unavailable = "unavailable";
    await expect(owner.use("fixture", ["password"], async () => true)).rejects.toMatchObject({ code: "unavailable" });
    await expect(
      owner.save({
        entityId: "fixture",
        expectedRevision: saved.revision,
        definition,
        actions: [{ purpose: "password", action: "replace", value: "synthetic-replacement", reconfigure: true }],
      }),
    ).rejects.toMatchObject({
      code: "unavailable",
    });
    expect(create).not.toHaveBeenCalled();
    expect(ciphertext()).toEqual(original);
    expect(await owner.list()).toMatchObject([
      { revision: saved.revision, authState: { password: "temporarily-unavailable" } },
    ]);

    protection.unavailable = undefined;
    expect(await owner.use("fixture", ["password"], async (_, keys) => keys.get("password") === marker)).toBe(true);
  } finally {
    await engine?.shutdown();
    rmSync(fixture, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
});
