import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { openFixtureMcp } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { execFileSync } from "node:child_process";
import { VaultGit } from "../../versioning/src/engine/repo.js";
import { VaultSync } from "../../versioning/src/engine/sync.js";
import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { EVENT_PAYLOADS } from "@huhu/contracts";
import ssh2 from "ssh2";
import { afterEach, expect, test as engineTest, vi } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { exportPackage } from "../../../packages/vault/src/package/package.js";
import { CapabilityError, EngineClient } from "../../../packages/workbench/src/engine-client/client.js";
import { writeLegacyItem } from "../../safe/test/legacy-fixture.js";
import { startFakeSsh } from "./fake-server.js";
import { makePuttyKey, startFixtureAgent, supportsFixtureAgent } from "./key-auth-fixture.js";
import type { ConnectionStatus } from "../src/shared/trust.js";
import { prepareSshPrivateKey } from "../src/engine/putty-key.js";

type Summary = {
  hostId: string;
  revision: string;
  authKind: string;
  configured: boolean;
  authState: Record<string, string>;
};
type HostRow = { id: string; revision: string; authState: Record<string, string> };
const roots: string[] = [];
const unlockFile = ".huhu/ssh/credentials/unlock.json";
const engines: Array<{ engine: RunningEngine; client: EngineClient }> = [];
const servers: Awaited<ReturnType<typeof startFakeSsh>>[] = [];

async function start(
  vaultPath: string,
  desktopUserData: string,
  create = false,
  choices: Readonly<Record<string, boolean>> = {},
  useVaultStore = false,
) {
  const protection = new TestProtection(desktopUserData);
  if (create) seedPluginPreferences(vaultPath, { ssh: true, ...choices });
  const engine = await boot({
    vaultPath,
    desktopUserData,
    ...(!useVaultStore && { moduleCredentialProtection: protection }),
    create,
  });
  const client = new EngineClient({
    baseUrl: `http://127.0.0.1:${engine.port}`,
    host: { kind: "desktop", token: engine.rendererToken },
    vaultId: engine.vault.id,
  });
  engines.push({ engine, client });
  return { engine, client, protection };
}

async function fixture(choices?: Readonly<Record<string, boolean>>, useVaultStore = false) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-ssh-owner-"));
  roots.push(root);
  const vaultPath = path.join(root, "vault");
  const userData = path.join(root, "user-data");
  mkdirSync(vaultPath);
  mkdirSync(userData);
  return { ...(await start(vaultPath, userData, true, choices, useVaultStore)), root, vaultPath, userData };
}

async function server(options: Parameters<typeof startFakeSsh>[0]) {
  const value = await startFakeSsh(options);
  servers.push(value);
  return value;
}

async function code(pending: Promise<unknown>) {
  try {
    await pending;
    return "OK";
  } catch (error) {
    if (error instanceof CapabilityError) return error.code;
    throw new Error("Test client failed before receiving an SSH result");
  }
}

async function connect(client: EngineClient, engine: RunningEngine, hostId: string, trust = true) {
  const off = engine.events.subscribe((event) => {
    if (event.type !== "ssh.hostKeyPrompt") return;
    const prompt = EVENT_PAYLOADS["ssh.hostKeyPrompt"].parse(event.payload);
    if (prompt.reason === "first" && prompt.hostId === hostId)
      void client
        .call("ssh.hostKey.decide", { attemptId: prompt.attemptId, hop: prompt.hop, accept: trust }, { write: true })
        .catch(() => undefined);
  });
  try {
    return await code(client.call("ssh.connect", { hostId }, { write: true }));
  } finally {
    off();
  }
}

function hasMarker(root: string, secrets: string[]): boolean {
  return readdirSync(root, { recursive: true, withFileTypes: true }).some((entry) => {
    if (!entry.isFile()) return false;
    const bytes = readFileSync(path.join(entry.parentPath, entry.name));
    return secrets.some((secret) => bytes.includes(secret));
  });
}

afterEach(async () => {
  vi.restoreAllMocks();
  try {
    for (const { engine, client } of engines.splice(0).reverse()) {
      try {
        const rows = await client.call<HostRow[]>("ssh.hosts.list").catch(() => []);
        for (const host of rows) {
          await client.call("ssh.hosts.remove", { hostId: host.id, expectedRevision: host.revision });
        }
      } finally {
        await engine.shutdown();
      }
    }
  } finally {
    await Promise.all(servers.splice(0).map((value) => value.close()));
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

engineTest(
  "PPK v2 and v3 keys authenticate through the desktop route using scoped credentials",
  { timeout: 18000 },
  async () => {
    const { client, engine } = await fixture();
    const write = { write: true };
    for (const version of [2, 3] as const) {
      const passphrase = randomUUID();
      const key = makePuttyKey(version, passphrase);
      expect((await prepareSshPrivateKey(key.privateKey, passphrase)).encrypted).toBe(true);
      const remote = await server({ publicKey: key.publicKey });
      const name = "PuTTY v" + version;
      const input = {
        name,
        host: "127.0.0.1",
        port: remote.port,
        user: "fixture",
        authKind: "key",
        expectedRevision: null,
      };
      const credentials = [
        { purpose: "privateKey", action: "replace", value: key.privateKey },
        { purpose: "passphrase", action: "replace", value: passphrase },
      ];
      const wrong = credentials.map((patch) =>
        patch.purpose === "passphrase" ? { ...patch, value: "wrong-fixture" } : patch,
      );
      const { hostId } = await client.call<Summary>(
        "ssh.hosts.configure",
        { ...input, vaultPassphrase: "ssh-fixture-wrap", credentials: version === 2 ? credentials : wrong },
        write,
      );
      if (version === 3) {
        expect(await connect(client, engine, hostId)).toBe("SSH_AUTH_FAILED");
        const { id: keyId } = await client.call<{ id: string }>(
          "ssh.keys.add",
          { action: "import", name, privateKey: key.privateKey, passphrase },
          write,
        );
        const saved = (await client.call<HostRow[]>("ssh.hosts.list")).find(({ id }) => id === hostId)!;
        await client.call(
          "ssh.hosts.configure",
          { ...input, hostId, expectedRevision: saved.revision, keyId, credentials: [] },
          write,
        );
      }
      expect(await connect(client, engine, hostId), `PPK v${version}`).toBe("OK");
      const hostList = JSON.stringify(await client.call("ssh.hosts.list"));
      expect(hostList.includes(passphrase) || hostList.includes("Private-MAC")).toBe(false);
    }
  },
);

engineTest("PPK v3 RSA validates the matching public key and rejects a modified MAC", () => {
  const key = makePuttyKey(3, undefined, "rsa");
  return prepareSshPrivateKey(key.privateKey).then(async (result) => {
    const signer = ssh2.utils.parseKey(result.privateKey);
    if (signer instanceof Error || Array.isArray(signer)) throw new Error("Expected one RSA identity");
    expect(`${signer.type} ${signer.getPublicSSH().toString("base64")}`).toBe(key.publicKey);
    const corrupt = key.privateKey.replace(
      /(Private-MAC: )([a-f0-9])/,
      (_field, label: string, first: string) => label + (first === "0" ? "1" : "0"),
    );
    await expect(prepareSshPrivateKey(corrupt)).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});

engineTest("a blank password stays in password mode and requires a trusted, attempt-bound answer", async () => {
  const { client, root } = await fixture();
  const password = randomUUID();
  const methods: string[] = [];
  const remote = await server({ password, onAuth: (_user, method) => methods.push(method) });
  const write = { write: true };
  const saved = await client.call<Summary>(
    "ssh.hosts.configure",
    {
      name: "blank password",
      host: "127.0.0.1",
      port: remote.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
    },
    write,
  );
  expect(saved).toMatchObject({ authKind: "password", authState: { password: "unconfigured" } });
  const { attemptId } = await client.call<{ attemptId: string }>(
    "ssh.connect",
    { hostId: saved.hostId, background: true },
    write,
  );
  const current = async () =>
    (await client.call<ConnectionStatus[]>("ssh.connections.status")).find((status) => status.attemptId === attemptId);
  await expect.poll(async () => (await current())?.state).toBe("waiting");
  expect(methods).toEqual([]);
  const waiting = await current();
  if (waiting?.state !== "waiting") throw new Error("Missing trust prompt");
  await client.call(
    "ssh.hostKey.decide",
    { attemptId, hop: 0, promptId: waiting.prompt.promptId, accept: true },
    write,
  );
  await expect.poll(async () => (await current())?.state).toBe("auth-waiting");
  const pending = await current();
  if (pending?.state !== "auth-waiting") throw new Error("Missing password prompt");
  const { promptId, hop, method } = pending.authPrompt;
  expect(method).toBe("password");
  expect(methods).not.toContain("password");
  const answer = { attemptId, hop, promptId, answers: [password] };
  expect(await client.call("ssh.authentication.answer", { ...answer, hop: 1 }, write)).toEqual({ applied: false });
  expect(await client.call("ssh.authentication.answer", answer, write)).toEqual({ applied: true });
  await expect.poll(async () => (await current())?.state).toBe("connected");
  expect(await client.call("ssh.authentication.answer", answer, write)).toEqual({ applied: false });
  expect(await client.call("ssh.hosts.list")).toMatchObject([
    { id: saved.hostId, revision: saved.revision, authState: { password: "unconfigured" } },
  ]);
  expect(hasMarker(root, [password])).toBe(false);
});

engineTest("首次保存需要独立口令，临时连接和随库保存均不依赖本机凭据服务", async () => {
  const { client, protection } = await fixture();
  const password = randomUUID();
  const remote = await server({ password });
  const write = { write: true };
  const input = {
    name: "protected storage fixture",
    host: "127.0.0.1",
    port: remote.port,
    user: "fixture",
    authKind: "password",
    expectedRevision: null,
    credentials: [{ purpose: "password", action: "replace", value: password }],
  };
  protection.unavailable = "unavailable";
  await expect(client.call("ssh.hosts.configure", input, write)).rejects.toMatchObject({
    code: "SSH_AUTH_FAILED",
    details: { reason: "vault-phrase-required" },
  });
  expect(await client.call("ssh.hosts.list")).toEqual([]);
  const id = randomUUID();
  await client.call(
    "ssh.quickConnections.start",
    { id, endpoint: `fixture@127.0.0.1:${remote.port}`, authKind: "password" },
    write,
  );
  const current = () =>
    client.call<{ status: ConnectionStatus; shellId?: string } | null>("ssh.quickConnections.status", { id });
  await expect.poll(async () => (await current())?.status.state).toBe("waiting");
  const waiting = (await current())?.status;
  if (waiting?.state !== "waiting") throw new Error("Missing temporary connection trust prompt");
  await client.call(
    "ssh.hostKey.decide",
    { attemptId: waiting.attemptId, hop: 0, promptId: waiting.prompt.promptId, accept: true, remember: false },
    write,
  );
  await expect.poll(async () => (await current())?.status.state).toBe("auth-waiting");
  const authentication = (await current())?.status;
  if (authentication?.state !== "auth-waiting") throw new Error("Missing temporary connection password prompt");
  expect(authentication.authPrompt.method).toBe("password");
  const { attemptId, hop, promptId } = authentication.authPrompt;
  expect(
    await client.call("ssh.authentication.answer", { attemptId, hop, promptId, answers: [password] }, write),
  ).toEqual({ applied: true });
  await expect.poll(current).toMatchObject({ status: { state: "connected" }, shellId: expect.any(String) });
  await client.call("ssh.quickConnections.close", { id }, write);
  expect(await current()).toBeNull();
  await expect.poll(() => remote.closed()).toBe(1);
  expect(await client.call("ssh.hosts.list")).toEqual([]);
  await expect(
    client.call("ssh.hosts.configure", { ...input, vaultPassphrase: password }, write),
  ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  await expect(
    client.call("ssh.hosts.configure", { ...input, vaultPassphrase: randomUUID() }, write),
  ).resolves.toMatchObject({ configured: true });
});

engineTest(
  "separate keyboard-interactive rounds accept their own prompts and reject a stale reply",
  { timeout: 12000 },
  async () => {
    const { client } = await fixture();
    const first = randomUUID();
    const second = randomUUID();
    const remote = await server({
      keyboardRounds: [
        [
          { text: "Fixture identifier", echo: true, answer: "fixture" },
          { text: "First secret", echo: false, answer: first },
        ],
        [{ text: "Second secret", echo: false, answer: second }],
      ],
    });
    const write = { write: true };
    const { hostId } = await client.call<Summary>(
      "ssh.hosts.configure",
      {
        name: "multi-round fixture",
        host: "127.0.0.1",
        port: remote.port,
        user: "fixture",
        authKind: "password",
        expectedRevision: null,
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [{ purpose: "password", action: "replace", value: "try keyboard fixture" }],
      },
      write,
    );
    const state = async () =>
      (await client.call<ConnectionStatus[]>("ssh.connections.status")).find((row) => row.hostId === hostId);
    await client.call("ssh.connect", { hostId, background: true }, write);
    await expect.poll(async () => (await state())?.state).toBe("waiting");
    const waiting = await state();
    if (waiting?.state !== "waiting") throw new Error("Missing trust prompt");
    await client.call(
      "ssh.hostKey.decide",
      { attemptId: waiting.attemptId, hop: 0, promptId: waiting.prompt.promptId, accept: true },
      write,
    );
    async function challenge() {
      await expect.poll(async () => (await state())?.state).toBe("auth-waiting");
      const current = await state();
      if (current?.state !== "auth-waiting") throw new Error("Missing keyboard-interactive prompt");
      return current.authPrompt;
    }
    const round1 = await challenge();
    const answer = ({ attemptId, promptId, hop }: typeof round1, answers: string[]) =>
      client.call("ssh.authentication.answer", { attemptId, promptId, hop, answers }, write);
    expect(round1.questions.map(({ echo }) => echo)).toEqual([true, false]);
    expect(await answer(round1, ["fixture", first])).toEqual({ applied: true });
    await expect
      .poll(async () => {
        const current = await state();
        return current?.state === "auth-waiting" ? current.authPrompt.promptId : undefined;
      })
      .not.toBe(round1.promptId);
    const round2 = await challenge();
    expect(round2.promptId).not.toBe(round1.promptId);
    expect(await answer(round1, ["fixture", first])).toEqual({ applied: false });
    expect(await answer(round2, [second])).toEqual({ applied: true });
    await expect.poll(async () => (await state())?.state).toBe("connected");
  },
);

engineTest.skipIf(!supportsFixtureAgent())(
  "system ssh-agent signs a desktop loopback connection without saving the key",
  { timeout: 12000 },
  async () => {
    const agent = await startFixtureAgent();
    try {
      vi.stubEnv("SSH_AUTH_SOCK", agent.socket);
      const { client, engine } = await fixture();
      const remote = await server({ publicKey: agent.publicKey });
      const { hostId } = await client.call<Summary>(
        "ssh.hosts.configure",
        {
          name: "isolated agent",
          host: "127.0.0.1",
          port: remote.port,
          user: "fixture",
          authKind: "agent",
          expectedRevision: null,
          credentials: [],
        },
        { write: true },
      );
      expect(await connect(client, engine, hostId)).toBe("OK");
      expect(remote.conns).toHaveLength(1);
    } finally {
      vi.unstubAllEnvs();
      await agent.close();
    }
  },
);

engineTest("旧主机文件不读取、不拨号并保留原件", async () => {
  const live = await fixture({ safe: true });
  const remote = await server({});
  const password = randomUUID();
  const vaultPassword = randomUUID();
  await live.client.call("safe.setup", { password: vaultPassword }, { write: true });
  const item = await writeLegacyItem(live.vaultPath, {
    masterPassword: vaultPassword,
    value: password,
    type: "password",
    allowedModules: ["ssh"],
  });
  const oldBytes = [readFileSync(item.metadataPath), readFileSync(item.sealedPath)];
  const folder = path.join(live.vaultPath, ".huhu", "ssh", "hosts");
  mkdirSync(folder, { recursive: true });
  const legacy = {
    id: "host-legacy-test",
    name: "legacy loopback",
    host: "127.0.0.1",
    port: remote.port,
    user: "fixture",
    auth: { kind: "password", secretRef: `safe://${item.id}` },
  };
  const profile = path.join(folder, `${legacy.id}.json`);
  const original = JSON.stringify(legacy);
  writeFileSync(profile, original);
  const records = await live.client.call("ssh.hosts.list");
  expect(records).toEqual([]);
  const catalog = await live.client.call<Array<{ name: string }>>("capabilities.list", { includeInactive: true });
  expect(catalog.map(({ name }) => name)).not.toContain("ssh.hosts.save");
  expect(catalog.map(({ name }) => name)).not.toContain("ssh.hosts.delete");
  await expect(live.client.call("ssh.connect", { hostId: legacy.id }, { write: true })).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  await expect(
    live.client.call<Summary>(
      "ssh.hosts.configure",
      {
        name: "owner behind legacy jump",
        host: "127.0.0.1",
        port: remote.port,
        user: "fixture",
        authKind: "agent",
        jumpHostIds: [legacy.id],
        expectedRevision: null,
      },
      { write: true },
    ),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(
    live.client.call<{ id: string; revision: string }>(
      "ssh.forwarding.rules.save",
      {
        name: "legacy rule",
        hostId: legacy.id,
        mode: "local",
        listenPort: 43190,
        target: { host: "127.0.0.1", port: remote.port },
        resume: false,
      },
      { write: true },
    ),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(remote.conns).toHaveLength(0);
  const current = await live.client.call<Summary>(
    "ssh.hosts.configure",
    {
      name: "现行配置",
      host: "127.0.0.1",
      port: remote.port,
      user: "fixture",
      authKind: "agent",
      expectedRevision: null,
    },
    { write: true },
  );
  expect(await live.client.call("ssh.hosts.list")).toEqual([
    expect.objectContaining({ id: current.hostId, revision: current.revision }),
  ]);
  expect(readFileSync(profile, "utf8")).toBe(original);
  await expect(live.client.call("safe.items.reveal", { id: item.id })).rejects.toMatchObject({
    code: "CAPABILITY_NOT_FOUND",
  });
  expect([readFileSync(item.metadataPath), readFileSync(item.sealedPath)]).toEqual(oldBytes);
});

engineTest("SFTP 拒绝仅绑定主机的旧请求，绑定原文件会话后可读取", async () => {
  const { client, engine } = await fixture();
  const remote = await server({});
  const { hostId } = await client.call<Summary>(
    "ssh.hosts.configure",
    {
      name: "SFTP fixture",
      host: "127.0.0.1",
      port: remote.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: "pw" }],
    },
    { write: true },
  );
  expect(await connect(client, engine, hostId)).toBe("OK");
  await expect(client.call("ssh.sftp.list", { hostId })).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(remote.sftpChannels()).toEqual({ opened: 0, closed: 0 });
  const { fileSessionId } = await client.call<{ fileSessionId: string }>(
    "ssh.fileSessions.open",
    { hostId },
    { write: true },
  );
  await expect(client.call("ssh.sftp.list", { fileSessionId })).resolves.toMatchObject({ path: "/home/test" });
  await vi.waitFor(() => expect(remote.sftpChannels()).toEqual({ opened: 1, closed: 1 }));
});

engineTest(
  "SSH 完整备份换设备自动解锁，分享副本需独立口令且无需本机凭据后端",
  async () => {
    const live = await fixture({ safe: true }, true);
    const secret = randomUUID();
    const remote = await server({ password: secret });
    const profile = {
      name: "loopback",
      host: "127.0.0.1",
      port: remote.port,
      user: "synthetic",
      authKind: "password",
      tags: ["loopback"],
      keepaliveIntervalSec: 0,
    };
    const vaultPassphrase = randomUUID();
    const input = {
      ...profile,
      vaultPassphrase,
      expectedRevision: null,
      credentials: [{ purpose: "password", action: "replace", value: secret }],
    };
    expect(await live.client.call("safe.status")).toMatchObject({ initialized: false });
    const saving = live.client.call<Summary>("ssh.hosts.configure", input, { write: true });
    expect(await code(saving)).toBe("OK");
    const saved = await saving;
    expect(saved).toMatchObject({ authKind: "password", configured: true, authState: { password: "configured" } });
    expect(await connect(live.client, live.engine, saved.hostId)).toBe("OK");
    await live.client.call("ssh.disconnect", { hostId: saved.hostId }, { write: true });
    await live.client.call("safe.setup", { password: randomUUID() });
    await live.client.call("safe.lock");
    expect(await connect(live.client, live.engine, saved.hostId)).toBe("OK");
    await live.client.call("ssh.disconnect", { hostId: saved.hostId }, { write: true });
    await live.client.call("plugins.setEnabled", { id: "safe", enabled: false }, { write: true });
    expect(await connect(live.client, live.engine, saved.hostId)).toBe("OK");

    await live.client.call("plugins.setEnabled", { id: "mcp", enabled: true }, { write: true });
    await live.client.call("gateway.mcp.update", { enabled: true }, { write: true });
    const mcp = await openFixtureMcp(live.engine);
    const cli = new EngineClient({ ...live.client.endpoint, host: { kind: "desktop", token: live.engine.cliToken } });
    expect(await code(cli.call("ssh.hosts.configure", input))).toBe("CAPABILITY_NOT_EXPOSED");
    expect(await mcp.call("ssh.hosts.configure", input)).toMatchObject({
      ok: false,
      error: { code: "CAPABILITY_NOT_EXPOSED" },
    });
    const web = await live.engine.dispatcher.call("web:synthetic", {
      capability: "ssh.hosts.configure",
      requestId: randomUUID(),
      input: {
        ...input,
        authKind: "key",
        credentials: [{ purpose: "identityFile", action: "replace", value: path.join(live.root, "device-key") }],
      },
    });
    expect(web).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
    const catalog = await live.client.call<unknown[]>("capabilities.list");
    expect(JSON.stringify(catalog).includes(secret)).toBe(false);
    const rows = await live.client.call<HostRow[]>("ssh.hosts.list");
    expect(rows).toHaveLength(1);
    expect(rows).toContainEqual(
      expect.objectContaining({
        id: saved.hostId,
        revision: saved.revision,
        tags: ["loopback"],
        keepaliveIntervalSec: 0,
      }),
    );
    expect(JSON.stringify(rows).includes(secret)).toBe(false);
    type Directory = {
      version: string;
      groups: Array<{ groupId: string }>;
      hosts: Array<{ hostId: string; groupId: string | null }>;
    };
    const directory = await live.client.call<Directory>("ssh.hosts.directory");
    expect(directory.hosts.some((host) => host.hostId === saved.hostId)).toBe(true);
    const grouped = await live.client.call<Directory>(
      "ssh.hosts.organize",
      {
        expectedVersion: directory.version,
        operation: { type: "group.create", name: "fixture group", parentId: null },
      },
      { write: true },
    );
    const groupId = grouped.groups[0]?.groupId;
    expect(groupId).toBeTypeOf("string");
    await live.client.call(
      "ssh.hosts.organize",
      { expectedVersion: grouped.version, operation: { type: "hosts.move", hostIds: [saved.hostId], groupId } },
      { write: true },
    );

    const keyPassphrase = randomUUID();
    const keyPair = makePuttyKey(2, keyPassphrase);
    const keyRemote = await server({ publicKey: keyPair.publicKey });
    const key = await live.client.call<{ id: string }>(
      "ssh.keys.add",
      { action: "import", name: "portable", privateKey: keyPair.privateKey, passphrase: keyPassphrase },
      { write: true },
    );
    const keyHost = await live.client.call<Summary>(
      "ssh.hosts.configure",
      { ...profile, name: "key host", port: keyRemote.port, authKind: "key", keyId: key.id, expectedRevision: null },
      { write: true },
    );
    const proxyPassword = randomUUID();
    const proxy = await live.client.call<{ id: string }>(
      "ssh.outboundProxies.save",
      {
        expectedRevision: null,
        name: "portable proxy",
        protocol: "http-connect",
        host: "127.0.0.1",
        port: 3128,
        authentication: { action: "replace", username: "fixture", password: proxyPassword },
      },
      { write: true },
    );
    const secrets = [secret, vaultPassphrase, keyPassphrase, keyPair.privateKey, proxyPassword];
    const exported = await exportPackage(live.vaultPath, path.join(live.root, "vault.zip"));
    expect(exported.files.map((file) => file.path)).toEqual(
      expect.arrayContaining([".huhu/ssh/hosts/index.json", ".huhu/ssh/credentials/key.json", unlockFile]),
    );
    expect(exported.files.some((file) => file.path.startsWith(".huhu/local/"))).toBe(false);
    const restore = async (purpose: "backup" | "share") => {
      const zipPath = path.join(live.root, purpose + ".zip");
      const targetDir = path.join(live.root, purpose);
      await live.client.call("vault.exportPackage", { dest: zipPath, purpose }, { write: true });
      await live.client.call("vault.importPackage", { zipPath, targetDir }, { write: true });
      expect(hasMarker(targetDir, secrets)).toBe(false);
      expect(existsSync(path.join(targetDir, unlockFile))).toBe(purpose === "backup");
      const device = path.join(live.root, purpose + "-device");
      mkdirSync(device);
      const copy = await start(targetDir, device, false, {}, true);
      expect(copy.engine.vault.id).not.toBe(live.engine.vault.id);
      const available = purpose === "backup";
      expect(await copy.client.call("ssh.keys.list")).toMatchObject([{ id: key.id, referenced: true, available }]);
      expect(await copy.client.call("ssh.outboundProxies.list")).toMatchObject({
        profiles: [{ id: proxy.id, authenticated: true, available }],
      });
      return { ...copy, targetDir };
    };
    const backup = await restore("backup");
    expect(await backup.client.call("ssh.hosts.credentialStatus")).toBe("ready");
    expect(await connect(backup.client, backup.engine, saved.hostId)).toBe("OK");
    expect(await connect(backup.client, backup.engine, keyHost.hostId)).toBe("OK");
    await backup.engine.shutdown();
    const restored = await restore("share");
    expect(await restored.client.call("ssh.hosts.list")).toContainEqual(
      expect.objectContaining({ id: saved.hostId, authState: { password: "temporarily-unavailable" } }),
    );
    const priorConnections = remote.conns.length;
    expect(await connect(restored.client, restored.engine, saved.hostId)).toBe("SSH_AUTH_FAILED");
    expect(remote.conns.length).toBe(priorConnections);
    await expect(
      restored.client.call("ssh.hosts.unlock", { vaultPassphrase: randomUUID() }, { write: true }),
    ).rejects.toMatchObject({ code: "SSH_AUTH_FAILED" });
    expect(existsSync(path.join(restored.targetDir, unlockFile))).toBe(false);
    await restored.client.call("ssh.hosts.unlock", { vaultPassphrase }, { write: true });
    expect(existsSync(path.join(restored.targetDir, unlockFile))).toBe(true);
    expect(hasMarker(restored.targetDir, secrets)).toBe(false);
    expect(await connect(restored.client, restored.engine, saved.hostId)).toBe("OK");
    await restored.engine.shutdown();
    const savedTrust = await live.client.call("ssh.knownHosts.list");
    expect(savedTrust).toContainEqual(expect.objectContaining({ fingerprint: remote.fingerprint }));
    await live.engine.shutdown();
    expect(existsSync(path.join(live.vaultPath, ".huhu/ssh/known_hosts"))).toBe(false);
    const copied = path.join(live.root, "copied-vault");
    cpSync(live.vaultPath, copied, { recursive: true });
    const clone = await start(copied, live.userData, false, {}, true);
    expect(await clone.client.call("ssh.knownHosts.list")).toEqual([]);
    expect(await connect(clone.client, clone.engine, saved.hostId)).toBe("OK");
    await clone.engine.shutdown();
    const reopened = await start(live.vaultPath, live.userData, false, {}, true);
    expect(await reopened.client.call("ssh.knownHosts.list")).toEqual(savedTrust);
    expect(await reopened.client.call("ssh.hosts.list")).toContainEqual(
      expect.objectContaining({ id: saved.hostId, revision: saved.revision, keepaliveIntervalSec: 0 }),
    );
    expect((await reopened.client.call<Directory>("ssh.hosts.directory")).hosts).toContainEqual(
      expect.objectContaining({ hostId: saved.hostId, groupId }),
    );
    expect(await connect(reopened.client, reopened.engine, saved.hostId)).toBe("OK");
    const receipts = path.join(reopened.engine.vault.runtimeDir, "idempotency.ndjson");
    expect(existsSync(receipts) && readFileSync(receipts, "utf8").includes("ssh.hosts.configure")).toBe(false);
    expect(hasMarker(live.vaultPath, secrets)).toBe(false);
    expect(hasMarker(live.userData, secrets)).toBe(false);
  },
  60_000,
);

engineTest(
  "受保护配置替换失败与过期编辑保持原凭据，重试可提交",
  async () => {
    const live = await fixture();
    const original = randomUUID();
    const replacement = randomUUID();
    const remote = await server({ password: original });
    const profile = { name: "loopback", host: "127.0.0.1", port: remote.port, user: "synthetic", authKind: "password" };
    const save = (expectedRevision: string | null, value: string, hostId?: string) =>
      live.client.call<Summary>("ssh.hosts.configure", {
        ...profile,
        hostId,
        expectedRevision,
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [{ purpose: "password", action: "replace", value }],
      });
    const creation = save(null, original);
    expect(await code(creation)).toBe("OK");
    const saved = await creation;
    const write = live.engine.vault.files.write.bind(live.engine.vault.files);
    const blocked = vi.spyOn(live.engine.vault.files, "write").mockImplementation((file, bytes, options) => {
      if (file.startsWith(".huhu/ssh/hosts/")) return Promise.reject(new Error("synthetic publication failure"));
      return write(file, bytes, options);
    });
    try {
      expect(await code(save(saved.revision, replacement, saved.hostId))).toBe("INTERNAL");
    } finally {
      blocked.mockRestore();
    }
    expect(await live.client.call("ssh.hosts.list")).toContainEqual(
      expect.objectContaining({ id: saved.hostId, revision: saved.revision }),
    );
    expect(await connect(live.client, live.engine, saved.hostId)).toBe("OK");
    const caller = new EngineClient(live.client.endpoint);
    const omitted = { ...profile, hostId: saved.hostId, expectedRevision: saved.revision };
    const results = await Promise.all([
      code(live.client.call("ssh.hosts.configure", omitted)),
      code(caller.call("ssh.hosts.configure", { ...omitted, name: "second" })),
    ]);
    expect(results.sort()).toEqual(["OK", "VERSION_CONFLICT"]);
    const current = (await live.client.call<HostRow[]>("ssh.hosts.list")).find((row) => row.id === saved.hostId);
    expect(current?.revision).not.toBe(saved.revision);
    expect(await code(save(saved.revision, replacement, saved.hostId))).toBe("VERSION_CONFLICT");
    expect(await connect(live.client, live.engine, saved.hostId)).toBe("OK");
    const cleared = await live.client.call<Summary>("ssh.hosts.configure", {
      ...profile,
      hostId: saved.hostId,
      expectedRevision: current?.revision,
      credentials: [{ purpose: "password", action: "clear" }],
    });
    expect(cleared.configured).toBe(false);
    const { attemptId } = await live.client.call<{ attemptId: string }>(
      "ssh.connect",
      { hostId: saved.hostId, background: true },
      { write: true },
    );
    const clearedStatus = async () =>
      (await live.client.call<ConnectionStatus[]>("ssh.connections.status")).find(
        (status) => status.attemptId === attemptId,
      );
    await expect.poll(async () => (await clearedStatus())?.state).toBe("auth-waiting");
    const pending = await clearedStatus();
    if (pending?.state !== "auth-waiting") throw new Error("Missing password prompt after clearing saved credentials");
    const { hop, promptId } = pending.authPrompt;
    expect(
      await live.client.call("ssh.authentication.answer", { attemptId, hop, promptId, answers: null }, { write: true }),
    ).toEqual({ applied: true });
    await expect.poll(async () => (await clearedStatus())?.state).toBe("failed");
    const replaced = await save(cleared.revision, original, saved.hostId);
    expect(replaced.configured).toBe(true);
    expect(await connect(live.client, live.engine, saved.hostId)).toBe("OK");
    const otherTarget = await server({ password: original });
    const moved = await live.client.call<Summary>("ssh.hosts.configure", {
      ...profile,
      hostId: saved.hostId,
      expectedRevision: replaced.revision,
      port: otherTarget.port,
    });
    expect(moved).toMatchObject({ configured: false, authState: { password: "needs-reconfiguration" } });
    expect(await connect(live.client, live.engine, saved.hostId)).toBe("SSH_AUTH_FAILED");
    expect(otherTarget.conns).toHaveLength(0);
    const rebound = await live.client.call<Summary>("ssh.hosts.configure", {
      ...profile,
      hostId: saved.hostId,
      expectedRevision: moved.revision,
      port: otherTarget.port,
      credentials: [{ purpose: "password", action: "replace", value: original }],
    });
    expect(rebound.configured).toBe(true);
    expect(await connect(live.client, live.engine, saved.hostId)).toBe("OK");
  },
  60_000,
);

engineTest(
  "加密私钥与本机身份文件验证口令和主机信任，复制与删除不跨主机取用凭据",
  async () => {
    const live = await fixture({ safe: true });
    const passphrase = randomUUID();
    const wrong = randomUUID();
    const key = ssh2.utils.generateKeyPairSync("ecdsa", { bits: 256, passphrase, cipher: "aes256-ctr" });
    let authAttempts = 0;
    const remote = await server({ publicKey: key.public, onAuth: () => authAttempts++ });
    const profile = { name: "key fixture", host: "127.0.0.1", port: remote.port, user: "synthetic", authKind: "key" };
    const save = (input: object) =>
      live.client.call<Summary>("ssh.hosts.configure", { ...profile, vaultPassphrase: "ssh-fixture-wrap", ...input });
    const saved = await save({
      expectedRevision: null,
      credentials: [
        { purpose: "privateKey", action: "replace", value: key.private },
        { purpose: "passphrase", action: "replace", value: wrong },
      ],
    });
    expect(await connect(live.client, live.engine, saved.hostId)).toBe("SSH_AUTH_FAILED");
    expect(authAttempts).toBe(0);
    let repaired = await save({
      hostId: saved.hostId,
      expectedRevision: saved.revision,
      credentials: [{ purpose: "passphrase", action: "replace", value: passphrase }],
    });
    expect(await connect(live.client, live.engine, repaired.hostId, false)).toBe("SSH_DISCONNECTED");
    expect(authAttempts).toBe(0);
    expect(await connect(live.client, live.engine, repaired.hostId)).toBe("OK");
    expect(authAttempts).toBeGreaterThan(0);
    await live.client.call("ssh.disconnect", { hostId: repaired.hostId }, { write: true });
    await live.client.call("safe.setup", { password: randomUUID() });
    await live.client.call("safe.lock");
    expect(await connect(live.client, live.engine, repaired.hostId)).toBe("OK");
    await live.client.call("ssh.disconnect", { hostId: repaired.hostId }, { write: true });
    await live.client.call("plugins.setEnabled", { id: "safe", enabled: false }, { write: true });
    expect(await connect(live.client, live.engine, repaired.hostId)).toBe("OK");
    const cleared = await save({
      hostId: repaired.hostId,
      expectedRevision: repaired.revision,
      credentials: [{ purpose: "passphrase", action: "clear" }],
    });
    expect(cleared.authState).toMatchObject({ privateKey: "configured", passphrase: "unconfigured" });
    const attemptsBeforeClear = authAttempts;
    expect(await connect(live.client, live.engine, cleared.hostId)).toBe("SSH_AUTH_FAILED");
    expect(authAttempts).toBe(attemptsBeforeClear);
    repaired = await save({
      hostId: cleared.hostId,
      expectedRevision: cleared.revision,
      credentials: [{ purpose: "passphrase", action: "replace", value: passphrase }],
    });
    expect(await connect(live.client, live.engine, repaired.hostId)).toBe("OK");

    const copy = await live.client.call<Summary>("ssh.hosts.copy", {
      hostId: repaired.hostId,
      expectedRevision: repaired.revision,
      name: "copy",
    });
    expect(copy.hostId).not.toBe(repaired.hostId);
    expect(copy).toMatchObject({
      authKind: "key",
      configured: false,
      authState: { privateKey: "unconfigured", passphrase: "unconfigured" },
    });
    expect(await connect(live.client, live.engine, copy.hostId)).toBe("SSH_AUTH_FAILED");
    const identity = path.join(live.root, "fixture-key");
    writeFileSync(identity, key.private);
    const added = await save({
      name: "local file",
      authKind: "identity-file",
      expectedRevision: null,
      credentials: [
        { purpose: "identityFile", action: "replace", value: identity },
        { purpose: "passphrase", action: "replace", value: passphrase },
      ],
    });
    expect(await connect(live.client, live.engine, added.hostId)).toBe("OK");
    const rows = await live.client.call<HostRow[]>("ssh.hosts.list");
    expect(rows.find((row) => row.id === repaired.hostId)).not.toHaveProperty("keepaliveIntervalSec");
    const bytes = JSON.stringify(rows);
    expect([passphrase, wrong, identity, key.private].some((value) => bytes.includes(value))).toBe(false);
    expect(
      await code(live.client.call("ssh.hosts.remove", { hostId: copy.hostId, expectedRevision: copy.revision })),
    ).toBe("OK");
    expect(await connect(live.client, live.engine, copy.hostId)).toBe("NOT_FOUND");
    expect(await connect(live.client, live.engine, repaired.hostId)).toBe("OK");
    const keyMarker = key.private.split("\n")[1]!;
    expect(hasMarker(live.vaultPath, [passphrase, wrong, identity, keyMarker])).toBe(false);
    expect(hasMarker(live.userData, [passphrase, wrong, identity, keyMarker])).toBe(false);
  },
  60_000,
);

engineTest("Git 新副本自动解锁 SSH，移除解锁文件后须重新输入口令，重启后可用", { timeout: 90_000 }, async () => {
  const live = await fixture();
  live.protection.unavailable = "unavailable";
  const password = randomUUID(),
    vaultPassphrase = randomUUID();
  const remote = await server({ password });
  const saved = await live.client.call<Summary>(
    "ssh.hosts.configure",
    {
      name: "Git copy",
      host: "127.0.0.1",
      port: remote.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      credentials: [{ purpose: "password", action: "replace", value: password }],
      vaultPassphrase,
    },
    { write: true },
  );
  const origin = path.join(live.root, "origin");
  const clone = path.join(live.root, "clone");
  execFileSync("git", ["init", "--bare", "-q", "--initial-branch=main", origin], { windowsHide: true });
  await new VaultGit(live.vaultPath).init();
  execFileSync("git", ["-C", live.vaultPath, "checkout", "-q", "-B", "main"], { windowsHide: true });
  execFileSync("git", ["init", "-q", "--initial-branch=main", clone], { windowsHide: true });
  const sync = async (root: string, mode: "sync" | "pull") => {
    const service = new VaultSync(root, undefined, {}, undefined, false);
    service.update({ remote: origin, branch: "main", mode: "full" });
    await service.run(mode);
  };
  await sync(live.vaultPath, "sync");
  await sync(clone, "pull");
  const unlock = path.join(clone, unlockFile);
  expect(existsSync(unlock)).toBe(true);
  expect(hasMarker(clone, [password, vaultPassphrase])).toBe(false);
  const device = path.join(live.root, "other-device");
  mkdirSync(device);
  const copy = await start(clone, device);
  copy.protection.unavailable = "unavailable";
  expect(await connect(copy.client, copy.engine, saved.hostId)).toBe("OK");
  await copy.client.call("ssh.disconnect", { hostId: saved.hostId }, { write: true });
  rmSync(unlock);
  expect(await copy.client.call("ssh.hosts.list")).toMatchObject([
    { id: saved.hostId, authState: { password: "temporarily-unavailable" } },
  ]);
  await expect(
    copy.client.call("ssh.hosts.unlock", { vaultPassphrase: randomUUID() }, { write: true }),
  ).rejects.toMatchObject({ code: "SSH_AUTH_FAILED", details: { reason: "vault-phrase-invalid" } });
  expect(existsSync(unlock)).toBe(false);
  await copy.client.call("ssh.hosts.unlock", { vaultPassphrase }, { write: true });
  expect(hasMarker(clone, [password, vaultPassphrase])).toBe(false);
  expect(await connect(copy.client, copy.engine, saved.hostId)).toBe("OK");
  await copy.engine.shutdown();
  const reopened = await start(clone, device);
  reopened.protection.unavailable = "locked";
  expect(await connect(reopened.client, reopened.engine, saved.hostId)).toBe("OK");
});

engineTest("SSH 加密材料损坏或被替换时不解锁、不覆盖，也不回显口令", { timeout: 30_000 }, async () => {
  const { vaultPath, client, engine } = await fixture();
  const vaultPassphrase = randomUUID();
  const create = async (name: string) =>
    client.call<Summary>(
      "ssh.hosts.configure",
      {
        name,
        host: "127.0.0.1",
        user: "fixture",
        authKind: "password",
        expectedRevision: null,
        vaultPassphrase,
        credentials: [{ purpose: "password", action: "replace", value: randomUUID() }],
      },
      { write: true },
    );
  const saved = await create("one");
  await create("two");
  const unlock = path.join(vaultPath, unlockFile);
  const intact = readFileSync(unlock, "utf8");
  const item = JSON.parse(intact) as { id: string; key: string };
  expect(hasMarker(vaultPath, [vaultPassphrase])).toBe(false);
  for (const patch of [{ id: randomUUID() }, { key: Buffer.alloc(32).toString("base64") }]) {
    const invalid = JSON.stringify({ ...item, ...patch });
    writeFileSync(unlock, invalid);
    expect(await client.call("ssh.hosts.credentialStatus")).toBe("corrupt");
    await expect(create("three")).rejects.toMatchObject({ code: "SSH_AUTH_FAILED" });
    expect(readFileSync(unlock, "utf8") === invalid).toBe(true);
  }
  writeFileSync(unlock, intact);
  expect(await client.call("ssh.hosts.credentialStatus")).toBe("ready");
  expect(hasMarker(vaultPath, [vaultPassphrase])).toBe(false);
  const profile = path.join(vaultPath, ".huhu/ssh/hosts/index.json");
  const original = readFileSync(profile, "utf8");
  type Stored = { bindings: { ciphertext: string }[] };
  const { entries } = JSON.parse(original) as { entries: [Stored, Stored] };
  const tampered = original.replace(entries[0].bindings[0]!.ciphertext, entries[1].bindings[0]!.ciphertext);
  expect(tampered === original).toBe(false);
  writeFileSync(profile, tampered);
  try {
    const dest = path.join(vaultPath, "..", "damaged.zip");
    await expect(
      client.call("vault.exportPackage", { dest, purpose: "backup" }, { write: true }),
    ).rejects.toMatchObject({ code: "SSH_AUTH_FAILED" });
    expect(existsSync(dest)).toBe(false);
    rmSync(unlock);
    const unauthorized = await engine.dispatcher.call("web:unprivileged", {
      capability: "ssh.hosts.unlock",
      requestId: randomUUID(),
      input: { vaultPassphrase },
    });
    expect(unauthorized).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
    expect(JSON.stringify(unauthorized).includes(vaultPassphrase)).toBe(false);
    await expect(client.call("ssh.hosts.unlock", { vaultPassphrase }, { write: true })).rejects.toMatchObject({
      code: "SSH_AUTH_FAILED",
      details: { reason: "vault-credentials-corrupt" },
    });
    await expect(create("three")).rejects.toMatchObject({ code: "SSH_AUTH_FAILED" });
    expect(existsSync(unlock)).toBe(false);
    expect(await client.call("ssh.hosts.list")).toContainEqual(
      expect.objectContaining({ id: saved.hostId, revision: saved.revision }),
    );
    expect(readFileSync(profile, "utf8") === tampered).toBe(true);
  } finally {
    writeFileSync(profile, original);
  }
});
