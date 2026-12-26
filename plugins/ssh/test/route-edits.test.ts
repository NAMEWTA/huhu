import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { afterEach, expect, test, vi } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { TestProtection, definition, owner } from "../../../packages/kernel/test/fixtures/credentials.js";
import { Vault } from "../../../packages/vault/src/index.js";
import { ConfigureHost } from "../src/engine/auth-profile.js";
import { HostConfigurations, type ManagedHost } from "../src/engine/host-configurations.js";
import { hostPackageFiles } from "../src/engine/vault-hosts.js";
import { type EditHostRoutes, maxRouteEditTargets } from "../src/engine/route-edits.js";
import { routeForHost } from "../src/shared/route.js";

const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const signal = new AbortController().signal;
const associate = (jumpHostId: string, ifExists: "skip" | "replace" = "skip"): EditHostRoutes["change"] => ({
  action: "associate",
  jumpHostId,
  ifExists,
});
const setEnabled = (enabled: boolean): EditHostRoutes["change"] => ({ action: "setEnabled", enabled });
const fixturePassword = "synthetic-route-password";
const id = () => "host-owned-" + randomUUID().replaceAll("-", "");

async function setup() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-route-edits-"));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  const localRoot = path.join(root, "private");
  const backend = path.join(root, "backend");
  const volume = path.join(root, "vault");
  mkdirSync(localRoot);
  mkdirSync(backend);
  mkdirSync(volume);
  const protection = new TestProtection(backend);
  const vault = await Vault.open(volume, { create: true });
  cleanups.push(() => vault.close());
  const configurations = (instance = "fixture", opened = vault) =>
    new HostConfigurations({ vault: opened, localRoot, localVaultInstanceId: instance, protection });
  const hosts = configurations();
  function add(name: string, jumpHostId?: string, password?: string, disabled?: boolean) {
    return hosts
      .configure(
        {
          ...ConfigureHost.parse({
            name,
            host: "127.0.0.1",
            user: "fixture",
            port: 2222,
            tags: ["fixture"],
            expectedRevision: null,
            authKind: password ? "password" : "agent",
            jumpHostIds: jumpHostId ? [jumpHostId] : [],
            routeDisabled: disabled,
            credentials: password ? [{ action: "replace", purpose: "password", value: password }] : [],
          }),
          vaultPassphrase: "ssh-fixture-wrap",
        },
        signal,
      )
      .then(({ hostId, revision }) => ({ hostId, expectedRevision: revision }));
  }
  const read = async () =>
    new Map(
      (await hosts.list()).filter((host): host is ManagedHost => "revision" in host).map((host) => [host.id, host]),
    );
  const portable = () => readFileSync(path.join(vault.root, ".huhu/ssh/hosts/index.json"));
  return { add, hosts, read, portable, protection, root, vault, configurations };
}

test("批量跳过和覆盖只编辑显式目标，并一次发布整批且不依赖本机凭据服务", async () => {
  const { add, hosts, read, portable, protection, vault } = await setup();
  const oldJump = await add("原跳板");
  const newJump = await add("新跳板");
  const a = await add("甲", undefined, fixturePassword);
  const b = await add("乙");
  const c = await add("丙", oldJump.hostId, undefined, true);
  const outside = await add("未选中", oldJump.hostId);
  const before = await read();
  const write = vi.spyOn(vault.files, "write");
  const protectionRead = vi.spyOn(protection, "read");
  const create = vi.spyOn(protection, "create");
  const remove = vi.spyOn(protection, "remove");
  protection.unavailable = "locked";
  await expect(hosts.editRoutes({ targets: [a, b, c], change: associate(newJump.hostId) }, signal)).resolves.toEqual({
    updated: [a.hostId, b.hostId],
    skipped: [c.hostId],
  });
  expect(write).toHaveBeenCalledTimes(1);
  expect(protectionRead).not.toHaveBeenCalled();
  expect(create).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
  expect(portable().includes(fixturePassword)).toBe(false);
  const changed = await read();
  expect(changed.get(a.hostId)).toEqual({
    ...before.get(a.hostId),
    revision: expect.not.stringMatching(a.expectedRevision),
    jumpHostIds: [newJump.hostId],
    authState: { password: "configured" },
    configured: true,
  });
  expect(changed.get(b.hostId)?.jumpHostIds).toEqual([newJump.hostId]);
  expect(changed.get(c.hostId)).toEqual(before.get(c.hostId));
  expect(changed.get(outside.hostId)).toEqual(before.get(outside.hostId));
  protection.unavailable = undefined;
  await hosts.withAuthentication((await read()).get(a.hostId)!, async (auth) => {
    expect(auth.password).toBe(fixturePassword);
  });
  await expect(
    hosts.editRoutes({ targets: [c], change: associate(newJump.hostId, "replace") }, signal),
  ).resolves.toEqual({ updated: [c.hostId], skipped: [] });
  expect((await read()).get(c.hostId)).toMatchObject({ jumpHostIds: [newJump.hostId], routeDisabled: true });
});

test("校验所有版本、边界、自指及停止的路由中的循环，失败保持原文件", async () => {
  const { add, hosts, portable, vault } = await setup();
  const a = await add("甲");
  const b = await add("乙", a.hostId);
  const c = await add("丙", b.hostId, undefined, true);
  const independent = await add("独立主机");
  const before = portable();
  const write = vi.spyOn(vault.files, "write");
  const stale = { ...b, expectedRevision: randomUUID() };
  const unknown = { hostId: id(), expectedRevision: randomUUID() };

  await expect(
    hosts.editRoutes({ targets: [independent, stale], change: associate(c.hostId) }, signal),
  ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  await expect(
    hosts.editRoutes({ targets: [independent, unknown], change: associate(c.hostId) }, signal),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(hosts.editRoutes({ targets: [independent], change: associate(id()) }, signal)).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  await expect(
    hosts.editRoutes({ targets: [independent, c], change: associate(c.hostId, "replace") }, signal),
  ).rejects.toThrow("自身");
  await expect(
    hosts.editRoutes({ targets: [independent, a], change: associate(c.hostId, "replace") }, signal),
  ).rejects.toThrow("循环");
  await expect(hosts.editRoutes({ targets: [b, independent], change: setEnabled(false) }, signal)).rejects.toThrow(
    "尚未设置跳板",
  );
  await expect(hosts.editRoutes({ targets: [a, a], change: associate(c.hostId) }, signal)).rejects.toMatchObject({
    code: "INVALID_INPUT",
  });
  await expect(hosts.editRoutes({ targets: [], change: setEnabled(false) }, signal)).rejects.toMatchObject({
    code: "INVALID_INPUT",
  });
  const manyTargets = Array.from({ length: maxRouteEditTargets + 1 }, () => ({ ...a, hostId: id() }));
  await expect(hosts.editRoutes({ targets: manyTargets, change: setEnabled(false) }, signal)).rejects.toMatchObject({
    code: "INVALID_INPUT",
  });
  const aborted = AbortSignal.abort();
  await expect(hosts.editRoutes({ targets: [b, c], change: setEnabled(false) }, aborted)).rejects.toMatchObject({
    code: "SSH_DISCONNECTED",
  });
  expect(write).not.toHaveBeenCalled();
  expect(portable()).toEqual(before);
});

test("停用路由也不能保存超过四跳的边", async () => {
  const { add, hosts, portable } = await setup();
  const a = await add("A");
  const b = await add("B", a.hostId);
  const c = await add("C", b.hostId);
  const d = await add("D", c.hostId);
  const extra = await add("额外节点");
  const before = portable();
  await expect(add("E", d.hostId, undefined, true)).rejects.toThrow("最多 4 个节点");
  await expect(hosts.editRoutes({ targets: [a], change: associate(extra.hostId) }, signal)).rejects.toThrow(
    "最多 4 个节点",
  );
  expect(portable()).toEqual(before);
});

test("启停保留实际连接的旧路径和配置边，重复状态不写入", async () => {
  const { add, hosts, read, vault } = await setup();
  const jump = await add("跳板");
  const a = await add("甲", jump.hostId);
  const b = await add("乙", a.hostId);
  const oldPath = routeForHost(await read(), b.hostId);
  const write = vi.spyOn(vault.files, "write");
  await expect(hosts.editRoutes({ targets: [a, b], change: setEnabled(false) }, signal)).resolves.toEqual({
    updated: [a.hostId, b.hostId],
    skipped: [],
  });
  const stopped = await read();
  expect(oldPath.map(({ id }) => id)).toEqual([jump.hostId, a.hostId, b.hostId]);
  expect(routeForHost(stopped, b.hostId).map(({ id }) => id)).toEqual([b.hostId]);
  expect(stopped.get(a.hostId)).toMatchObject({ jumpHostIds: [jump.hostId], routeDisabled: true });
  expect(stopped.get(b.hostId)).toMatchObject({ jumpHostIds: [a.hostId], routeDisabled: true });
  const current = [a, b].map(({ hostId }) => ({ hostId, expectedRevision: stopped.get(hostId)!.revision }));
  await expect(hosts.editRoutes({ targets: current, change: setEnabled(false) }, signal)).resolves.toEqual({
    updated: [],
    skipped: [a.hostId, b.hostId],
  });
  expect(write).toHaveBeenCalledTimes(1);
  await expect(hosts.editRoutes({ targets: current, change: setEnabled(true) }, signal)).resolves.toEqual({
    updated: [a.hostId, b.hostId],
    skipped: [],
  });
  expect(routeForHost(await read(), b.hostId).map(({ id }) => id)).toEqual([jump.hostId, a.hostId, b.hostId]);
});

test("批量路由写入排队后取消，保留原定义和凭据快照", async () => {
  const { add, hosts, portable, vault } = await setup();
  const a = await add("甲", undefined, fixturePassword);
  const b = await add("乙", undefined, fixturePassword);
  const jump = await add("跳板");
  const before = portable();
  const abort = new AbortController();
  const write = vault.files.write.bind(vault.files);
  vi.spyOn(vault.files, "write").mockImplementationOnce(async (file, bytes, options) => {
    const earlier = write(
      file,
      before,
      options?.expectedVersion !== undefined ? { expectedVersion: options.expectedVersion } : {},
    );
    const queued = write(file, bytes, options);
    abort.abort();
    await earlier;
    return queued;
  });
  const edit = { targets: [a, b], change: associate(jump.hostId) };
  await expect(hosts.editRoutes(edit, abort.signal)).rejects.toMatchObject({ code: "SSH_DISCONNECTED" });
  expect(portable()).toEqual(before);
  await expect(hosts.editRoutes(edit, signal)).resolves.toEqual({ updated: [a.hostId, b.hostId], skipped: [] });
});

test("并发 CAS 冲突只允许一次提交且保留已开始的认证", async () => {
  const { add, hosts, read, portable, vault, configurations } = await setup();
  const a = await add("甲", undefined, fixturePassword);
  const b = await add("乙", undefined, fixturePassword);
  const jump = await add("跳板");
  const before = portable();
  const spec = { targets: [a, b], change: associate(jump.hostId) };
  const write = vi.spyOn(vault.files, "write").mockRejectedValueOnce(errors.versionConflict("fixture"));
  await expect(hosts.editRoutes(spec, signal)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(portable()).toEqual(before);

  let markStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  const auth = hosts.withAuthentication((await read()).get(a.hostId)!, async (current) => {
    markStarted();
    await released;
    expect(current.password).toBe(fixturePassword);
  });
  await Promise.race([started, auth]);
  try {
    const results = await Promise.allSettled([
      hosts.editRoutes(spec, signal),
      configurations().editRoutes(spec, signal),
    ]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(results.find(({ status }) => status === "rejected")).toMatchObject({ reason: { code: "VERSION_CONFLICT" } });
    expect(write.mock.calls.length).toBeGreaterThanOrEqual(2);
  } finally {
    release();
    await auth;
  }
});

test("共享当前副本的解锁状态，拒绝封装缺失或只读 Vault", async () => {
  const { add, configurations, portable, root, vault } = await setup();
  const a = await add("甲", undefined, fixturePassword);
  const jump = await add("跳板");
  const copied = configurations("copied");
  const edit = { targets: [a], change: associate(jump.hostId) };
  await expect(copied.editRoutes(edit, signal)).resolves.toEqual({ updated: [a.hostId], skipped: [] });
  const changed = (await copied.list()).find((host) => host.id === a.hostId) as ManagedHost;
  expect(changed.authState).toEqual({ password: "configured" });

  const corrupt = await add("密钥封装缺失", undefined, fixturePassword);
  rmSync(path.join(vault.root, ".huhu/ssh/credentials/key.json"));
  const before = portable();
  await expect(
    configurations().editRoutes({ targets: [corrupt], change: associate(jump.hostId) }, signal),
  ).rejects.toMatchObject({ code: "SSH_AUTH_FAILED" });
  expect(portable()).toEqual(before);

  const readOnly = await Vault.open(path.join(root, "vault"), { readOnly: true });
  cleanups.push(() => readOnly.close());
  await expect(
    configurations("copied", readOnly).editRoutes(
      { ...edit, targets: [{ hostId: changed.id, expectedRevision: changed.revision }] },
      signal,
    ),
  ).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
  expect(portable()).toEqual(before);
  expect(vault.readOnly).toBe(false);
});

test("定义编辑拒绝携带凭据目标变化的更新", async () => {
  const { root, vault } = await setup();
  const credentials = owner(vault, root);
  const { entityId, revision } = await credentials.save({
    entityId: "fixture",
    expectedRevision: null,
    definition,
    actions: [
      { action: "keep", purpose: "password" },
      { action: "keep", purpose: "passphrase" },
    ],
  });
  await expect(
    credentials.editDefinitions(
      [{ entityId, expectedRevision: revision }],
      () => new Map([[entityId, { ...definition, host: "other.invalid" }]]),
      signal,
    ),
  ).rejects.toMatchObject({ code: "invalid-input" });
  expect((await credentials.list())[0]).toMatchObject({ revision, definition });
});

test("Engine 工作台批量编辑同一主机配置目录，外部入口默认关闭", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-engine-route-edits-"));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  const vaultPath = path.join(root, "vault");
  const desktopUserData = path.join(root, "device");
  mkdirSync(vaultPath);
  mkdirSync(desktopUserData);
  seedPluginPreferences(vaultPath, { ssh: true });
  const engine = await boot({
    vaultPath,
    desktopUserData,
    create: true,
    moduleCredentialProtection: new TestProtection(desktopUserData),
  });
  cleanups.push(() => engine.shutdown());
  const call = (capability: string, input: unknown = {}, caller: "desktop" | "cli" = "desktop") =>
    engine.dispatcher.call(caller, { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() });
  async function add(name: string) {
    const result = await call("ssh.hosts.configure", {
      name,
      host: "127.0.0.1",
      user: "fixture",
      authKind: "agent",
      expectedRevision: null,
    });
    if (!result.ok) throw new Error(result.error.code);
    const { hostId, revision } = result.data as { hostId: string; revision: string };
    return { hostId, expectedRevision: revision };
  }
  const jump = await add("跳板");
  const left = await add("甲");
  const right = await add("乙");
  const capability = "ssh.routes.edit";
  const input = { targets: [left, right], change: associate(jump.hostId) };
  expect(engine.registry.getDescriptor(capability)).toMatchObject({ plugin: "ssh", defaultExposed: false });
  expect(await call(capability, input, "cli")).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  expect(await call(capability, input)).toEqual({
    ok: true,
    data: { updated: [left.hostId, right.hostId], skipped: [] },
  });
  expect(await call(capability, input)).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(await call("ssh.hosts.list")).toMatchObject({
    ok: true,
    data: expect.arrayContaining(
      [left, right].map(({ hostId }) => expect.objectContaining({ id: hostId, jumpHostIds: [jump.hostId] })),
    ),
  });

  const alternative = await add("备用跳板");
  const listing = await call("ssh.hosts.list");
  if (!listing.ok) throw new Error(listing.error.code);
  const leftRevision = (listing.data as Array<{ id: string; revision: string }>).find(
    ({ id }) => id === left.hostId,
  )!.revision;
  const descendant = await call("ssh.hosts.configure", {
    name: "丙",
    host: "internal.invalid",
    user: "fixture",
    authKind: "agent",
    expectedRevision: null,
    jumpHostIds: [left.hostId],
  });
  if (!descendant.ok) throw new Error(descendant.error.code);
  const { hostId: childId } = descendant.data as { hostId: string };
  const templateInput = { name: "丙的模板", layout: { kind: "one" }, panes: [{ hostId: childId }] };
  const template = await call("ssh.workspace.templates.save", templateInput);
  const rule = await call("ssh.forwarding.rules.save", {
    name: "丙的规则",
    hostId: childId,
    mode: "local",
    listenPort: 43190,
    target: { host: "127.0.0.1", port: 2222 },
    resume: false,
  });
  if (!template.ok || !rule.ok) throw new Error("Could not configure route references");
  const change = {
    targets: [{ hostId: left.hostId, expectedRevision: leftRevision }],
    change: { action: "setJump", jumpHostId: alternative.hostId },
  };
  expect(await call(capability, change)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  const preview = await call("ssh.routes.preview", change);
  expect(preview).toMatchObject({
    ok: true,
    data: {
      hosts: expect.arrayContaining([
        { id: childId, name: "丙", before: ["跳板", "甲", "丙"], after: ["备用跳板", "甲", "丙"] },
      ]),
      templates: ["丙的模板"],
      rules: ["丙的规则"],
    },
  });
  if (!preview.ok) throw new Error(preview.error.code);
  const { id: templateId, revision } = template.data as { id: string; revision: string };
  expect(
    await call("ssh.workspace.templates.save", {
      ...templateInput,
      name: "已并发更新的模板",
      previous: { id: templateId, expectedRevision: revision },
    }),
  ).toMatchObject({ ok: true });
  expect(
    await call(capability, { ...change, previewRevision: (preview.data as { revision: string }).revision }),
  ).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
  expect(await call("ssh.hosts.list")).toMatchObject({
    ok: true,
    data: expect.arrayContaining([
      expect.objectContaining({ id: left.hostId, revision: leftRevision, jumpHostIds: [jump.hostId] }),
    ]),
  });
  const updatedPreview = await call("ssh.routes.preview", change);
  if (!updatedPreview.ok) throw new Error(updatedPreview.error.code);
  expect(
    await call(capability, { ...change, previewRevision: (updatedPreview.data as { revision: string }).revision }),
  ).toEqual({ ok: true, data: { skipped: [], updated: [left.hostId] } });
});

test("首次 SSH 主机发布失败时清理解锁文件与封装，重试可保存，只读副本拒绝解锁", async () => {
  const { vault, root, add, hosts, configurations } = await setup();
  const paths = [".huhu/ssh/credentials/unlock.json", ".huhu/ssh/credentials/key.json", ".huhu/ssh/hosts/index.json"];
  const withCommit = vault.files.withCommit.bind(vault.files);
  vi.spyOn(vault.files, "withCommit").mockImplementationOnce((reserved, work) =>
    withCommit(reserved, (write) =>
      work((file, bytes, options) => {
        if (file === paths[2]) throw new Error("synthetic first host write failure");
        return write(file, bytes, options);
      }),
    ),
  );
  await expect(add("中断", undefined, fixturePassword)).rejects.toMatchObject({ code: "INTERNAL" });
  for (const relative of paths) expect(existsSync(path.join(vault.root, relative))).toBe(false);
  expect(await hosts.list()).toEqual([]);
  const saved = await add("允许重试", undefined, fixturePassword);
  const readonly = await Vault.open(path.join(root, "vault"), { readOnly: true });
  cleanups.push(() => readonly.close());
  const other = configurations("readonly", readonly);
  expect(await other.list()).toMatchObject([{ id: saved.hostId, configured: false }]);
  await expect(other.unlock("ssh-fixture-wrap", signal)).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
});

test("SSH 解锁材料必须属于当前封装，损坏时拒绝完整备份，分享不选择密钥", async () => {
  const { vault, add, hosts } = await setup();
  await add("测试", undefined, fixturePassword);
  const file = ".huhu/ssh/credentials/unlock.json";
  const unlock = path.join(vault.root, file);
  const intact = readFileSync(unlock);
  expect(intact.includes("ssh-fixture-wrap") || intact.includes(fixturePassword)).toBe(false);
  expect(hostPackageFiles(vault.files, true)).toContainEqual({ path: file, sha256: expect.any(String) });
  writeFileSync(unlock, "{}");
  expect(() => hostPackageFiles(vault.files, true)).toThrow("资料库的 SSH 凭据损坏");
  expect(hostPackageFiles(vault.files).some((entry) => entry.path === file)).toBe(false);
  await expect(hosts.unlock("ssh-fixture-wrap", signal)).rejects.toMatchObject({ code: "SSH_AUTH_FAILED" });
  expect(readFileSync(unlock, "utf8")).toBe("{}");
  rmSync(unlock);
  expect(await hosts.credentialStatus()).toBe("locked");
  await hosts.unlock("ssh-fixture-wrap", signal);
  expect(await hosts.credentialStatus()).toBe("ready");
});

test("外部同步在发布前替换解锁文件时不提交主机，回滚不删除替换文件", async () => {
  const { vault, add, hosts } = await setup();
  const unlock = path.join(vault.root, ".huhu/ssh/credentials/unlock.json");
  const withCommit = vault.files.withCommit.bind(vault.files);
  vi.spyOn(vault.files, "withCommit").mockImplementationOnce((reserved, work) =>
    withCommit(reserved, (write) =>
      work((file, bytes, options) => {
        if (file === ".huhu/ssh/hosts/index.json") writeFileSync(unlock, "other-copy");
        return write(file, bytes, options);
      }),
    ),
  );
  await expect(add("中断", undefined, fixturePassword)).rejects.toMatchObject({ code: "SSH_AUTH_FAILED" });
  expect(readFileSync(unlock, "utf8")).toBe("other-copy");
  expect(await hosts.list()).toEqual([]);
});
