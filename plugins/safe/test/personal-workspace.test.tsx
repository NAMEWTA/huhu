// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { EngineClient } from "@huhu/workbench";
import { CrossfadeSwitch, MotionProvider } from "@huhu/ui";
import * as ui from "@huhu/ui";
import { act, useEffect, useRef, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const SESSION = { instanceId: "11111111-1111-4111-8111-111111111111", generation: 1 };
const SECRET = "p@ss-Plaintext-7391";
const A1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const A2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";

const harness = vi.hoisted(() => ({
  listener: undefined as undefined | ((event: { type: string; vaultId: string; payload: unknown }) => void),
  calls: [] as { capability: string; input: unknown }[],
  entries: [] as { entryId: string; revision: number; name: string }[],
  deleteImpl: undefined as undefined | (() => Promise<unknown>),
  revealImpl: undefined as undefined | ((signal: AbortSignal) => Promise<{ password: string }>),
  lockImpl: undefined as undefined | (() => Promise<unknown>),
  readStatus: undefined as undefined | (() => Promise<unknown>),
  statusError: false,
  statusUpdates: 0,
  status: undefined as unknown,
  connected: true,
  authorize: vi.fn(async () => ({ accounts: [{ accountId: A1 }, { accountId: A2 }] })),
  client: null as EngineClient | null,
  resetEndpoint: () => {},
  invalidate: vi.fn(async (_options: unknown) => undefined),
  authenticate: vi.fn(async () => ({ ok: true })),
  failCatalog: false,
  nextCatalogRead: undefined as Promise<void> | undefined,
  createWrite: undefined as Promise<void> | undefined,
  extraAccount: false,
  statusRefetch: vi.fn(async (): Promise<void> => undefined),
}));

vi.mock("@huhu/workbench", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/workbench")>();
  // SafeModule and its personal pane subscribe concurrently to the same event stream.
  type Listener = NonNullable<typeof harness.listener>;
  const listeners = new Set<Listener>();
  const sessionObservers = new Set<Listener>();
  harness.listener = (event) => {
    for (const observe of sessionObservers) observe(event);
    for (const listener of listeners) listener(event);
  };
  const engine = {
    connectionGeneration: 0,
    onSessionObservation(observe: Listener) {
      sessionObservers.add(observe);
      return () => {
        sessionObservers.delete(observe);
      };
    },
    vaultId: "vault-safe",
    endpoint: {
      baseUrl: "http://localhost",
      vaultId: "fixture",
      host: {
        kind: "browser" as const,
        sessionId: "test-session",
        draftScopeId: "test-draft-scope",
        generation: "test-generation",
      },
    },
    call: async (capability: string, input: Record<string, unknown>, options?: { signal: AbortSignal }) => {
      harness.calls.push({ capability, input });
      switch (capability) {
        case "safe.lock":
          if (!harness.lockImpl) throw new Error("未模拟保险箱锁定回执");
          return harness.lockImpl();
        case "safe.status":
          return harness.readStatus ? harness.readStatus() : harness.status;
        case "safe.unlock":
        case "safe.changePassword":
          return harness.authenticate();
        case "safe.entries.summaryList": {
          if (harness.failCatalog) throw new Error("catalog unavailable");
          if (harness.nextCatalogRead) {
            const pending = harness.nextCatalogRead;
            harness.nextCatalogRead = undefined;
            await pending;
          }
          const stamp = "2026-12-02T08:00:00.000Z";
          const entries = harness.entries.map((entry) => ({
            ...entry,
            url: "https://example.test",
            tagIds: [],
            createdAt: stamp,
            updatedAt: stamp,
            accounts: [
              {
                accountId: entry.entryId.endsWith("1") ? A1 : A2,
                account: entry.name + "-账号",
                phone: "",
                email: "",
                note: "私人备注",
                hasPassword: true,
                createdAt: stamp,
                updatedAt: stamp,
              },
              ...(harness.extraAccount
                ? [
                    {
                      accountId: "extra",
                      account: "备用账号",
                      phone: "",
                      email: "",
                      note: "",
                      hasPassword: false,
                      createdAt: stamp,
                      updatedAt: stamp,
                    },
                  ]
                : []),
            ],
          }));
          return { revision: 1, entries };
        }
        case "safe.tags.list":
          return { revision: 1, tags: [] };
        case "safe.entries.create": {
          await harness.createWrite;
          const entryId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3";
          harness.entries.push({ entryId, revision: 2, name: String(input["name"]) });
          return { entryId, accountId: A2, revision: 2, catalogRevision: 2 };
        }
        case "safe.entries.get":
          return harness.authorize();
        case "safe.accounts.reveal":
          return harness.revealImpl?.(options!.signal) ?? { password: SECRET };
        case "safe.accounts.update":
          return { entryId: input["entryId"], accountId: input["accountId"], revision: 2, catalogRevision: 2 };
        case "safe.accounts.delete":
        case "safe.entries.delete":
          return harness.deleteImpl ? harness.deleteImpl() : { status: "deleted" };
        default:
          return null;
      }
    },
  };
  harness.resetEndpoint = () => {
    sessionObservers.clear();
    engine.connectionGeneration++;
    engine.endpoint = { ...engine.endpoint };
    harness.client = { ...engine } as unknown as EngineClient;
  };
  const queries = {
    invalidateQueries: harness.invalidate,
    getQueryState: () => ({
      status: harness.statusError ? "error" : "success",
      data: harness.status,
      dataUpdateCount: harness.statusUpdates,
    }),
  };
  return {
    ...actual,
    useEngine: () => engine,
    useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }),
    useCapability: (name: string) => ({
      data:
        name === "safe.audit.list"
          ? [{ at: "2026-12-16T16:09:17Z", action: "reveal-account", subject: "桌面", result: "denied" }]
          : harness.status,
      refetch: harness.statusRefetch,
      error: harness.statusError ? new Error("状态读取失败") : null,
      dataUpdatedAt: Date.now(),
    }),
    useQueryClient: () => queries,
    useEngineEvents: (listener: Listener) => {
      const ref = useRef(listener);
      ref.current = listener;
      useEffect(() => {
        const receive: Listener = (event) => ref.current(event);
        listeners.add(receive);
        return () => {
          listeners.delete(receive);
        };
      }, []);
    },
  };
});

const { createSafeContributions } = await import("../src/ui/contributions.js");
const { SafeModule } = await import("../src/ui/SafeModule.js");
const { SafeSettingsPage } = await import("../src/ui/SafeSettingsPage.js");
const contributions = createSafeContributions(() => (harness.connected ? harness.client : null), {
  SafeModule,
  SafeSettingsPage,
});
const { PersonalWorkspace } = await import("../src/ui/PersonalWorkspace.js");
const { lockCurrentSafe } = await import("../src/ui/useSafeStatus.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let outerWidth = 1000;
let innerWidth = 700;
let hold = false;
let collapseFinished: (() => void) | undefined;

beforeEach(() => {
  harness.resetEndpoint();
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
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const id = this.getAttribute("data-testid");
    const width = this.classList.contains("hu-control-initial")
      ? this.hasAttribute("data-detail")
        ? 36
        : 29
      : id === "safe-pane"
        ? outerWidth
        : id === "safe-account-pane"
          ? innerWidth
          : 0;
    return {
      width,
      height: 600,
      top: 0,
      left: 0,
      right: width,
      bottom: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect;
  });
  // 转场动画停在半途：用来证明离场层里没有明文。
  hold = false;
  collapseFinished = undefined;
  (Element.prototype as unknown as { animate: unknown }).animate = function (this: Element) {
    if (hold && this.hasAttribute("data-collapsing"))
      return { finished: new Promise<void>((resolve) => (collapseFinished = resolve)), cancel() {}, finish() {} };
    return { finished: hold ? new Promise(() => undefined) : Promise.resolve(), cancel() {}, finish() {} };
  };
  harness.calls = [];
  harness.deleteImpl = undefined;
  harness.revealImpl = undefined;
  harness.lockImpl = undefined;
  harness.readStatus = undefined;
  harness.statusError = false;
  harness.statusUpdates = 0;
  harness.statusRefetch.mockClear();
  harness.invalidate.mockClear();
  harness.authenticate.mockClear();
  harness.status = undefined;
  harness.connected = true;
  harness.authorize.mockClear();
  harness.failCatalog = false;
  harness.nextCatalogRead = undefined;
  harness.createWrite = undefined;
  harness.extraAccount = false;
  harness.entries = [
    { entryId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1", revision: 1, name: "第一条" },
    { entryId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2", revision: 1, name: "第二条" },
  ];
  outerWidth = 1000;
  innerWidth = 700;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
});

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((accept) => {
    resolve = accept;
  });
  return { promise, resolve };
}

async function mount(preference: "system" | "reduced" | "full" = "full") {
  await act(() =>
    root.render(
      <MotionProvider preference={preference}>
        <PersonalWorkspace {...SESSION} onSessionEnded={() => undefined} />
      </MotionProvider>,
    ),
  );
  await settle();
  await settle();
}

const click = (element: Element | null | undefined) =>
  act(
    async () =>
      void (element as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })),
  );
const button = (name: string) =>
  Array.from(host.ownerDocument.querySelectorAll("button")).find(
    (entry) => entry.textContent?.trim() === name || entry.getAttribute("aria-label") === name,
  );
const rows = () => host.querySelectorAll('[data-testid="safe-item"]').length;

async function openFirstDetail() {
  await click(host.querySelector('[data-testid="safe-item"]'));
  await settle();
  await click(host.querySelector('[data-testid="safe-account-row"]'));
  await settle();
}

async function reveal() {
  await click(button("显示密码"));
  await settle();
  expect(host.textContent).toContain(SECRET);
}

test("凭据访问记录按本库时间跨日显示，保留拒绝结果和原始时刻", async () => {
  harness.status = {
    ...SESSION,
    initialized: true,
    locked: true,
    corrupt: false,
    autoLockMinutes: 5,
    cooldownSeconds: 0,
  };
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <SafeModule section="audit" onSection={() => undefined} />
      </MotionProvider>,
    ),
  );
  const row = host.querySelector('[data-testid="safe-audit-row"]');
  expect(row?.querySelector("time")?.dateTime).toBe("2026-12-16T16:09:17Z");
  expect(row?.textContent).toContain("12月17日 00:09:17");
  expect(row?.textContent).toContain("被拒绝");
  expect(host.textContent).not.toContain(SECRET);
});

test("条目行直接请求确认，焦点在取消，拒收时条目与行都保留", async () => {
  await mount();
  expect(rows()).toBe(2);
  harness.deleteImpl = () => Promise.reject(new Error("回收站拒收了这次删除"));
  await click(button("删除 第一条"));
  const dialog = document.querySelector('[data-testid="safe-remove-confirmation"]');
  expect(dialog?.textContent).toContain("「第一条」");
  expect(document.activeElement?.textContent).toBe("取消");
  await click(button("确认删除条目"));
  await settle();
  expect(document.querySelector('[data-testid="safe-remove-confirmation"] [role="alert"]')?.textContent).toContain(
    "回收站拒收",
  );
  expect(rows()).toBe(2);
  expect(host.querySelector('[data-testid="safe-entry-row"][data-collapsing]')).toBeNull();
});

test("收到删除回执后才收起该行，随后重新读取目录", async () => {
  await mount();
  await openFirstDetail();
  await reveal();
  const detail = () => host.querySelector('[data-testid="safe-account-detail"]');
  expect(detail()?.textContent).toContain("第二条-账号");
  await click(button("删除 第一条"));
  expect(host.textContent).not.toContain(SECRET);
  harness.entries = harness.entries.slice(1);
  await click(button("确认删除条目"));
  await settle();
  await settle();
  expect(harness.calls.some(({ capability }) => capability === "safe.entries.delete")).toBe(true);
  expect(rows()).toBe(1);
  expect(host.textContent).not.toContain("第一条");
  expect(detail()?.textContent).toContain("第二条-账号");
  expect(host.textContent).not.toContain(SECRET);
});

test("减少动效下删除回执立即收起，动画停在半途也不留行", async () => {
  hold = true;
  await mount("reduced");
  await click(button("删除 第一条"));
  harness.entries = harness.entries.slice(1);
  await click(button("确认删除条目"));
  await settle();
  await settle();
  expect(rows()).toBe(1);
});

test("锁库事件在同一次提交里清空目录和已显示的密码，页面上没有任何明文", async () => {
  await mount();
  await openFirstDetail();
  await reveal();
  await act(async () => {
    harness.listener?.({ type: "safe.locked", vaultId: "vault-safe", payload: { ...SESSION, reason: "manual" } });
  });
  expect(document.body.textContent).not.toContain(SECRET);
  expect(document.body.textContent).not.toContain("第一条");
  expect(host.querySelector('[data-testid="safe-item"]')).toBeNull();
});

test("单栏返回时转场里保留的详情节点不再显示已展示的密码", async () => {
  outerWidth = 400;
  innerWidth = 400;
  await mount();
  await openFirstDetail();
  await reveal();
  hold = true; // 返回动画停在半途，详情仍留在离场层里
  await click(host.querySelector(".hu-master-detail-back[data-testid='safe-account-pane-back']"));
  expect(document.body.textContent).not.toContain(SECRET);
  // 回到同一账号后密码保持隐藏，必须重新读取。
  hold = false;
  await click(host.querySelector('[data-testid="safe-account-row"]'));
  await settle();
  expect(host.querySelector('[data-testid="secret-value"]')?.textContent).toBe("••••••••");
});

test("打开删除确认时已显示的密码立即收起", async () => {
  await mount();
  await openFirstDetail();
  await reveal();
  await click(button("删除账号"));
  expect(document.body.textContent).not.toContain(SECRET);
});

test.each(["条目", "账号"])("成功删除%s后收缩完成立即移除，重读失败仍无旧行", async (kind) => {
  harness.extraAccount = true;
  await mount();
  hold = true;
  if (kind === "账号")
    await click(
      [...host.querySelectorAll('[data-testid="safe-item"]')].find((node) => node.textContent?.includes("第一条")),
    );
  await click(button(kind === "条目" ? "删除 第一条" : "删除 第一条-账号"));
  const receipt = deferred<{ revision: number }>();
  harness.deleteImpl = () => receipt.promise;
  const row = () =>
    Array.from(host.querySelectorAll('[data-testid="safe-entry-row"], [data-testid="safe-account-swipe-row"]')).find(
      (node) =>
        node.getAttribute("data-testid") === (kind === "条目" ? "safe-entry-row" : "safe-account-swipe-row") &&
        node.textContent?.includes(kind === "条目" ? "第一条" : "第一条-账号"),
    );
  await click(button("确认删除" + kind));
  expect(row()?.hasAttribute("data-collapsing")).toBe(false);
  await act(() => receipt.resolve({ revision: 2 }));
  expect(row()?.hasAttribute("data-collapsing")).toBe(true);
  expect(row()?.hasAttribute("inert")).toBe(true);
  harness.failCatalog = true;
  await act(async () => collapseFinished?.());
  expect(row()).toBeUndefined();
  const alerts = host.querySelectorAll('[role="alert"]');
  expect(alerts).toHaveLength(1);
  expect(alerts[0]?.closest('[aria-label="个人条目"]')).not.toBeNull();
  expect(alerts[0]?.textContent).toContain("暂时无法读取保险箱条目");
});

test("单栏删除账号后重读失败，可在当前账号列表重新读取", async () => {
  outerWidth = 400;
  innerWidth = 400;
  harness.extraAccount = true;
  await mount("reduced");
  await click(
    [...host.querySelectorAll('[data-testid="safe-item"]')].find((node) => node.textContent?.includes("第一条")),
  );
  const accounts = host.querySelector('[data-testid="safe-accounts"]')!;
  expect(accounts.closest('[inert], [aria-hidden="true"]')).toBeNull();
  expect(accounts.querySelectorAll('[data-testid="safe-account-row"]')).toHaveLength(2);

  await click(button("删除 备用账号"));
  harness.failCatalog = true;
  harness.deleteImpl = async () => {
    harness.extraAccount = false;
    return { revision: 2 };
  };
  await click(button("确认删除账号"));
  await settle();

  expect(accounts.querySelectorAll('[data-testid="safe-account-row"]')).toHaveLength(1);
  expect(accounts.textContent).not.toContain("备用账号");
  const alert = accounts.querySelector('[role="alert"]');
  expect(alert?.textContent).toBe("暂时无法读取保险箱条目。");
  expect(alert?.closest('[inert], [aria-hidden="true"]')).toBeNull();
  expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
  const retry = [...accounts.querySelectorAll("button")].find((node) => node.textContent?.trim() === "重新读取");
  expect(retry?.closest('[inert], [aria-hidden="true"]')).toBeNull();

  const reads = () => harness.calls.filter(({ capability }) => capability === "safe.entries.summaryList").length;
  const failedReads = reads();
  harness.failCatalog = false;
  await click(retry);
  await settle();
  expect(reads()).toBe(failedReads + 1);
  expect(host.querySelector('[role="alert"]')).toBeNull();
  expect(accounts.querySelectorAll('[data-testid="safe-account-row"]')).toHaveLength(1);
  expect(accounts.textContent).toContain("第一条-账号");
});

test.each(["编辑账号", "删除账号"])("分栏慢读被%s中止，旧请求结尾不影响新请求的忙态", async (entry) => {
  await mount("reduced");
  await openFirstDetail();
  const first = deferred<{ password: string }>();
  const second = deferred<{ password: string }>();
  let firstSignal: AbortSignal | undefined;
  harness.revealImpl = (signal) => {
    if (firstSignal) return second.promise;
    firstSignal = signal;
    return first.promise;
  };
  await click(button("显示密码"));
  expect(button("正在读取")?.disabled).toBe(true);
  await click(button(entry));
  expect(firstSignal?.aborted).toBe(true);
  await click(button(entry === "编辑账号" ? "取消编辑" : "取消"));
  expect(button("显示密码")?.disabled).toBe(false);
  expect(button("复制密码")?.disabled).toBe(false);
  await click(button("显示密码"));
  await act(() => first.resolve({ password: "旧响应" }));
  expect(button("正在读取")?.disabled).toBe(true);
  expect(host.textContent).not.toContain("旧响应");
  await act(() => second.resolve({ password: SECRET }));
  expect(host.textContent).toContain(SECRET);
});

test("收到手动锁定事件后，已取回但迟到的密码响应不能写入桌面剪贴板", async () => {
  await mount("reduced");
  await openFirstDetail();
  const copyText = vi.fn();
  vi.stubGlobal("huhuHost", { copyText });
  const revealPending = deferred<{ password: string }>();
  let revealSignal: AbortSignal | undefined;
  harness.revealImpl = (signal) => {
    revealSignal = signal;
    return revealPending.promise;
  };
  await click(button("复制密码"));
  expect(revealSignal?.aborted).toBe(false);
  await act(() =>
    harness.listener?.({ type: "safe.locked", vaultId: "vault-safe", payload: { ...SESSION, reason: "manual" } }),
  );
  expect(revealSignal?.aborted).toBe(true);
  await act(() => revealPending.resolve({ password: SECRET }));
  expect(copyText).not.toHaveBeenCalled();
  expect(host.textContent).not.toContain(SECRET);
});

test("新建后立即搜索并更新手机号，目录刷新交还键盘且保留搜索", async () => {
  await mount("reduced");
  const fill = async (input: HTMLInputElement, value: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const field = (label: string) => {
    const heading = [...host.querySelectorAll("dialog label")].find(
      (node) => node.textContent === label,
    ) as HTMLLabelElement;
    return host.querySelector<HTMLInputElement>(`[id="${heading.htmlFor}"]`)!;
  };
  await click(host.querySelector('[data-testid="safe-new"]'));
  await fill(field("名称（必填）"), "演示账号");
  await fill(field("账号（必填）"), "fixture");

  const write = deferred<void>();
  const pending = deferred<void>();
  harness.createWrite = write.promise;
  harness.nextCatalogRead = pending.promise;
  await click(host.querySelector('[data-testid="safe-save"]'));
  expect(host.querySelector('dialog[data-testid="safe-item-dialog"]')?.hasAttribute("open")).toBe(true);
  expect(host.querySelector('[data-testid="safe-save"]')?.getAttribute("aria-busy")).toBe("true");
  await act(() => write.resolve());
  expect(host.querySelector('[data-testid="safe-item-dialog"]')).toBeNull();
  const search = host.querySelector<HTMLInputElement>('input[placeholder="搜索名称、账号、标签或备注…"]')!;
  await act(() => search.focus());
  await act(() => pending.resolve());
  expect(document.activeElement).toBe(search);
  await fill(search, "演示账号");
  expect(rows()).toBe(1);
  await openFirstDetail();
  await click(button("编辑账号"));
  await fill(host.querySelector<HTMLInputElement>('dialog input[type="tel"]')!, "23456");
  await click(host.querySelector('[data-testid="safe-save"]'));
  await settle();
  expect(search.value).toBe("演示账号");
  expect(host.contains(search)).toBe(true);
  expect(rows()).toBe(1);
  expect(harness.calls.find(({ capability }) => capability === "safe.accounts.update")?.input).toMatchObject({
    phone: "23456",
    password: { kind: "keep" },
  });
});

test("锁定屏幕自动聚焦，冷却按秒更新并在到期后刷新", async () => {
  vi.useFakeTimers();
  harness.statusRefetch.mockClear();
  harness.status = {
    ...SESSION,
    initialized: true,
    locked: true,
    corrupt: false,
    autoLockMinutes: 5,
    cooldownSeconds: 2,
  };
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <SafeModule section="all" onSection={() => {}} />
      </MotionProvider>,
    ),
  );
  const password = host.querySelector<HTMLInputElement>('input[type="password"]')!;
  expect(document.activeElement).toBe(password);
  const remaining = () => host.querySelector('[data-testid="safe-unlock-cooldown"]')?.textContent;
  expect(remaining()).toContain("2 秒");
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(remaining()).toContain("1 秒");
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(remaining()).toBeUndefined();
  expect(harness.statusRefetch).toHaveBeenCalledOnce();
});

test.each(["full", "reduced"] as const)(
  "外壳离开 Safe 当帧脱敏和中止读取，快返仍等待原会话锁库（%s）",
  async (preference) => {
    const session = { ...SESSION, generation: preference === "full" ? 9 : 19 };
    const status = {
      ...session,
      initialized: true,
      locked: false,
      corrupt: false,
      cooldownSeconds: 0,
      autoLockMinutes: 5,
      lockOnLeave: true,
    };
    harness.status = status;
    const lock = deferred<unknown>();
    harness.lockImpl = () => lock.promise;
    const revealPending = deferred<{ password: string }>();
    let revealSignal: AbortSignal | undefined;
    const show = (key: "safe" | "other") =>
      act(() =>
        root.render(
          <MotionProvider preference={preference}>
            <CrossfadeSwitch
              activeKey={key}
              panes={[
                key === "safe"
                  ? { key, node: <SafeModule section="" onSection={() => undefined} /> }
                  : { key, node: <p>另一模块</p> },
              ]}
            />
          </MotionProvider>,
        ),
      );
    await show("safe");
    await settle();
    await openFirstDetail();
    await reveal();
    harness.revealImpl = (signal) => {
      revealSignal = signal;
      return revealPending.promise;
    };
    const copyText = vi.fn();
    vi.stubGlobal("huhuHost", { copyText });
    await click(button("复制密码"));
    expect(revealSignal?.aborted).toBe(false);
    hold = true;
    await show("other");
    const outgoing = host.querySelector('[data-pane="safe"][data-layer="leaving"]');
    if (preference === "full") {
      expect(outgoing).not.toBeNull();
      expect(outgoing?.textContent).not.toContain(SECRET);
      expect(outgoing?.textContent).not.toContain("私人备注");
      expect(outgoing?.querySelector('[data-testid="safe-account-detail"]')).toBeNull();
    } else {
      expect(host.querySelector('[data-pane="safe"]')).toBeNull();
    }
    expect(revealSignal?.aborted).toBe(true);
    const locks = () => harness.calls.filter(({ capability }) => capability === "safe.lock");
    expect(locks()).toEqual([{ capability: "safe.lock", input: { reason: "leave", session } }]);
    await show("safe");
    expect(host.querySelector('[data-testid="safe-unlocked"]')).toBeNull();
    expect(host.textContent).toContain("正在锁定保险箱");
    await act(() => revealPending.resolve({ password: "迟到明文" }));
    expect(copyText).not.toHaveBeenCalled();
    expect(host.textContent).not.toContain("迟到明文");
    harness.status = { ...status, generation: session.generation + 1, locked: true };
    await act(() => lock.resolve({ locked: true, generation: session.generation + 1 }));
    await show("safe");
    expect(host.querySelector('[data-testid="safe-locked"]')).not.toBeNull();
    expect(locks()).toHaveLength(1);
  },
);

test("离场后快返须等待权威回执，其他客户端关掉离场锁定后同代恢复操作", async () => {
  const generation = 23;
  const status = { ...unlockedStatus, generation, lockOnLeave: true };
  harness.status = status;
  const response = deferred<{ locked: boolean; generation: number }>();
  harness.lockImpl = () => response.promise;
  await renderSafe();
  await openFirstDetail();
  await reveal();
  await act(() => root.render(<p>工作台</p>));
  expect(harness.calls.at(-1)).toEqual({
    capability: "safe.lock",
    input: { session: { ...SESSION, generation }, reason: "leave" },
  });
  harness.status = { ...status, lockOnLeave: false };
  await renderSafe();
  expect(host.textContent).toContain("正在锁定保险箱");
  expect(host.textContent).not.toContain(SECRET);
  await act(() => response.resolve({ locked: false, generation }));
  await settle();
  expect(host.textContent).not.toContain("正在锁定保险箱");
  expect(harness.invalidate).toHaveBeenCalledWith({ queryKey: ["vault-safe", "safe.status", {}], exact: true });
  expect(rows()).toBe(2);
  await openFirstDetail();
  await reveal();
});

const accountRows = () => [...host.querySelectorAll<HTMLButtonElement>('[data-testid="safe-account-row"]')];

async function typeFixture(input: HTMLInputElement, value: string) {
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

test.each(["full", "reduced"] as const)(
  "M04 快速换项只移动当前首字，空密码没有操作入口，自动锁定撤掉移动层（%s）",
  async (preference) => {
    harness.extraAccount = true;
    await mount(preference);
    await click(host.querySelector('[data-testid="safe-item"]'));
    await reveal();
    hold = true;
    const moving = () => [...document.querySelectorAll<HTMLElement>(".hu-control-initial[data-moving]")];
    await click(accountRows()[1]);
    expect(host.textContent?.includes(SECRET)).toBe(false);
    expect(button("显示密码")).toBeUndefined();
    expect(button("复制密码")).toBeUndefined();
    expect(host.querySelector('[data-testid="secret-value"]')?.textContent).toBe("未设置");
    expect(moving().map((node) => node.textContent)).toEqual(preference === "full" ? ["备"] : []);
    await click(accountRows()[0]);
    expect(moving().map((node) => node.textContent)).toEqual(preference === "full" ? ["第"] : []);
    for (const node of moving()) {
      expect(node.getAttribute("aria-hidden")).toBe("true");
      expect(node.inert).toBe(true);
      expect(node.childElementCount).toBe(0);
    }
    expect(host.querySelector('[data-testid="secret-value"]')?.textContent).toBe("••••••••");
    await act(() =>
      harness.listener?.({ type: "safe.locked", vaultId: "vault-safe", payload: { ...SESSION, reason: "auto" } }),
    );
    expect(moving()).toHaveLength(0);
    expect(accountRows()).toHaveLength(0);
    expect(button("编辑账号")).toBeUndefined();
  },
);

test("M04 开启减少动效、隐藏页面或离开详情立即停止头像，迟到读取不能重新显示", async () => {
  harness.extraAccount = true;
  await mount();
  await click(host.querySelector('[data-testid="safe-item"]'));
  hold = true;
  await click(accountRows()[1]);
  expect(document.querySelector(".hu-control-initial[data-moving]")).not.toBeNull();
  await mount("reduced");
  expect(document.querySelector(".hu-control-initial[data-moving]")).toBeNull();
  hold = false;
  await click(accountRows()[0]);
  await reveal();
  await act(() => {
    window.dispatchEvent(new Event("pagehide"));
  });
  expect(host.textContent?.includes(SECRET)).toBe(false);
  await act(() => {
    window.dispatchEvent(new Event("pageshow"));
  });
  expect(host.querySelector('[data-testid="secret-value"]')?.textContent).toBe("••••••••");
  const response = deferred<{ password: string }>();
  let pending: AbortSignal | undefined;
  harness.revealImpl = (signal) => {
    pending = signal;
    return response.promise;
  };
  await click(button("显示密码"));
  await act(() => {
    window.dispatchEvent(new Event("pagehide"));
  });
  expect(pending?.aborted).toBe(true);
  await act(() => response.resolve({ password: SECRET }));
  await act(() => {
    window.dispatchEvent(new Event("pageshow"));
  });
  expect(host.textContent?.includes(SECRET)).toBe(false);
});

test("检索命中另一账号时收起原密码，筛掉当前条目后清空搜索不会复活旧详情", async () => {
  harness.extraAccount = true;
  await mount("reduced");
  await openFirstDetail();
  await reveal();
  const search = host.querySelector<HTMLInputElement>('input[aria-label="搜索个人条目"]')!;
  await typeFixture(search, "备用账号");
  expect(accountRows()[1]?.getAttribute("aria-pressed")).toBe("true");
  expect(accountRows()[1]?.textContent).toContain("匹配");
  expect(host.textContent?.includes(SECRET)).toBe(false);
  await typeFixture(search, "没有这个条目");
  expect(rows()).toBe(0);
  expect(button("编辑账号")).toBeUndefined();
  await typeFixture(search, "");
  expect(rows()).toBe(2);
  expect(accountRows()).toHaveLength(0);
  expect(host.querySelector('[data-testid="secret-value"]')).toBeNull();
});

test("自动锁定中断编辑，关闭确认、清空草稿且不写入", async () => {
  await mount("reduced");
  await openFirstDetail();
  await click(button("编辑账号"));
  const input = document.querySelector<HTMLInputElement>('dialog[open] input[type="password"]')!;
  expect(input.value).toBe("");
  await typeFixture(input, "synthetic-draft");
  await click(button("取消编辑"));
  expect(button("继续编辑")).toBeDefined();
  await act(() =>
    harness.listener?.({ type: "safe.locked", vaultId: "vault-safe", payload: { ...SESSION, reason: "auto" } }),
  );
  expect(document.querySelector("dialog[open]")).toBeNull();
  expect(button("编辑账号")).toBeUndefined();
  expect(harness.calls.some(({ capability }) => capability === "safe.accounts.update")).toBe(false);
});

test("初设示例可切换且不创建保险箱或读取任何凭据", async () => {
  harness.status = {
    ...SESSION,
    initialized: false,
    locked: true,
    corrupt: false,
    autoLockMinutes: 5,
    cooldownSeconds: 0,
    lockOnLeave: true,
  };
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <SafeModule section="all" onSection={() => undefined} />
      </MotionProvider>,
    ),
  );
  await click(button("打开多账号示例"));
  await click(button("林可 · 校对"));
  expect(document.querySelector("dialog[open]")?.textContent).toContain("旧码头");
  await click(button("返回初设"));
  expect(host.querySelector('[data-testid="safe-setup"]')).not.toBeNull();
  expect(harness.calls).toHaveLength(0);
});

const unlockedStatus = {
  ...SESSION,
  generation: 30,
  initialized: true,
  locked: false,
  corrupt: false,
  autoLockMinutes: 5,
  cooldownSeconds: 0,
  lockOnLeave: false,
};

function renderSafe() {
  return act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <SafeModule section="all" onSection={() => undefined} />
      </MotionProvider>,
    ),
  );
}

test("改密双框及强度校验阻止无效写入，认证失败保留草稿，成功才清空三框", async () => {
  harness.status = unlockedStatus;
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <SafeSettingsPage />
      </MotionProvider>,
    ),
  );
  const form = host.querySelector("form")!;
  const inputs = form.querySelectorAll<HTMLInputElement>("input");
  expect([...inputs].map((node) => node.autocomplete)).toEqual(["current-password", "new-password", "new-password"]);
  const submit = () => act(() => void form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  await typeFixture(inputs[0]!, "current");
  await typeFixture(inputs[1]!, "weakpassword");
  await typeFixture(inputs[2]!, "weakpassword");
  expect(host.textContent).toContain("强度不足");
  expect(button("修改主密码")?.disabled).toBe(true);
  await submit();
  await typeFixture(inputs[1]!, SECRET);
  expect(host.textContent).toContain("两次输入的新主密码不一致");
  await submit();
  expect(harness.calls).toEqual([]);
  await typeFixture(inputs[2]!, SECRET);
  harness.authenticate.mockRejectedValueOnce(new Error("当前主密码不正确"));
  await submit();
  expect(inputs[2]!.value).toBe(SECRET);
  expect(host.textContent).toContain("当前主密码不正确");
  await typeFixture(inputs[0]!, "correct");
  await submit();
  expect(harness.calls.at(-1)).toEqual({
    capability: "safe.changePassword",
    input: { oldPassword: "correct", newPassword: SECRET, session: { ...SESSION, generation: 30 } },
  });
  expect([...inputs].every((node) => !node.value)).toBe(true);
  expect(host.textContent).toContain("主密码已修改");
  expect(harness.invalidate).toHaveBeenLastCalledWith({ queryKey: ["vault-safe", "safe.status", {}], exact: true });
  await typeFixture(inputs[1]!, SECRET);
  await act(() =>
    harness.listener?.({
      type: "safe.locked",
      vaultId: "vault-safe",
      payload: { ...SESSION, generation: 31, reason: "auto" },
    }),
  );
  expect(host.querySelector("form")).toBeNull();
});

test("解锁等待和失败都保留输入，认证完成才清空，锁定时不轮询", async () => {
  vi.useFakeTimers();
  harness.status = { ...unlockedStatus, locked: true };
  await renderSafe();
  const field = host.querySelector<HTMLInputElement>('input[autocomplete="current-password"]')!;
  await typeFixture(field, SECRET);
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(harness.invalidate).not.toHaveBeenCalled();
  harness.authenticate.mockRejectedValueOnce(new Error("主密码不正确"));
  await click(button("解锁保险箱"));
  expect(field.value).toBe(SECRET);
  const response = deferred<{ ok: boolean }>();
  harness.authenticate.mockImplementationOnce(() => response.promise);
  await click(button("解锁保险箱"));
  expect(field.value).toBe(SECRET);
  expect(field.readOnly).toBe(true);
  await act(() => response.resolve({ ok: true }));
  expect(field.value).toBe("");
});

test("手动锁定先卸载明文并中断迟到请求，拒收后不能借旧缓存重进", async () => {
  const { CapabilityError } = await import("@huhu/workbench");
  harness.status = unlockedStatus;
  await renderSafe();
  await openFirstDetail();
  await reveal();
  const delayed = deferred<{ password: string }>();
  let signal: AbortSignal | undefined;
  harness.revealImpl = (current) => {
    signal = current;
    return delayed.promise;
  };
  const copyText = vi.fn();
  vi.stubGlobal("huhuHost", { copyText });
  await click(button("复制密码"));
  let purged = false;
  harness.lockImpl = async () => {
    purged =
      !document.body.textContent?.includes(SECRET) &&
      !document.querySelector('[data-testid="safe-unlocked"]') &&
      !!signal?.aborted;
    throw new CapabilityError("PERMISSION_DENIED", "暂时无法锁定", { outcome: "rejected" });
  };
  await click(button("手动锁定"));
  expect(purged).toBe(true);
  expect(host.textContent).toContain("重试锁定");
  await act(() => delayed.resolve({ password: SECRET }));
  expect(copyText).not.toHaveBeenCalled();
  expect(rows()).toBe(0);
  harness.lockImpl = async () => ({ locked: true, generation: unlockedStatus.generation + 1 });
  await click(button("重试锁定"));
  expect(harness.calls.filter(({ capability }) => capability === "safe.lock")).toHaveLength(2);
  expect(rows()).toBe(0);
});

test("新一代目录拒绝迟到的旧摘要，搜索标题、账号、备注均不逐条读取", async () => {
  const stale = deferred<void>();
  harness.nextCatalogRead = stale.promise;
  await mount("reduced");
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <PersonalWorkspace {...SESSION} generation={2} onSessionEnded={() => undefined} />
      </MotionProvider>,
    ),
  );
  await settle();
  expect(rows()).toBe(2);
  harness.entries = [];
  await act(() => stale.resolve());
  const field = host.querySelector<HTMLInputElement>('input[placeholder="搜索名称、账号、标签或备注…"]')!;
  for (const [term, count] of [
    ["第二条", 1],
    ["-账号", 2],
    ["私人备注", 2],
    [SECRET, 0],
  ] as const) {
    await typeFixture(field, term);
    expect(rows()).toBe(count);
  }
  expect(
    harness.calls
      .filter(({ capability }) => capability.startsWith("safe.entries."))
      .map(({ capability }) => capability),
  ).toEqual(["safe.entries.summaryList", "safe.entries.summaryList"]);
});

test("编辑器只生成及显示新草稿，保存后每次显示存量密码都重授", async () => {
  await mount("reduced");
  await openFirstDetail();
  await click(button("编辑账号"));
  const field = host.querySelector<HTMLInputElement>('dialog input[autocomplete="new-password"]')!;
  expect(field.value).toBe("");
  await click(button("生成随机密码"));
  const generated = field.value;
  expect(generated).toMatch(/^[a-zA-Z0-9_-]{24}$/);
  await click(host.querySelector('dialog button[aria-label="显示密码"]'));
  expect(field.type).toBe("text");
  expect(harness.calls.some(({ capability }) => capability === "safe.accounts.reveal")).toBe(false);
  await click(host.querySelector('dialog button[aria-label="隐藏密码"]'));
  await click(host.querySelector('[data-testid="safe-save"]'));
  await settle();
  expect(harness.calls.find(({ capability }) => capability === "safe.accounts.update")?.input).toMatchObject({
    password: { kind: "set", value: generated },
  });
  await reveal();
  await click(button("隐藏密码"));
  await reveal();
  expect(harness.calls.filter(({ capability }) => capability === "safe.accounts.reveal")).toHaveLength(2);
  await click(button("编辑账号"));
  await click(button("生成随机密码"));
  await click(button("清空密码"));
  expect(button("生成随机密码")?.disabled).toBe(true);
  await click(host.querySelector('[data-testid="safe-save"]'));
  expect(harness.calls.filter(({ capability }) => capability === "safe.accounts.update").at(-1)?.input).toMatchObject({
    password: { kind: "clear" },
  });
});

async function clickClipboard(name: "复制密码" | "清空剪贴板") {
  await click(button(name));
  // Web Crypto completes outside the click's React batch.
  await vi.waitFor(async () => {
    await settle();
    expect(button(name)?.getAttribute("aria-busy")).not.toBe("true");
  });
}

test("Web 复制拒权不报成功，手动清空需重授且不覆盖后来复制的内容", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const writeText = vi.fn(async (_value: string) => undefined);
  const readText = vi.fn(async () => SECRET);
  vi.stubGlobal("navigator", { clipboard: { readText, writeText } });
  await mount("reduced");
  await openFirstDetail();
  expect(host.textContent).toContain("无法保证自动清空");
  writeText.mockRejectedValueOnce(new Error("denied"));
  await clickClipboard("复制密码");
  expect(host.textContent).toContain("剪贴板访问被拒绝");
  expect(host.textContent).not.toContain("已复制密码");
  expect(button("清空剪贴板")?.disabled).toBe(true);
  await clickClipboard("复制密码");
  expect(host.textContent).toContain("已复制密码");
  readText.mockRejectedValueOnce(new Error("denied"));
  await clickClipboard("清空剪贴板");
  expect(host.textContent).toContain("无法清空剪贴板");
  readText.mockResolvedValueOnce("newer");
  await clickClipboard("清空剪贴板");
  expect(host.textContent).toContain("剪贴板内容已改变");
  expect(writeText).not.toHaveBeenCalledWith("");
  await clickClipboard("复制密码");
  await clickClipboard("清空剪贴板");
  expect(writeText).toHaveBeenLastCalledWith("");
  expect(host.textContent).toContain("已清空剪贴板");
  expect(harness.calls.filter(({ capability }) => capability === "safe.accounts.reveal")).toHaveLength(3);
  expect(harness.authorize).toHaveBeenCalledTimes(3);
  for (const node of host.querySelectorAll('[role="status"],[aria-label]')) {
    expect(node.getAttribute("aria-label")).not.toBe(SECRET);
    if (node.getAttribute("role") === "status") expect(node.textContent).not.toContain(SECRET);
  }
});

test.each([true, false])("Web 清空只认该次复制内容，账号密码已更新，剪贴板仍为原值 %s", async (original) => {
  const replacement = "different-password";
  const writeText = vi.fn(async (_value: string) => undefined);
  const readText = vi.fn(async () => (original ? SECRET : replacement));
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("navigator", { clipboard: { readText, writeText } });
  await mount("reduced");
  await openFirstDetail();
  await clickClipboard("复制密码");
  expect(writeText).toHaveBeenCalledWith(SECRET);
  harness.revealImpl = async () => ({ password: replacement });
  await clickClipboard("清空剪贴板");
  expect(writeText.mock.calls).toEqual(original ? [[SECRET], [""]] : [[SECRET]]);
  expect(host.textContent).toContain(original ? "已清空剪贴板" : "剪贴板内容已改变");
  expect(harness.authorize).toHaveBeenCalledOnce();
  expect(harness.calls.filter(({ capability }) => capability === "safe.accounts.reveal")).toHaveLength(1);
  expect(host.innerHTML).not.toContain(SECRET);
  expect(host.innerHTML).not.toContain(replacement);
});

test.each(["写入待决时锁定", "写入被拒绝", "卸载后摘要才完成"])(
  "Web 复制未交付的盐与摘要全部清零：%s",
  async (scenario) => {
    let salt: Uint8Array | undefined;
    const digest = new Uint8Array(32).fill(0x52);
    const calculation = deferred<ArrayBuffer>();
    const write = deferred<void>();
    const writeText = vi.fn(async () => {
      if (scenario === "写入被拒绝") throw new Error("denied");
      if (scenario === "写入待决时锁定") await write.promise;
    });
    vi.stubGlobal("crypto", {
      getRandomValues(bytes: Uint8Array) {
        salt = bytes.fill(0x31);
        return salt;
      },
      subtle: { digest: () => calculation.promise },
    });
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await mount("reduced");
    await openFirstDetail();
    if (scenario !== "卸载后摘要才完成") calculation.resolve(digest.buffer);
    await click(button("复制密码"));
    expect(writeText).toHaveBeenCalledWith(SECRET);
    expect(salt).toHaveLength(16);
    if (scenario === "写入待决时锁定") {
      expect(salt?.[0]).toBe(0x31);
      expect(digest[0]).toBe(0x52);
      await act(() =>
        harness.listener?.({ type: "safe.locked", vaultId: "vault-safe", payload: { ...SESSION, reason: "auto" } }),
      );
      expect(button("清空剪贴板")).toBeUndefined();
    } else if (scenario === "卸载后摘要才完成") {
      await act(() => root.render(null));
      expect(salt).toEqual(new Uint8Array(16));
      await act(() => calculation.resolve(digest.buffer));
    } else {
      expect(host.textContent).toContain("剪贴板访问被拒绝");
      expect(button("清空剪贴板")?.disabled).toBe(true);
    }
    expect(salt).toEqual(new Uint8Array(16));
    expect(digest).toEqual(new Uint8Array(32));
    await act(() => write.resolve());
    expect(host.textContent).not.toContain("已复制密码");
  },
);

test("Web 缺少摘要能力时仍可复制，但不允许不经核对清空", async () => {
  const writeText = vi.fn(async (_value: string) => undefined);
  vi.stubGlobal("crypto", {});
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  await mount("reduced");
  await openFirstDetail();
  await clickClipboard("复制密码");
  expect(writeText).toHaveBeenCalledWith(SECRET);
  expect(button("清空剪贴板")?.disabled).toBe(true);
  expect(host.textContent).toContain("无法核对");
});

test("Web 清空重授失败不读取或覆盖剪贴板，锁定时丢弃待处理的清空", async () => {
  const writeText = vi.fn(async (_value: string) => undefined);
  const pending = deferred<string>();
  const readText = vi.fn(() => pending.promise);
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("navigator", { clipboard: { readText, writeText } });
  await mount("reduced");
  await openFirstDetail();
  await clickClipboard("复制密码");
  harness.authorize.mockRejectedValueOnce(new Error("拒绝授权"));
  await clickClipboard("清空剪贴板");
  expect(readText).not.toHaveBeenCalled();
  expect(host.textContent).toContain("无法清空");
  await click(button("清空剪贴板"));
  expect(readText).toHaveBeenCalledOnce();
  await act(() =>
    harness.listener?.({ type: "safe.locked", vaultId: "vault-safe", payload: { ...SESSION, reason: "auto" } }),
  );
  await act(() => pending.resolve(SECRET));
  expect(writeText.mock.calls).toEqual([[SECRET]]);
  expect(button("清空剪贴板")).toBeUndefined();
});

test("桌面连续复制不同密码均交宿主串行定时清空，旧倒计时到期不误清", async () => {
  const copyText = vi.fn(async () => undefined);
  vi.stubGlobal("huhuHost", { copyText });
  await mount("reduced");
  await openFirstDetail();
  vi.useFakeTimers();
  await click(button("复制密码"));
  await act(() => vi.advanceTimersByTimeAsync(20_000));
  expect(host.textContent).toContain("10 秒后自动清除");
  harness.revealImpl = async () => ({ password: "another" });
  await click(button("复制密码"));
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(copyText.mock.calls).toEqual([
    [SECRET, { clearAfterMs: 30_000 }],
    ["another", { clearAfterMs: 30_000 }],
  ]);
  expect(host.textContent).toContain("20 秒后自动清除");
  await act(() => vi.advanceTimersByTimeAsync(20_000));
  expect(host.querySelector('[data-testid="safe-clipboard-countdown"]')).toBeNull();
  expect(button("清空剪贴板")).toBeUndefined();
});

test("全局锁定命令在其他页面读取当前会话代，切断连接后丢弃迟到状态", async () => {
  const command = contributions.commands.find(({ id }) => id === "safe.lock")!;
  expect(command.plugin).toBe("safe");
  const feedback = vi.spyOn(ui, "showWorkbenchFeedback");
  const session = { ...SESSION, generation: 35 };
  harness.lockImpl = async () => ({ locked: true, generation: session.generation + 1 });
  harness.status = { ...unlockedStatus, ...session };
  await act(() => root.render(<div>工作台</div>));
  await act(() => command.run());
  expect(harness.calls).toEqual([
    { capability: "safe.status", input: {} },
    { capability: "safe.lock", input: { session } },
  ]);
  expect(feedback).toHaveBeenCalledWith("保险箱已锁定", "success");
  const delayed = deferred<typeof session>();
  harness.status = delayed.promise;
  await act(() => command.run());
  harness.connected = false;
  await act(() => delayed.resolve(session));
  expect(harness.calls.filter(({ capability }) => capability === "safe.lock")).toHaveLength(1);
  expect(feedback).toHaveBeenCalledOnce();
});

test("全局锁定命令在当前页立即清敏，解锁中只刷新精确的状态查询", async () => {
  harness.status = { ...unlockedStatus, generation: 40 };
  await renderSafe();
  await openFirstDetail();
  await reveal();
  const pending = deferred<{ locked: boolean; generation: number }>();
  harness.lockImpl = () => pending.promise;
  await act(() => contributions.commands[0]!.run());
  expect(host.textContent).not.toContain(SECRET);
  expect(host.textContent).not.toContain("私人备注");
  expect(harness.calls.at(-1)).toEqual({ capability: "safe.lock", input: { session: { ...SESSION, generation: 40 } } });
  await act(() => pending.resolve({ locked: true, generation: 41 }));
  expect(host.querySelector('[data-testid="safe-unlocked"]')).toBeNull();
  expect(harness.invalidate.mock.calls).toEqual([[{ queryKey: ["vault-safe", "safe.status", {}], exact: true }]]);
});

test("断流兜底只在解锁时精确刷新状态，实例改变后不接受旧锁定事件", async () => {
  harness.status = { ...unlockedStatus, generation: 41 };
  vi.useFakeTimers();
  await renderSafe();
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(harness.invalidate.mock.calls).toEqual([[{ queryKey: ["vault-safe", "safe.status", {}], exact: true }]]);
  harness.status = { ...unlockedStatus, instanceId: A2 };
  await renderSafe();
  await act(() =>
    harness.listener?.({
      type: "safe.locked",
      vaultId: "vault-safe",
      payload: { ...SESSION, generation: 42, reason: "manual" },
    }),
  );
  expect(rows()).toBe(2);
  harness.status = { ...unlockedStatus, instanceId: A2, locked: true };
  await renderSafe();
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(harness.invalidate).toHaveBeenCalledTimes(1);
});

test("设置页手动锁定先移除三框草稿，再发送锁定请求", async () => {
  harness.status = { ...unlockedStatus, generation: 45 };
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <SafeSettingsPage />
      </MotionProvider>,
    ),
  );
  for (const input of host.querySelectorAll<HTMLInputElement>('input[type="password"]'))
    await typeFixture(input, SECRET);
  let removed = false;
  harness.lockImpl = async () => {
    removed = !host.querySelector('input[type="password"]') && !host.innerHTML.includes(SECRET);
    return { locked: true, generation: 46 };
  };
  await click(button("立即锁定"));
  expect(removed).toBe(true);
  expect(harness.calls).toEqual([{ capability: "safe.lock", input: { session: { ...SESSION, generation: 45 } } }]);
});

test.each([
  ["keyring.json", "旧格式"],
  ["manifest.json", "清单"],
])("异常文件 %s 显示原因并阻断重新初始化", async (file, message) => {
  harness.status = { ...unlockedStatus, initialized: true, locked: true, corrupt: true, corruptFile: file };
  await renderSafe();
  expect(host.querySelector('[role="alert"]')?.textContent).toContain(message);
  expect(host.querySelector('[data-testid="safe-setup"]')).toBeNull();
  expect(harness.calls).toEqual([]);
});

test("锁定事件先切到解锁页后，状态代数递增不清空正在输入的主密码", async () => {
  harness.status = { ...unlockedStatus, generation: 50 };
  await renderSafe();
  await act(() =>
    harness.listener?.({
      type: "safe.locked",
      vaultId: "vault-safe",
      payload: { ...SESSION, generation: 50, reason: "manual" },
    }),
  );
  const input = host.querySelector<HTMLInputElement>('[data-testid="safe-locked"] input[type="password"]');
  expect(input).not.toBeNull();
  await typeFixture(input!, "typing-master-password");
  harness.status = { ...unlockedStatus, locked: true, generation: 51 };
  await renderSafe();
  const after = host.querySelector<HTMLInputElement>('[data-testid="safe-locked"] input[type="password"]');
  expect(after?.value).toBe("typing-master-password");
  expect(button("解锁保险箱")?.disabled).toBe(false);
});

test("同实例再次锁定立即清敏，同代回补、重复和旧事件不清除新输入", async () => {
  const field = () => host.querySelector<HTMLInputElement>('[data-testid="safe-locked"] input[type="password"]')!;
  const locked = (generation: number) =>
    act(() =>
      harness.listener?.({
        type: "safe.locked",
        vaultId: "vault-safe",
        payload: { ...SESSION, generation, reason: "manual" },
      }),
    );
  harness.status = { ...unlockedStatus, generation: 60 };
  await renderSafe();
  await locked(61);
  await typeFixture(field(), SECRET);
  harness.status = { ...unlockedStatus, locked: true, generation: 61 };
  await renderSafe();
  expect(field().value).toBe(SECRET);

  await locked(62);
  expect(field().value).toBe("");
  expect(button("解锁保险箱")?.disabled).toBe(true);
  await typeFixture(field(), "after-lock");
  await locked(61);
  await locked(62);
  harness.status = { ...unlockedStatus, locked: true, generation: 62 };
  await renderSafe();
  await locked(62);
  expect(field().value).toBe("after-lock");

  harness.status = { ...unlockedStatus, locked: true, generation: 63 };
  await renderSafe();
  expect(field().value).toBe("");
  await typeFixture(field(), "other-draft");
  harness.status = { ...unlockedStatus, instanceId: A2, locked: true, generation: 63 };
  await renderSafe();
  expect(field().value).toBe("");
});

test("已锁定时全局命令在写入前卸载解锁框，事件后的输入跨过回执与回补", async () => {
  harness.status = { ...unlockedStatus, locked: true, generation: 70 };
  await renderSafe();
  const field = () => host.querySelector<HTMLInputElement>('input[autocomplete="current-password"]');
  await typeFixture(field()!, SECRET);
  const receipt = deferred<{ locked: boolean; generation: number }>();
  let cleared = false;
  harness.lockImpl = () => {
    cleared = field() === null;
    return receipt.promise;
  };
  await act(async () => {
    contributions.commands.find(({ id }) => id === "safe.lock")!.run();
  });
  expect(harness.calls.at(-1)).toEqual({ capability: "safe.lock", input: { session: { ...SESSION, generation: 70 } } });
  expect(cleared).toBe(true);
  await act(() =>
    harness.listener?.({
      type: "safe.locked",
      vaultId: "vault-safe",
      payload: { ...SESSION, generation: 71, reason: "manual" },
    }),
  );
  expect(field()?.value).toBe("");
  expect(button("解锁保险箱")?.disabled).toBe(true);
  await typeFixture(field()!, "after-command");
  await act(() => receipt.resolve({ locked: true, generation: 71 }));
  harness.status = { ...unlockedStatus, locked: true, generation: 71 };
  await renderSafe();
  expect(field()?.value).toBe("after-command");
  expect(button("解锁保险箱")?.disabled).toBe(false);
});

const runGlobalLock = () =>
  act(async () => {
    contributions.commands.find(({ id }) => id === "safe.lock")!.run();
  });
const passwordFields = () => [...host.querySelectorAll<HTMLInputElement>('input[type="password"]')];
const confirmation = () => host.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
const lockWrites = () => harness.calls.filter(({ capability }) => capability === "safe.lock");
const submitAuth = () =>
  act(() => {
    host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
async function fillSetup() {
  for (const input of passwordFields()) await typeFixture(input, SECRET);
  await click(confirmation());
  expect(button("创建保险箱")?.disabled).toBe(false);
}
const manualLockEvent = (generation: number) =>
  act(() =>
    harness.listener?.({
      type: "safe.locked",
      vaultId: "vault-safe",
      payload: { ...SESSION, generation, reason: "manual" },
    }),
  );

const personalReads = () =>
  harness.calls.filter(
    ({ capability }) => capability === "safe.entries.summaryList" || capability === "safe.tags.list",
  );

async function trackSensitiveMounts(
  render: typeof renderSafe,
  selector = '[data-testid="safe-unlocked"],input[type="password"]',
) {
  const added: string[] = [];
  const observer = new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes)
        if (node instanceof Element && (node.matches(selector) || node.querySelector(selector)))
          added.push(node.tagName);
  });
  observer.observe(host, { subtree: true, childList: true });
  try {
    await render();
    return added;
  } finally {
    observer.disconnect();
  }
}

test.each(["个人页", "设置页", "连按"])("主页全局锁前读时快返%s，首帧清敏且原会话只写一次", async (target) => {
  const session = { ...SESSION, generation: 73 };
  const current = { ...unlockedStatus, ...session };
  harness.status = current;
  await renderSafe();
  await act(() => root.render(<p>工作台</p>));
  harness.calls = [];
  const read = deferred<typeof current>();
  const receipt = deferred<void>();
  harness.readStatus = () => read.promise;
  let cleared = false;
  harness.lockImpl = async () => {
    cleared = !host.querySelector('[data-testid="safe-unlocked"],input[type="password"]');
    await receipt.promise;
    return { locked: true, generation: 74 };
  };
  await runGlobalLock();
  if (target === "连按") await runGlobalLock();
  const render = target === "设置页" ? () => act(() => root.render(<SafeSettingsPage />)) : renderSafe;
  const mounts = await trackSensitiveMounts(render);
  const waiting = host.textContent?.includes("正在锁定保险箱");
  expect(lockWrites()).toHaveLength(0);
  await act(() => read.resolve(current));
  expect({ mounts, waiting, cleared, calls: harness.calls }).toEqual({
    mounts: [],
    waiting: true,
    cleared: true,
    calls: [
      { capability: "safe.status", input: {} },
      { capability: "safe.lock", input: { session } },
    ],
  });
  expect(personalReads()).toHaveLength(0);
  await act(() => receipt.resolve());
  expect(harness.invalidate.mock.calls).toEqual([[{ queryKey: ["vault-safe", "safe.status", {}], exact: true }]]);
  harness.status = { ...current, generation: 74, locked: true };
  await renderSafe();
  expect(passwordFields()[0]?.value).toBe("");
  expect(lockWrites()).toHaveLength(1);
});

test.each(["换代", "换实例", "断线", "读失败"])("主页锁前读遇到%s，快返后离开也不能追锁", async (scenario) => {
  const feedback = vi.spyOn(ui, "showWorkbenchFeedback");
  const current = { ...unlockedStatus, generation: 73 };
  const read = deferred<void>();
  harness.readStatus = async () => {
    await read.promise;
    if (scenario === "读失败") throw new TypeError("状态读取失败");
    return current;
  };
  await runGlobalLock();
  harness.status = current;
  await renderSafe();
  if (scenario === "换代" || scenario === "换实例") {
    harness.status = scenario === "换代" ? { ...current, generation: 75 } : { ...current, instanceId: A2 };
    await renderSafe();
    await act(() => root.render(<p>工作台</p>));
  }
  if (scenario === "断线") harness.connected = false;
  await act(() => read.resolve());
  expect(lockWrites()).toHaveLength(0);
  if (scenario === "断线") expect(feedback).not.toHaveBeenCalled();
  else expect(feedback).toHaveBeenCalledWith("无法确认保险箱状态，请重试。", "error");
  await renderSafe();
  expect(rows()).toBe(2);
});

test.each(["跳过", "已锁", "未知", "换代", "换实例", "断开"])(
  "离场待决时合并主页与快返后的手动命令，仅同代明确跳过后执行一次（%s）",
  async (result) => {
    const session = { ...SESSION, generation: 75 };
    const active = { ...unlockedStatus, ...session, lockOnLeave: true };
    harness.status = active;
    const leave = deferred<void>();
    const manual = deferred<void>();
    harness.lockImpl = async () => {
      await leave.promise;
      if (result === "未知") throw new TypeError("离场回执丢失");
      return result === "已锁" ? { locked: true, generation: 76 } : { locked: false, generation: 75 };
    };
    await renderSafe();
    await act(() => root.render(<p>工作台</p>));
    await runGlobalLock();
    harness.status = { ...active, lockOnLeave: false };
    await renderSafe();
    await runGlobalLock();
    const first = { capability: "safe.lock", input: { session, reason: "leave" } };
    expect(lockWrites()).toEqual([first]);
    expect(host.textContent).toContain("正在锁定保险箱");
    const changed = {
      ...active,
      lockOnLeave: false,
      ...(result === "换实例" ? { instanceId: A2 } : { generation: 77 }),
    };
    if (result === "换实例" || result === "换代") harness.readStatus = async () => changed;
    if (result === "断开") harness.connected = false;
    if (result === "已锁") harness.status = { ...active, locked: true, generation: 76 };
    harness.lockImpl = async () => {
      await manual.promise;
      return { locked: true, generation: 76 };
    };
    await act(() => leave.resolve());
    if (result === "跳过") {
      expect(lockWrites()).toEqual([first, { capability: "safe.lock", input: { session } }]);
      expect(host.textContent).toContain("正在锁定保险箱");
      expect(host.querySelector('[data-testid="safe-unlocked"]')).toBeNull();
      await runGlobalLock();
      harness.status = { ...active, locked: true, generation: 76 };
      await act(() => manual.resolve());
    }
    await renderSafe();
    if (result === "已锁" || result === "跳过") expect(passwordFields()[0]?.value).toBe("");
    if (result === "换实例" || result === "换代") {
      expect(host.querySelector('[data-testid="safe-unlocked"]')).toBeNull();
      harness.status = changed;
      await renderSafe();
      expect(rows()).toBe(2);
    }
    if (result === "未知") {
      await runGlobalLock();
      expect(button("重新读取状态")).toBeDefined();
      expect(rows()).toBe(0);
    }
    expect(lockWrites()).toHaveLength(result === "跳过" ? 2 : 1);
  },
);

test.each(["同次", "解锁", "换实例", "替换请求", "迟到失败", "再次锁定"])(
  "全局锁定回执只反馈当前请求与代次，不刷新旧会话或清掉新稿（%s）",
  async (scenario) => {
    const feedback = vi.spyOn(ui, "showWorkbenchFeedback");
    const initial = { ...unlockedStatus, generation: 76 };
    harness.status = initial;
    const receipt = deferred<void>();
    harness.lockImpl = async () => {
      await receipt.promise;
      if (scenario === "迟到失败") throw new TypeError("迟到断流");
      return { locked: true, generation: 77 };
    };
    await renderSafe();
    await runGlobalLock();
    await manualLockEvent(77);
    harness.status = { ...initial, locked: true, generation: 77 };
    await renderSafe();
    if (scenario === "解锁" || scenario === "迟到失败") {
      await typeFixture(passwordFields()[0]!, SECRET);
      await submitAuth();
      expect(harness.authenticate).toHaveBeenCalledOnce();
      harness.status = { ...initial, generation: 78 };
      await renderSafe();
      expect(rows()).toBe(2);
    } else {
      if (scenario === "换实例") {
        harness.status = { ...initial, instanceId: A2, generation: 1, locked: true };
        await renderSafe();
      }
      if (scenario === "替换请求") {
        harness.lockImpl = async () => ({ locked: true, generation: 78 });
        await runGlobalLock();
        expect(feedback).toHaveBeenCalledWith("保险箱已锁定", "success");
        feedback.mockClear();
        await manualLockEvent(78);
      }
      if (scenario === "再次锁定") await manualLockEvent(78);
      await typeFixture(passwordFields()[0]!, "new-draft");
    }
    harness.invalidate.mockClear();
    await act(() => receipt.resolve());
    if (scenario === "同次") expect(feedback).toHaveBeenCalledWith("保险箱已锁定", "success");
    else {
      expect(feedback).not.toHaveBeenCalled();
      expect(harness.invalidate).not.toHaveBeenCalled();
    }
    if (scenario === "解锁" || scenario === "迟到失败") expect(rows()).toBe(2);
    else expect(passwordFields()[0]?.value).toBe("new-draft");
    expect(lockWrites()).toHaveLength(scenario === "替换请求" ? 2 : 1);
  },
);

test.each([true, false])("全局锁定先销毁表单才读状态，读失败恢复空表单且不写（已初始化 %s）", async (initialized) => {
  const current = { ...unlockedStatus, initialized, locked: true, generation: 80 };
  harness.status = current;
  await renderSafe();
  if (initialized) await typeFixture(passwordFields()[0]!, SECRET);
  else await fillSetup();
  const feedback = vi.spyOn(ui, "showWorkbenchFeedback");
  const gate = deferred<void>();
  let cleared = false;
  harness.readStatus = async () => {
    cleared = !host.querySelector("form");
    await gate.promise;
    throw new Error("连接中断");
  };
  await runGlobalLock();
  expect(cleared).toBe(true);
  expect(passwordFields()).toHaveLength(0);
  expect(host.textContent).toContain("正在锁定保险箱");
  await act(() => gate.resolve());
  expect(feedback).toHaveBeenCalledWith("无法确认保险箱状态，请重试。", "error");
  expect(passwordFields().map((input) => input.value)).toEqual(initialized ? [""] : ["", ""]);
  if (!initialized) expect(confirmation().checked).toBe(false);
  expect(button(initialized ? "解锁保险箱" : "创建保险箱")?.disabled).toBe(true);
  expect(harness.calls.map(({ capability }) => capability)).toEqual(["safe.status"]);
});

test.each(["断开", "切实例", "读到新实例"])("锁定前读迟到不能写入或清除新实例初设（%s）", async (scenario) => {
  const current = { ...unlockedStatus, initialized: false, locked: true, generation: 81 };
  const next = { ...current, instanceId: A2, generation: 0 };
  harness.status = current;
  await renderSafe();
  await fillSetup();
  const gate = deferred<typeof current>();
  harness.readStatus = () => gate.promise;
  await runGlobalLock();
  expect(passwordFields()).toHaveLength(0);
  if (scenario === "断开") harness.connected = false;
  else {
    harness.status = next;
    await renderSafe();
    await fillSetup();
  }
  await act(() => gate.resolve(scenario === "读到新实例" ? next : current));
  expect(harness.calls.map(({ capability }) => capability)).toEqual(["safe.status"]);
  if (scenario !== "断开") {
    expect(passwordFields().map((field) => field.value)).toEqual([SECRET, SECRET]);
    expect(confirmation().checked).toBe(true);
  }
});

test("初设锁定前清空双框和确认，先到事件保护提交，重复回补保留新稿，换实例重置", async () => {
  const initial = { ...unlockedStatus, initialized: false, locked: true, generation: 82 };
  harness.status = initial;
  await renderSafe();
  await fillSetup();
  let cleared = false;
  harness.lockImpl = async () => {
    cleared = !host.querySelector("form");
    return { locked: true, generation: 83 };
  };
  await runGlobalLock();
  expect(cleared).toBe(true);
  expect(lockWrites()).toEqual([{ capability: "safe.lock", input: { session: { ...SESSION, generation: 82 } } }]);
  harness.status = { ...initial, generation: 83 };
  await renderSafe();
  expect(passwordFields().map((input) => input.value)).toEqual(["", ""]);
  expect(confirmation().checked).toBe(false);
  await fillSetup();
  await manualLockEvent(84);
  expect(passwordFields().map((input) => input.value)).toEqual(["", ""]);
  expect(confirmation().checked).toBe(false);
  for (const input of passwordFields()) await typeFixture(input, SECRET);
  await click(confirmation());
  expect(button("创建保险箱")?.disabled).toBe(true);
  await submitAuth();
  await manualLockEvent(84);
  await manualLockEvent(83);
  harness.status = { ...initial, generation: 84 };
  await renderSafe();
  expect(button("创建保险箱")?.disabled).toBe(false);
  expect(passwordFields().map((input) => input.value)).toEqual([SECRET, SECRET]);
  harness.status = { ...initial, instanceId: A2, generation: 84 };
  await renderSafe();
  expect(passwordFields().map((input) => input.value)).toEqual(["", ""]);
  expect(confirmation().checked).toBe(false);
  expect(harness.calls.some(({ capability }) => capability === "safe.setup")).toBe(false);
});

test("先到锁定事件允许输入但阻止旧代提交，回补只恢复手动提交", async () => {
  harness.status = { ...unlockedStatus, generation: 90 };
  await renderSafe();
  await manualLockEvent(91);
  await typeFixture(passwordFields()[0]!, SECRET);
  expect(button("解锁保险箱")?.disabled).toBe(true);
  await submitAuth();
  expect(harness.authenticate).not.toHaveBeenCalled();
  harness.status = { ...unlockedStatus, locked: true, generation: 91 };
  await renderSafe();
  expect(passwordFields()[0]?.value).toBe(SECRET);
  expect(button("解锁保险箱")?.disabled).toBe(false);
  expect(harness.authenticate).not.toHaveBeenCalled();
  await submitAuth();
  expect(harness.calls.at(-1)).toEqual({
    capability: "safe.unlock",
    input: { password: SECRET, session: { ...SESSION, generation: 91 } },
  });
});

test.each(["成功", "回执丢失", "结果未知"])("锁写%s且回读失败时只重读，不重发或还原旧值", async (outcome) => {
  const { CapabilityError } = await import("@huhu/workbench");
  const generation = 100 + ["成功", "回执丢失", "结果未知"].indexOf(outcome) * 2;
  harness.status = { ...unlockedStatus, generation, locked: true };
  await renderSafe();
  await typeFixture(passwordFields()[0]!, SECRET);
  harness.lockImpl = async () => {
    if (outcome === "回执丢失") throw new TypeError("连接中断");
    if (outcome === "结果未知") throw new CapabilityError("INTERNAL", "未确认", { outcome: "unknown" });
    return { locked: true, generation: generation + 1 };
  };
  await runGlobalLock();
  harness.statusError = true;
  await renderSafe();
  expect(lockWrites()).toHaveLength(1);
  expect(passwordFields()).toHaveLength(0);
  expect(button("重试锁定")).toBeUndefined();
  expect(button("重新读取状态")).toBeDefined();
  await click(button("重新读取状态"));
  expect(harness.statusRefetch).toHaveBeenCalledTimes(1);
  await runGlobalLock();
  expect(lockWrites()).toHaveLength(1);
  harness.statusError = false;
  harness.status = { ...unlockedStatus, locked: true, generation: generation + 1 };
  await renderSafe();
  expect(passwordFields()[0]?.value).toBe("");
  expect(button("解锁保险箱")?.disabled).toBe(true);
  expect(lockWrites()).toHaveLength(1);
});

test("锁写结果未知且界面仍在恢复时，全局命令不能借新回读代次再写", async () => {
  const cached = { ...unlockedStatus, generation: 110 };
  harness.status = cached;
  await renderSafe();
  harness.lockImpl = async () => {
    throw new TypeError("回执丢失");
  };
  await click(button("手动锁定"));
  expect(button("重新读取状态")).toBeDefined();
  const latest = { ...cached, generation: 111, locked: true };
  harness.readStatus = async () => latest;
  await runGlobalLock();
  expect(lockWrites()).toHaveLength(1);
  expect(harness.invalidate).toHaveBeenCalledTimes(2);
  harness.status = latest;
  await renderSafe();
  expect(passwordFields()[0]?.value).toBe("");
  expect(button("重新读取状态")).toBeUndefined();
  await typeFixture(passwordFields()[0]!, SECRET);
  harness.lockImpl = async () => ({ locked: true, generation: 112 });
  await runGlobalLock();
  expect(lockWrites()).toHaveLength(2);
  expect(lockWrites().at(-1)?.input).toEqual({ session: { ...SESSION, generation: 111 } });
  expect(passwordFields()).toHaveLength(0);
});

test.each(["快返", "留在原页", "核对失败", "切换实例", "已锁初设"])(
  "手动锁回执丢失后才收到锁事件，页面读追平前再次发令只清敏核对（%s）",
  async (scenario) => {
    const setup = scenario === "已锁初设";
    const session = { ...SESSION, generation: 140 };
    const cached = { ...unlockedStatus, ...session, locked: setup, initialized: !setup };
    const latest = { ...cached, generation: 141, locked: true };
    harness.status = cached;
    await renderSafe();
    if (setup) await fillSetup();
    const before = personalReads().length;
    harness.lockImpl = async () => {
      throw new TypeError("回执丢失");
    };
    await runGlobalLock();
    expect(host.textContent).toContain("锁定结果尚未确认");
    const first = { capability: "safe.lock", input: { session } };
    expect(lockWrites()).toEqual([first]);
    await manualLockEvent(141);
    if (scenario !== "留在原页") {
      await act(() => root.render(<p>工作台</p>));
      harness.statusError = true;
      expect(await trackSensitiveMounts(renderSafe, '[data-testid="safe-unlocked"]')).toEqual([]);
    }
    const empty = setup ? ["", ""] : [""];
    expect(passwordFields().map((field) => field.value)).toEqual(empty);
    for (const field of passwordFields()) await typeFixture(field, SECRET);
    if (setup) await click(confirmation());
    expect(button(setup ? "创建保险箱" : "解锁保险箱")?.disabled).toBe(true);
    await submitAuth();

    // A direct read would match the event. It must not turn this command into a new write.
    const direct = vi.fn(async () => latest);
    harness.readStatus = direct;
    harness.lockImpl = async () => ({ locked: true, generation: 142 });
    const read = deferred<void>();
    let cleared = false;
    harness.invalidate.mockClear();
    harness.invalidate.mockImplementationOnce(async () => {
      cleared = !host.querySelector("form");
      await read.promise;
      return undefined;
    });
    await runGlobalLock();
    expect(lockWrites()).toEqual([first]);
    expect(direct).not.toHaveBeenCalled();
    expect(cleared).toBe(true);
    await runGlobalLock();
    expect(passwordFields()).toHaveLength(0);
    expect(lockWrites()).toEqual([first]);
    expect(harness.invalidate.mock.calls).toEqual([[{ queryKey: ["vault-safe", "safe.status", {}], exact: true }]]);
    expect(personalReads().slice(before)).toEqual([]);
    expect(
      harness.calls.filter(({ capability }) => capability === "safe.setup" || capability === "safe.unlock"),
    ).toEqual([]);
    if (scenario === "切换实例") {
      harness.status = { ...latest, instanceId: A2, generation: 1 };
      harness.statusError = false;
      await renderSafe();
      await typeFixture(passwordFields()[0]!, "new-instance");
      await act(() => read.resolve());
      expect(passwordFields()[0]?.value).toBe("new-instance");
      expect(lockWrites()).toEqual([first]);
      return;
    }
    if (scenario === "核对失败") {
      await act(() => read.resolve());
      expect(passwordFields()[0]?.value).toBe("");
      await typeFixture(passwordFields()[0]!, "next-draft");
      await submitAuth();
      expect(harness.authenticate).not.toHaveBeenCalled();
      await manualLockEvent(141);
      expect(passwordFields()[0]?.value).toBe("next-draft");
    }
    harness.status = latest;
    harness.statusError = false;
    harness.statusUpdates++;
    if (scenario !== "核对失败") await act(() => read.resolve());
    await renderSafe();
    expect(lockWrites()).toEqual([first]);
    expect(passwordFields()[0]?.value).toBe(scenario === "核对失败" ? "next-draft" : "");
    if (setup) {
      expect(confirmation().checked).toBe(false);
      await fillSetup();
    } else {
      await typeFixture(passwordFields()[0]!, SECRET);
      expect(button("解锁保险箱")?.disabled).toBe(false);
    }
    await runGlobalLock();
    expect(direct).toHaveBeenCalledOnce();
    expect(lockWrites()).toEqual([
      first,
      { capability: "safe.lock", input: { session: { ...SESSION, generation: 141 } } },
    ]);
    expect(passwordFields()).toHaveLength(0);
    expect(personalReads().slice(before)).toEqual([]);
  },
);

test.each([true, false])(
  "未知写只凭新读恢复同代已锁空表单，重进可用，迟到真实锁仍清敏（已初始化 %s）",
  async (initialized) => {
    const initial = { ...unlockedStatus, initialized, generation: 120, locked: true };
    harness.status = initial;
    await renderSafe();
    if (initialized) await typeFixture(passwordFields()[0]!, SECRET);
    else await fillSetup();
    harness.lockImpl = async () => {
      throw new TypeError("连接中断");
    };
    await runGlobalLock();
    expect(passwordFields()).toHaveLength(0);
    // Invalidating without a successful new read cannot vouch for the cached locked value.
    await click(button("重新读取状态"));
    expect(passwordFields()).toHaveLength(0);
    harness.statusError = true;
    await renderSafe();
    await click(button("重新读取状态"));
    expect(passwordFields()).toHaveLength(0);
    harness.statusError = false;
    harness.statusRefetch.mockImplementationOnce(async () => {
      harness.statusUpdates++;
    });
    await click(button("重新读取状态"));
    const empty = initialized ? [""] : ["", ""];
    expect(passwordFields().map((field) => field.value)).toEqual(empty);
    if (!initialized) expect(confirmation().checked).toBe(false);
    await act(() => root.render(<p>工作台</p>));
    await renderSafe();
    expect(passwordFields().map((field) => field.value)).toEqual(empty);
    if (initialized) await typeFixture(passwordFields()[0]!, SECRET);
    else await fillSetup();
    expect(button(initialized ? "解锁保险箱" : "创建保险箱")?.disabled).toBe(false);
    await manualLockEvent(121);
    expect(passwordFields().map((field) => field.value)).toEqual(empty);
    if (!initialized) expect(confirmation().checked).toBe(false);
    await typeFixture(passwordFields()[0]!, "new-draft");
    await manualLockEvent(121);
    harness.status = { ...initial, generation: 121 };
    await renderSafe();
    expect(passwordFields()[0]!.value).toBe("new-draft");
    expect(lockWrites()).toHaveLength(1);
  },
);

test.each(["同代回补", "回读失败", "切换实例"])(
  "仅收到他端锁事件，重进首帧不挂旧个人页也不发旧代读取（%s）",
  async (scenario) => {
    const current = { ...unlockedStatus, generation: scenario === "同代回补" ? 128 : 127 };
    harness.status = current;
    await renderSafe();
    expect(personalReads().map(({ capability }) => capability)).toEqual(["safe.entries.summaryList", "safe.tags.list"]);
    if (scenario !== "同代回补") await manualLockEvent(128);
    await manualLockEvent(129);
    if (scenario !== "同代回补") await manualLockEvent(128);
    expect(passwordFields()[0]?.value).toBe("");
    await act(() => root.render(<p>工作台</p>));
    harness.statusError = scenario === "回读失败";
    const before = personalReads().length;
    const mounts = await trackSensitiveMounts(renderSafe, '[data-testid="safe-unlocked"]');
    expect({ mounts, reads: personalReads().slice(before), writes: lockWrites() }).toEqual({
      mounts: [],
      reads: [],
      writes: [],
    });
    expect(passwordFields()[0]?.value).toBe("");
    await typeFixture(passwordFields()[0]!, SECRET);
    await submitAuth();
    expect(harness.authenticate).not.toHaveBeenCalled();
    await manualLockEvent(128);
    await manualLockEvent(129);
    harness.statusError = false;
    if (scenario === "切换实例") {
      harness.status = { ...current, instanceId: A2 };
      await renderSafe();
      expect(rows()).toBe(2);
      harness.status = current;
      await renderSafe();
      expect(passwordFields()[0]?.value).toBe("");
    } else {
      harness.status = { ...current, locked: true, generation: 129 };
      await renderSafe();
      expect(passwordFields()[0]?.value).toBe(SECRET);
      expect(button("解锁保险箱")?.disabled).toBe(false);
      await manualLockEvent(129);
      expect(passwordFields()[0]?.value).toBe(SECRET);
      await submitAuth();
      expect(harness.authenticate).toHaveBeenCalledOnce();
      harness.status = { ...current, generation: 130 };
      await renderSafe();
      expect(rows()).toBe(2);
    }
    expect(lockWrites()).toHaveLength(0);
  },
);

test("新锁事件先到且旧锁回执迟到，离页重进后旧缓存仍不能打开个人页", async () => {
  harness.status = unlockedStatus;
  const receipt = deferred<{ generation: number; locked: boolean }>();
  harness.lockImpl = () => receipt.promise;
  await renderSafe();
  await runGlobalLock();
  await manualLockEvent(32);
  await act(() => receipt.resolve({ generation: 31, locked: true }));
  await act(() => root.render(<p>工作台</p>));
  await renderSafe();
  expect(host.querySelector('[data-testid="safe-unlocked"]')).toBeNull();
  harness.status = { ...unlockedStatus, generation: 32, locked: true };
  await renderSafe();
  expect(passwordFields()[0]?.value).toBe("");
  expect(lockWrites()).toHaveLength(1);
});

test.each(["未知", "成功"])("锁写%s后自动读到同代已锁，只有未知时恢复空框，重复命令都不重发", async (outcome) => {
  harness.status = { ...unlockedStatus, generation: 125, locked: true };
  await renderSafe();
  harness.lockImpl = async () => {
    if (outcome === "未知") throw new TypeError("连接中断");
    return { locked: true, generation: 126 };
  };
  const fresh = async () => {
    harness.statusUpdates++;
    return undefined;
  };
  harness.invalidate.mockImplementationOnce(fresh);
  await runGlobalLock();
  if (outcome === "未知") {
    expect(passwordFields()[0]?.value).toBe("");
    await typeFixture(passwordFields()[0]!, SECRET);
  } else expect(passwordFields()).toHaveLength(0);
  harness.invalidate.mockImplementationOnce(fresh);
  await runGlobalLock();
  expect(passwordFields().map((field) => field.value)).toEqual(outcome === "未知" ? [""] : []);
  expect(lockWrites()).toHaveLength(1);
});

test.each(["事件先到", "回执先丢", "命令失效", "再次锁定", "已经解锁"])(
  "主页锁写丢回执只提示当次未确认，再次发令只核对新代（%s）",
  async (order) => {
    const feedback = vi.spyOn(ui, "showWorkbenchFeedback");
    const session = { ...SESSION, generation: 132 };
    const initial = { ...unlockedStatus, ...session };
    const locked = { ...initial, locked: true, generation: 133 };
    const receipt = deferred<void>();
    harness.status = initial;
    harness.lockImpl = async () => {
      await receipt.promise;
      throw new TypeError("回执丢失");
    };
    await act(() => root.render(<p>工作台</p>));
    await runGlobalLock();
    const original = [
      { capability: "safe.status", input: {} },
      { capability: "safe.lock", input: { session } },
    ];
    expect(harness.calls).toEqual(original);
    harness.status = locked;
    if (order !== "回执先丢") await manualLockEvent(133);
    if (order === "命令失效") harness.connected = false;
    if (order === "再次锁定") await manualLockEvent(134);
    if (order === "已经解锁") {
      await act(() =>
        harness.listener?.({
          type: "safe.unlocked",
          vaultId: "vault-safe",
          payload: { ...session, generation: 134 },
        }),
      );
    }
    expect(feedback).not.toHaveBeenCalled();
    await act(() => receipt.resolve());
    if (order === "回执先丢") await manualLockEvent(133);
    expect(harness.calls).toEqual(original);
    if (order !== "事件先到" && order !== "回执先丢") {
      expect(feedback).not.toHaveBeenCalled();
      return;
    }
    expect(feedback).toHaveBeenCalledOnce();
    expect(feedback).toHaveBeenCalledWith("锁定结果尚未确认，请重新读取状态。", "error");
    await runGlobalLock();
    expect(harness.calls).toEqual([...original, { capability: "safe.status", input: {} }]);
    expect(feedback).toHaveBeenCalledOnce();
    await renderSafe();
    expect(passwordFields()[0]?.value).toBe("");
    expect(lockWrites()).toHaveLength(1);
    expect(personalReads()).toHaveLength(0);
  },
);

test("全局锁写回执丢失后卸载，主页再次发令读到新代也不补写", async () => {
  const initial = { ...unlockedStatus, generation: 130 };
  harness.status = initial;
  await renderSafe();
  harness.lockImpl = async () => {
    throw new TypeError("回执丢失");
  };
  await runGlobalLock();
  await act(() => root.render(<p>工作台</p>));
  harness.status = { ...initial, locked: true, generation: 131 };
  await runGlobalLock();
  expect(lockWrites()).toHaveLength(1);
  expect(harness.calls.at(-1)?.capability).toBe("safe.status");
  await renderSafe();
  expect(passwordFields()[0]?.value).toBe("");
});

test("设置页未知写只重读，同代未锁不开放改密，新代已锁可前往解锁", async () => {
  harness.status = unlockedStatus;
  await act(() => root.render(<SafeSettingsPage />));
  harness.lockImpl = async () => {
    throw new TypeError("连接中断");
  };
  await click(button("立即锁定"));
  expect(button("重试锁定")).toBeUndefined();
  harness.statusRefetch.mockImplementationOnce(async () => {
    harness.statusUpdates++;
  });
  await click(button("重新读取状态"));
  expect(harness.statusRefetch).toHaveBeenCalledOnce();
  expect(passwordFields()).toHaveLength(0);
  harness.status = { ...unlockedStatus, generation: 31, locked: true };
  await act(() => root.render(<SafeSettingsPage onNavigate={() => undefined} />));
  expect(button("前往解锁")).toBeDefined();
  expect(lockWrites()).toHaveLength(1);
});

test("普通可读字段只复制当前元数据，打开确认使迟到密码复制失效，取消后仍须真实重新读取", async () => {
  const copyText = vi.fn(async (_value: string, _options?: { clearAfterMs: number }) => undefined);
  vi.stubGlobal("huhuHost", { copyText });
  await mount("reduced");
  await openFirstDetail();

  await click(button("复制网址"));
  await settle();
  await click(button("复制备注"));
  await settle();
  expect(copyText.mock.calls).toEqual([["https://example.test"], ["私人备注"]]);
  expect(harness.calls.filter(({ capability }) => capability === "safe.accounts.reveal")).toHaveLength(0);
  expect(harness.authorize).not.toHaveBeenCalled();
  expect(host.querySelector('[data-testid="secret-value"]')?.textContent).toBe("••••••••");

  const pending = deferred<{ password: string }>();
  let signal: AbortSignal | undefined;
  harness.revealImpl = (value) => {
    signal = value;
    return pending.promise;
  };
  await click(button("复制密码"));
  expect(signal?.aborted).toBe(false);
  await click(button("删除账号"));
  expect(signal?.aborted).toBe(true);
  await act(() => pending.resolve({ password: SECRET }));
  expect(copyText.mock.calls).toEqual([["https://example.test"], ["私人备注"]]);
  expect(document.body.textContent).not.toContain(SECRET);
  expect(document.body.textContent).not.toContain("已复制密码");

  await click(button("取消"));
  await settle();
  expect(host.querySelector('[data-testid="secret-value"]')?.textContent).toBe("••••••••");
  harness.revealImpl = async () => ({ password: SECRET });
  await reveal();
  expect(harness.calls.filter(({ capability }) => capability === "safe.accounts.reveal")).toHaveLength(2);
  expect(copyText).toHaveBeenCalledTimes(2);
});

test("公共锁定入口与工作台命令共享同一真实会话锁所有者，待决时只写一次并清除当前明文", async () => {
  const session = { ...SESSION, generation: 105 };
  harness.status = { ...unlockedStatus, ...session };
  await renderSafe();
  await openFirstDetail();
  await reveal();
  const receipt = deferred<{ locked: boolean; generation: number }>();
  harness.lockImpl = () => receipt.promise;

  await act(async () => {
    void lockCurrentSafe(() => harness.client);
  });
  expect(host.textContent).not.toContain(SECRET);
  expect(host.textContent).not.toContain("私人备注");
  expect(lockWrites()).toEqual([{ capability: "safe.lock", input: { session } }]);
  await runGlobalLock();
  expect(lockWrites()).toHaveLength(1);
  expect(host.querySelector('[data-testid="safe-unlocked"]')).toBeNull();

  await act(() => receipt.resolve({ locked: true, generation: session.generation + 1 }));
  harness.status = { ...unlockedStatus, ...session, locked: true, generation: session.generation + 1 };
  await renderSafe();
  expect(host.querySelector('[data-testid="safe-unlocked"]')).toBeNull();
  expect(lockWrites()).toHaveLength(1);
  expect(host.textContent).not.toContain(SECRET);
});

test.each(["full", "reduced"] as const)(
  "保险箱锁梁只在已核实的代次变更后运动，扣锁前已清敏（%s）",
  async (preference) => {
    const transitions: string[] = [];
    const animate = Element.prototype.animate;
    vi.spyOn(Element.prototype, "animate").mockImplementation(function (this: Element, frames, options) {
      if (this.matches(".safe-lock-icon svg path")) {
        transitions.push(
          document.body.textContent?.includes(SECRET) || host.querySelector('[data-testid="safe-unlocked"]')
            ? "泄露"
            : "锁定",
        );
      }
      if (this.matches("[data-safe-lock-action] svg path")) transitions.push("解锁");
      return animate.call(this, frames, options);
    });
    const render = () =>
      act(() =>
        root.render(
          <MotionProvider preference={preference}>
            <SafeModule section="all" onSection={() => undefined} />
          </MotionProvider>,
        ),
      );
    harness.status = unlockedStatus;
    await render();
    await openFirstDetail();
    await reveal();
    harness.status = { ...unlockedStatus, generation: 31, locked: true };
    await render();
    expect(document.body.textContent).not.toContain(SECRET);
    expect(transitions).toEqual(preference === "full" ? ["锁定"] : []);
    const input = host.querySelector<HTMLInputElement>('input[autocomplete="current-password"]')!;
    await typeFixture(input, SECRET);
    harness.authenticate.mockRejectedValueOnce(new Error("主密码不正确"));
    await click(button("解锁保险箱"));
    expect(input.value).toBe(SECRET);
    expect(transitions).toEqual(preference === "full" ? ["锁定"] : []);
    harness.status = { ...unlockedStatus, generation: 32 };
    await render();
    await render();
    expect(transitions).toEqual(preference === "full" ? ["锁定", "解锁"] : []);
  },
);
