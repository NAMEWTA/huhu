// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const harness = vi.hoisted(() => ({
  vaultId: "vault-mail",
  endpoint: {
    baseUrl: "http://mail-fixture.test",
    vaultId: "vault-mail",
    host: { kind: "browser" as const, sessionId: "fixture", draftScopeId: "fixture", generation: "fixture" },
  },
  schedule: false,
  reopenedRevision: undefined as string | undefined,
  attachmentRegistration: undefined as undefined | (() => Promise<{ handle: string }>),
  status: undefined as Promise<void> | undefined,
  outcome: "unknown",
  calls: [] as { capability: string; input: unknown; options: unknown }[],
  release: undefined as undefined | (() => void),
  receipt: undefined as undefined | Promise<void>,
}));

vi.mock("@huhu/workbench", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/workbench")>();
  const engine = {
    get vaultId() {
      return harness.vaultId;
    },
    get endpoint() {
      return harness.endpoint;
    },
    call: async (capability: string, input: unknown, options: unknown) => {
      harness.calls.push({ capability, input, options });
      if (capability === "mail.drafts.beginAttachmentUpload")
        return harness.attachmentRegistration?.() ?? { handle: "original-upload" };
      if (capability === "mail.outbox.submit") {
        if (harness.outcome === "offline") throw new actual.CapabilityError("TIMEOUT", "等待响应超时");
        if (harness.outcome === "sending")
          throw new actual.CapabilityError("INTERNAL", "调用被中断，结果未知", { outcome: "unknown" });
        if (harness.outcome === "mismatch") return null;
        throw new TypeError("response lost after acceptance");
      }
      const original = { draftId: "d1", revision: "r1", operationId: "original" };
      if (capability === "mail.outbox.list" && harness.outcome === "offline") throw new TypeError("offline");
      if (capability === "mail.outbox.list" && harness.outcome === "empty") return { operations: [] };
      if (capability === "mail.outbox.list")
        return {
          operations: [
            { ...original, draftId: "other", operationId: "other" },
            { ...original, revision: "older", operationId: "older" },
            { ...original, retry: {}, operationId: "retry" },
            ...(harness.outcome === "missing" ? [] : [original]),
          ],
        };
      if (capability === "mail.outbox.status" && harness.status) await harness.status;
      if (capability === "mail.outbox.status")
        return {
          ...original,
          revision: harness.outcome === "mismatch" ? "stale" : original.revision,
          state: harness.outcome === "mismatch" ? "accepted" : harness.outcome,
          recipients: [
            {
              address: "first@example.test",
              state: harness.outcome === "partially-accepted" ? "accepted" : harness.outcome,
            },
            {
              address: "second@example.test",
              state: harness.outcome === "partially-accepted" ? "not-delivered" : harness.outcome,
            },
          ],
          retryableRecipients: ["second@example.test"],
        };
      if (capability === "mail.drafts.removeAttachment") {
        await harness.receipt;
        return {
          draftId: "d1",
          revision: "r2",
          attachments: [{ digest: "b".repeat(64), name: "合同.docx", size: 80, state: "ready" }],
        };
      }
      return null;
    },
  };
  return {
    ...actual,
    useWorkbenchTimeZone: () => ({ zone: "UTC" }),
    useCapability: (name: string) => ({
      data:
        name === "mail.drafts.automationChoices"
          ? {
              drafts:
                harness.schedule || harness.reopenedRevision
                  ? [
                      {
                        draftId: "d1",
                        revision: harness.reopenedRevision ?? "r1",
                        sender: "owner@example.test",
                        recipientSummary: "first@example.test",
                      },
                    ]
                  : [],
            }
          : {
              plans: harness.reopenedRevision
                ? [{ planId: "scheduled", revision: "p1", state: "paused", title: "原计划" }]
                : [],
            },
      refetch: async () => undefined,
    }),
    useHasCapability: () => true,
    useEngine: () => engine,
    useQueryClient: () => ({ invalidateQueries: async () => undefined }),
  };
});

const { browserSessionLifetime, EngineProvider } = await import("@huhu/workbench");

const { MailComposer } = await import("../src/ui/MailComposer.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  // 收起动画停在半途，直到测试放行。
  harness.calls = [];
  harness.vaultId = "vault-mail";
  harness.endpoint = { ...harness.endpoint, host: { ...harness.endpoint.host, draftScopeId: "fixture" } };
  harness.schedule = false;
  harness.reopenedRevision = undefined;
  harness.attachmentRegistration = undefined;
  harness.status = undefined;
  harness.receipt = undefined;
  harness.release = undefined;
  (Element.prototype as unknown as { animate: unknown }).animate = function () {
    return { finished: new Promise<void>((resolve) => (harness.release = resolve)), cancel() {}, finish() {} };
  };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
});

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
const click = (element: Element | null | undefined) =>
  act(
    async () =>
      void (element as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })),
  );
const draft = {
  draftId: "d1",
  revision: "r1",
  accountId: null,
  to: [],
  cc: [],
  bcc: [],
  subject: "报价",
  body: { type: "doc", content: [{ type: "paragraph" }] },
  attachments: [
    { digest: "a".repeat(64), name: "报价.pdf", size: 120, state: "ready" },
    { digest: "b".repeat(64), name: "合同.docx", size: 80, state: "ready" },
  ],
};

test.each(["rejected", "unknown", "invalid", "other-receipt", "success"])(
  "浏览器上传 %s 在读取撤权证据前冻结会话，保留原草稿和句柄",
  async (outcome) => {
    const scope = "scope-" + outcome;
    harness.endpoint.host.draftScopeId = scope;
    const lifetime = browserSessionLifetime(harness.endpoint)!;
    const success = outcome === "success";
    const uncertain = outcome === "invalid" || outcome === "unknown" || outcome === "other-receipt";
    const storageKey = "huhu.mail.attachment." + JSON.stringify(["vault-mail", scope, "d1"]);
    const evidence = Promise.withResolvers<void>();
    let frozenDuringRead = false;
    let storedBeforePost: string | null = null;
    let storedBeforeEvidence: string | null = null;
    const send = vi.fn(async (_url: URL, init: RequestInit) => {
      storedBeforePost = sessionStorage.getItem(storageKey);
      const response = new Response(null, { status: success ? 200 : 401 });
      vi.spyOn(response, "json").mockImplementation(async () => {
        frozenDuringRead = lifetime.signal.aborted && init.signal?.aborted === false;
        storedBeforeEvidence = sessionStorage.getItem(storageKey);
        if (!success) await evidence.promise;
        if (outcome === "invalid") throw new SyntaxError("invalid response");
        return success
          ? { ok: true, data: { status: "attached", draft: { ...draft, revision: "r2" }, deduped: false } }
          : {
              ok: false,
              error: {
                code: "PERMISSION_DENIED",
                message: "会话不可用",
                retryable: false,
                details: {
                  handle: outcome === "other-receipt" ? "another-completed-attachment" : "original-upload",
                  outcome: outcome === "other-receipt" ? "rejected" : outcome,
                },
              },
            };
      });
      return response;
    });
    const planCalls: { capability: string; input: unknown }[] = [];
    vi.stubGlobal(
      "WebSocket",
      class {
        close() {}
      },
    );
    vi.stubGlobal("fetch", (url: URL, init: RequestInit) => {
      if (!String(url).endsWith("/api/v1/call")) return send(url, init);
      const request = JSON.parse(String(init.body));
      planCalls.push(request);
      const data =
        request.capability === "settings.get"
          ? { dateTime: { zone: "UTC" } }
          : request.capability === "automations.plans.preview"
            ? { timeZone: "UTC", next: [request.input.trigger.at], safeSummary: "预约投递" }
            : request.capability === "automations.plans.createUser"
              ? { outcome: "completed", plan: { planId: "created" } }
              : request.capability === "mail.drafts.reconfirmSchedule"
                ? { outcome: "completed" }
                : null;
      return Response.json({ ok: true, data });
    });
    const account = {
      accountId: "a",
      definition: { settings: { smtpEnabled: true, email: "owner@example.test", label: "owner" } },
      authState: { "account-password": "configured" },
    };
    const button = (label: string) =>
      Array.from(host.querySelectorAll("button")).find((node) => node.textContent?.trim() === label);
    async function mount(key: string) {
      const attachments =
        harness.reopenedRevision && outcome === "unknown"
          ? [...draft.attachments, { digest: "c".repeat(64), name: "new.pdf", size: 3, state: "ready" }]
          : draft.attachments;
      const saved = {
        ...draft,
        attachments,
        revision: harness.reopenedRevision ?? draft.revision,
        accountId: account.accountId,
        to: ["first@example.test"],
      };
      await act(() =>
        root.render(
          <EngineProvider endpoint={harness.endpoint} key={key}>
            <MotionProvider preference="full">
              <MailComposer
                draft={saved as never}
                inline
                accounts={[account] as never}
                initialAccountId={account.accountId}
                readOnly={false}
                previousDelivery={false}
                registerLeaveGuard={() => () => undefined}
                onChanged={() => undefined}
                onSenderChange={() => undefined}
                onClose={() => undefined}
                onSent={() => undefined}
              />
            </MotionProvider>
          </EngineProvider>,
        ),
      );
      await settle();
    }
    await mount("first");
    const file = host.querySelector<HTMLInputElement>("input[type=file]")!;
    Object.defineProperty(file, "files", { value: [new File(["abc"], "new.pdf")] });
    await act(async () => {
      file.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
    try {
      expect(frozenDuringRead).toBe(!success);
      expect(lifetime.signal.aborted).toBe(!success);
      expect(JSON.parse(storedBeforePost!)).toEqual({ handle: "original-upload", expectedRevision: "r1" });
      expect(JSON.parse(storedBeforeEvidence!)).toEqual({ handle: "original-upload", expectedRevision: "r1" });
      if (success) {
        expect(host.textContent).toContain("附件已保存");
        expect(host.textContent).toContain("报价.pdf");
      } else {
        // The real provider synchronously removes the revoked session. Old
        // mail content must not be displayed to show a late upload error.
        expect(host.textContent).toBe("");
        expect(JSON.parse(sessionStorage.getItem(storageKey)!)).toEqual({
          handle: "original-upload",
          expectedRevision: "r1",
        });
        // A fresh authenticated endpoint for the same draft scope can return
        // before the original 401 body's evidence becomes available.
        harness.endpoint = {
          ...harness.endpoint,
          host: { ...harness.endpoint.host, sessionId: "reauth-" + outcome },
        };
        await mount("reauth-before-evidence");
        expect(browserSessionLifetime(harness.endpoint)?.signal.aborted).toBe(false);
        expect(host.textContent).toContain("报价.pdf");
        expect(host.textContent).toContain("附件上传结果未知");
        for (const label of ["添加附件", "发送邮件", "已核对附件"]) {
          expect(button(label)?.disabled, label).toBe(true);
          await click(button(label));
        }
        expect(send).toHaveBeenCalledOnce();
        expect(harness.calls.filter(({ capability }) => capability === "mail.outbox.submit")).toHaveLength(0);
      }
    } finally {
      evidence.resolve();
    }
    await settle();
    expect(host.textContent).not.toContain("无法导入附件");
    expect(harness.calls[0]).toMatchObject({
      capability: "mail.drafts.beginAttachmentUpload",
      input: { draftId: "d1", expectedRevision: "r1", name: "new.pdf", size: 3 },
    });
    if (!success && !uncertain) {
      expect(host.textContent).toContain("本次附件上传未提交");
      expect(host.textContent).not.toContain("附件上传结果未知");
      expect(host.textContent).toContain("报价.pdf");
      expect(button("发送邮件")?.disabled).toBe(false);
      expect(button("添加附件")?.disabled).toBe(false);
      await click(button("知道了"));
    }
    if (uncertain) {
      expect(button("已核对附件")?.disabled).toBe(false);
      expect(JSON.parse(sessionStorage.getItem(storageKey)!)).toEqual({
        handle: "original-upload",
        expectedRevision: "r1",
      });
      harness.reopenedRevision = "r2";
      harness.endpoint = { ...harness.endpoint, host: { ...harness.endpoint.host, draftScopeId: "other" } };
      await mount("other");
      expect(host.textContent).not.toContain("附件上传结果未知");
      expect(button("发送邮件")?.disabled).toBe(false);
      expect(button("添加附件")?.disabled).toBe(false);
      expect(button("确认此版本用于原计划")?.disabled).toBe(false);
      expect(button("预览计划")).toBeDefined();
      harness.endpoint = { ...harness.endpoint, host: { ...harness.endpoint.host, draftScopeId: scope } };
      await mount("returned");
      expect(host.textContent).toContain("请先刷新并核对原草稿的附件状态，勿盲目重传");
      await click(button("定时发送"));
      expect(button("定时发送")?.getAttribute("aria-expanded")).toBe("true");
      expect(host.textContent).toContain("first@example.test");
      for (const label of ["添加附件", "发送邮件", "确认此版本用于原计划"]) {
        expect(button(label)?.disabled, label).toBe(true);
        await click(button(label));
      }
      expect(button("预览计划")).toBeUndefined();
      expect(button("保存计划")).toBeUndefined();
      expect(host.textContent).not.toContain("有效发送窗口");
      expect(document.body.textContent).not.toContain("发送这封邮件？");
      expect(
        planCalls.some(
          ({ capability }) =>
            capability === "mail.drafts.reconfirmSchedule" || capability === "automations.plans.createUser",
        ),
      ).toBe(false);
      await click(button("已核对附件"));
      expect(host.textContent).not.toContain("附件上传结果未知");
      for (const label of ["添加附件", "发送邮件", "确认此版本用于原计划"])
        expect(button(label)?.disabled, label).toBe(false);
      expect(host.textContent).toContain("有效发送窗口");
      for (const [part, value] of Object.entries({ year: "2032", month: "05", day: "12", hour: "10", minute: "30" })) {
        const field = () => host.querySelector<HTMLElement>(`[data-segment="${part}"]`)!;
        await act(() => field().focus());
        for (const digit of value)
          await act(() => {
            field().dispatchEvent(
              new InputEvent("beforeinput", { inputType: "insertText", data: digit, bubbles: true, cancelable: true }),
            );
          });
      }
      expect(button("预览计划")?.disabled).toBe(false);
      await click(button("预览计划"));
      await vi.waitFor(async () => {
        await settle();
        expect(button("保存计划")?.disabled).toBe(false);
      });
      await click(button("保存计划"));
      expect(planCalls.filter(({ capability }) => capability === "automations.plans.createUser")).toMatchObject([
        {
          input: { actionId: "mail.draft.send", intent: "enabled", params: { draftId: "d1", confirmedRevision: "r2" } },
        },
      ]);
      await click(button("确认此版本用于原计划"));
      expect(planCalls.filter(({ capability }) => capability === "mail.drafts.reconfirmSchedule")).toMatchObject([
        { input: { planId: "scheduled", expectedRevision: "p1", draftId: "d1", confirmedRevision: "r2" } },
      ]);
    }
    expect(sessionStorage.getItem(storageKey)).toBeNull();
    expect(send).toHaveBeenCalledOnce();
    expect(harness.calls.filter(({ capability }) => capability === "mail.drafts.beginAttachmentUpload")).toHaveLength(
      1,
    );
    expect(harness.calls.some(({ capability }) => capability === "mail.outbox.submit")).toBe(false);
    expect(harness.calls.some(({ capability }) => capability === "mail.drafts.cancelAttachmentUpload")).toBe(false);
  },
);
test("正常离开写信页时已发POST的中断仍保留原句柄，重开不能盲目重传", async () => {
  const scope = "scope-navigation-interrupt";
  harness.endpoint.host.draftScopeId = scope;
  const storageKey = "huhu.mail.attachment." + JSON.stringify(["vault-mail", scope, "d1"]);
  let transport: AbortSignal | undefined;
  const sent = vi.fn((_url: URL, init: RequestInit) => {
    transport = init.signal ?? undefined;
    return new Promise<Response>((_, reject) => {
      transport?.addEventListener("abort", () => reject(new DOMException("navigation", "AbortError")), { once: true });
    });
  });
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  vi.stubGlobal("fetch", (url: URL, init: RequestInit) =>
    String(url).endsWith("/api/v1/call") ? Promise.resolve(Response.json({ ok: true, data: null })) : sent(url, init),
  );
  const account = {
    accountId: "a",
    definition: { settings: { smtpEnabled: true, email: "owner@example.test", label: "owner" } },
    authState: { "account-password": "configured" },
  };
  const mount = (key: string) =>
    act(() =>
      root.render(
        <EngineProvider endpoint={harness.endpoint} key={key}>
          <MotionProvider preference="full">
            <MailComposer
              draft={{ ...draft, accountId: "a", to: ["first@example.test"] } as never}
              inline
              accounts={[account] as never}
              initialAccountId="a"
              readOnly={false}
              previousDelivery={false}
              registerLeaveGuard={() => () => undefined}
              onChanged={() => undefined}
              onSenderChange={() => undefined}
              onClose={() => undefined}
              onSent={() => undefined}
            />
          </MotionProvider>
        </EngineProvider>,
      ),
    );
  await mount("first");
  await settle();
  const file = host.querySelector<HTMLInputElement>("input[type=file]")!;
  Object.defineProperty(file, "files", { value: [new File(["abc"], "new.pdf")] });
  await act(async () => {
    file.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
  expect(sent).toHaveBeenCalledOnce();
  expect(JSON.parse(sessionStorage.getItem(storageKey)!)).toEqual({
    handle: "original-upload",
    expectedRevision: "r1",
  });
  await act(() => root.render(null));
  await settle();
  expect(transport?.aborted).toBe(true);
  expect(browserSessionLifetime(harness.endpoint)?.signal.aborted).toBe(false);
  expect(harness.calls.some(({ capability }) => capability === "mail.drafts.cancelAttachmentUpload")).toBe(false);
  await mount("returned");
  await settle();
  expect(host.textContent).toContain("附件上传结果未知");
  expect(host.textContent).toContain("报价.pdf");
  const button = (label: string) =>
    Array.from(host.querySelectorAll("button")).find((node) => node.textContent?.trim() === label);
  expect(button("添加附件")?.disabled).toBe(true);
  expect(button("发送邮件")?.disabled).toBe(true);
  expect(button("已核对附件")?.disabled).toBe(false);
  await click(button("已核对附件"));
  expect(sessionStorage.getItem(storageKey)).toBeNull();
  expect(sent).toHaveBeenCalledOnce();
});

test("同一草稿上传恢复记录不能写入时，不传送原件且只清理未使用登记", async () => {
  const scope = "scope-receipt-storage-unavailable";
  harness.endpoint.host.draftScopeId = scope;
  const storageKey = "huhu.mail.attachment." + JSON.stringify(["vault-mail", scope, "d1"]);
  const originalSetItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (key === storageKey) throw new Error("fixture storage unavailable");
    return originalSetItem.call(this, key, value);
  });
  const post = vi.fn();
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  vi.stubGlobal("fetch", (url: URL, init: RequestInit) => {
    if (String(url).endsWith("/api/v1/call")) return Promise.resolve(Response.json({ ok: true, data: null }));
    post(url, init);
    return Promise.reject(new Error("unexpected attachment POST"));
  });
  await act(() =>
    root.render(
      <EngineProvider endpoint={harness.endpoint}>
        <MotionProvider preference="full">
          <MailComposer
            draft={draft as never}
            inline
            accounts={[]}
            initialAccountId={null}
            readOnly={false}
            previousDelivery={false}
            registerLeaveGuard={() => () => undefined}
            onChanged={() => undefined}
            onSenderChange={() => undefined}
            onClose={() => undefined}
            onSent={() => undefined}
          />
        </MotionProvider>
      </EngineProvider>,
    ),
  );
  await settle();
  const file = host.querySelector<HTMLInputElement>("input[type=file]")!;
  Object.defineProperty(file, "files", { value: [new File(["abc"], "new.pdf")] });
  await act(async () => {
    file.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
  expect(post).not.toHaveBeenCalled();
  expect(harness.calls.filter(({ capability }) => capability === "mail.drafts.beginAttachmentUpload")).toHaveLength(1);
  expect(
    harness.calls
      .filter(({ capability }) => capability === "mail.drafts.cancelAttachmentUpload")
      .map(({ input }) => input),
  ).toEqual([{ handle: "original-upload" }]);
  expect(sessionStorage.getItem(storageKey)).toBeNull();
  expect(host.textContent).toContain("无法保留附件上传状态");
  expect(host.textContent).toContain("报价.pdf");
  expect(browserSessionLifetime(harness.endpoint)?.signal.aborted).toBe(false);
});

test("登记待回执时点击取消上传不发送原件，取消原句柄并允许新附件", async () => {
  const scope = "scope-preflight-user-cancel";
  harness.endpoint.host.draftScopeId = scope;
  const storageKey = "huhu.mail.attachment." + JSON.stringify(["vault-mail", scope, "d1"]);
  const registered = Promise.withResolvers<void>();
  let registrations = 0;
  harness.attachmentRegistration = async () => {
    if (++registrations === 1) {
      await registered.promise;
      return { handle: "unused-upload" };
    }
    return { handle: "next-upload" };
  };
  const nextAttachment = { digest: "c".repeat(64), name: "next.pdf", size: 3, state: "ready" };
  let markerBeforePost: string | null = null;
  const post = vi.fn(async (_url: URL, _init: RequestInit) => {
    markerBeforePost = sessionStorage.getItem(storageKey);
    return Response.json({
      ok: true,
      data: {
        status: "attached",
        draft: { ...draft, revision: "r2", attachments: [...draft.attachments, nextAttachment] },
        deduped: false,
      },
    });
  });
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  vi.stubGlobal("fetch", (url: URL, init: RequestInit) =>
    String(url).endsWith("/api/v1/call") ? Promise.resolve(Response.json({ ok: true, data: null })) : post(url, init),
  );
  await act(() =>
    root.render(
      <EngineProvider endpoint={harness.endpoint}>
        <MotionProvider preference="full">
          <MailComposer
            draft={draft as never}
            inline
            accounts={[]}
            initialAccountId={null}
            readOnly={false}
            previousDelivery={false}
            registerLeaveGuard={() => () => undefined}
            onChanged={() => undefined}
            onSenderChange={() => undefined}
            onClose={() => undefined}
            onSent={() => undefined}
          />
        </MotionProvider>
      </EngineProvider>,
    ),
  );
  await settle();
  const button = (label: string) =>
    Array.from(host.querySelectorAll("button")).find((node) => node.textContent?.trim() === label);
  const select = (file: File) =>
    act(async () => {
      const input = host.querySelector<HTMLInputElement>("input[type=file]")!;
      Object.defineProperty(input, "files", { configurable: true, value: [file] });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  try {
    await select(new File(["abc"], "cancel-before-post.pdf"));
    await settle();
    expect(registrations).toBe(1);
    expect(post).not.toHaveBeenCalled();
    const cancel = button("取消上传");
    expect(cancel?.disabled).toBe(false);
    await click(cancel);
    expect(post).not.toHaveBeenCalled();
  } finally {
    await act(async () => registered.resolve());
  }
  await settle();
  expect(post).not.toHaveBeenCalled();
  expect(harness.calls.filter(({ capability }) => capability === "mail.drafts.cancelAttachmentUpload")).toMatchObject([
    { input: { handle: "unused-upload" } },
  ]);
  expect(sessionStorage.getItem(storageKey)).toBeNull();
  expect(browserSessionLifetime(harness.endpoint)?.signal.aborted).toBe(false);
  expect(host.textContent).toContain("附件上传已取消。");
  expect(host.textContent).not.toContain("附件上传结果未知");
  expect(host.textContent).not.toContain("cancel-before-post.pdf");
  expect(host.textContent).toContain("报价.pdf");
  expect(button("添加附件")?.disabled).toBe(false);
  expect(button("取消上传")).toBeUndefined();

  const next = new File(["def"], "next.pdf");
  await select(next);
  await settle();
  expect(harness.calls.filter(({ capability }) => capability === "mail.drafts.beginAttachmentUpload")).toMatchObject([
    { input: { draftId: "d1", expectedRevision: "r1", name: "cancel-before-post.pdf", size: 3 } },
    { input: { draftId: "d1", expectedRevision: "r1", name: "next.pdf", size: 3 } },
  ]);
  expect(post).toHaveBeenCalledOnce();
  const [url, request] = post.mock.calls[0]!;
  expect(String(url)).toBe(harness.endpoint.baseUrl + "/api/v1/mail/attachments/next-upload");
  expect(request.body).toBe(next);
  expect(JSON.parse(markerBeforePost!)).toEqual({ handle: "next-upload", expectedRevision: "r1" });
  expect(sessionStorage.getItem(storageKey)).toBeNull();
  expect(host.textContent).toContain("附件已保存。");
  expect(host.textContent).toContain("next.pdf");
  expect(harness.calls.filter(({ capability }) => capability === "mail.drafts.cancelAttachmentUpload")).toHaveLength(1);
});

test("移除未发送草稿的附件：不弹确认，服务端确认后只做行高收起，收起结束才离开列表", async () => {
  await act(() =>
    root.render(
      <MotionProvider preference="full">
        <MailComposer
          draft={draft as never}
          inline
          accounts={[]}
          initialAccountId={null}
          readOnly={false}
          previousDelivery={false}
          registerLeaveGuard={() => () => undefined}
          onChanged={() => undefined}
          onSenderChange={() => undefined}
          onClose={() => undefined}
          onSent={() => undefined}
        />
      </MotionProvider>,
    ),
  );
  await settle();
  const names = () =>
    Array.from(host.querySelectorAll('[aria-label="已有附件"] li > span')).map(
      (node) => node.textContent?.split(" · ")[0],
    );
  expect(names()).toEqual(["报价.pdf", "合同.docx"]);
  const receipt = Promise.withResolvers<void>();
  harness.receipt = receipt.promise;
  expect(host.querySelector(".hu-swipe-row-more")).toBeNull();
  await click(host.querySelector('[aria-label="移除附件 报价.pdf"]'));
  expect(names()).toEqual(["报价.pdf", "合同.docx"]);
  expect(host.querySelector("[data-collapsing]")).toBeNull();
  await act(() => receipt.resolve());
  expect(document.querySelector("dialog[open]")).toBeNull();
  expect(harness.calls.filter(({ capability }) => capability === "mail.drafts.removeAttachment")).toHaveLength(1);
  // 服务端已确认，但这一行还在，正在收起。
  expect(names()).toEqual(["报价.pdf", "合同.docx"]);
  expect(host.querySelector("li.hu-collapsible-row[data-collapsing][inert]")?.textContent).toContain("报价.pdf");
  await act(async () => harness.release?.());
  await settle();
  expect(names()).toEqual(["合同.docx"]);
});

test.each(["accepted", "partially-accepted", "not-delivered", "missing", "unknown", "sending", "mismatch"])(
  "响应丢失按草稿版本找原始投递，%s 不会重复提交",
  async (outcome) => {
    harness.outcome = outcome;
    const sent = vi.fn();
    const account = {
      accountId: "a",
      definition: { settings: { smtpEnabled: true, email: "owner@example.test", label: "Fixture" } },
      authState: { "account-password": "configured" },
    };
    await act(() =>
      root.render(
        <MotionProvider preference="full">
          <MailComposer
            draft={
              { ...draft, accountId: "a", to: ["first@example.test", "second@example.test"], attachments: [] } as never
            }
            inline
            accounts={[account as never]}
            initialAccountId="a"
            readOnly={false}
            previousDelivery={false}
            registerLeaveGuard={() => () => undefined}
            onChanged={() => undefined}
            onSenderChange={() => undefined}
            onClose={() => undefined}
            onSent={sent}
          />
        </MotionProvider>,
      ),
    );
    await settle();
    const button = (name: string) =>
      [...document.querySelectorAll("button")].find((node) => node.textContent?.trim() === name)!;
    await click(button("发送邮件"));
    await click(button("确认发送"));
    await settle();
    const calls = () => harness.calls.filter(({ capability }) => capability.startsWith("mail.outbox."));
    expect(calls()[0]).toMatchObject({
      capability: "mail.outbox.submit",
      input: { draftId: "d1", expectedRevision: "r1" },
    });
    expect(calls()[1]?.capability).toBe("mail.outbox.list");
    if (outcome === "missing") expect(calls()).toHaveLength(2);
    else expect(calls()[2]).toMatchObject({ capability: "mail.outbox.status", input: { operationId: "original" } });
    expect(button("发送邮件").disabled).toBe(true);
    expect(host.querySelector<HTMLInputElement>('input[name="subject"]')?.value).toBe("报价");
    if (outcome === "accepted") expect(sent).toHaveBeenCalledWith("original");
    else if (outcome === "partially-accepted" || outcome === "not-delivered") {
      expect(sent).not.toHaveBeenCalled();
      const status = host.querySelector('[role="status"]')?.textContent;
      expect(status).toContain("second@example.test");
      if (outcome === "partially-accepted") expect(status).not.toContain("first@example.test");
      else expect(status).toContain("已确认未投递");
      await click(button("前往发件箱重试未投递地址"));
      expect(sent).toHaveBeenCalledWith("original");
    } else {
      expect(sent).not.toHaveBeenCalled();
      expect(button("前往发件箱重试未投递地址")).toBeUndefined();
      harness.outcome = "accepted";
      await click(button("回查投递状态"));
      expect(sent).toHaveBeenCalledWith("original");
    }
    expect(calls().filter(({ capability }) => capability === "mail.outbox.submit")).toHaveLength(1);
    expect(calls().some(({ capability }) => capability === "mail.outbox.retry")).toBe(false);
    expect(JSON.stringify(calls())).not.toContain("intentKey");
  },
);

test("TIMEOUT 后跨账号重开禁发和禁建计划，切库丢弃晚到回执，恢复后只定位原操作", async () => {
  harness.schedule = true;
  harness.outcome = "offline";
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  vi.stubGlobal("fetch", async () => Response.json({ ok: true, data: {} }));
  const sent = vi.fn();
  const changed = vi.fn();
  const closed = vi.fn();
  const accounts = ["a", "b"].map((accountId) => ({
    accountId,
    definition: { settings: { smtpEnabled: true, email: accountId + "@example.test", label: accountId } },
    authState: { "account-password": "configured" },
  }));
  const render = async (vaultId: string, selected: string, revision = "r1") => {
    harness.vaultId = vaultId;
    const endpoint = {
      baseUrl: "http://mail-fixture.test",
      vaultId,
      host: { kind: "desktop" as const, token: "fixture" },
    };
    await act(() =>
      root.render(
        <EngineProvider endpoint={endpoint}>
          <MailComposer
            key={JSON.stringify([vaultId, revision, selected])}
            inline
            draft={{ ...draft, revision, accountId: "a", to: ["first@example.test"], attachments: [] } as never}
            accounts={accounts as never}
            initialAccountId={selected}
            readOnly={false}
            previousDelivery={false}
            registerLeaveGuard={() => () => undefined}
            onChanged={changed}
            onSenderChange={() => undefined}
            onClose={closed}
            onSent={sent}
          />
        </EngineProvider>,
      ),
    );
    await settle();
  };
  const button = (label: string) =>
    [...document.querySelectorAll("button")].find((node) => node.textContent?.trim() === label)!;
  const assertPending = async () => {
    expect(button("发送邮件").disabled).toBe(true);
    expect(button("回查投递状态")).toBeDefined();
    const schedule = button("定时发送");
    if (schedule.getAttribute("aria-expanded") === "false") await click(schedule);
    expect(button("预览计划")).toBeUndefined();
    expect(host.textContent).not.toContain("有效发送窗口");
  };
  await render("pending-vault", "a");
  await click(button("定时发送"));
  expect(button("预览计划")).toBeDefined();
  await click(button("发送邮件"));
  await click(button("确认发送"));
  await assertPending();
  await click(button("关闭写信"));
  expect(closed).toHaveBeenCalledOnce();
  await act(() => root.render(null));
  await render("pending-vault", "b");
  await assertPending();
  harness.outcome = "empty";
  await click(button("回查投递状态"));
  await assertPending();
  harness.outcome = "missing";
  await click(button("回查投递状态"));
  await assertPending();
  const late = Promise.withResolvers<void>();
  harness.status = late.promise;
  harness.outcome = "accepted";
  await click(button("回查投递状态"));
  const pendingStatus = harness.calls.at(-1)!;
  expect(pendingStatus.capability).toBe("mail.outbox.status");
  const { signal } = pendingStatus.options as { signal: AbortSignal };
  expect(signal.aborted).toBe(false);
  await render("different-vault", "a");
  expect(signal.aborted).toBe(true);
  expect(button("发送邮件").disabled).toBe(false);
  changed.mockClear();
  await act(async () => late.resolve());
  expect(sent).not.toHaveBeenCalled();
  expect(changed).not.toHaveBeenCalled();
  await render("pending-vault", "a", "r2");
  expect(button("发送邮件").disabled).toBe(false);
  harness.status = undefined;
  harness.outcome = "empty";
  await render("pending-vault", "a");
  await assertPending();
  harness.outcome = "accepted";
  await click(button("回查投递状态"));
  expect(sent).toHaveBeenCalledExactlyOnceWith("original");
  expect(harness.calls.filter(({ capability }) => capability === "mail.outbox.submit")).toHaveLength(1);
  expect(harness.calls.filter(({ capability }) => capability === "automations.plans.createUser")).toHaveLength(0);
});

test("写信连续输入只注册一次离开守卫，旧入口读到最新修改且卸载后注销", async () => {
  const release = vi.fn();
  const register = vi.fn((_guard: import("../src/ui/MailComposer.js").MailComposerLeave) => release);
  await act(() =>
    root.render(
      <MotionProvider preference="full">
        <MailComposer
          draft={draft as never}
          inline
          accounts={[]}
          initialAccountId={null}
          readOnly={false}
          previousDelivery={false}
          registerLeaveGuard={register}
          onChanged={() => undefined}
          onSenderChange={() => undefined}
          onClose={() => undefined}
          onSent={() => undefined}
        />
      </MotionProvider>,
    ),
  );
  await settle();

  const guard = register.mock.calls[0]![0];
  const version = guard.version();
  expect(guard.canLeave()).toBe(true);
  const subject = host.querySelector<HTMLInputElement>('input[name="subject"]')!;
  for (const value of ["预", "预算", "预算单"]) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(subject, value);
      subject.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  expect(register).toHaveBeenCalledTimes(1);
  expect(release).not.toHaveBeenCalled();
  expect(guard.version()).toBeGreaterThan(version);
  expect(guard.canLeave()).toBe(false);
  expect(guard.canClear()).toBe(false);
  await act(() => root.render(null));
  expect(release).toHaveBeenCalledTimes(1);
});
