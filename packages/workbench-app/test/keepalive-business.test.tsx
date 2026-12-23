// @vitest-environment jsdom
import { defaultDashboardBoard, SettingsSchema } from "@huhu/contracts";
import {
  AppShell,
  EngineClient,
  EngineProvider,
  SettingsModule,
  ContributionRegistry,
  createUiStore,
  CommandPalette,
  type ModuleProps,
  type ModuleContribution,
} from "@huhu/workbench";
import { useDashboard } from "../../workbench/src/home/useDashboard.js";
import { registerDirtyDoc, useSettingsData } from "@huhu/workbench";
import { HabitsCard } from "../../workbench/src/home/HabitsCard.js";
import { MetricsCard } from "../../workbench/src/home/HomeModule.js";
import { SafeSettingsPage } from "../../../plugins/safe/src/ui/SafeSettingsPage.js";
import { useDailyClock } from "../../../plugins/notes/src/ui/NotesModule.js";
import { act, useLayoutEffect } from "react";
import { createPortal, flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

let ui: ReturnType<typeof createUiStore>, root: ReturnType<typeof createRoot>, host: HTMLDivElement;
let registry: ContributionRegistry, client: EngineClient;
let socket: Socket, seq: number;
let respond: (name: string) => unknown;
let writes: string[];
class Socket {
  onmessage?: (m: { data: string }) => void;
  onclose?: () => void;
  onopen?: () => void;
  constructor() {
    socket = this;
  }
  send(type: string) {
    this.onmessage?.({
      data: JSON.stringify({ type, seq: type === "hello" ? seq : ++seq, epoch: "a", vaultId: "v", payload: {} }),
    });
  }
  close() {
    this.onclose?.();
  }
}
const tick = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(40);
  });
};
const visit = async (id: string) => {
  await act(async () => {
    void ui.getState().openModule(id);
  });
  await tick();
};
const type = async (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!;
const click = async (el: HTMLElement) => act(async () => el.click());
function Plain() {
  return null;
}
function Guard({ registerProtection }: ModuleProps) {
  useLayoutEffect(() => registerProtection?.({ isProtected: () => true }), [registerProtection]);
  return null;
}
const moduleOf = (id: string, component: ModuleContribution["component"]): ModuleContribution => ({
  id,
  plugin: "kernel",
  group: "primary",
  order: 1,
  icon: null,
  title: id,
  component,
});
function General() {
  const { update } = useSettingsData();
  return <button onClick={() => void update({ editor: { autosave: false } })}>修改设置</button>;
}
async function mount(home: ModuleContribution["component"] = Plain) {
  registry.register({
    modules: [
      moduleOf("home", home),
      moduleOf("settings", SettingsModule),
      moduleOf("notes", Plain),
      moduleOf("tasks", Plain),
      moduleOf("next", Plain),
      ...["one", "two", "three"].map((id) => moduleOf(id, Guard)),
    ],
    settingsPages: [
      {
        ...moduleOf("safe", Plain),
        component: () => (
          <>
            <SafeSettingsPage />
            {createPortal(<span data-sensitive-portal />, document.body)}
          </>
        ),
      },
      { ...moduleOf("general", Plain), component: General },
    ],
  });
  await act(async () =>
    root.render(
      <EngineProvider client={client} commitBoundary={flushSync}>
        <AppShell
          ui={ui}
          registry={registry}
          vaultName="演示"
          engineState="ready"
          search={<CommandPalette client={client} registry={registry} ui={ui} />}
        />
      </EngineProvider>,
    ),
  );
  await tick();
  await act(async () => socket.send("hello"));
  await tick();
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  Object.assign(HTMLDialogElement.prototype, {
    showModal() {
      this.setAttribute("open", "");
    },
    close() {
      this.removeAttribute("open");
    },
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  registry = new ContributionRegistry();
  ui = createUiStore({ activeModule: "home", openTabs: ["home"] });
  writes = [];
  seq = 0;
  respond = () => undefined;
  client = new EngineClient(
    {
      baseUrl: "http://app.test",
      vaultId: "v",
      host: { kind: "browser", sessionId: "s", draftScopeId: "s", generation: "1" },
    },
    async (_url, init) => {
      const { capability, idempotencyKey } = JSON.parse(String(init?.body));
      if (idempotencyKey) writes.push(idempotencyKey);
      const data =
        (await respond(capability)) ??
        (capability === "settings.get"
          ? SettingsSchema.parse({})
          : capability === "safe.status"
            ? { initialized: true, instanceId: "id", generation: 1, locked: false, autoLockMinutes: 5 }
            : capability === "home.habits.get"
              ? { habits: [] }
              : capability === "vault.search"
                ? { hits: [{ title: "受限标题", path: "private.md", kind: "note" }] }
                : []);
      return new Response(JSON.stringify({ ok: true, data }), {
        headers: { "x-huhu-event-epoch": "a", "x-huhu-event-seq": String(seq) },
      });
    },
  );
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

test("日记时钟隐藏期间停转，跨日返回后立即校时", async () => {
  vi.setSystemTime(new Date("2026-12-23T23:59:45Z"));
  function Daily() {
    return <output data-date>{useDailyClock(true).toISOString()}</output>;
  }
  await mount(Daily);
  const date = host.querySelector("[data-date]")!;
  expect(date.textContent).toContain("2026-12-23");
  await visit("next");
  const before = date.textContent;
  await act(async () => {
    await vi.advanceTimersByTimeAsync(31_000);
  });
  expect(date.textContent).toBe(before);
  await visit("home");
  expect(date.textContent).toContain("2026-12-24");
});

test.each(["section", "module", "lock"])("真实密码设置 %s 同步销毁表单、Portal 和 5 秒时钟", async (mode) => {
  const timers = vi.spyOn(globalThis, "setInterval"),
    clear = vi.spyOn(globalThis, "clearInterval");
  ui.getState().setSection("settings", "safe");
  await mount();
  await visit("settings");
  await tick();
  await tick();
  const fields = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[type="password"]'));
  const old = fields();
  expect(old, host.querySelector("main")?.textContent ?? "").toHaveLength(3);
  for (const field of old) await type(field, "Fixture9Secret");
  const portal = document.querySelector("[data-sensitive-portal]")!;
  expect(portal.isConnected).toBe(true);
  const ids = timers.mock.calls.flatMap((args, i) => (args[1] === 5000 ? [timers.mock.results[i]!.value] : []));
  expect(ids.length).toBeGreaterThan(0);
  await act(async () => {
    if (mode === "section") ui.getState().setSection("settings", "general");
    else if (mode === "module") void ui.getState().openModule("home");
    else socket.send("safe.locked");
  });
  expect(old.every((field) => !field.isConnected)).toBe(true);
  expect(portal.isConnected).toBe(false);
  expect(fields()).toHaveLength(0);
  for (const id of ids) expect(clear).toHaveBeenCalledWith(id);
  await act(async () => {
    if (mode === "section") ui.getState().setSection("settings", "safe");
    else if (mode === "module") void ui.getState().openModule("settings");
    else socket.send("safe.unlocked");
  });
  await tick();
  await tick();
  expect(fields().map((field) => field.value)).toEqual(["", "", ""]);
});

test("真实习惯草稿跨页保留，结算选择保存后只写一次", async () => {
  await mount(HabitsCard);
  const input = host.querySelector<HTMLInputElement>('[data-testid="card-habits"] input')!;
  await type(input, "散步");
  for (const id of ["one", "two", "three", "next"]) await visit(id);
  expect(ui.getState().activeModule).toBe("three");
  expect(input.isConnected).toBe(true);
  expect(input.value).toBe("散步");
  await click(button("取消"));
  await tick();
  await visit("home");
  expect(input.value).toBe("散步");
  await visit("next");
  await click(button("保存并释放home"));
  await tick();
  await tick();
  expect(ui.getState().activeModule).toBe("next");
  expect(writes).toHaveLength(1);
  expect(input.isConnected).toBe(false);
});

test("习惯输入、设置写入和编辑器真实登记共同占满四槽，等待保存时新增的文档阻止离开", async () => {
  let settingsDone!: () => void, docDone!: () => void;
  const saving = new Promise<void>((resolve) => {
    settingsDone = resolve;
  });
  const writing = new Promise<void>((resolve) => {
    docDone = resolve;
  });
  respond = (name) => (name === "settings.update" ? saving.then(() => SettingsSchema.parse({})) : undefined);
  ui.getState().setSection("settings", "general");
  await mount(HabitsCard);
  await type(host.querySelector<HTMLInputElement>('[data-testid="card-habits"] input')!, "阅读");
  await visit("settings");
  await click(button("修改设置"));
  let dirty = true;
  const saved = vi.fn(async () => {
    await writing;
    dirty = false;
    return true;
  });
  const doc = { label: "note.md", drain: async () => {}, save: saved, isDirty: () => dirty, keepDraft: async () => {} };
  const off = registerDirtyDoc(doc);
  let release: (() => void) | undefined;
  try {
    for (const id of ["notes", "tasks", "next"]) await visit(id);
    const prompt = () => document.querySelector('[data-testid="keepalive-settle"]');
    expect(prompt()?.textContent).toContain("请等待操作完成");
    await click(button("保存所有未保存文档并释放notes"));
    expect(saved).toHaveBeenCalledTimes(1);
    const save = vi.fn(async () => true);
    release = registerDirtyDoc({ ...doc, label: "new.md", isDirty: () => true, save });
    await act(async () => docDone());
    await tick();
    expect(ui.getState().activeModule).toBe("tasks");
    expect(prompt()?.querySelector('[role="alert"]')).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
    await click(button("放弃更改并释放home"));
    await tick();
    expect(ui.getState().activeModule).toBe("next");
  } finally {
    release?.();
    off();
    await act(async () => settingsDone());
    await tick();
  }
});

test("等待结算期间撤权，旧保存返回后不执行后续操作或导航", async () => {
  let finish!: (ok: boolean) => void;
  const first = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  const second = vi.fn(() => true);
  function Draft({ registerProtection }: ModuleProps) {
    useLayoutEffect(() => {
      const off = registerProtection!({ isProtected: () => true, save: () => first });
      const more = registerProtection!({ isProtected: () => true, save: second });
      return () => {
        off();
        more();
      };
    }, [registerProtection]);
    return null;
  }
  await mount(Draft);
  for (const id of ["one", "two", "three", "next"]) await visit(id);
  await click(button("保存并释放home"));
  await act(async () => socket.send("knowledge.policyChanged"));
  await act(async () => finish(true));
  await tick();
  expect(second).not.toHaveBeenCalled();
  expect(ui.getState().activeModule).toBe("three");
  expect(document.querySelector('[data-testid="keepalive-settle"]')).toBeNull();
});

test("真实看板在 Web online 和断线恢复保留草稿，未知结果核对后沿用原提交键", async () => {
  const board = defaultDashboardBoard();
  let controller!: ReturnType<typeof useDashboard>;
  function Dashboard({ registerProtection }: ModuleProps) {
    controller = useDashboard(ui, undefined, registerProtection);
    return <output>{controller.draft?.requestId}</output>;
  }
  respond = (name) => {
    if (name === "home.dashboard.get") return { vaultId: "v", writable: true, board, source: "stored" };
    if (name === "home.dashboard.update") throw new Error("lost receipt");
  };
  await mount(Dashboard);
  await act(async () => controller.start());
  await act(async () => controller.update({ ...board, layout: board.layout.slice(1) }));
  const key = controller.draft!.requestId;
  await act(async () => {
    window.dispatchEvent(new Event("online"));
  });
  await tick();
  expect(controller.dirty).toBe(true);
  await act(async () => {
    await controller.save();
  });
  expect(controller.notice?.action).toBe("verify");
  await act(async () => {
    socket.close();
    await vi.advanceTimersByTimeAsync(1000);
    socket.onopen?.();
  });
  await tick();
  expect(controller.notice?.action).toBe("verify");
  expect(controller.draft!.requestId).toBe(key);
  await act(async () => {
    await controller.checkLatest();
  });
  await act(async () => {
    await controller.save();
  });
  expect(writes).toEqual([key, key]);
});

test.each(["open", "closing", "closed"])("搜索 %s 期间撤权，输入、受限结果、弹层与最近记录均不残留", async (mode) => {
  await mount();
  const toggle = () => host.querySelector<HTMLButtonElement>('[data-testid="search-toggle"]')!;
  await click(toggle());
  const input = host.querySelector<HTMLInputElement>('input[role="combobox"]')!;
  await type(input, "private");
  await act(async () => {
    await vi.advanceTimersByTimeAsync(250);
  });
  expect(document.body.textContent).toContain("受限标题");
  if (mode !== "open") {
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    if (mode === "closed")
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
  }
  await act(async () => socket.send("resync"));
  expect(input.isConnected).toBe(false);
  expect(document.body.textContent).not.toContain("受限标题");
  expect(JSON.stringify(localStorage)).not.toContain("private.md");
  await click(toggle());
  expect(host.querySelector<HTMLInputElement>('input[role="combobox"]')!.value).toBe("");
  expect(document.body.textContent).not.toContain("受限标题");
});

test.each(["ok", "denied", "unavailable", "disabled"])("真实概览指标区分启用选择和状态 %s", async (status) => {
  respond = (name) =>
    name === "home.summary"
      ? {
          enabled: { tasks: status !== "disabled", notes: true, automations: true },
          status: { tasksOpen: status, notes: "ok", plansEnabled: "ok" },
          tasksOpen: 0,
          notes: 3,
          plansEnabled: 4,
        }
      : undefined;
  await mount(() => <MetricsCard title="测试" tasksOpen={undefined} onNavigate={() => {}} />);
  const value = (id: string) => host.querySelector('[data-testid="card-' + id + '"]')!.textContent;
  expect(value("open")).toContain(
    status === "ok" ? "0" : status === "denied" ? "无读取权限" : status === "unavailable" ? "暂不可用" : "已停用",
  );
  expect(value("notes")).toContain("3");
  expect(value("plans")).toContain("4");
});
