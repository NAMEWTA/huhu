// @vitest-environment jsdom
import { mergeSettings, SettingsSchema, type Settings } from "@huhu/contracts";
import { CrossfadeSwitch, useWorkbenchFeedback } from "@huhu/ui";
import {
  checkExitParticipants,
  createUiStore,
  EngineProvider,
  localExitRequest,
  ModuleReadsActive,
  queryKey,
  registerExitParticipant,
  registerModuleLeaveGuard,
  registerPageAdmission,
  useCapability,
  useQueryClient,
  type ExitRequest,
  type ModuleContribution,
  type ModuleProtection,
} from "@huhu/workbench";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { URL as FileURL } from "node:url";
import { Activity, act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { MailAccount } from "../src/engine/accounts.js";
import type { Draft } from "../src/engine/drafts.js";
import { MailModule } from "../src/ui/MailModule.js";
import { markSubmission, submissionPending } from "../src/ui/outbox-recovery.js";
import { ModulePane } from "../../../packages/workbench/src/shell/keep-alive.js";

vi.mock("@huhu/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/ui")>();
  return { ...actual, useWorkbenchFeedback: vi.fn(actual.useWorkbenchFeedback) };
});

// Use the repository's desktop renderer without adding a second renderer dependency to Mail.
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const endpoint = {
  baseUrl: "http://mail-pane.test",
  vaultId: "mail-pane-test",
  host: {
    kind: "browser" as const,
    sessionId: "test-session",
    draftScopeId: "test-draft-scope",
    generation: "test-generation",
  },
};
const settingsKey = queryKey(endpoint.vaultId, "settings.get");
const defaults = SettingsSchema.parse({});
const ok = (data: unknown) => Response.json({ ok: true, data });
const failedWrite = () => Response.json({ ok: false, error: { code: "INTERNAL", message: "settings write failed" } });
const address = { host: "mail.example.test", port: 993, security: "tls" } as const;
const account: MailAccount = {
  accountId: "pane-account",
  revision: "pane-revision",
  authState: { "account-password": "configured" },
  definition: {
    format: 1,
    settings: {
      provider: "custom_imap",
      email: "pane@example.test",
      label: "Mail pane fixture",
      auth: "password",
      imap: address,
      smtpEnabled: false,
      smtp: address,
    },
    folders: [{ path: "INBOX", name: "INBOX", delimiter: "/", specialUse: null, flags: [] }],
  },
};

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let restoreRangeGeometry: () => void = () => undefined;

beforeEach(() => {
  // JSDOM does not implement Range geometry; ProseMirror's native paste and
  // selection scrolling still ask it for a rect. Only supply layout geometry,
  // not editor transactions, content, event handling or save outcomes.
  const range = window.Range.prototype;
  const names = ["getClientRects", "getBoundingClientRect"] as const;
  const originals = names.map((name) => Object.getOwnPropertyDescriptor(range, name));
  Object.defineProperty(range, "getClientRects", {
    configurable: true,
    value: () => {
      const rect = new DOMRect(0, 0, 0, 0);
      return Object.assign([rect], { item: (index: number) => (index === 0 ? rect : null) });
    },
  });
  Object.defineProperty(range, "getBoundingClientRect", {
    configurable: true,
    value: () => new DOMRect(0, 0, 0, 0),
  });
  restoreRangeGeometry = () => {
    names.forEach((name, index) => {
      const original = originals[index];
      if (original) Object.defineProperty(range, name, original);
      else Reflect.deleteProperty(range, name);
    });
  };
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  try {
    await act(() => root.unmount());
  } finally {
    container.remove();
    restoreRangeGeometry();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    restoreMailObservationVisibility?.();
    restoreMailObservationVisibility = undefined;
  }
});

async function waitFor(assert: () => void) {
  await vi.waitFor(async () => {
    await act(() => delay(0));
    assert();
  });
}

async function mount(
  options: {
    access?: Promise<Response>;
    read?: Promise<Response>;
    firstWrite?: Promise<Response>;
    accounts?: MailAccount[];
    mailbox?: { latest(): unknown; body(): unknown };
    desktop?: boolean;
    keepMailMounted?: boolean;
    activityMail?: boolean;
    failDraftSave?: () => boolean;
    beforeDraftReceipt?: (attempt: number) => void | Promise<void>;
    unknownSubmission?: boolean;
    actualModulePane?: boolean;
    observeSettingsAtRoot?: boolean;
    commitFirstWriteBeforeResponse?: boolean;
    beforeDiscardReceipt?: () => void | Promise<void>;
  } = {},
) {
  const ui = createUiStore({ activeModule: "mail", openTabs: ["mail"] });
  const writes: Partial<Settings["mail"]>[] = [];
  let stored = defaults;
  let settingsReads = 0;
  const reads = new Map<string, number>();
  let rootSettings: Settings | undefined;
  let draft: Draft | null = null;
  const draftWrites: Array<{ draftId: string; expectedRevision: string | null; draft: Draft }> = [];
  const submits: Array<{ draftId: string; expectedRevision: string | null }> = [];
  const discards: Array<{ draftId: string; expectedRevision: string | null }> = [];
  const protections = new Set<ModuleProtection>();
  const module: ModuleContribution = {
    id: "mail",
    plugin: "mail",
    title: "邮件",
    group: "primary",
    order: 0,
    icon: null,
    component: MailModule,
    keepAlive: "lru",
  };
  const register = (_id: string, protection: ModuleProtection) => {
    protections.add(protection);
    return () => {
      protections.delete(protection);
    };
  };
  const navigate = () => undefined;
  let cache: ReturnType<typeof useQueryClient> | undefined;

  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (String(url).endsWith("/api/v1/capabilities?view=names")) {
      return Response.json(
        (options.desktop ? ["mail.accounts.save", "mail.ai.saveSettings"] : ["mail.drafts.beginAttachmentUpload"]).map(
          (name) => ({ name }),
        ),
      );
    }
    const { capability, input } = JSON.parse(String(init.body)) as {
      capability: string;
      input: {
        patch: { mail: Partial<Settings["mail"]> };
        draftId: string;
        expectedRevision: string | null;
        draft: Draft;
      };
    };
    reads.set(capability, (reads.get(capability) ?? 0) + 1);
    switch (capability) {
      case "vault.info":
        return options.access ?? ok({ readOnly: false });
      case "settings.get":
        settingsReads++;
        return options.read && (!options.observeSettingsAtRoot || settingsReads === 1) ? options.read : ok(stored);
      case "settings.update":
        writes.push(input.patch.mail);
        if (writes.length === 1 && options.firstWrite) {
          if (options.commitFirstWriteBeforeResponse) stored = mergeSettings(stored, input.patch);
          return options.firstWrite;
        }
        stored = mergeSettings(stored, input.patch);
        return ok(stored);
      case "mail.accounts.list":
        return ok({ available: true, accounts: options.accounts ?? [account] });
      case "mail.messages.latest":
        return ok(options.mailbox?.latest() ?? { message: null });
      case "mail.messages.loadBody":
        return ok(options.mailbox?.body() ?? null);
      case "mail.drafts.save": {
        if (options.failDraftSave?.()) return failedWrite();
        expect(input.expectedRevision).toBe(draft?.revision ?? null);
        if (draft) expect(input.draftId).toBe(draft.draftId);
        draftWrites.push({ draftId: input.draftId, expectedRevision: input.expectedRevision, draft: input.draft });
        const saved = {
          ...input.draft,
          draftId: input.draftId,
          revision: "saved-draft-" + draftWrites.length,
          attachments: [],
        };
        draft = saved;
        await options.beforeDraftReceipt?.(draftWrites.length);
        return ok(saved);
      }
      case "mail.outbox.submit":
        submits.push({ draftId: input.draftId, expectedRevision: input.expectedRevision });
        if (options.unknownSubmission)
          return Response.json({ ok: false, error: { code: "TIMEOUT", message: "synthetic receipt missing" } });
        return ok({ operationId: "synthetic-delivery" });
      case "mail.outbox.list":
        return ok({ operations: [] });
      case "mail.drafts.discard":
        expect(input.expectedRevision).toBe(draft?.revision);
        expect(input.draftId).toBe(draft?.draftId);
        discards.push({ draftId: input.draftId, expectedRevision: input.expectedRevision });
        draft = null;
        await options.beforeDiscardReceipt?.();
        return ok({ draftId: input.draftId, discarded: true });
      case "mail.drafts.get":
        return ok({ draft });
      case "mail.drafts.list":
        return ok({ drafts: draft ? [draft] : [] });
      default:
        return ok(null);
    }
  });

  function RootSettingsObserver() {
    rootSettings = useCapability<Settings>("settings.get").data;
    return null;
  }

  function Workspace({ active }: { active: boolean }) {
    cache = useQueryClient();
    const view = <MailModule registerLeaveGuard={(guard) => registerModuleLeaveGuard(ui, "mail", guard)} />;
    // Match the real ModulePane's LRU topology: a retained Crossfade pane suspends
    // effects AND capability reads behind React Activity, not merely hidden CSS.
    const mail = options.actualModulePane ? (
      <ModulePane module={module} ui={ui} navigate={navigate} register={register} alongsideHome={false} />
    ) : options.activityMail ? (
      <ModuleReadsActive.Provider value={active}>
        <Activity mode={active ? "visible" : "hidden"}>{view}</Activity>
      </ModuleReadsActive.Provider>
    ) : (
      view
    );
    return options.keepMailMounted ? (
      <CrossfadeSwitch
        activeKey={active ? "mail" : "tasks"}
        panes={[
          { key: "mail", node: mail },
          { key: "tasks", node: <button data-testid="tasks-target">任务</button> },
        ]}
      />
    ) : active ? (
      mail
    ) : null;
  }

  const render = (active: boolean) =>
    act(() =>
      root.render(
        <EngineProvider
          endpoint={options.desktop ? { ...endpoint, host: { kind: "desktop", token: "mail-test-token" } } : endpoint}
        >
          {options.observeSettingsAtRoot && <RootSettingsObserver />}
          <Workspace active={active} />
        </EngineProvider>,
      ),
    );
  await render(true);
  const separator = () => container.querySelector<HTMLElement>('[role="separator"][aria-label="调整账号栏宽度"]');
  await waitFor(() =>
    expect(
      container.querySelector(
        options.accounts?.length === 0 ? "[data-testid=mail-no-accounts]" : "[data-mail-account]",
      ),
    ).not.toBeNull(),
  );
  if (!options.access && options.accounts?.length !== 0) {
    const compose = Array.from(container.querySelectorAll("button")).find((button) => button.textContent === "写信");
    await waitFor(() => expect(compose?.disabled).toBe(false));
  }
  const resize = (key: string) =>
    act(() => {
      separator()!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });
  const width = () => separator()?.getAttribute("aria-valuenow");
  return {
    ui,
    writes,
    width,
    resize,
    render,
    cache: () => cache!,
    storedDraft: () => draft,
    settingsReads: () => settingsReads,
    reads: (capability: string) => reads.get(capability) ?? 0,
    stored: () => stored,
    rootSettings: () => rootSettings,
    draftWrites,
    submits,
    discards,
    protections,
  };
}

let restoreMailObservationVisibility: (() => void) | undefined;
class MailObservationSocket {
  static instances: MailObservationSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor() {
    MailObservationSocket.instances.push(this);
  }
  sendFrame(frame: Record<string, unknown>) {
    this.onmessage?.({ data: JSON.stringify(frame) });
  }
  open() {
    this.onopen?.();
  }
  close() {
    this.onclose?.();
  }
}

function installMailObservationSocket() {
  MailObservationSocket.instances = [];
  vi.stubGlobal("WebSocket", MailObservationSocket);
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  restoreMailObservationVisibility = () => visibility.mockRestore();
}

it("A21 前台邮件拥有三种搜索快捷键、弹窗优先且离开后不抢全局", async () => {
  installMailObservationSocket();
  const mail = await mount({ keepMailMounted: true });
  const workspace = () => container.querySelector<HTMLElement>('[data-testid="mail-workspace"]')!;
  const trigger = () => workspace().querySelector<HTMLButtonElement>('button[aria-label="搜索邮件"]')!;
  const searchDialog = () => container.querySelector(".hu-mail-search")?.closest<HTMLDialogElement>("dialog") ?? null;
  const press = async (target: Element, options: KeyboardEventInit) => {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...options });
    await act(() => {
      target.dispatchEvent(event);
    });
    return event.defaultPrevented;
  };
  const closeSearch = async () => {
    const dialog = searchDialog()!;
    expect(dialog.open).toBe(true);
    await act(() => {
      dialog.dispatchEvent(new Event("cancel", { bubbles: true, cancelable: true }));
    });
    await waitFor(() => expect(dialog.open).toBe(false));
    await waitFor(() => expect(searchDialog()).toBeNull());
  };
  const keys: KeyboardEventInit[] = [
    { key: "/" },
    { key: "F", ctrlKey: true, shiftKey: true },
    { key: "k", metaKey: true },
  ];
  expect(await press(trigger(), { key: "/", repeat: true })).toBe(true);
  expect(searchDialog()).toBeNull();
  for (const key of keys) {
    expect(await press(trigger(), key)).toBe(true);
    await waitFor(() => expect(searchDialog()?.open).toBe(true));
    const input = searchDialog()!.querySelector("input")!;
    expect(await press(input, { key: "/" })).toBe(false);
    expect(await press(input, { key: "F", ctrlKey: true, shiftKey: true })).toBe(false);
    expect(await press(trigger(), { key: "/", repeat: true })).toBe(false);
    expect(container.querySelectorAll("dialog[open]")).toHaveLength(1);
    await closeSearch();
  }
  const focusedTrigger = trigger();
  await mail.render(false);
  expect(focusedTrigger.isConnected).toBe(true);
  expect(await press(focusedTrigger, { key: "/" })).toBe(false);
  expect(await press(focusedTrigger, { key: "k", ctrlKey: true })).toBe(false);
  expect(searchDialog()).toBeNull();
  await mail.render(true);
  expect(await press(trigger(), { key: "/" })).toBe(true);
  await waitFor(() => expect(searchDialog()?.open).toBe(true));
  expect(mail.draftWrites).toHaveLength(0);
  expect(mail.submits).toHaveLength(0);
});

it("A21 备用搜索键不抢输入、IME、原生查找、其它顶层对话或全局搜索", async () => {
  installMailObservationSocket();
  await mount();
  const workspace = container.querySelector<HTMLElement>('[data-testid="mail-workspace"]')!;
  const trigger = workspace.querySelector<HTMLButtonElement>('button[aria-label="搜索邮件"]')!;
  const input = document.createElement("input");
  const editor = document.createElement("div");
  editor.setAttribute("contenteditable", "true");
  workspace.append(input, editor);
  const press = async (target: Element, options: KeyboardEventInit) => {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...options });
    await act(() => {
      target.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(false);
    expect(container.querySelector(".hu-mail-search")).toBeNull();
  };
  const externalDialog = document.createElement("dialog");
  const palette = document.createElement("div");
  palette.dataset.testid = "command-palette";
  try {
    for (const target of [input, editor]) {
      await press(target, { key: "/" });
      await press(target, { key: "F", ctrlKey: true, shiftKey: true });
    }
    await press(editor, { key: "k", ctrlKey: true });
    await press(trigger, { key: "/", isComposing: true });
    await press(trigger, { key: "F", ctrlKey: true, shiftKey: true, keyCode: 229 });
    await press(trigger, { key: "f", ctrlKey: true });
    await press(trigger, { key: "F", metaKey: true, shiftKey: true });
    await press(trigger, { key: "/", altKey: true });
    document.body.append(externalDialog);
    externalDialog.showModal();
    await press(trigger, { key: "/" });
    await press(trigger, { key: "k", ctrlKey: true });
    externalDialog.close();
    document.body.append(palette);
    await press(trigger, { key: "/" });
    await press(trigger, { key: "F", ctrlKey: true, shiftKey: true });
  } finally {
    input.remove();
    editor.remove();
    externalDialog.remove();
    palette.remove();
  }
});

it("A21 健康事件流下打开实际邮件搜索六十秒无账号轮询或全工作区时钟渲染，新信事件才读真实结果", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  installMailObservationSocket();
  {
    const mail = await mount();
    const socket = MailObservationSocket.instances[0]!;
    await act(async () => {
      socket.sendFrame({ type: "hello", epoch: "mail-clock", seq: 0 });
      await delay(0);
    });
    const search = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "搜索邮件",
    )!;
    await act(() => search.click());
    const input = () => container.querySelector<HTMLInputElement>('.hu-mail-search input[role="combobox"]')!;
    await waitFor(() => expect(input()).toBeTruthy());
    await act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), "普通邮件");
      input().dispatchEvent(new Event("input", { bubbles: true }));
    });
    await waitFor(() => expect(mail.reads("mail.conversations.search")).toBe(1));
    await waitFor(() =>
      expect(
        mail.cache().getQueryState(queryKey(endpoint.vaultId, "mail.accounts.list", { includeMailboxSummary: true }))
          ?.fetchStatus,
      ).toBe("idle"),
    );
    const count = mail.reads("mail.accounts.list");
    const searches = mail.reads("mail.conversations.search");
    const renders = () => vi.mocked(useWorkbenchFeedback).mock.calls.filter(([name]) => name === "mail").length;
    const before = renders();
    for (let i = 0; i < 4; i++)
      await act(async () => {
        socket.sendFrame({ type: "heartbeat", epoch: "mail-clock", seq: 0, serverNowMs: Date.now() });
        await vi.advanceTimersByTimeAsync(15_000);
        await delay(0);
      });
    expect(mail.reads("mail.accounts.list")).toBe(count);
    expect(mail.reads("mail.conversations.search")).toBe(searches);
    expect(renders()).toBe(before);

    await act(async () => {
      socket.sendFrame({
        type: "entity.changed",
        epoch: "mail-clock",
        seq: 1,
        vaultId: endpoint.vaultId,
        id: "mail-changed",
        at: new Date().toISOString(),
        payload: { kind: "mail-message", id: account.accountId, op: "updated" },
      });
      await delay(0);
    });
    await waitFor(() => expect(mail.reads("mail.accounts.list")).toBe(count + 1));
    await waitFor(() => expect(mail.reads("mail.conversations.search")).toBe(searches + 1));
    expect(mail.draftWrites).toHaveLength(0);
    expect(mail.submits).toHaveLength(0);
  }
});

it.each(["cache-event", "history-gap"] as const)(
  "A21 已读本地正文停放后，%s 清除保留的读取但普通停车不丢选择",
  async (kind) => {
    installMailObservationSocket();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(private readonly notify: (entries: IntersectionObserverEntry[]) => void) {}
        observe(target: Element) {
          this.notify([{ target, isIntersecting: true } as IntersectionObserverEntry]);
        }
        disconnect() {}
      },
    );
    const message = {
      accountId: account.accountId,
      folder: "INBOX",
      localMessageId: "cached-ordinary",
      subject: "普通缓存邮件",
      transport: "imap",
      uidValidity: "42",
      uid: 1,
      readState: "synced",
    };
    let cleared = false;
    const mailbox = {
      latest: () => ({ message: cleared ? null : message }),
      body: () =>
        cleared
          ? { state: "needs-refresh" }
          : {
              state: "ready",
              body: { text: "旧缓存正文", attachments: [], untrustedHtml: null },
              sourceDigest: "fixture-digest",
            },
    };
    const mail = await mount({ mailbox, keepMailMounted: true, activityMail: true });
    const socket = MailObservationSocket.instances[0]!;
    await act(async () => {
      socket.sendFrame({ type: "hello", epoch: "mail-cache", seq: 0 });
      await delay(0);
    });
    const select = container.querySelector<HTMLButtonElement>("[data-mail-account]")!;
    await act(() => select.click());
    const latestButton = () =>
      Array.from(container.querySelectorAll("button")).find((button) => button.textContent === "阅读目录最新邮件")!;
    await waitFor(() => expect(latestButton()?.disabled).toBe(false));
    await act(() => latestButton().click());
    await waitFor(() => expect(container.textContent).toContain("旧缓存正文"));
    await mail.render(false);
    await mail.render(true);
    await waitFor(() => expect(container.textContent).toContain("旧缓存正文"));

    await mail.render(false);
    const before = mail.reads("mail.messages.loadBody");
    cleared = true;
    await act(async () => {
      socket.sendFrame(
        kind === "cache-event"
          ? {
              type: "entity.changed",
              epoch: "mail-cache",
              seq: 1,
              vaultId: endpoint.vaultId,
              id: "clear-cache",
              at: new Date().toISOString(),
              payload: { kind: "mail-cache", id: "all", op: "updated" },
            }
          : {
              type: "resync",
              reason: "history-gap",
              epoch: "mail-cache",
              seq: 2,
              vaultId: endpoint.vaultId,
            },
      );
      await delay(0);
    });
    expect(mail.reads("mail.messages.loadBody")).toBe(before);
    expect(
      mail.cache().getQueryData(
        queryKey(endpoint.vaultId, "mail.messages.latest", {
          accountId: account.accountId,
          folder: "INBOX",
        }),
      ),
    ).toBeUndefined();

    await mail.render(true);
    expect(container.textContent).not.toContain("旧缓存正文");
    await waitFor(() => expect(latestButton()?.disabled).toBe(true));
    expect(mail.reads("mail.messages.loadBody")).toBe(before);
    expect(mail.draftWrites).toHaveLength(0);
    expect(mail.submits).toHaveLength(0);
  },
);

it("A21 停放事件标记失效，真正断流仅活动页有限复核，恢复和二次停放不遗留轮询", async () => {
  installMailObservationSocket();
  const rows = [account];
  const mail = await mount({ accounts: rows, keepMailMounted: true, activityMail: true });
  const key = queryKey(endpoint.vaultId, "mail.accounts.list", { includeMailboxSummary: true });
  const first = MailObservationSocket.instances[0]!;
  await act(async () => {
    first.sendFrame({ type: "hello", epoch: "mail-outage", seq: 0 });
    await delay(0);
  });
  await waitFor(() => expect(mail.cache().getQueryState(key)?.fetchStatus).toBe("idle"));
  await mail.render(false);
  const parkedCount = mail.reads("mail.accounts.list");
  rows[0] = { ...account, revision: "new-account-revision" };
  await act(async () => {
    first.sendFrame({
      type: "entity.changed",
      epoch: "mail-outage",
      seq: 1,
      vaultId: endpoint.vaultId,
      id: "account-change",
      at: new Date().toISOString(),
      payload: { kind: "mail-account", id: account.accountId, op: "updated" },
    });
    await delay(0);
  });
  expect(mail.cache().getQueryState(key)?.isInvalidated).toBe(true);
  expect(mail.reads("mail.accounts.list")).toBe(parkedCount);

  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  const tick = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  await act(() => first.close());
  await tick(30_000);
  expect(mail.reads("mail.accounts.list")).toBe(parkedCount);
  const reconnect = MailObservationSocket.instances.at(-1)!;
  expect(reconnect).not.toBe(first);

  await mail.render(true);
  await tick(20);
  expect(mail.reads("mail.accounts.list")).toBeGreaterThan(parkedCount);
  expect(mail.cache().getQueryData<{ accounts: MailAccount[] }>(key)?.accounts[0]?.revision).toBe(
    "new-account-revision",
  );
  const activeCount = mail.reads("mail.accounts.list");
  await tick(14_900);
  expect(mail.reads("mail.accounts.list")).toBe(activeCount);
  await tick(150);
  expect(mail.reads("mail.accounts.list")).toBe(activeCount + 1);

  await act(() => reconnect.open());
  await tick(20);
  const recoveredCount = mail.reads("mail.accounts.list");
  await tick(30_000);
  expect(mail.reads("mail.accounts.list")).toBe(recoveredCount);
  await act(() => reconnect.close());
  await mail.render(false);
  const parkedAgain = mail.reads("mail.accounts.list");
  await tick(30_000);
  expect(mail.reads("mail.accounts.list")).toBe(parkedAgain);
  expect(mail.draftWrites).toHaveLength(0);
  expect(mail.submits).toHaveLength(0);
});

it("shows a single account empty state when the Vault has no mailboxes", async () => {
  await mount({ accounts: [], desktop: true });
  const empty = () => container.querySelector("[data-testid=mail-no-accounts]")!;
  expect(empty().textContent).toContain("还没有邮箱账户");
  await waitFor(() => expect(empty().querySelector("[data-mail-add-account]")?.textContent).toBe("添加第一个邮箱"));
  expect(
    container.querySelector(".hu-mail-account-columns, .hu-mail-conversation-list, .hu-mail-reading-empty"),
  ).toBeNull();
});

it("collapses Cc and Bcc in the composer until the toggle opens them", async () => {
  // jsdom 没有模态 <dialog>；以 open 属性代替。
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  await mount();
  const compose = () =>
    Array.from(container.querySelectorAll("button")).find((button) => button.textContent === "写信")!;
  await act(async () => compose().click());
  await waitFor(() => expect(document.querySelector('input[name="to"]')).not.toBeNull());
  expect(document.querySelector('input[name="cc"]')).toBeNull();
  expect(document.querySelector('input[name="bcc"]')).toBeNull();
  const toggle = Array.from(document.querySelectorAll("button")).find(
    (button) => button.textContent === "抄送 / 密送",
  )!;
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  await act(async () => toggle.click());
  expect(document.querySelector('input[name="cc"]')).not.toBeNull();
  expect(document.querySelector('input[name="bcc"]')).not.toBeNull();
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
});

it.each([true, false])("取消离开时未保存的草稿和分栏宽度都保留，反馈归邮件模块（宽度写入成功 %s）", async (saved) => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  const firstWrite = Promise.withResolvers<Response>();
  const save = vi.fn(() => false);
  const mail = await mount({ firstWrite: firstWrite.promise, failDraftSave: save });
  expect(useWorkbenchFeedback).toHaveBeenCalledWith("mail");
  expect(useWorkbenchFeedback).not.toHaveBeenCalledWith("reminders");
  await mail.resize("End");
  const button = (label: string) =>
    Array.from(container.querySelectorAll("button")).find((entry) => entry.textContent === label)!;
  await act(() => button("写信").click());
  const subject = () => container.querySelector<HTMLInputElement>('input[name="subject"]')!;
  await waitFor(() => expect(subject()).toBeTruthy());
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(subject(), "仍在编辑");
    subject().dispatchEvent(new Event("input", { bubbles: true }));
  });
  const cancel = new AbortController();
  const leave = checkExitParticipants({ ...localExitRequest("vault"), signal: cancel.signal });
  await act(async () => {
    await delay(0);
    cancel.abort();
    firstWrite.resolve(saved ? ok(mergeSettings(defaults, { mail: { accountWidth: 440 } })) : failedWrite());
    expect(await leave).toBe(false);
  });
  expect(save).not.toHaveBeenCalled();
  expect(mail.width()).toBe("440");
  expect(subject().value).toBe("仍在编辑");
  expect(button("保存草稿").disabled).toBe(false);
  if (saved) expect(button("重试保存分栏")).toBeUndefined();
  else await act(() => button("重试保存分栏").click());
  await act(async () => expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true));
  expect(save).toHaveBeenCalledTimes(1);
  expect(mail.writes).toEqual(saved ? [{ accountWidth: 440 }] : [{ accountWidth: 440 }, { accountWidth: 440 }]);
});

it.each([false, true])(
  "successful module departure closes only the saved composer (Activity=%s)",
  async (activityMail) => {
    Object.assign(HTMLDialogElement.prototype, {
      showModal(this: HTMLDialogElement) {
        this.open = true;
      },
      close(this: HTMLDialogElement) {
        this.open = false;
      },
    });
    let failDraftSave = true;
    const mail = await mount({ keepMailMounted: true, activityMail, failDraftSave: () => failDraftSave });
    const button = (text: string) =>
      Array.from(container.querySelectorAll("button")).find((entry) => entry.textContent?.trim() === text)!;
    const composer = () => container.querySelector<HTMLDialogElement>('[data-testid="mail-composer-dialog"]');
    const subject = () => composer()?.querySelector<HTMLInputElement>('input[name="subject"]');
    const editSubject = (value: string) =>
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(subject(), value);
        subject()!.dispatchEvent(new Event("input", { bubbles: true }));
      });
    const go = async (id: string) => {
      let allowed: boolean | undefined;
      await act(async () => (allowed = await mail.ui.getState().openModule(id)));
      return allowed;
    };
    await act(() => button("写信").click());
    await waitFor(() => expect(composer()?.open).toBe(true));
    await editSubject("切换后继续编辑");
    const schedule = button("定时发送");
    const schedulePanel = document.getElementById(schedule.getAttribute("aria-controls")!)!;
    expect(schedulePanel.hidden).toBe(true);
    await act(() => schedule.click());
    expect(schedule.getAttribute("aria-expanded")).toBe("true");
    expect(schedulePanel.hidden).toBe(false);
    expect(subject()?.value).toBe("切换后继续编辑");
    expect(await go("tasks")).toBe(false);
    expect(composer()?.open).toBe(true);
    expect(subject()?.value).toBe("切换后继续编辑");
    expect(mail.storedDraft()).toBeNull();

    failDraftSave = false;
    await act(async () =>
      expect(await checkExitParticipants({ ...localExitRequest("vault"), reason: "window" })).toBe(true),
    );
    expect(composer()?.open).toBe(true);
    expect(button("定时发送")).toBe(schedule);
    expect(schedule.getAttribute("aria-expanded")).toBe("true");
    const originalId = mail.storedDraft()?.draftId;
    expect(originalId).toBeTruthy();
    await editSubject("离开时保存的主题");
    const rejectAdmission = registerPageAdmission(mail.ui, () => false);
    expect(await go("tasks")).toBe(false);
    rejectAdmission();
    expect(mail.ui.getState().activeModule).toBe("mail");
    expect(composer()?.open).toBe(true);
    expect(subject()?.value).toBe("离开时保存的主题");
    expect(mail.storedDraft()).toMatchObject({ draftId: originalId, subject: "离开时保存的主题" });
    expect(await go("tasks")).toBe(true);
    await mail.render(false);
    const tasksTarget = container.querySelector<HTMLButtonElement>('[data-testid="tasks-target"]')!;
    tasksTarget.focus();
    await act(async () => delay(0));
    expect(document.activeElement).toBe(tasksTarget);

    expect(await go("mail")).toBe(true);
    await mail.render(true);
    expect(composer()).toBeNull();
    await act(() => button("草稿").click());
    await waitFor(() => expect(button("继续编辑")).toBeDefined());
    await act(() => button("继续编辑").click());
    await waitFor(() => expect(subject()?.value).toBe("离开时保存的主题"));
    await editSubject("继续编辑同一原稿");
    await act(async () => expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true));
    expect(mail.storedDraft()).toMatchObject({ draftId: originalId, subject: "继续编辑同一原稿" });

    // Admission can wait after the guard has approved the saved draft. A later
    // edit to that same editor must not be consumed by the earlier guard's result.
    const admitted = Promise.withResolvers<void>();
    const releaseAdmission = Promise.withResolvers<void>();
    const release = registerPageAdmission(mail.ui, async (change) => {
      admitted.resolve();
      await releaseAdmission.promise;
      return change.commit();
    });
    let pending!: Promise<boolean>;
    await act(async () => {
      pending = Promise.resolve(mail.ui.getState().openModule("tasks"));
      await admitted.promise;
    });
    expect(mail.ui.getState().activeModule).toBe("mail");
    await editSubject("准入等待期间的新编辑");
    await act(async () => {
      releaseAdmission.resolve();
      expect(await pending).toBe(false);
    });
    release();
    expect(mail.ui.getState()).toMatchObject({ activeModule: "mail" });
    expect(composer()?.open).toBe(true);
    expect(subject()?.value).toBe("准入等待期间的新编辑");
    expect(mail.storedDraft()).toMatchObject({ draftId: originalId, subject: "继续编辑同一原稿" });

    // A fresh leave guard must save the new text in the original draft before
    // LRU is permitted to park or evict anything.
    expect(await go("tasks")).toBe(true);
    expect(mail.storedDraft()).toMatchObject({ draftId: originalId, subject: "准入等待期间的新编辑" });
    await mail.render(false);
    expect(await go("mail")).toBe(true);
    await mail.render(true);
    expect(composer()).toBeNull();
    await act(() => button("草稿").click());
    await waitFor(() => expect(button("继续编辑")).toBeDefined());
    await act(() => button("继续编辑").click());
    await waitFor(() => expect(subject()?.value).toBe("准入等待期间的新编辑"));
  },
);

it.each(["new-composer", "permission-change"] as const)(
  "rejects a pending departure when Mail approval changes: %s",
  async (changeKind) => {
    Object.assign(HTMLDialogElement.prototype, {
      showModal(this: HTMLDialogElement) {
        this.open = true;
      },
      close(this: HTMLDialogElement) {
        this.open = false;
      },
    });
    const mail = await mount({ keepMailMounted: true, activityMail: true });
    const admitted = Promise.withResolvers<void>();
    const releaseAdmission = Promise.withResolvers<void>();
    let observedCurrent: boolean | undefined;
    const release = registerPageAdmission(mail.ui, async (change) => {
      admitted.resolve();
      await releaseAdmission.promise;
      observedCurrent = change.current();
      return change.commit();
    });
    let pending!: Promise<boolean>;
    await act(async () => {
      pending = Promise.resolve(mail.ui.getState().openModule("tasks"));
      await admitted.promise;
    });
    if (changeKind === "new-composer") {
      const write = Array.from(container.querySelectorAll("button")).find(
        (entry) => entry.textContent?.trim() === "写信",
      )!;
      await act(() => write.click());
      await waitFor(() =>
        expect(container.querySelector<HTMLDialogElement>('[data-testid="mail-composer-dialog"]')?.open).toBe(true),
      );
    } else {
      const metadata = queryKey(endpoint.vaultId, "vault.info", { view: "metadata" });
      await act(() => mail.cache().setQueryData(metadata, { readOnly: true }));
    }
    await act(async () => {
      releaseAdmission.resolve();
      expect(await pending).toBe(false);
    });
    release();
    expect(observedCurrent).toBe(false);
    expect(mail.ui.getState()).toMatchObject({ activeModule: "mail", openTabs: ["mail"] });
    if (changeKind === "new-composer")
      expect(container.querySelector<HTMLDialogElement>('[data-testid="mail-composer-dialog"]')?.open).toBe(true);
    expect(mail.storedDraft()).toBeNull();
  },
);

it("persists the first resize once the Vault is confirmed writable", async () => {
  const access = Promise.withResolvers<Response>();
  const mail = await mount({ access: access.promise });
  await mail.resize("End");
  expect(mail.writes).toEqual([]);
  expect(mail.width()).toBe("440");
  await act(() => access.resolve(ok({ readOnly: false })));
  await waitFor(() => expect(mail.writes).toEqual([{ accountWidth: 440 }]));
});

it("previews pointer moves and saves only the committed width, preserving Home and End", async () => {
  const mail = await mount();
  const separator = container.querySelector<HTMLElement>('[role="separator"][aria-label="调整账号栏宽度"]')!;
  const pointer = (type: string, clientX: number, pointerId = 1) =>
    act(() => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX });
      Object.defineProperties(event, { pointerId: { value: pointerId }, isPrimary: { value: pointerId === 1 } });
      separator.dispatchEvent(event);
    });

  await pointer("pointerdown", 300);
  await pointer("pointermove", 340);
  expect(mail.width()).toBe("300");
  expect(mail.writes).toEqual([]);
  await pointer("pointercancel", 340);
  expect(mail.width()).toBe("260");
  expect(mail.writes).toEqual([]);

  await pointer("pointerdown", 300);
  await pointer("pointermove", 340);
  await pointer("pointerup", 340, 2);
  await pointer("pointercancel", 340, 2);
  await pointer("lostpointercapture", 340, 2);
  expect(separator.hasAttribute("data-resizing")).toBe(true);
  expect(mail.width()).toBe("300");
  expect(mail.writes).toEqual([]);
  await pointer("lostpointercapture", 340);
  expect(separator.hasAttribute("data-resizing")).toBe(false);
  expect(mail.width()).toBe("260");
  expect(mail.writes).toEqual([]);

  await pointer("pointerdown", 300);
  await pointer("pointermove", 336);
  await pointer("pointermove", 350);
  expect(mail.width()).toBe("310");
  expect(mail.writes).toEqual([]);
  await pointer("pointerup", 350);
  await pointer("lostpointercapture", 350);
  await waitFor(() => expect(mail.writes).toEqual([{ accountWidth: 310 }]));

  await mail.resize("Home");
  expect(mail.width()).toBe("220");
  await mail.resize("End");
  expect(mail.width()).toBe("440");
  await waitFor(() =>
    expect(mail.writes).toEqual([{ accountWidth: 310 }, { accountWidth: 220 }, { accountWidth: 440 }]),
  );
});

it("keeps module navigation and Vault close pending until queued widths settle", async () => {
  const firstWrite = Promise.withResolvers<Response>();
  const mail = await mount({ firstWrite: firstWrite.promise });
  await mail.resize("End");
  await mail.resize("ArrowLeft");
  expect(mail.writes).toEqual([{ accountWidth: 440 }]);

  let destination: boolean | undefined;
  let allowedToClose: boolean | undefined;
  const navigation = Promise.resolve(mail.ui.getState().openModule("home")).then((allowed) => {
    destination = allowed;
  });
  const close = checkExitParticipants(localExitRequest("vault")).then((allowed) => {
    allowedToClose = allowed;
  });
  await act(async () => {});
  expect(destination).toBeUndefined();
  expect(allowedToClose).toBeUndefined();
  expect(mail.ui.getState().activeModule).toBe("mail");

  await act(async () => {
    firstWrite.resolve(ok(mergeSettings(defaults, { mail: { accountWidth: 440 } })));
    await Promise.all([navigation, close]);
  });
  expect(mail.writes).toEqual([{ accountWidth: 440 }, { accountWidth: 428 }]);
  expect(destination).toBe(true);
  expect(allowedToClose).toBe(true);
});

it("denies leave on a failed save and retries the same displayed value", async () => {
  const firstWrite = Promise.withResolvers<Response>();
  const mail = await mount({ firstWrite: firstWrite.promise });
  await mail.resize("End");
  const close = checkExitParticipants(localExitRequest("vault"));
  await act(() => firstWrite.resolve(failedWrite()));
  expect(await close).toBe(false);
  expect(await mail.ui.getState().openModule("home")).toBe(false);
  expect(mail.width()).toBe("440");
  const retry = Array.from(container.querySelectorAll("button")).find(
    (button) => button.textContent === "重试保存分栏",
  );
  expect(retry).toBeDefined();
  await act(() => retry!.click());
  expect(mail.writes).toEqual([{ accountWidth: 440 }, { accountWidth: 440 }]);
  expect(await mail.ui.getState().openModule("home")).toBe(true);
});

it("keeps a successful width when the pre-write settings read resolves late", async () => {
  const read = Promise.withResolvers<Response>();
  const mail = await mount({ read: read.promise });
  await mail.resize("End");
  await waitFor(() => expect(mail.cache().getQueryData(settingsKey)).toMatchObject({ mail: { accountWidth: 440 } }));
  await act(() => read.resolve(ok(defaults)));
  await mail.render(false);
  await mail.render(true);
  await waitFor(() => expect(mail.width()).toBe("440"));
});

it("joins a single unfinished settings read and saves both panes before leaving", async () => {
  const access = Promise.withResolvers<Response>();
  const read = Promise.withResolvers<Response>();
  const firstWrite = Promise.withResolvers<Response>();
  const mail = await mount({
    access: access.promise,
    read: read.promise,
    firstWrite: firstWrite.promise,
    observeSettingsAtRoot: true,
    commitFirstWriteBeforeResponse: true,
  });
  const contact = () => container.querySelector<HTMLElement>('[role="separator"][aria-label="调整联系人栏宽度"]')!;
  await waitFor(() => {
    expect(contact()).not.toBeNull();
    const current = mail.cache().getQueryCache().find({ queryKey: settingsKey, exact: true });
    expect(current?.getObserversCount()).toBe(2);
    expect(current?.state.fetchStatus).toBe("fetching");
    expect(mail.settingsReads()).toBe(1);
  });
  expect(mail.rootSettings()).toBeUndefined();
  await mail.resize("End");
  await act(() => contact().dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true })));
  expect(mail.width()).toBe("440");
  expect(contact().getAttribute("aria-valuenow")).toBe("360");
  expect(mail.writes).toEqual([]);
  await act(() => access.resolve(ok({ readOnly: false })));
  await waitFor(() => expect(mail.writes).toEqual([{ accountWidth: 440 }]));
  expect(mail.stored().mail.accountWidth).toBe(440);

  let left: boolean | undefined;
  const navigation = Promise.resolve(mail.ui.getState().openModule("tasks")).then((result) => (left = result));
  await act(async () => {});
  expect(left).toBeUndefined();
  expect(mail.ui.getState().activeModule).toBe("mail");
  await act(async () => {
    firstWrite.resolve(ok(mail.stored()));
    await navigation;
  });
  expect(left).toBe(true);
  expect(mail.writes).toEqual([{ accountWidth: 440 }, { contactWidth: 360 }]);
  expect(mail.stored().mail).toMatchObject({ accountWidth: 440, contactWidth: 360 });

  await act(() => read.resolve(ok(defaults)));
  await mail.render(false);
  expect(await mail.ui.getState().openModule("mail")).toBe(true);
  await mail.render(true);
  await waitFor(() => {
    expect(mail.width()).toBe("440");
    expect(contact().getAttribute("aria-valuenow")).toBe("360");
    expect(mail.rootSettings()?.mail).toMatchObject({ accountWidth: 440, contactWidth: 360 });
  });
});

// Use the actual ProseMirror DOM input event path. The clipboard is a synthetic
// test event only: no platform clipboard, editor.commands or private state setter.
function pasteMailText(value: string) {
  const box = container.querySelector<HTMLElement>('[aria-label="正文"][contenteditable="true"]')!;
  expect(box).not.toBeNull();
  box.focus();
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", {
    value: {
      getData: (format: string) => (format === "text/plain" ? value : ""),
      files: [],
      items: [],
      types: ["text/plain"],
    },
  });
  box.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(box.textContent).toContain(value);
}

function composerButton(label: string) {
  return Array.from(container.querySelectorAll("button")).find((entry) => entry.textContent?.trim() === label)!;
}

function setMailInput(name: string, text: string) {
  const input = container.querySelector<HTMLInputElement>('input[name="' + name + '"]')!;
  expect(input.closest("fieldset")?.disabled ?? false).toBe(false);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function dialogFixture() {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
}

it.each(["window", "vault", "same-module", "navigation"] as const)(
  "does not approve %s on a save receipt for an earlier editor snapshot",
  async (reason) => {
    dialogFixture();
    const requested = Promise.withResolvers<void>();
    const receipt = Promise.withResolvers<void>();
    const mail = await mount({
      beforeDraftReceipt: async (attempt) => {
        if (attempt !== 1) return;
        // The original request is already serialized, but the actual editor is
        // still editable until React commits the busy state. This is a normal
        // input delivery window, not an update injected into a disabled editor.
        try {
          pasteMailText("后到的正文");
          setMailInput("subject", "后到的主题");
          requested.resolve();
          await receipt.promise;
        } catch (error) {
          requested.reject(error);
          throw error;
        }
      },
    });
    await act(() => composerButton("写信").click());
    await waitFor(() => expect(container.querySelector('[aria-label="正文"][contenteditable="true"]')).not.toBeNull());
    await act(() => pasteMailText("原始正文"));
    await act(() => setMailInput("subject", "原始主题"));
    const leave = () =>
      reason === "navigation"
        ? mail.ui.getState().openModule("tasks")
        : reason === "same-module"
          ? mail.ui.getState().openModule("mail", { guardCurrent: true })
          : checkExitParticipants({ ...localExitRequest("vault"), reason });
    let pending!: Promise<boolean>;
    await act(async () => {
      pending = Promise.resolve(leave());
      await requested.promise;
    });
    expect(mail.draftWrites).toHaveLength(1);
    expect(mail.draftWrites[0]?.draft.subject).toBe("原始主题");
    expect(JSON.stringify(mail.draftWrites[0]?.draft.body)).toContain("原始正文");
    expect(JSON.stringify(mail.draftWrites[0]?.draft.body)).not.toContain("后到的正文");
    const first = mail.storedDraft()!;
    await act(async () => {
      receipt.resolve();
      expect(await pending).toBe(false);
    });
    expect(mail.ui.getState().activeModule).toBe("mail");
    expect(container.querySelector<HTMLInputElement>('input[name="subject"]')?.value).toBe("后到的主题");
    expect(composerButton("保存草稿")?.disabled).toBe(false);
    await act(async () => expect(await leave()).toBe(true));
    expect(mail.draftWrites).toHaveLength(2);
    expect(mail.draftWrites[1]).toMatchObject({
      draftId: first.draftId,
      expectedRevision: first.revision,
      draft: { subject: "后到的主题" },
    });
    expect(JSON.stringify(mail.draftWrites[1]?.draft.body)).toContain("后到的正文");
    expect(mail.storedDraft()?.draftId).toBe(first.draftId);
  },
);

it("does not submit the earlier saved revision when a later real editor input arrives during save", async () => {
  dialogFixture();
  const requested = Promise.withResolvers<void>();
  const receipt = Promise.withResolvers<void>();
  const mail = await mount({
    accounts: [
      {
        ...account,
        definition: { ...account.definition, settings: { ...account.definition.settings, smtpEnabled: true } },
      },
    ],
    beforeDraftReceipt: async (attempt) => {
      if (attempt !== 1) return;
      try {
        pasteMailText("较新的正文编辑");
        requested.resolve();
        await receipt.promise;
      } catch (error) {
        requested.reject(error);
        throw error;
      }
    },
  });
  await act(() => composerButton("写信").click());
  await waitFor(() => expect(container.querySelector('[aria-label="正文"][contenteditable="true"]')).not.toBeNull());
  await act(() => {
    const sender = container.querySelector<HTMLSelectElement>('select[name="accountId"]')!;
    sender.value = account.accountId;
    sender.dispatchEvent(new Event("change", { bubbles: true }));
    setMailInput("to", "recipient@example.test");
    setMailInput("subject", "待确认发送的草稿");
    pasteMailText("已确认的正文");
  });
  await act(() => composerButton("发送邮件").click());
  await waitFor(() => expect(composerButton("确认发送")).toBeDefined());
  await act(async () => {
    composerButton("确认发送").click();
    await requested.promise;
  });
  const first = mail.storedDraft()!;
  await act(() => receipt.resolve());
  await waitFor(() => expect(composerButton("保存草稿")?.disabled).toBe(false));
  expect(mail.submits).toEqual([]);
  expect(JSON.stringify(first.body)).not.toContain("较新的正文编辑");
  await act(() => composerButton("保存草稿").click());
  await waitFor(() => expect(mail.draftWrites).toHaveLength(2));
  expect(mail.draftWrites[1]).toMatchObject({ draftId: first.draftId, expectedRevision: first.revision });
  expect(JSON.stringify(mail.storedDraft()?.body)).toContain("较新的正文编辑");
  expect(mail.submits).toEqual([]);
});

it("keeps an actual LRU ModulePane protection for a late edit after a throwing route action", async () => {
  dialogFixture();
  const mail = await mount({ keepMailMounted: true, actualModulePane: true });
  await act(() => composerButton("写信").click());
  await waitFor(() => expect(container.querySelector('[aria-label="正文"][contenteditable="true"]')).not.toBeNull());
  await act(() => setMailInput("subject", "已保存原稿"));
  await act(async () => {
    await expect(
      mail.ui.getState().openModule("tasks", {
        onOpen: () => {
          pasteMailText("提交路由时的迟到编辑");
          throw new Error("synthetic route failure");
        },
      }),
    ).rejects.toThrow("synthetic route failure");
  });
  const first = mail.storedDraft()!;
  expect(mail.ui.getState().activeModule).toBe("tasks");
  const protectedPage = () => [...mail.protections].find((record) => record.isProtected());
  expect(protectedPage()).toBeDefined();
  await mail.render(false);
  expect(protectedPage()).toBeDefined();
  // A parked, disconnected editor is not a new background writer.
  expect(await protectedPage()?.save?.()).toBe(false);
  await act(async () => expect(await mail.ui.getState().openModule("mail")).toBe(true));
  await mail.render(true);
  await waitFor(() =>
    expect(container.querySelector('[aria-label="正文"]')?.textContent).toContain("提交路由时的迟到编辑"),
  );
  await act(async () => expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true));
  expect(mail.storedDraft()?.draftId).toBe(first.draftId);
  expect(JSON.stringify(mail.storedDraft()?.body)).toContain("提交路由时的迟到编辑");
  expect(protectedPage()).toBeUndefined();
});

it("allows a durable unknown submission to park and recover the original revision without resubmitting", async () => {
  dialogFixture();
  const mail = await mount({
    accounts: [
      {
        ...account,
        definition: { ...account.definition, settings: { ...account.definition.settings, smtpEnabled: true } },
      },
    ],
    unknownSubmission: true,
  });
  await act(() => composerButton("写信").click());
  await waitFor(() => expect(container.querySelector('input[name="subject"]')).not.toBeNull());
  await act(() => {
    const sender = container.querySelector<HTMLSelectElement>('select[name="accountId"]')!;
    sender.value = account.accountId;
    sender.dispatchEvent(new Event("change", { bubbles: true }));
    setMailInput("to", "recipient@example.test");
    setMailInput("subject", "原始未知投递");
  });
  await act(() => composerButton("发送邮件").click());
  await waitFor(() => expect(composerButton("确认发送")).toBeDefined());
  await act(() => composerButton("确认发送").click());
  await waitFor(() => expect(container.textContent).toContain("发信结果待核实"));
  const first = mail.storedDraft()!;
  try {
    expect(mail.submits).toEqual([{ draftId: first.draftId, expectedRevision: first.revision }]);
    expect(submissionPending(endpoint.vaultId, first.draftId, first.revision)).toBe(true);
    await waitFor(() => expect(composerButton("回查投递状态")?.disabled).toBe(false));
    await act(async () => expect(await mail.ui.getState().openModule("tasks")).toBe(true));
    await mail.render(false);
    await act(async () => expect(await mail.ui.getState().openModule("mail")).toBe(true));
    await mail.render(true);
    await act(() => composerButton("草稿").click());
    await waitFor(() => expect(composerButton("继续编辑")).toBeDefined());
    await act(() => composerButton("继续编辑").click());
    await waitFor(() => expect(container.textContent).toContain("发信结果待核实"));
    expect(composerButton("发送邮件")?.disabled).toBe(true);
    expect(mail.submits).toEqual([{ draftId: first.draftId, expectedRevision: first.revision }]);
    expect(mail.draftWrites).toHaveLength(1);
    expect(submissionPending(endpoint.vaultId, first.draftId, first.revision)).toBe(true);
  } finally {
    markSubmission(endpoint.vaultId, first.draftId, first.revision, false);
  }
});

it("retains later input after a confirmed discard of the original earlier draft", async () => {
  dialogFixture();
  const requested = Promise.withResolvers<void>();
  const receipt = Promise.withResolvers<void>();
  const mail = await mount({
    beforeDiscardReceipt: async () => {
      try {
        pasteMailText("原稿删除过程中后到的正文");
        requested.resolve();
        await receipt.promise;
      } catch (error) {
        requested.reject(error);
        throw error;
      }
    },
  });
  await act(() => composerButton("写信").click());
  await waitFor(() => expect(container.querySelector('[aria-label="正文"][contenteditable="true"]')).not.toBeNull());
  await act(() => setMailInput("subject", "已经保存的原稿"));
  await act(() => composerButton("保存草稿").click());
  await waitFor(() => expect(mail.storedDraft()).not.toBeNull());
  const first = mail.storedDraft()!;
  await waitFor(() => expect(composerButton("丢弃")?.disabled).toBe(false));
  await act(() => composerButton("丢弃").click());
  const confirmation = () =>
    [...container.querySelectorAll<HTMLDialogElement>("dialog[open]")].find((entry) =>
      entry.textContent?.includes("丢弃草稿？"),
    );
  const discardButton = () =>
    [...(confirmation()?.querySelectorAll("button") ?? [])].find((entry) => entry.textContent?.trim() === "丢弃草稿");
  await waitFor(() => {
    expect(confirmation()).toBeDefined();
    expect(discardButton()?.disabled).toBe(false);
  });
  await act(() => discardButton()!.click());
  // A missing modal transition/dispatch is a bounded fixture failure, not a
  // product red nor an indefinitely pending receipt.
  await waitFor(() => expect(mail.discards).toHaveLength(1));
  await requested.promise;
  await act(() => receipt.resolve());
  await waitFor(() => expect(container.textContent).toContain("原稿已丢弃"));
  expect(container.querySelector('[aria-label="正文"]')?.textContent).toContain("原稿删除过程中后到的正文");
  expect(container.querySelector<HTMLDialogElement>('[data-testid="mail-composer-dialog"]')?.open).toBe(true);
  expect(mail.storedDraft()).toBeNull();
  expect(mail.discards).toEqual([{ draftId: first.draftId, expectedRevision: first.revision }]);
  expect(mail.draftWrites).toHaveLength(1);
  expect(composerButton("保存草稿")?.disabled).toBe(true);
  expect(composerButton("发送邮件")?.disabled).toBe(true);
  await act(async () => expect(await checkExitParticipants(localExitRequest("vault"))).toBe(false));
});

it("keeps the original Mail draft when a later global exit participant waits and new input arrives", async () => {
  dialogFixture();
  const mail = await mount();
  await act(() => composerButton("写信").click());
  await waitFor(() => expect(container.querySelector('input[name="subject"]')).not.toBeNull());
  await act(() => setMailInput("subject", "原离场保存的主题"));
  let decide!: (allowed: boolean) => void;
  const choice = new Promise<boolean>((resolve) => {
    decide = resolve;
  });
  const later = vi.fn((request: ExitRequest) => request.waitForUser(choice));
  const unregister = registerExitParticipant(later);
  try {
    let pending!: Promise<boolean>;
    await act(async () => {
      pending = checkExitParticipants(localExitRequest("vault"));
      await vi.waitFor(() => expect(later).toHaveBeenCalledOnce());
    });
    const first = mail.storedDraft()!;
    expect(first.subject).toBe("原离场保存的主题");
    await waitFor(() => expect(composerButton("保存草稿")?.disabled).toBe(true));
    await act(() => setMailInput("subject", "另一参与者等待期间的新编辑"));
    await act(async () => {
      decide(true);
      expect(await pending).toBe(false);
    });
    expect(later).toHaveBeenCalledOnce();
    expect(mail.draftWrites).toHaveLength(1);
    expect(container.querySelector<HTMLInputElement>('input[name="subject"]')?.value).toBe(
      "另一参与者等待期间的新编辑",
    );
    expect(mail.storedDraft()).toMatchObject({ draftId: first.draftId, subject: "原离场保存的主题" });
    unregister();
    await act(async () => expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true));
    expect(mail.draftWrites[1]).toMatchObject({
      draftId: first.draftId,
      expectedRevision: first.revision,
      draft: { subject: "另一参与者等待期间的新编辑" },
    });
  } finally {
    decide(false);
    unregister();
  }
});
