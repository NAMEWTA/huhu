import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { _electron as electron, expect, test as base } from "@playwright/test";
import type { Occurrence, PlanDraft, PlanRef } from "../../../packages/contracts/src/index.js";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { loopbackSmtp } from "../../../plugins/mail/test/fixtures/smtp.js";
import { electronEnvironment, rmTree, root, stopVaultCore, testEnv, withPluginChoices } from "../helpers/launch.js";
import { caller, type Call } from "../helpers/task-codex.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

const password = "mail-chain-fixture";
const receiver = "receiver@example.invalid";
const refused = "refused@example.invalid";
type Draft = { draftId: string; revision: string };
type Account = { accountId: string; revision: string; examinedFolders: readonly string[] };
type Session = { page(): Promise<import("@playwright/test").Page>; call: Call; restart(after?: number): Promise<void> };
const test = base.extend<{
  smtp: Awaited<ReturnType<typeof loopbackSmtp>>;
  session: Session;
  account(name: string, folders?: string[]): Promise<Account>;
}>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright requires fixture dependency destructuring.
  smtp: async ({}, use) => {
    const smtp = await loopbackSmtp(password);
    try {
      await use(smtp);
    } finally {
      await smtp.close();
    }
  },
  // oxlint-disable-next-line no-empty-pattern -- Playwright requires fixture dependency destructuring.
  session: async ({}, use) => {
    const directory = mkdtempSync(path.join(tmpdir(), "huhu-mail-chain-"));
    const vault = path.join(directory, "vault");
    const env = electronEnvironment({ ...testEnv(), HUHU_VAULT: vault });
    let app: Awaited<ReturnType<typeof electron.launch>> | undefined;
    async function launch() {
      app = await electron.launch({
        args: [root, "--no-sandbox", "--user-data-dir=" + path.join(directory, "desktop")],
        env,
      });
      const page = await app.firstWindow();
      await engineReady(page);
      return caller(page);
    }
    async function close() {
      const running = app;
      app = undefined;
      try {
        await running?.close();
      } finally {
        await stopVaultCore(vault, env);
      }
    }
    try {
      withPluginChoices({ mail: false, automations: true })(vault);
      let active = await launch();
      await use({
        page: () => app!.firstWindow(),
        call: (capability, input) => active(capability, input),
        async restart(after = 0) {
          await close();
          if (after > Date.now()) await delay(after - Date.now());
          active = await launch();
        },
      });
    } finally {
      await close();
      rmTree(directory);
    }
  },
  account: async ({ session: { call }, smtp }, use) => {
    const servers: Awaited<ReturnType<typeof openImapFixture>>[] = [];
    try {
      await use(async (name, folders = ["INBOX"]) => {
        const imap = await openImapFixture({
          folders: [...folders, "Unselected"].map((path) => ({ path, flags: [] })),
          windows: Object.fromEntries(folders.map((folder) => [folder, { uidValidity: 42, messages: [] }])),
          acceptPassword: (value) => value === password,
        });
        servers.push(imap);
        const local = { host: "127.0.0.1", security: "none" };
        const { setupId } = await call<{ setupId: string }>("mail.accounts.testConnection", {
          settings: {
            provider: "custom_imap",
            email: name + "@example.invalid",
            label: name,
            auth: "password",
            imap: { ...local, port: imap.port },
            smtpEnabled: true,
            smtp: { ...local, port: smtp.port },
          },
          password,
        });
        const { accountId } = await call<{ accountId: string }>("mail.accounts.save", { setupId, folders });
        const { accounts } = await call<{ accounts: { accountId: string; revision: string }[] }>("mail.accounts.list");
        const saved = accounts.find((row) => row.accountId === accountId);
        if (!saved) throw new Error("新账户未出现在 Mail 账户列表");
        return { ...saved, examinedFolders: imap.examinedFolders };
      });
    } finally {
      await Promise.all(servers.map((server) => server.close()));
    }
  },
});

const enable = (call: Call, enabled = true) => call("plugins.setEnabled", { id: "mail", enabled });
const history = async (call: Call, planId: string) =>
  (await call<{ occurrences: Occurrence[] }>("automations.plans.history", { planId, limit: 10 })).occurrences;
const operation = (plan: PlanRef) => ({ planId: plan.planId, expectedRevision: plan.revision, intentId: randomUUID() });

async function save(call: Call, accountId: string, to = [receiver], previous?: Draft) {
  return call<Draft>("mail.drafts.save", {
    draftId: previous?.draftId ?? randomUUID(),
    expectedRevision: previous?.revision ?? null,
    draft: {
      accountId,
      to,
      cc: [],
      bcc: [],
      subject: "预约投递",
      body: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "private fixture body" }] }],
      },
    },
  });
}

async function schedule(call: Call, draft: Draft, at = Date.now() + 3_000) {
  const input: PlanDraft = {
    actionId: "mail.draft.send",
    target: { kind: "mail-draft", id: draft.draftId },
    trigger: { kind: "once", at: new Date(at).toISOString() },
    intent: "enabled",
    params: { draftId: draft.draftId, confirmedRevision: draft.revision, sendWindowMinutes: 1 },
  };
  const preview = await call("automations.plans.preview", input);
  expect(preview).toMatchObject({ missed: { kind: "bounded-window", windowMinutes: 1 } });
  expect(JSON.stringify(preview)).not.toContain(receiver);
  const result = await call<{ outcome: string; plan: PlanRef }>("automations.plans.createUser", {
    ...input,
    intentId: randomUUID(),
  });
  expect(result.outcome).toBe("completed");
  return result.plan.planId;
}

export { test, enable, history, operation, save, schedule, receiver, refused, password, type Draft };
