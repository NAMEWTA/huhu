// @vitest-environment jsdom
import { defaultDashboardBoard } from "@huhu/contracts";
import { browserSessionLifetime, checkExitParticipants, localExitRequest, type EngineEndpoint } from "@huhu/workbench";
import { WorkbenchApp } from "@huhu/workbench-app";
import { DesktopWorkbenchApp } from "@huhu/workbench-app/desktop";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@huhu/plugin-notes/ui-runtime", () => ({ DocumentSessionConnection: () => null }));
vi.mock("@huhu/plugin-notes/ui-meta", () => ({
  createNotesContributions: () => ({
    modules: [
      {
        id: "notes",
        plugin: "notes",
        title: "知识库",
        group: "primary",
        order: 5,
        icon: null,
        component: () => <p data-testid="fixture-notes">知识库内容</p>,
      },
    ],
  }),
}));

const confirm = "ledger.records.confirmBatch";
const preview = "ledger.records.previewBatch";
const list = "ledger.records.list";
const required = [list, preview, confirm];
const book = { id: "b", name: "日用", revision: "r", status: "active", defaultCurrency: "CNY" };
const account = {
  id: "cash",
  name: "现金",
  status: "active",
  currency: "CNY",
  type: "cash",
  labels: { accountTypeId: null, bankId: null },
  balanceMinor: "2000",
};
const row = {
  title: "午餐",
  businessDate: "2026-12-02",
  attachments: [],
  record: { id: "r", revision: "v1", type: "expense", accountId: "cash", currency: "CNY", amountMinor: "100" },
};
const ok = (data: unknown) => Response.json({ ok: true, data });
type Call = {
  capability: string;
  input?: unknown;
  intentKey?: string;
  idempotencyKey?: string;
  signal: AbortSignal | null | undefined;
};
type Reply = { state: string; result?: unknown };
type Endpoint = ReturnType<typeof client>;
let seq = 0;
let vaultId: string;
const endpoints = new Map<string, Endpoint>();
function client(subject?: string) {
  const id = ++seq;
  const base = { baseUrl: "http://localhost:" + (4100 + id), vaultId };
  const endpoint: EngineEndpoint = subject
    ? { ...base, host: { kind: "browser", sessionId: "session-" + id, draftScopeId: subject, generation: String(id) } }
    : { ...base, host: { kind: "desktop", token: "fixture-" + id } };
  return {
    endpoint,
    calls: [] as Call[],
    reads: [] as Call[],
    capabilities: [...required],
    enabled: true,
    readOnly: false,
    vault: vaultId,
    holdPlugins: undefined as Promise<void> | undefined,
    receipt: async (): Promise<Reply> => ({ state: "accepted" }),
    lose: true,
  };
}

class Socket {
  static opened: Socket[] = [];
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: (event: { data: string }) => void;
  constructor(readonly url: string) {
    Socket.opened.push(this);
  }
  close() {
    this.onclose?.();
  }
  send(type: string, payload = {}) {
    this.onmessage?.({ data: JSON.stringify({ type, vaultId, epoch: "epoch", seq: 1, payload }) });
  }
  heartbeat() {
    this.onmessage?.({ data: JSON.stringify({ type: "heartbeat", epoch: "epoch", seq: 1, serverNowMs: Date.now() }) });
  }
}

async function fetchResponse(url: string, options?: RequestInit) {
  const { origin, pathname, searchParams } = new URL(url);
  const c = endpoints.get(origin)!;
  const signal = options?.signal;
  if (pathname === "/api/v1/capabilities") {
    c.calls.push({ capability: "catalog", signal });
    return Response.json(c.capabilities.map((name) => ({ name })));
  }
  if (pathname === "/api/v1/operations") {
    const capability = searchParams.get("capability")!;
    c.reads.push({ capability, intentKey: searchParams.get("intentKey")!, signal });
    return ok({ capability, ...(await c.receipt()) });
  }
  const body = JSON.parse(String(options?.body)) as Call;
  c.calls.push({ ...body, signal });
  switch (body.capability) {
    case "plugins.list":
      await c.holdPlugins;
      return ok([
        { id: "ledger", runtimeState: c.enabled ? "active" : "disabled", desiredEnabled: c.enabled, title: "账本" },
        { id: "notes", runtimeState: "active", desiredEnabled: true, title: "知识库" },
      ]);
    case "vault.info":
      return ok({ id: c.vault, name: "测试库", readOnly: c.readOnly });
    case "settings.get":
      return ok({ appearance: { mode: "light", density: "compact" } });
    case "home.dashboard.get":
      return ok({ vaultId, board: defaultDashboardBoard(), writable: true, source: "stored" });
    case "ledger.books.list":
      return ok({ books: [book], activeBookId: book.id, readOnly: false });
    case "ledger.accounts.list":
      return ok({ book, accounts: [account], dictionary: [], zone: "UTC", businessDate: "2026-12-02" });
    case "ledger.reports.preferences":
      return ok({ revision: "1", cards: [] });
    case list:
      return ok({ book, total: 1, totals: [], rows: [row] });
    case preview:
      return ok({ previewId: "p", count: 1, attachmentCount: 0 });
    case confirm:
      if (c.lose) throw new TypeError("确认响应丢失");
      return ok({ count: 1 });
    default:
      return Response.json({ ok: false, error: { code: "NOT_FOUND", message: body.capability } });
  }
}

let root: ReturnType<typeof createRoot>;
let narrow: EventTarget & { matches: boolean };
const element = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const label = (text: string) => document.querySelector<HTMLElement>(`button[aria-label="${text}"]`);
const reviews = () =>
  [...document.querySelectorAll("button")].filter((item) => item.textContent === "重新核对删除结果");
const advance = (ms = 20) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    // Code promises are not advanced by the synthetic clock. Keep every
    // original clock interval and wait for the actually requested module.
    await vi.dynamicImportSettled();
  });
async function settle() {
  await advance();
  await advance();
  await advance();
}
async function click(el: HTMLElement | undefined | null) {
  expect(el, document.body.textContent?.slice(-350)).toBeTruthy();
  await act(async () => {
    el!.click();
  });
  await settle();
}
async function resize(value: boolean) {
  await act(async () => {
    narrow.matches = value;
    narrow.dispatchEvent(new Event("change"));
  });
  await advance(300);
}
async function show(c: Endpoint | null) {
  if (c) endpoints.set(c.endpoint.baseUrl, c);
  const browser = c?.endpoint.host.kind === "browser";
  const App = browser ? WorkbenchApp : DesktopWorkbenchApp;
  if (browser) history.replaceState(null, "", "/");
  await act(async () => {
    root.render(
      <App
        key={c?.endpoint.host.kind === "browser" ? c.endpoint.host.sessionId : "desktop"}
        endpoint={c?.endpoint ?? null}
        state={c ? "ready" : "crashed"}
        {...(browser ? { browser: true } : {})}
      />,
    );
  });
  await settle();
}
function count(c: Endpoint, name: string) {
  return c.calls.filter((call) => call.capability === name).length;
}
function business(c: Endpoint) {
  return c.calls.filter((call) => required.includes(call.capability)).map((x) => x.capability);
}
function checkKey(c: Endpoint, key: string) {
  expect(c.reads.length).toBeGreaterThan(0);
  for (const read of c.reads) {
    expect(read.capability).toBe(confirm);
    expect(read.intentKey).toBe(key);
    expect(read.signal).toBeTruthy();
  }
}
const exit = (reason: "vault" | "window") => checkExitParticipants({ ...localExitRequest("vault"), reason });
async function exits(allowed: boolean) {
  expect(await checkExitParticipants(localExitRequest("navigation"))).toBe(true);
  for (const reason of ["vault", "window"] as const)
    await act(async () => {
      expect(await exit(reason)).toBe(allowed);
    });
}
function hidden(page = "home") {
  for (const id of ["workbench-drawer", "rail-module-ledger", "ledger-module"]) expect(element(id)).toBeNull();
  const visible = element(page === "home" ? "home-module" : "fixture-notes");
  expect(visible).not.toBeNull();
  expect(visible!.closest('[inert],[hidden],[aria-hidden="true"]')).toBeNull();
  const title = page === "home" ? "工作台" : "知识库";
  const tab = element("workbench-tabs")?.querySelector('[role="tab"][aria-selected="true"]');
  expect(tab?.getAttribute("aria-label")).toBe(title);
  expect(tab?.getAttribute("data-strip-tab")).toBe(page);
  expect(element("window-titlebar")?.querySelector("[data-phone-tabs]")?.textContent).toBe(title);
  const panel = visible!.closest('.shell-page-surface[role="tabpanel"]');
  expect(panel?.getAttribute("aria-labelledby")).toBe(tab?.id);
  expect(visible!.closest('.shell-page-surface > [data-layer="active"]')?.getAttribute("data-pane")).toBe(page);
}
async function remove(c: Endpoint, page = "home") {
  await click(element("rail-module-ledger"));
  await click(element("ledger-nav-records"));
  await advance(300);
  await click(label("午餐的更多操作"));
  await click(
    [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent?.trim() === "删除流水",
    ),
  );
  await advance(5000);
  const writes = c.calls.filter((call) => call.capability === confirm);
  expect(writes).toHaveLength(1);
  const key = writes[0]!.intentKey!;
  expect(key).toBeTruthy();
  expect(writes[0]!.idempotencyKey).toBe(key);
  if (c.lose) {
    expect(c.reads).toHaveLength(1);
    checkKey(c, key);
  }
  await click(element("rail-module-" + page));
  await advance(300);
  // A13 deliberately retains an inactive ledger in its four-slot LRU.
  // This A08 journey requires the page genuinely unmounted while its pending
  // deletion receipt remains protected independently, so use the real close-tab action.
  const close = label("关闭账本标签");
  expect(close).not.toBeNull();
  // Closing a retained inactive tab is synchronous: do not move the original
  // manual-vs-1s retry timing by adding another fake-clock interval.
  await act(async () => {
    close!.click();
    await vi.dynamicImportSettled();
  });
  if (page === "notes") await click(label("专注模式"));
  else await resize(true);
  hidden(page);
  return key;
}

function hold<T>() {
  let release!: (result: T) => void;
  const promise = new Promise<T>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

beforeEach(() => {
  vaultId = "vault-" + ++seq;
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("fetch", fetchResponse);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  narrow = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", (query: string) =>
    query === "(max-width: 820px)"
      ? narrow
      : Object.assign(new EventTarget(), { matches: query === "(prefers-reduced-motion: reduce)" }),
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1080);
  Socket.opened = [];
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => {
    root.unmount();
    await vi.dynamicImportSettled();
  });
  document.body.replaceChildren();
  endpoints.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test.each(["home", "notes"])(
  "桌面 %s 无侧栏、无账本时，重启空档保持退出保护，同库新客户端获准后自动查原键",
  async (page) => {
    const a = client();
    await show(a);
    const key = await remove(a, page);
    const original = business(a);
    const old = hold<Reply>();
    a.receipt = () => old.promise;
    await click(reviews()[0]);
    const pending = a.reads.at(-1)!;
    await show(null);
    expect(pending.signal?.aborted).toBe(true);
    await exits(false);
    const next = client();
    const permission = hold<void>();
    next.holdPlugins = permission.promise;
    await show(next);
    await exits(false);
    expect(next.reads).toHaveLength(0);
    await act(async () => permission.release());
    await settle();
    hidden(page);
    expect(reviews()).toHaveLength(1);
    expect(next.reads).toHaveLength(1);
    await act(async () => old.release({ state: "completed" }));
    await exits(false);
    expect(reviews()).toHaveLength(1);
    next.receipt = async () => ({ state: "completed" });
    await click(reviews()[0]);
    await exits(true);
    checkKey(next, key);
    expect(business(next)).toEqual([]);
    expect(business(a)).toEqual(original);
    expect(count(a, confirm)).toBe(1);
  },
);

test("新工作台先绑定，旧实例晚卸载、晚回调不能释放新客户端的未决保护", async () => {
  const a = client();
  await show(a);
  const key = await remove(a);
  const old = hold<Reply>();
  a.receipt = () => old.promise;
  await click(reviews()[0]);
  const previous = root;
  const oldMain = Socket.opened[0]!;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  const next = client();
  try {
    await show(next);
    expect(a.reads.at(-1)!.signal?.aborted).toBe(true);
  } finally {
    await act(async () => previous.unmount());
  }
  await act(async () => {
    old.release({ state: "completed" });
    oldMain.send("engine.closing");
  });
  await settle();
  hidden();
  expect(reviews()).toHaveLength(1);
  await exits(false);
  next.receipt = async () => ({ state: "completed" });
  await click(reviews()[0]);
  expect(next.reads).toHaveLength(4);
  checkKey(next, key);
  expect(business(next)).toEqual([]);
  expect(count(a, confirm)).toBe(1);
  await exits(true);
});

test.each([false, true])(
  "窄屏 Web A1 → B → A2，B 加载期间退出自由，A 返回时只查 A 键，B 独立操作 %s",
  async (independent) => {
    const a = client("A");
    await show(a);
    const key = await remove(a);
    const initial = business(a);
    const old = hold<Reply>();
    a.receipt = () => old.promise;
    await click(reviews()[0]);
    const previous = a.reads.at(-1)!;
    await act(async () => {
      browserSessionLifetime(a.endpoint)!.abort();
    });
    expect(previous.signal?.aborted).toBe(true);
    const b = client("B");
    const permission = hold<void>();
    b.holdPlugins = permission.promise;
    await show(b);
    await exits(true);
    await act(async () => permission.release());
    await settle();
    hidden();
    await exits(true);
    expect(reviews()).toHaveLength(0);
    expect(b.reads).toHaveLength(0);
    expect(business(b)).toEqual([]);
    if (independent) {
      await resize(false);
      b.lose = false;
      expect(await remove(b)).not.toBe(key);
      await exits(true);
      expect(count(b, confirm)).toBe(1);
    }
    await act(async () => {
      browserSessionLifetime(b.endpoint)!.abort();
    });
    const next = client("A");
    const permissionA = hold<void>();
    next.holdPlugins = permissionA.promise;
    await show(next);
    await exits(false);
    expect(next.reads).toHaveLength(0);
    await act(async () => {
      permissionA.release();
      old.release({ state: "completed" });
    });
    await settle();
    hidden();
    expect(reviews()).toHaveLength(1);
    expect(next.reads).toHaveLength(1);
    await exits(false);
    next.receipt = async () => ({ state: "completed" });
    await click(reviews()[0]);
    await exits(true);
    expect(b.reads).toHaveLength(0);
    checkKey(next, key);
    expect(business(next)).toEqual([]);
    expect(business(a)).toEqual(initial);
    expect(count(a, confirm)).toBe(1);
  },
);

function authority(c: Endpoint) {
  return ["plugins.list", "vault.info", "catalog"].map((name) => count(c, name));
}

test("点击与两类退出共用核查，主连接断开结束等待，恢复后原键复核且旧响应无效", async () => {
  const a = client();
  await show(a);
  const main = Socket.opened[0]!;
  const key = await remove(a);
  const initial = business(a);
  const old = hold<Reply>();
  a.receipt = () => old.promise;
  let exitsInFlight!: Promise<boolean[]>;
  await act(async () => {
    const control = reviews()[0]!;
    control.click();
    control.click();
    exitsInFlight = Promise.all([exit("window"), exit("vault")]);
  });
  expect(a.reads).toHaveLength(2);
  expect(reviews()).toHaveLength(0);
  expect(document.body.textContent).toContain("正在核对");
  const signal = a.reads[1]!.signal;
  await act(async () => main.close());
  expect(signal?.aborted).toBe(true);
  expect(await exitsInFlight).toEqual([false, false]);
  await exits(false);
  await click(reviews()[0]);
  expect(a.reads).toHaveLength(2);
  expect(document.body.textContent).toContain("连接已断开");
  await advance(510);
  const fresh = hold<Reply>();
  a.receipt = () => fresh.promise;
  await act(async () => Socket.opened.at(-1)!.send("hello"));
  await settle();
  expect(a.reads).toHaveLength(3);
  await act(async () => old.release({ state: "completed" }));
  expect(document.body.textContent).toContain("正在核对");
  await act(async () => fresh.release({ state: "invalid-output" }));
  await settle();
  expect(reviews()).toHaveLength(1);
  a.receipt = async () => ({ state: "failed", result: { ok: false, error: { message: "原版本已过期" } } });
  await act(async () => {
    expect(await exit("vault")).toBe(false);
  });
  await settle();
  expect(document.body.textContent).toContain("原版本已过期");
  await exits(true);
  checkKey(a, key);
  expect(count(a, confirm)).toBe(1);
  expect(business(a)).toEqual(initial);
});

test("30 秒持续未决只追加 1、2、4 秒三次核权和查回，普通刷新不重置预算，仍可手动完成", async () => {
  const a = client();
  await show(a);
  const key = await remove(a);
  const initial = business(a);
  const calls = authority(a);
  const sockets = Socket.opened.length;
  await advance(30000);
  expect(a.reads).toHaveLength(4);
  expect(authority(a)).toEqual(calls.map((n) => n + 3));
  expect(Socket.opened).toHaveLength(sockets);
  const main = Socket.opened[0]!;
  await act(async () => main.send("hello"));
  // This case stipulates an ordinary healthy connection for 30s + 30s.
  // A13's real server sends application heartbeats every 15s. Reproduce the
  // same frames and clock total; the separate disconnect cases are unchanged.
  const advanceConnected = async () => {
    for (let i = 0; i < 2; i++) {
      await advance(15_000);
      await act(async () => main.heartbeat());
    }
  };
  await advanceConnected();
  expect(a.reads).toHaveLength(4);
  await exits(false);
  expect(a.reads).toHaveLength(6);
  await advanceConnected();
  expect(a.reads).toHaveLength(6);
  expect(reviews()[0]?.disabled).toBe(false);
  a.receipt = async () => ({ state: "completed" });
  await click(reviews()[0]);
  expect(a.reads).toHaveLength(7);
  await exits(true);
  checkKey(a, key);
  expect(count(a, confirm)).toBe(1);
  expect(business(a)).toEqual(initial);
});

test("Web 重同步清空并重读相同的 vault.info，耗尽的自动核对预算不重开", async () => {
  const a = client("A");
  await show(a);
  const key = await remove(a);
  const initial = business(a);
  await advance(30000);
  expect(a.reads).toHaveLength(4);
  const main = Socket.opened[0]!;
  for (let round = 0; round < 2; round++) {
    const before = count(a, "vault.info");
    await act(async () => main.send("resync"));
    await show(a);
    await advance(30000);
    expect(count(a, "vault.info")).toBeGreaterThan(before);
    for (const call of a.calls.filter((call) => call.capability === "vault.info")) {
      expect(call.input).toEqual({ view: "metadata" });
    }
    expect(a.reads).toHaveLength(4);
    expect(reviews()[0]?.disabled).toBe(false);
  }
  a.receipt = async () => ({ state: "completed" });
  await click(reviews()[0]);
  expect(a.reads).toHaveLength(5);
  await exits(true);
  checkKey(a, key);
  expect(business(a)).toEqual(initial);
  expect(count(a, confirm)).toBe(1);
});

test.each(["disabled", "readOnly", "vault", ...required])(
  "新核权拒绝 %s，旧成功缓存不放行，也不循环查证",
  async (reason) => {
    const a = client();
    await show(a);
    const key = await remove(a);
    const initial = business(a);
    const calls = authority(a);
    if (reason === "disabled") a.enabled = false;
    else if (reason === "readOnly") a.readOnly = true;
    else if (reason === "vault") a.vault = "other";
    else a.capabilities = a.capabilities.filter((name) => name !== reason);
    await click(reviews()[0]);
    await exits(false);
    await click(reviews()[0]);
    await advance(30000);
    expect(authority(a)).toEqual(calls.map((n) => n + 1));
    expect(a.reads).toHaveLength(1);
    checkKey(a, key);
    expect(business(a)).toEqual(initial);
    expect(count(a, confirm)).toBe(1);
    expect(document.body.textContent).toMatch(/账本插件未启用|不可写|原资料库已切换|删除权限不可用/);
  },
);

test("核权超时或原键在途时停用插件，旧请求立即中止，过期回执不能清掉目标", async () => {
  const a = client();
  await show(a);
  const key = await remove(a);
  const initial = business(a);
  const auth = hold<void>();
  a.holdPlugins = auth.promise;
  await click(reviews()[0]);
  const authSignal = a.calls.filter((c) => c.capability === "plugins.list").at(-1)!.signal;
  await advance(5000);
  expect(authSignal?.aborted).toBe(true);
  expect(a.reads).toHaveLength(1);
  await act(async () => auth.release());
  expect(a.reads).toHaveLength(1);
  const old = hold<Reply>();
  a.receipt = () => old.promise;
  await click(reviews()[0]);
  const get = a.reads.at(-1)!;
  expect(a.reads).toHaveLength(2);
  a.enabled = false;
  const main = Socket.opened[0]!;
  await act(async () => main.send("plugin.stateChanged", { id: "ledger", state: "disabled" }));
  expect(get.signal?.aborted).toBe(true);
  await act(async () => old.release({ state: "completed" }));
  await advance(30000);
  await exits(false);
  expect(a.reads).toHaveLength(2);
  a.enabled = true;
  a.receipt = async () => ({ state: "completed" });
  await act(async () => main.send("plugin.stateChanged", { id: "ledger", state: "active" }));
  await settle();
  expect(a.reads).toHaveLength(3);
  await exits(true);
  checkKey(a, key);
  expect(business(a)).toEqual(initial);
  expect(count(a, confirm)).toBe(1);
});
