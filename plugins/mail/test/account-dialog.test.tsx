// @vitest-environment jsdom
import { EngineProvider } from "@huhu/workbench";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { MailAccount } from "../src/engine/accounts.js";
import { MailAccountDialog } from "../src/ui/MailAccountDialog.js";
import { MailOutbox } from "../src/ui/MailOutbox.js";

// Use the repository's desktop renderer without adding a second renderer dependency to Mail.
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const endpoint = {
  baseUrl: "http://mail-dialog.test",
  vaultId: "mail-dialog-test",
  host: {
    kind: "browser" as const,
    sessionId: "test-session",
    draftScopeId: "test-draft-scope",
    generation: "test-generation",
  },
};
const ok = (data: unknown) => Response.json({ ok: true, data });
const fail = (code: string, message: string, details?: Record<string, unknown>) =>
  Response.json({ ok: false, error: { code, message, ...(details && { details }) } });
const folders = [
  { path: "INBOX", name: "INBOX", delimiter: "/", specialUse: null, flags: [], selectable: true, selected: true },
  { path: "Archive", name: "Archive", delimiter: "/", specialUse: null, flags: [], selectable: true, selected: false },
];
const address = { host: "mail.example.test", port: 993, security: "tls" } as const;
const repairAccount: MailAccount = {
  accountId: "repair-account",
  revision: "repair-revision",
  authState: { "account-password": "configured" },
  definition: {
    format: 1,
    settings: {
      provider: "custom_imap",
      email: "repair@example.test",
      label: "Repair fixture",
      auth: "password",
      imap: address,
      smtpEnabled: false,
      smtp: address,
    },
    folders: [{ path: "INBOX", name: "INBOX", delimiter: "/", specialUse: null, flags: [] }],
  },
};

type Call = { capability: string; input: Record<string, unknown>; signal: AbortSignal | null | undefined };
type Handler = (input: Record<string, unknown>, signal: AbortSignal | null | undefined) => Response | Promise<Response>;

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let calls: Call[];
let handlers: Record<string, Handler>;
const onClose = vi.fn();
const onSaved = vi.fn();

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
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  // jsdom has no modal <dialog>; the open attribute stands in.
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  calls = [];
  handlers = {
    "mail.oauth.availability": () => ok({ host: "engine.test", gmail: true, outlook: true }),
    "mail.accounts.cancelSetup": () => ok(null),
  };
  onClose.mockClear();
  onSaved.mockClear();
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    const { capability, input } = JSON.parse(String(init.body)) as {
      capability: string;
      input: Record<string, unknown>;
    };
    calls.push({ capability, input, signal: init.signal });
    const handler = handlers[capability];
    const result = handler ? handler(input, init.signal) : ok(null);
    return Promise.resolve(result);
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const callsOf = (capability: string) => calls.filter((call) => call.capability === capability);
const flush = () => act(() => delay(0));
async function waitFor(assert: () => void) {
  await vi.waitFor(async () => {
    await act(() => delay(0));
    assert();
  });
}

async function open(repair?: MailAccount, desktop = false) {
  await act(() =>
    root.render(
      <EngineProvider endpoint={desktop ? { ...endpoint, host: { kind: "desktop", token: "fixture" } } : endpoint}>
        <MailAccountDialog {...(repair && { repair })} onClose={onClose} onSaved={onSaved} />
      </EngineProvider>,
    ),
  );
  await flush();
}

const field = <T extends HTMLElement = HTMLInputElement>(selector: string) => document.querySelector<T>(selector)!;
const panel = (id: string) => document.querySelector<HTMLElement>('[data-step="' + id + '"]')!;
const active = () => document.querySelector<HTMLElement>('.hu-step-flow-panel[data-position="active"]')?.dataset.step;
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent === name)!;
const click = (name: string) => act(async () => button(name).click());

async function type(element: HTMLInputElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function fillInfo() {
  await type(field('input[name="email"]'), "person@example.test");
  await type(field('input[name="password"]'), "secret-pass");
  await type(field('input[name="IMAP-host"]'), "imap.example.test");
  await type(field('input[name="SMTP-host"]'), "smtp.example.test");
}

const connected: Handler = () => ok({ setupId: "setup-1", folders });

it("shows the three steps with the account information first", async () => {
  await open();
  expect([...document.querySelectorAll(".hu-step-flow-step")].map((item) => item.textContent)).toEqual([
    "1/3 账户信息",
    "2/3 验证连接",
    "3/3 选择文件夹",
  ]);
  expect(document.querySelector('.hu-step-flow-step[aria-current="step"]')!.textContent).toBe("1/3 账户信息");
  expect(active()).toBe("info");
  expect(panel("verify").hasAttribute("inert")).toBe(true);
  expect(button("下一步")).toBeDefined();
  expect(
    document.querySelector("dialog h2, dialog [role=heading]")?.textContent ?? document.body.textContent,
  ).toContain("添加邮箱");
});

it("infers QQ and Gmail from addresses and tests a non-OAuth provider automatically", async () => {
  handlers["mail.accounts.testConnection"] = connected;
  await open();
  const email = field<HTMLInputElement>('input[name="email"]');
  await type(email, "alice@gmail.com");
  expect(field<HTMLSelectElement>('select[name="provider"]').value).toBe("gmail");
  expect(field<HTMLSelectElement>('select[name="auth"]').value).toBe("oauth2");
  await type(email, "bob@qq.com");
  expect(field<HTMLSelectElement>('select[name="provider"]').value).toBe("qq");
  expect(button("收发服务器").getAttribute("aria-expanded")).toBe("false");
  await type(field('input[name="password"]'), "synthetic-app-password");
  await click("下一步");
  await waitFor(() => expect(active()).toBe("folders"));
  expect(callsOf("mail.accounts.testConnection")).toHaveLength(1);
  expect(callsOf("mail.accounts.testConnection")[0]!.input).toMatchObject({
    settings: { provider: "qq", auth: "app-password", imap: { host: "imap.qq.com" } },
  });
});

it("keeps an incomplete step one in place and focuses the first invalid field", async () => {
  await open();
  await click("下一步");
  expect(active()).toBe("info");
  expect(document.activeElement).toBe(field('input[name="email"]'));
  expect(callsOf("mail.accounts.testConnection")).toHaveLength(0);
  await type(field('input[name="email"]'), "not-an-address");
  await click("下一步");
  expect(active()).toBe("info");
  expect(document.activeElement).toBe(field('input[name="email"]'));
  await type(field('input[name="email"]'), "person@example.test");
  await click("下一步");
  // The password is the next missing value.
  expect(active()).toBe("info");
  expect(document.activeElement).toBe(field('input[name="password"]'));
});

it("opens custom servers by default and reveals the first invalid field after collapse", async () => {
  await open();
  await type(field('input[name="email"]'), "person@example.test");
  await type(field('input[name="password"]'), "secret-pass");
  const trigger = button("收发服务器");
  const servers = document.getElementById(trigger.getAttribute("aria-controls")!)!;
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  await click("收发服务器");
  expect(servers.hidden).toBe(true);
  await click("下一步");
  expect(active()).toBe("info");
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(servers.hidden).toBe(false);
  expect(document.activeElement).toBe(field('input[name="IMAP-host"]'));
  expect(field('input[name="password"]').value).toBe("secret-pass");
  expect(callsOf("mail.accounts.testConnection")).toHaveLength(0);
});

it("closes the configuration guide on Escape and returns to the populated account form", async () => {
  await open();
  await fillInfo();
  const trigger = button("配置指南");
  await click("配置指南");
  const guide = document.getElementById(trigger.getAttribute("aria-controls")!)!;
  expect(guide.getAttribute("role")).toBe("dialog");
  expect(guide.textContent).toContain("邮箱配置指南");
  await act(() => {
    guide.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
  expect(field('input[name="IMAP-host"]').value).toBe("imap.example.test");
  expect(onClose).not.toHaveBeenCalled();
});

it("shows a safe delivery failure and only retries the selected undelivered recipients", async () => {
  const sender = {
    ...repairAccount,
    definition: { ...repairAccount.definition, settings: { ...repairAccount.definition.settings, smtpEnabled: true } },
  };
  const address = "recipient@example.test";
  handlers["mail.outbox.status"] = () =>
    ok({
      state: "not-delivered",
      stage: "auth",
      draftId: "draft",
      claimedAt: "2026-12-16T11:09:00Z",
      messageId: "private-message-id",
      recipients: [{ address, state: "not-delivered", smtpCode: 535 }],
      retryableRecipients: [address],
    });
  handlers["mail.drafts.get"] = () => ok({ draft: { revision: "saved", accountId: sender.accountId } });
  handlers["mail.outbox.retry"] = () => ok({ operationId: "retry" });
  const retried = vi.fn();
  await act(() =>
    root.render(
      <EngineProvider endpoint={endpoint}>
        <MailOutbox
          operationId="original"
          zone="Asia/Taipei"
          accounts={[sender]}
          readOnly={false}
          onChanged={vi.fn()}
          onRetry={retried}
          onDeleted={vi.fn()}
        />
      </EngineProvider>,
    ),
  );
  await waitFor(() => expect(button("重试所选收件人")?.disabled).toBe(true));
  expect(container.textContent).toContain("请检查邮箱凭据");
  expect(container.textContent).toContain("12月16日 19:09");
  expect(container.textContent).not.toMatch(/技术详情|private-message-id|535/);
  await act(async () => field('input[type="checkbox"]').click());
  await click("重试所选收件人");
  await waitFor(() => expect(retried).toHaveBeenCalledWith("retry"));
  expect(callsOf("mail.outbox.retry").map(({ input }) => input)).toEqual([
    { parentOperationId: "original", expectedRevision: "saved", recipients: [address] },
  ]);
});

it("verifies the connection, lists folders and saves exactly one account", async () => {
  handlers["mail.accounts.testConnection"] = connected;
  handlers["mail.accounts.save"] = () => ok({ accountId: "account-1" });
  await open();
  await fillInfo();
  await click("下一步");
  await waitFor(() => expect(active()).toBe("folders"));
  expect(callsOf("mail.accounts.testConnection")).toHaveLength(1);
  const [test] = callsOf("mail.accounts.testConnection");
  expect(test!.input).toMatchObject({
    password: "secret-pass",
    settings: { email: "person@example.test", imap: { host: "imap.example.test", port: 993 } },
  });
  expect(panel("folders").textContent).toContain("Archive");
  await click("保存邮箱");
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith("account-1"));
  expect(callsOf("mail.accounts.save")).toEqual([
    expect.objectContaining({ input: { setupId: "setup-1", folders: ["INBOX"] } }),
  ]);
  expect(onSaved).toHaveBeenCalledTimes(1);
});

it("saves the folders the user picked", async () => {
  handlers["mail.accounts.testConnection"] = connected;
  handlers["mail.accounts.save"] = () => ok({ accountId: "account-1" });
  await open();
  await fillInfo();
  await click("下一步");
  await waitFor(() => expect(active()).toBe("folders"));
  const archive = [...panel("folders").querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find(
    (item) => item.parentElement!.textContent === "Archive",
  )!;
  await act(async () => archive.click());
  await click("保存邮箱");
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(callsOf("mail.accounts.save")[0]!.input).toEqual({ setupId: "setup-1", folders: ["INBOX", "Archive"] });
});

it("refuses to save without INBOX and stays on the folder step", async () => {
  handlers["mail.accounts.testConnection"] = connected;
  await open();
  await fillInfo();
  await click("下一步");
  await waitFor(() => expect(active()).toBe("folders"));
  const inbox = [...panel("folders").querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find(
    (item) => item.parentElement!.textContent === "INBOX",
  )!;
  await act(async () => inbox.click());
  await click("保存邮箱");
  expect(document.body.textContent).toContain("请至少选择 INBOX");
  expect(callsOf("mail.accounts.save")).toHaveLength(0);
  expect(onSaved).not.toHaveBeenCalled();
});

it("keeps a rejected connection on the verify step with the reason and lets the user retry", async () => {
  handlers["mail.accounts.testConnection"] = () =>
    fail("INVALID_INPUT", "无法连接到 imap.example.test:993。", { reason: "network" });
  await open();
  await fillInfo();
  await click("下一步");
  await waitFor(() => expect(document.body.textContent).toContain("无法连接到 imap.example.test:993。"));
  expect(active()).toBe("verify");
  expect(onSaved).not.toHaveBeenCalled();
  handlers["mail.accounts.testConnection"] = connected;
  await click("验证并继续");
  await waitFor(() => expect(active()).toBe("folders"));
  expect(callsOf("mail.accounts.testConnection")).toHaveLength(2);
});

it("explains a rejected credential and goes back with the typed draft intact", async () => {
  handlers["mail.accounts.testConnection"] = () =>
    fail("INVALID_INPUT", "邮箱服务拒绝了这个凭据。", { reason: "authentication" });
  await open();
  await fillInfo();
  await click("下一步");
  await waitFor(() => expect(document.body.textContent).toContain("邮箱服务拒绝了这个凭据。"));
  expect(active()).toBe("verify");
  await click("上一步");
  expect(active()).toBe("info");
  expect(field('input[name="email"]').value).toBe("person@example.test");
  expect(field('input[name="IMAP-host"]').value).toBe("imap.example.test");
  expect(field('input[name="SMTP-host"]').value).toBe("smtp.example.test");
  expect(document.activeElement).toBe(field('input[name="password"]'));
  expect(document.body.textContent).toContain("邮箱服务拒绝了这个凭据。");
  // Typing a new credential clears the rejection.
  await type(field('input[name="password"]'), "new-secret");
  expect(document.body.textContent).not.toContain("邮箱服务拒绝了这个凭据。");
});

it("drops the earlier verification and releases its setup when a connection input changes", async () => {
  handlers["mail.accounts.testConnection"] = connected;
  await open();
  await fillInfo();
  await click("下一步");
  await waitFor(() => expect(active()).toBe("folders"));
  await click("上一步");
  await click("上一步");
  expect(active()).toBe("info");
  expect(callsOf("mail.accounts.cancelSetup")).toHaveLength(0);
  await type(field('input[name="IMAP-host"]'), "imap2.example.test");
  expect(callsOf("mail.accounts.cancelSetup").map((call) => call.input)).toEqual([{ setupId: "setup-1" }]);
  await click("下一步");
  // Editing the server forces a fresh automatic verification before folders.
  expect(callsOf("mail.accounts.save")).toHaveLength(0);
  await waitFor(() => expect(callsOf("mail.accounts.testConnection")).toHaveLength(2));
  expect(callsOf("mail.accounts.testConnection")[1]!.input).toMatchObject({
    settings: { imap: { host: "imap2.example.test" } },
  });
});

it("discards a verification that answers after the user has left the step", async () => {
  const late = Promise.withResolvers<Response>();
  handlers["mail.accounts.testConnection"] = () => late.promise;
  await open();
  await fillInfo();
  await click("下一步");
  expect(callsOf("mail.accounts.testConnection")).toHaveLength(1);
  await click("取消验证");
  expect(active()).toBe("info");
  expect(callsOf("mail.accounts.testConnection")[0]!.signal?.aborted).toBe(true);
  await act(async () => late.resolve(ok({ setupId: "late-setup", folders })));
  await flush();
  expect(active()).toBe("info");
  expect(document.querySelector('.hu-step-flow-step[aria-current="step"]')!.textContent).toBe("1/3 账户信息");
  // The late setup, if the transport still delivered it, is released rather than kept.
  const released = callsOf("mail.accounts.cancelSetup").map((call) => call.input);
  expect(released.every((input) => input.setupId === "late-setup")).toBe(true);
  expect(callsOf("mail.accounts.save")).toHaveLength(0);
});

it("cancels an in-flight verification when the dialog is closed", async () => {
  handlers["mail.accounts.testConnection"] = () => new Promise<Response>(() => undefined);
  await open();
  await fillInfo();
  await click("下一步");
  const [test] = callsOf("mail.accounts.testConnection");
  expect(test!.signal?.aborted).toBe(false);
  await act(async () => document.querySelector<HTMLButtonElement>('dialog button[aria-label="关闭"]')!.click());
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(test!.signal?.aborted).toBe(true);
  expect(callsOf("mail.accounts.save")).toHaveLength(0);
});

it("releases a verified but unsaved setup when the dialog is closed", async () => {
  handlers["mail.accounts.testConnection"] = connected;
  await open();
  await fillInfo();
  await click("下一步");
  await waitFor(() => expect(active()).toBe("folders"));
  await act(async () => document.querySelector<HTMLButtonElement>('dialog button[aria-label="关闭"]')!.click());
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(callsOf("mail.accounts.cancelSetup").map((call) => call.input)).toEqual([{ setupId: "setup-1" }]);
  expect(onSaved).not.toHaveBeenCalled();
});

it("ignores a second click while verification is running", async () => {
  const pending = Promise.withResolvers<Response>();
  handlers["mail.accounts.testConnection"] = () => pending.promise;
  await open();
  await fillInfo();
  await click("下一步");
  await act(async () => {
    const submit = button("验证并继续");
    submit.click();
    submit.click();
  });
  expect(callsOf("mail.accounts.testConnection")).toHaveLength(1);
  await act(async () => pending.resolve(ok({ setupId: "setup-1", folders })));
});

it("saves once when the save button is clicked twice", async () => {
  const saving = Promise.withResolvers<Response>();
  handlers["mail.accounts.testConnection"] = connected;
  handlers["mail.accounts.save"] = () => saving.promise;
  await open();
  await fillInfo();
  await click("下一步");
  await waitFor(() => expect(active()).toBe("folders"));
  await act(async () => {
    const save = button("保存邮箱");
    save.click();
    save.click();
  });
  expect(callsOf("mail.accounts.save")).toHaveLength(1);
  await act(async () => saving.resolve(ok({ accountId: "account-1" })));
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(callsOf("mail.accounts.save")).toHaveLength(1);
});

it("shows a failed save on the folder step and keeps the setup usable for another try", async () => {
  handlers["mail.accounts.testConnection"] = connected;
  handlers["mail.accounts.save"] = () => fail("INTERNAL", "保存失败，请重试。");
  await open();
  await fillInfo();
  await click("下一步");
  await waitFor(() => expect(active()).toBe("folders"));
  await click("保存邮箱");
  await waitFor(() => expect(document.body.textContent).toContain("保存失败，请重试。"));
  expect(active()).toBe("folders");
  expect(onSaved).not.toHaveBeenCalled();
  handlers["mail.accounts.save"] = () => ok({ accountId: "account-1" });
  await click("保存邮箱");
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith("account-1"));
  expect(callsOf("mail.accounts.save")).toHaveLength(2);
});

it("uses two steps for browser authorization and hands over the finished account", async () => {
  handlers["mail.oauth.begin"] = () =>
    ok({ sessionId: "oauth-1", host: "engine.test", phase: "configured", accountId: "oauth-account" });
  await open(undefined, true);
  const provider = field<HTMLSelectElement>('select[name="provider"]');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
    setter.call(provider, "gmail");
    provider.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect([...document.querySelectorAll(".hu-step-flow-step")].map((item) => item.textContent)).toEqual([
    "1/2 账户信息",
    "2/2 验证连接",
  ]);
  expect(document.querySelector('input[name="password"]')).toBeNull();
  await click("下一步");
  expect(document.activeElement).toBe(field('input[name="email"]'));
  expect(active()).toBe("info");
  await type(field('input[name="email"]'), "person@gmail.test");
  await click("下一步");
  expect(active()).toBe("verify");
  expect(callsOf("mail.accounts.testConnection")).toHaveLength(0);
  await waitFor(() => expect(button("在系统浏览器授权").disabled).toBe(false));
  await click("在系统浏览器授权");
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith("oauth-account"));
  expect(callsOf("mail.oauth.begin")[0]!.input).toMatchObject({
    provider: "gmail",
    email: "person@gmail.test",
    smtp: true,
  });
  expect(onSaved).toHaveBeenCalledTimes(1);
});

it("releases a waiting browser authorization when the user goes back", async () => {
  handlers["mail.oauth.begin"] = () => ok({ sessionId: "oauth-2", host: "engine.test", phase: "waiting" });
  handlers["mail.oauth.status"] = () => ok({ sessionId: "oauth-2", host: "engine.test", phase: "waiting" });
  handlers["mail.oauth.cancel"] = () => ok({ sessionId: "oauth-2", host: "engine.test", phase: "cancelled" });
  await open(undefined, true);
  const provider = field<HTMLSelectElement>('select[name="provider"]');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
    setter.call(provider, "gmail");
    provider.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await type(field('input[name="email"]'), "person@gmail.test");
  await click("下一步");
  await waitFor(() => expect(button("在系统浏览器授权").disabled).toBe(false));
  await click("在系统浏览器授权");
  await waitFor(() => expect(document.body.textContent).toContain("请在 engine.test 的系统浏览器中查看授权。"));
  await click("上一步");
  await waitFor(() =>
    expect(callsOf("mail.oauth.cancel").map((call) => call.input)).toEqual([{ sessionId: "oauth-2" }]),
  );
  expect(onSaved).not.toHaveBeenCalled();
});

it("shows the Web configuration requirement and offers an authorization link when popups are blocked", async () => {
  const authorizationUrl = "https://provider.example.test/authorize?state=synthetic";
  const callbackUrl = "https://mail-dialog.test/mail/oauth/callback";
  handlers["mail.oauth.availability"] = () => ok({ host: "engine.test", gmail: true, outlook: false, callbackUrl });
  handlers["mail.oauth.begin"] = () =>
    ok({ sessionId: "oauth-web", host: "engine.test", phase: "waiting", authorizationUrl });
  handlers["mail.oauth.cancel"] = () => ok({ sessionId: "oauth-web", host: "engine.test", phase: "cancelled" });
  const popup = vi.spyOn(window, "open").mockReturnValue(null);
  try {
    await open();
    const provider = field<HTMLSelectElement>('select[name="provider"]');
    await act(async () => {
      provider.value = "gmail";
      provider.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await type(field('input[name="email"]'), "person@gmail.test");
    await click("下一步");
    await waitFor(() => expect(button("开始 OAuth 授权").disabled).toBe(false));
    expect(document.body.textContent).toContain(callbackUrl);
    await click("开始 OAuth 授权");
    expect(popup).toHaveBeenCalledWith("about:blank", "_blank");
    const link = document.querySelector<HTMLAnchorElement>('a[target="_blank"][href^="https://provider.example.test"]');
    expect(link?.href).toBe(authorizationUrl);
    expect(link?.rel).toBe("noopener noreferrer");
  } finally {
    popup.mockRestore();
  }
});

it("keeps the repair path as a single form that updates only the credential", async () => {
  handlers["mail.accounts.testConnection"] = connected;
  handlers["mail.accounts.save"] = () => ok({ accountId: "repair-account" });
  await open(repairAccount);
  expect(document.querySelector(".hu-step-flow")).toBeNull();
  expect(document.body.textContent).toContain("修复邮箱认证");
  expect(button("保存新认证").disabled).toBe(true);
  await click("测试新认证");
  // The credential is required before anything is sent.
  expect(callsOf("mail.accounts.testConnection")).toHaveLength(0);
  await type(field('input[name="password"]'), "fresh-secret");
  await click("测试新认证");
  await waitFor(() => expect(button("保存新认证").disabled).toBe(false));
  expect(callsOf("mail.accounts.testConnection")[0]!.input).toEqual({
    accountId: "repair-account",
    expectedRevision: "repair-revision",
    password: "fresh-secret",
  });
  await click("保存新认证");
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith("repair-account"));
  expect(callsOf("mail.accounts.save")[0]!.input).toEqual({ setupId: "setup-1" });
  expect(onSaved).toHaveBeenCalledTimes(1);
});

it("flags a rejected repair credential on the password field", async () => {
  handlers["mail.accounts.testConnection"] = () =>
    fail("INVALID_INPUT", "邮箱服务拒绝了这个凭据。", { reason: "authentication" });
  await open(repairAccount);
  await type(field('input[name="password"]'), "wrong");
  await click("测试新认证");
  await waitFor(() => expect(field('input[name="password"]').getAttribute("aria-invalid")).toBe("true"));
  expect(document.activeElement).toBe(field('input[name="password"]'));
  expect(button("保存新认证").disabled).toBe(true);
});
