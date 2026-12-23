import { seedPluginPreferences } from "./fixtures/plugin-preferences.js";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { CapabilityResultSchema } from "@huhu/contracts";
import { assert, expect, test } from "vitest";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { loopbackSmtp } from "../../../plugins/mail/test/fixtures/smtp.js";
import type { ConnectionStatus } from "../../../plugins/ssh/src/shared/trust.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { boot, type RunningEngine } from "../src/boot.js";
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

function wrappedKeys(directory: string) {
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
  "Mail uses the supplied root and SSH uses its Vault passphrase after restart while Safe remains independent",
  { timeout: 30_000 },
  async () => {
    const fixture = serverCredentialFixture();
    using _directory = fixture.directory;
    const { state, vault: vaultPath, rootFile, protectedDirectory } = fixture;
    const originalRoot = fileDigest(rootFile);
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
      const protection = fixture.provider();
      if (create) seedPluginPreferences(vaultPath, { safe: true, mail: true, ssh: true });
      live = await boot({
        vaultPath,
        desktopUserData: state,
        moduleCredentialProtection: protection,
        create,
        taskDispatchExecutor: null,
      });
      expect(live.moduleCredentialHost?.protection === protection).toBe(true);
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
      expect(statSync(rootFile).mode & 0o777).toBe(0o600);
      expect(statSync(state).mode & 0o777).toBe(0o700);
      expect(wrappedKeys(protectedDirectory)).toEqual([]);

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
      expect(wrappedKeys(protectedDirectory)).toEqual([]);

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
      expect(wrappedKeys(protectedDirectory)).toHaveLength(1);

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
      const keys = wrappedKeys(protectedDirectory);
      expect(keys.map(({ mode }) => mode)).toEqual([0o600]);
      expect(statSync(path.join(vaultPath, ".huhu/local/ssh/passphrase")).mode & 0o777).toBe(0o600);
      expect(statSync(protectedDirectory).mode & 0o777).toBe(0o700);

      await initial.shutdown();
      live = undefined;
      expect(existsSync(initial.descriptorPath)).toBe(false);
      await expect.poll(() => ssh.closed(), { timeout: 5_000 }).toBe(ssh.conns.length);
      const beforeImap = imapAuthentications;
      const beforeSsh = sshPasswordAttempts;
      const beforeSmtp = smtp.counts.authenticated;
      const beforeFetch = imap.fetchRequests.length;
      messages.push(message(43, "Arrived after shutdown"));

      const restarted = await start(false);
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
      expect(wrappedKeys(protectedDirectory)).toEqual(keys);
      expect(fileDigest(rootFile) === originalRoot).toBe(true);
    } finally {
      try {
        await live?.shutdown();
      } finally {
        await Promise.all(stopFixtures.map((stop) => stop()));
      }
    }
  },
);
