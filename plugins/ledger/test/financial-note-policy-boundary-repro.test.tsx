// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SettingsSchema } from "@huhu/contracts";
import {
  AppShell,
  bindBrowserVerifier,
  ContributionRegistry,
  createUiStore,
  EngineClient,
  EngineProvider,
  type EngineEndpoint,
} from "@huhu/workbench";
import { createLedgerContributions } from "../src/ui/contributions.js";
import { LedgerModule } from "../src/ui/index.js";
import { LedgerDeletionConnection } from "../src/ui/runtime-entry.js";

const requireRenderer = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url));
type Root = { render(node: ReactNode): void; unmount(): void };
const { createRoot } = requireRenderer("react-dom/client") as { createRoot(container: Element): Root };
const { flushSync } = requireRenderer("react-dom") as { flushSync(update: () => void): void };

class Socket {
  static current: Socket;
  onmessage?: (m: { data: string }) => void;
  onclose?: () => void;
  onopen?: () => void;
  epoch = "fixture-before";
  seq = 0;
  constructor() {
    Socket.current = this;
  }
  hello() {
    this.onmessage?.({ data: JSON.stringify({ type: "hello", epoch: this.epoch, seq: this.seq }) });
  }
  notesDisabledJournalReset() {
    // Exact server resetScope frame shape: a new EventReplay epoch, seq zero,
    // resync without a gap reason. EventStream and commitBoundary are real.
    this.epoch = "fixture-after";
    this.seq = 0;
    this.onmessage?.({ data: JSON.stringify({ type: "resync", epoch: this.epoch, seq: this.seq }) });
  }
  close() {
    this.onclose?.();
  }
}
const endpoint: EngineEndpoint = {
  baseUrl: "http://ordinary-ledger-fixture.test",
  vaultId: "fixture-vault",
  host: { kind: "browser", sessionId: "fixture-user", draftScopeId: "fixture-draft", generation: "1" },
};
const book = {
  id: "398f08da-82a3-4926-b5c9-c3516b883be7",
  name: "合成账本",
  status: "active",
  schemaVersion: 1,
  defaultCurrency: "CNY",
  revision: "book-r1",
};
const owner = { kind: "record", id: "398f08da-82a3-4926-b5c9-c3516b883be8" };
const record = {
  id: owner.id,
  revision: "record-r1",
  type: "expense",
  accountId: "a1",
  currency: "CNY",
  amountMinor: "100",
  occurredAt: "2026-12-02T03:00:00.000Z",
  categoryId: null,
  tagIds: [],
  attachmentIds: [],
};
const accounts = {
  book,
  accounts: [{ id: "a1", name: "现金", status: "active", currency: "CNY" }],
  dictionary: [],
  zone: "UTC",
  businessDate: "2026-12-02",
};
const records = {
  book,
  total: 1,
  totals: [],
  rows: [{ title: "合成流水", businessDate: "2026-12-02", attachments: [], record }],
};
const reference = {
  id: "1e4d54a4-52e6-4cbd-8151-cc1a6b26db70",
  owner,
  resource: { kind: "note", documentId: "fixture-note", path: "Notes/合成关联.md" },
};
let root: Root | undefined;
let host: HTMLDivElement;
let engine: EngineClient;
let ui: ReturnType<typeof createUiStore>;
let notesActive: boolean;
let writes: string[];
let reads: Array<{ name: string; input: unknown; epoch: string }>;
let unbind: () => void;

function response(data: unknown, wrapped = true) {
  return new Response(JSON.stringify(wrapped ? { ok: true, data } : data), {
    headers: { "x-huhu-event-epoch": Socket.current?.epoch ?? "fixture-before", "x-huhu-event-seq": "0" },
  });
}
const fetchFixture: typeof fetch = async (input, init) => {
  const url = new URL(String(input));
  expect(url.origin).toBe(endpoint.baseUrl);
  if (url.pathname.endsWith("/capabilities"))
    return response(
      ["ledger.books.list", "ledger.records.list", "ledger.references.list", "ledger.references.unlink"].map(
        (name) => ({ name }),
      ),
      false,
    );
  expect(url.pathname).toBe("/api/v1/call");
  const request = JSON.parse(String(init?.body));
  const name = request.capability as string;
  reads.push({ name, input: request.input, epoch: Socket.current?.epoch ?? "fixture-before" });
  if (request.idempotencyKey) writes.push(name);
  switch (name) {
    case "settings.get":
      return response(SettingsSchema.parse({}));
    case "vault.info":
      return response({ name: "Fixture", readOnly: false });
    case "plugins.list":
      return response([
        { id: "ledger", desiredEnabled: true, runtimeState: "active" },
        {
          id: "notes",
          desiredEnabled: notesActive,
          runtimeState: notesActive ? "active" : "inactive",
        },
      ]);
    case "ledger.books.list":
      return response({ books: [book], activeBookId: book.id, readOnly: false });
    case "ledger.accounts.list":
      expect(request.input).toMatchObject({ bookId: book.id });
      return response(accounts);
    case "ledger.records.list":
      expect(request.input).toMatchObject({ bookId: book.id });
      return response(records);
    case "ledger.references.list":
      expect(request.input).toEqual({ bookId: book.id, owner });
      return response({
        revision: notesActive ? "refs-before" : "refs-after",
        rows: [{ ...reference, status: notesActive ? "available" : "notes-disabled" }],
      });
    default:
      return response([]);
  }
};
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  if (typeof HTMLDialogElement.prototype.showModal !== "function") {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    });
  }
  if (typeof HTMLDialogElement.prototype.close !== "function") {
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      },
    });
  }
  notesActive = true;
  writes = [];
  reads = [];
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  engine = new EngineClient(endpoint, fetchFixture);
  unbind = bindBrowserVerifier(endpoint, async () => "same");
  ui = createUiStore({ activeModule: "ledger", openTabs: ["home", "ledger"] });
  ui.getState().setSection("ledger", "records");
});
afterEach(async () => {
  await act(() => root?.unmount());
  root = undefined;
  unbind?.();
  host.remove();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
async function tick() {
  await act(async () => vi.advanceTimersByTimeAsync(40));
}
async function settle(check: () => void) {
  let failure: unknown;
  for (let i = 0; i < 10; i++) {
    await tick();
    try {
      check();
      return;
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}
const panel = () => host.querySelector<HTMLElement>('[data-testid="ledger-module"]');
const menuButton = () => panel()?.querySelector<HTMLButtonElement>('[aria-label="合成流水的更多操作"]');
const financial = () =>
  [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].find((d) => {
    const label = d.getAttribute("aria-labelledby");
    return (
      (label && document.getElementById(label)?.textContent === "流水财务笔记") ||
      d.getAttribute("aria-label") === "流水财务笔记"
    );
  });
async function openRecordFinancialNotes() {
  const registry = new ContributionRegistry();
  registry.register(createLedgerContributions(() => undefined, LedgerModule));
  registry.register({
    modules: [
      { id: "home", plugin: "kernel", group: "primary", order: 1, icon: null, title: "Home", component: () => null },
    ],
  });
  registry.setEnabledPlugins(["ledger", "notes"]);
  await act(() =>
    root!.render(
      <EngineProvider client={engine} commitBoundary={flushSync}>
        <LedgerDeletionConnection />
        <AppShell registry={registry} ui={ui} vaultName="Fixture" engineState="ready" />
      </EngineProvider>,
    ),
  );
  await tick();
  await act(() => Socket.current.hello());
  await settle(() => expect(menuButton()).toBeTruthy());
  await act(() => menuButton()!.click());
  const menuItem = () =>
    [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((n) => n.textContent?.trim() === "财务笔记");
  await settle(() => expect(menuItem()).toBeTruthy());
  await act(() => menuItem()!.click());
  await settle(() => {
    expect(financial()).toBeTruthy();
    expect(financial()?.textContent).toContain("合成关联.md");
  });
}

test("真实Web scoped resync重挂账本，当前仍获授权的原流水财务笔记应能以新的Notes停用事实继续查看", async () => {
  await openRecordFinancialNotes();
  const old = panel();
  const oldDialog = financial();
  expect(old).toBeTruthy();
  expect(oldDialog).toBeTruthy();
  // Simulate the other authorized Desktop's normal Notes-disable server result,
  // then deliver the real scoped resync frame. No UI navigation/no repeat links.
  notesActive = false;
  await act(() => Socket.current.notesDisabledJournalReset());
  await settle(() => {
    expect(panel()).not.toBe(old);
    expect(old?.isConnected).toBe(false);
    expect(oldDialog?.isConnected).toBe(false);
    expect(menuButton()).toBeTruthy();
    expect(ui.getState().activeModule).toBe("ledger");
    expect(ui.getState().sections.ledger).toBe("records");
  });
  // Read just the identical, currently authorized synthetic owner directly.
  // This is a read-only proof; it neither opens nor repairs a dialog.
  const exact = await engine.call<{ rows: Array<{ status: string }> }>("ledger.references.list", {
    bookId: book.id,
    owner,
  });
  expect(exact.rows.map(({ status }) => status)).toEqual(["notes-disabled"]);
  expect(reads.some((r) => r.name === "ledger.references.list" && r.epoch === "fixture-after")).toBe(true);
  expect(writes).toEqual([]);
  // Desired ordinary behavior; the old product is expected to fail here
  // only after the real remount and exact current-owner read are proven.
  await settle(() => {
    expect(
      financial(),
      "the actual dialog route should be restored only from current authorized owner data",
    ).toBeTruthy();
    expect(financial()?.textContent).toContain("Notes 已停用");
  });
  expect(writes).toEqual([]);
});
