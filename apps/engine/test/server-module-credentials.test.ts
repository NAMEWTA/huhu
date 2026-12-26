import { seedPluginPreferences } from "./fixtures/plugin-preferences.js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cpSync, existsSync, readdirSync, readFileSync, statSync, unlinkSync } from "node:fs";
import path from "node:path";
import { CapabilityResultSchema } from "@huhu/contracts";
import { ModuleCredentials } from "@huhu/kernel";
import { Vault } from "@huhu/vault";
import { assert, expect, test } from "vitest";
import { z } from "zod";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { loopbackSmtp } from "../../../plugins/mail/test/fixtures/smtp.js";
import type { ConnectionStatus } from "../../../plugins/ssh/src/shared/trust.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { boot, type RunningEngine } from "../src/boot.js";
import { createModuleCredentialHost } from "../src/module-credential-host.js";
import { ensureServerState } from "../src/server-state.js";
import { serverCredentialFixture } from "./fixtures/server-credentials.js";

type SafeStatus = { instanceId: string; generation: number; initialized: boolean; locked: boolean };

async function call<T = unknown>(engine: RunningEngine, capability: string, input: unknown = {}): Promise<T> {
  const id = randomUUID();
  const response = await fetch(`http://127.0.0.1:${engine.port}/api/v1/call`, {
    method: "POST",
    headers: { authorization: `Bearer ${engine.rendererToken}`, "content-type": "application/json" },
    body: JSON.stringify({ capability, input, requestId: id, idempotencyKey: id }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`${capability}: HTTP ${response.status}`);
  const reply = CapabilityResultSchema.safeParse(await response.json());
  if (!reply.success) throw new Error(`${capability}: unrecognized capability response`);
  if (!reply.data.ok) throw new Error(`${capability}: ${reply.data.error.code}`);
  return reply.data.data as T;
}

function fileDigest(file: string): string {
  const bytes = readFileSync(file);
  try {
    return createHash("sha256").update(bytes).digest("hex");
  } finally {
    bytes.fill(0);
  }
}

function vaultKeys(directory: string) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .sort()
    .map((name) => {
      const file = path.join(directory, name);
      return { name, mode: statSync(file).mode & 0o777, digest: fileDigest(file) };
    });
}

async function sshStatus(engine: RunningEngine, attemptId: string) {
  return (await call<ConnectionStatus[]>(engine, "ssh.connections.status")).find((row) => row.attemptId === attemptId);
}

test.skipIf(process.platform !== "linux")(
  "Mail and SSH recover from the Vault with a fresh state directory while Safe remains independent",
  { timeout: 30_000 },
  async () => {
    const fixture = serverCredentialFixture();
    using _directory = fixture.directory;
    const { state, vault: vaultPath, keyDirectory } = fixture;
    const newState = path.join(fixture.directory.path, "new-state");
    const mailPassword = randomUUID();
    const sshPassword = randomUUID();
    const safeMaster = randomUUID();
    const safeEntryPassword = randomUUID();
    const message = (uid: number, subject: string) => ({
      uidValidity: 12,
      uid,
      subject,
      source: `Subject: ${subject}\r\n\r\nLoopback fixture.\r\n`,
    });
    const messages = [message(42, "Before restart")];
    let imapAuthentications = 0;
    let sshPasswordAttempts = 0;
    let live: RunningEngine | undefined;
    const stopFixtures: (() => Promise<void>)[] = [];

    async function start(create: boolean) {
      if (create) seedPluginPreferences(vaultPath, { safe: true, mail: true, ssh: true });
      live = await boot({
        vaultPath,
        moduleCredentialRoot: ensureServerState(vaultPath, create ? state : newState),
        create,
        taskDispatchExecutor: null,
      });
      expect(live.moduleCredentialHost).toBeDefined();
      return live;
    }

    try {
      const imap = await openImapFixture({
        windows: { INBOX: { uidValidity: 12, messages } },
        acceptPassword: (value) => {
          if (value !== mailPassword) return false;
          imapAuthentications++;
          return true;
        },
      });
      stopFixtures.push(imap.close);
      const smtp = await loopbackSmtp(mailPassword);
      smtp.configure("reject-rcpt");
      stopFixtures.push(smtp.close);
      const ssh = await startFakeSsh({
        username: "fixture",
        password: sshPassword,
        onAuth: (user, method) => {
          if (user === "fixture" && method === "password") sshPasswordAttempts++;
        },
      });
      stopFixtures.push(ssh.close);

      const initial = await start(true);
      const vaultId = initial.vault.id;
      const instance = initial.moduleCredentialHost?.localVaultInstanceId;
      for (const id of ["mail", "ssh", "safe"]) {
        expect(await call(initial, "plugins.setEnabled", { id, enabled: true })).toMatchObject({
          runtimeState: "active",
        });
      }
      expect(statSync(state).mode & 0o777).toBe(0o700);
      expect(vaultKeys(keyDirectory)).toEqual([]);

      await call(initial, "safe.setup", { password: safeMaster });
      const { instanceId, generation } = await call<SafeStatus>(initial, "safe.status");
      const entry = await call<{ entryId: string; accountIds: string[] }>(initial, "safe.entries.create", {
        session: { instanceId, generation },
        expectedRevision: 0,
        name: "Loopback Safe fixture",
        accounts: [{ account: "fixture", password: safeEntryPassword }],
      });
      await call(initial, "safe.lock");
      expect(await call(initial, "safe.status")).toMatchObject({ initialized: true, locked: true });
      expect(vaultKeys(keyDirectory)).toEqual([]);

      const setup = await call<{ setupId: string }>(initial, "mail.accounts.testConnection", {
        requestId: randomUUID(),
        settings: {
          provider: "custom_imap",
          email: "fixture@example.invalid",
          label: "Loopback mailbox",
          auth: "password",
          imap: { host: "127.0.0.1", port: imap.port, security: "none" },
          smtp: { host: "127.0.0.1", port: smtp.port, security: "none" },
          smtpEnabled: true,
        },
        password: mailPassword,
      });
      const { accountId } = await call<{ accountId: string }>(initial, "mail.accounts.save", {
        setupId: setup.setupId,
        folders: ["INBOX"],
      });
      expect(imapAuthentications).toBeGreaterThan(0);
      expect(vaultKeys(keyDirectory)).toHaveLength(1);

      const { hostId } = await call<{ hostId: string }>(initial, "ssh.hosts.configure", {
        name: "Loopback SSH",
        host: "127.0.0.1",
        port: ssh.port,
        user: "fixture",
        authKind: "password",
        expectedRevision: null,
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [{ purpose: "password", action: "replace", value: sshPassword }],
      });
      const { attemptId } = await call<{ attemptId: string }>(initial, "ssh.connect", { hostId, background: true });
      await expect
        .poll(() => sshStatus(initial, attemptId), { timeout: 5_000 })
        .toMatchObject({ state: "waiting", prompt: { fingerprint: ssh.fingerprint } });
      const waiting = await sshStatus(initial, attemptId);
      assert(waiting?.state === "waiting");
      expect(
        await call(initial, "ssh.hostKey.decide", {
          attemptId,
          hop: waiting.prompt.hop,
          promptId: waiting.prompt.promptId,
          accept: true,
          remember: true,
        }),
      ).toEqual({ applied: true });
      await expect
        .poll(() => sshStatus(initial, attemptId), { timeout: 5_000 })
        .toMatchObject({ state: "connected", hostId });
      expect(sshPasswordAttempts).toBeGreaterThan(0);
      const keys = vaultKeys(keyDirectory);
      expect(keys.map(({ mode }) => mode)).toEqual([0o600]);
      const sshCredentials = path.join(vaultPath, ".huhu", "ssh", "credentials");
      expect(readdirSync(sshCredentials).sort()).toEqual(["key.json", "unlock.json"]);
      expect(statSync(keyDirectory).mode & 0o777).toBe(0o700);

      await initial.shutdown();
      live = undefined;
      expect(existsSync(initial.descriptorPath)).toBe(false);
      await expect.poll(() => ssh.closed(), { timeout: 5_000 }).toBe(ssh.conns.length);
      const beforeImap = imapAuthentications;
      const beforeSsh = sshPasswordAttempts;
      const beforeSmtp = smtp.counts.authenticated;
      const beforeFetch = imap.fetchRequests.length;
      messages.push(message(43, "Arrived after shutdown"));

      expect(existsSync(newState)).toBe(false);
      const restarted = await start(false);
      expect(statSync(newState).mode & 0o777).toBe(0o700);
      expect(restarted.vault.id).toBe(vaultId);
      expect(restarted.moduleCredentialHost?.localVaultInstanceId).toBe(instance);
      expect(await call(restarted, "safe.status")).toMatchObject({ initialized: true, locked: true });

      const refreshed = await call<{ message: unknown }>(restarted, "mail.sync.refresh", {
        accountId,
        folder: "INBOX",
        requestId: randomUUID(),
      });
      expect(refreshed.message).toMatchObject({ accountId, uid: 43, subject: "Arrived after shutdown" });
      expect(imapAuthentications).toBeGreaterThan(beforeImap);
      expect(imap.fetchRequests.length).toBeGreaterThan(beforeFetch);

      expect(await call(restarted, "mail.accounts.list")).toMatchObject({
        accounts: [{ accountId, definition: { settings: { smtp: { host: "127.0.0.1", port: smtp.port } } } }],
      });
      const draftId = randomUUID();
      const saved = await call<{ revision: string }>(restarted, "mail.drafts.save", {
        draftId,
        expectedRevision: null,
        draft: {
          accountId,
          to: ["blocked@example.invalid"],
          cc: [],
          bcc: [],
          subject: "Loopback authentication fixture",
          body: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "The loopback server refuses recipients before DATA." }],
              },
            ],
          },
        },
      });
      const { operationId } = await call<{ operationId: string }>(restarted, "mail.outbox.submit", {
        draftId,
        expectedRevision: saved.revision,
      });
      await expect
        .poll(() => call(restarted, "mail.outbox.status", { operationId }), { timeout: 5_000 })
        .toMatchObject({ state: "not-delivered", stage: "envelope", smtpCode: 550 });
      expect(smtp.counts.authenticated).toBeGreaterThan(beforeSmtp);
      expect(smtp.counts.data).toBe(0);
      expect(smtp.messages).toHaveLength(0);

      const again = await call<{ attemptId: string }>(restarted, "ssh.connect", { hostId, background: true });
      expect(again.attemptId).not.toBe(attemptId);
      await expect
        .poll(() => sshStatus(restarted, again.attemptId), { timeout: 5_000 })
        .toMatchObject({ state: "connected", hostId });
      expect(sshPasswordAttempts).toBeGreaterThan(beforeSsh);
      expect(await call(restarted, "safe.status")).toMatchObject({ locked: true });

      await call(restarted, "safe.unlock", { password: safeMaster });
      const active = await call<SafeStatus>(restarted, "safe.status");
      expect(active).toMatchObject({ locked: false, initialized: true });
      const revealed = await call<{ password: string }>(restarted, "safe.accounts.reveal", {
        session: { instanceId: active.instanceId, generation: active.generation },
        entryId: entry.entryId,
        accountId: entry.accountIds[0],
      });
      expect(revealed.password === safeEntryPassword).toBe(true);
      expect(vaultKeys(keyDirectory)).toEqual(keys);
    } finally {
      try {
        await live?.shutdown();
      } finally {
        await Promise.all(stopFixtures.map((stop) => stop()));
      }
    }
  },
);

test.skipIf(process.platform !== "linux")(
  "a full Vault copy preserves both credentials and revoking one leaves the other intact",
  async () => {
    const { directory, state, vault: vaultPath, keyDirectory } = serverCredentialFixture();
    using _directory = directory;
    const replica = path.join(directory.path, "replica");
    const replicaState = path.join(directory.path, "replica-state");
    const replicaKeys = path.join(replica, ".huhu", "module-credential-keys");
    const target = { host: "fixture.invalid" };
    const value = randomBytes(24).toString("base64url");
    const otherValue = randomBytes(24).toString("base64url");
    const openHost = (vault: Vault, location: string) => {
      const host = createModuleCredentialHost(vault, ensureServerState(vault.root, location));
      if (!host) throw new Error("Test module credential host was unavailable");
      return host;
    };
    const makeOwner = (vault: Vault, host: ReturnType<typeof openHost>, pluginId: string) => {
      return new ModuleCredentials({
        ...host,
        vault,
        pluginId,
        definition: z.strictObject({ host: z.string() }),
        targets: ({ host }) => ({ password: host }),
      });
    };

    let vault = await Vault.open(vaultPath, { create: true });
    try {
      const original = openHost(vault, state);
      const first = makeOwner(vault, original, "test.first-module");
      const saved = await first.save({
        entityId: "endpoint",
        expectedRevision: null,
        definition: target,
        actions: [{ purpose: "password", action: "replace", value }],
      });
      const originalEntries = readdirSync(keyDirectory);
      expect(saved.authState.password).toBe("configured");
      expect(originalEntries).toHaveLength(1);
      const other = makeOwner(vault, original, "test.other-module");
      await other.save({
        entityId: "endpoint",
        expectedRevision: null,
        definition: target,
        actions: [{ purpose: "password", action: "replace", value: otherValue }],
      });
      const otherEntry = readdirSync(keyDirectory).find((name) => !originalEntries.includes(name));
      if (!otherEntry) throw new Error("Second module should have its own protected key");
      const otherDigest = fileDigest(path.join(keyDirectory, otherEntry));

      await vault.close();
      cpSync(vaultPath, replica, { recursive: true });
      vault = await Vault.open(replica);
      const copied = openHost(vault, replicaState);
      expect(copied.localVaultInstanceId).not.toBe(original.localVaultInstanceId);
      const reopened = makeOwner(vault, copied, "test.first-module");
      expect(await reopened.use("endpoint", ["password"], async (_, keys) => keys.get("password") === value)).toBe(
        true,
      );
      const cleared = await reopened.save({
        entityId: "endpoint",
        expectedRevision: saved.revision,
        definition: target,
        actions: [{ purpose: "password", action: "clear" }],
      });
      expect(cleared.authState.password).toBe("unconfigured");
      expect(readdirSync(replicaKeys)).toEqual([otherEntry]);
      expect(readdirSync(keyDirectory)).toHaveLength(2);
      expect(fileDigest(path.join(replicaKeys, otherEntry))).toBe(otherDigest);
      const retained = makeOwner(vault, copied, "test.other-module");
      const readOther = () =>
        retained.use("endpoint", ["password"], async (_, keys) => keys.get("password") === otherValue);
      expect(await readOther()).toBe(true);
      unlinkSync(path.join(replicaKeys, otherEntry));
      expect((await retained.list())[0]?.authState.password).toBe("needs-reconfiguration");
      await expect(readOther()).rejects.toMatchObject({ code: "missing-key" });
      expect(readdirSync(replicaKeys)).toEqual([]);
      expect(fileDigest(path.join(keyDirectory, otherEntry))).toBe(otherDigest);
    } finally {
      await vault.close();
    }
  },
);
