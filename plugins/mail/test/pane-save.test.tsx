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
  registerModuleLeaveGuard,
  registerPageAdmission,
  useCapability,
  useQueryClient,
} from "@huhu/workbench";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { URL as FileURL } from "node:url";
import { Activity, act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { MailAccount } from "../src/engine/accounts.js";
import type { Draft } from "../src/engine/drafts.js";
import { MailModule } from "../src/ui/MailModule.js";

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

beforeEach(() => {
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
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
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
    desktop?: boolean;
    keepMailMounted?: boolean;
    activityMail?: boolean;
    failDraftSave?: () => boolean;
    observeSettingsAtRoot?: boolean;
    commitFirstWriteBeforeResponse?: boolean;
  } = {},
) {
  const ui = createUiStore({ activeModule: "mail", openTabs: ["mail"] });
  const writes: Partial<Settings["mail"]>[] = [];
  let stored = defaults;
  let settingsReads = 0;
  let rootSettings: Settings | undefined;
  let draft: Draft | null = null;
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
      input: { patch: { mail: Partial<Settings["mail"]> }; draftId: string; draft: Draft };
    };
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
      case "mail.drafts.save":
        if (options.failDraftSave?.()) return failedWrite();
        draft = { ...input.draft, draftId: input.draftId, revision: "saved-draft", attachments: [] };
        return ok(draft);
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
    const mail = options.activityMail ? (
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
    stored: () => stored,
    rootSettings: () => rootSettings,
  };
}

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
      await act(() => mail.cache().setQueryData(queryKey(endpoint.vaultId, "vault.info"), { readOnly: true }));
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
