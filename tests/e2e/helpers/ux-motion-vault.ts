import { cpSync, mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Page } from "@playwright/test";
import { OperationLog, SemanticRepository, VaultFiles } from "../../../packages/vault/src/index.js";
import { saveRecord } from "../../../plugins/ledger/src/engine/records.js";
import { bookPath, indexPath, indexSchema, stateSchema, type BookState } from "../../../plugins/ledger/src/engine/store.js";
import { seedTaskScrollVault } from "../../perf/scale-vault.js";
import { call } from "../knowledge/session-slow-bridge.js";
import { openApp, withPluginChoices } from "./launch.js";

export const uxMotionRecordCount = 1_000;
const bookId = "00000000-0000-4000-8000-000000000001";
const accountId = "00000000-0000-4000-8000-000000000002";
const fixtureRevision = "00000000-0000-4000-8000-000000000003";
const fixtureDate = "2026-01-01";

function prepareInbox(vault: string) {
  const files = new VaultFiles(vault);
  const repo = new SemanticRepository(files, new OperationLog(files, path.join(vault, ".huhu", "ux12-fixture-ops")));
  mkdirSync(path.join(vault, "Inbox"), { recursive: true });
  for (let index = 0; index < uxMotionRecordCount; index++) {
    const title = `UX12 收件 ${index}`;
    const createdAt = new Date(Date.UTC(2026, 0, 1, 0, -index)).toISOString();
    const { step } = repo.prepareCreate("capture", { title, source: "quick", status: "pending", createdAt }, `样本正文 ${index}。`, `cap-uxmotion${index.toString(36)}`);
    writeFileSync(path.join(vault, step.path), step.bytes);
  }
}

function prepareLedger(vault: string) {
  const state: BookState = {
    ...stateSchema.parse({
      book: { id: bookId, name: "UX12 流水夹具", defaultCurrency: "TWD", status: "active", schemaVersion: 1, revision: fixtureRevision },
      accounts: [{ id: accountId, bookId, name: "UX12 银行", type: "bank", currency: "TWD", status: "active" }],
      bases: [{ bookId, accountId, effectiveBusinessDate: fixtureDate, balanceMinor: "0", revision: fixtureRevision }],
      records: [],
    }),
    zone: "UTC",
  };
  for (let index = 0; index < uxMotionRecordCount; index++) {
    saveRecord(
      state,
      {
        type: index % 2 === 0 ? "expense" : "income",
        occurredAt: new Date(Date.UTC(2026, 0, 1 + Math.floor(index / 20), 0, index % 20)).toISOString(),
        currency: "TWD",
        accountId,
        amountMinor: String((index + 1) * 100),
        payee: null,
        memo: `UX12 样本 ${index}`,
        categoryId: null,
        tagIds: [],
        attachmentIds: [],
      },
      `UX12 流水 ${index}`,
    );
  }
  const { zone: _zone, ...stored } = state;
  const write = (name: string, data: unknown) => {
    const file = path.join(vault, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(data) + "\n");
  };
  write(bookPath(bookId), stateSchema.parse(stored));
  write(indexPath, indexSchema.parse({ format: 1, ids: [bookId], activeBookId: bookId }));
}

export async function openUxMotionApp() {
  using tasks = mkdtempDisposableSync(path.join(tmpdir(), "huhu-ux12-tasks-"));
  await seedTaskScrollVault(tasks.path, uxMotionRecordCount);
  const desktop = await openApp(
    {},
    withPluginChoices({ tasks: true, inbox: true, ledger: true }, (vault) => {
      cpSync(tasks.path, vault, { recursive: true });
      prepareInbox(vault);
      prepareLedger(vault);
    }),
    process.env["HUHU_UX12_DESKTOP_APP"],
  );
  // Chromium can report a visible document while the native Wayland window is still unmapped.
  // Bring the measured surface onscreen before collecting any foreground frame intervals.
  try {
    const native = await desktop.app.browserWindow(desktop.page);
    await native.evaluate((window) => {
      if (!window.isVisible()) window.show();
      window.focus();
    });
  } catch (error) {
    await desktop.close();
    throw error;
  }
  return {
    ...desktop,
    async close() {
      const child = desktop.app.process();
      try {
        if (child.exitCode === null && child.signalCode === null) {
          // Keep the renderer connected until it has acknowledged the normal desktop quit.
          await Promise.all([desktop.app.waitForEvent("close", { timeout: 30_000 }), desktop.app.evaluate(({ app }) => app.quit())]);
        }
      } catch (error) {
        // Only the Electron launched for this disposable fixture belongs to this test.
        // Windows launchers can exit before their Electron child. Address the
        // isolated fixture itself and keep the original shutdown failure.
        await desktop.app.evaluate(({ app }) => app.exit(1)).catch(() => undefined);
        if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
        throw error;
      } finally {
        await desktop.close();
      }
    },
  };
}

export async function readUxMotionCounts(page: Page) {
  const tasks = await call<unknown[]>(page, "tasks.list", { status: ["open"] });
  const inbox = await call<unknown[]>(page, "inbox.list", { status: "pending" });
  const ledger = await call<{ total: number }>(page, "ledger.records.list", { bookId, pageSize: 1 });
  return { tasks: tasks.length, inbox: inbox.length, ledger: ledger.total };
}
