// @vitest-environment jsdom
import { defaultDashboardBoard, SettingsSchema } from "@huhu/contracts";
import {
  AppShell,
  HomeModule,
  bindBrowserVerifier,
  useQueryClient,
  queryKey,
  EngineClient,
  EngineProvider,
  SettingsModule,
  ContributionRegistry,
  createUiStore,
  CommandPalette,
  type ModuleProps,
  type ModuleContribution,
} from "@huhu/workbench";
import { TaskEditor } from "../../../plugins/tasks/src/ui/TaskEditor.js";
import { makeTask, deferred } from "../../../plugins/tasks/test/ui-task-fixture.js";
import { settlementDocs } from "../../workbench/src/state/flushers.js";
import { switchBrowserDraftScope, browserDraftStorage } from "../../workbench/src/state/browser-drafts.js";
import { useDashboard } from "../../workbench/src/home/useDashboard.js";
import { registerDirtyDoc, useSettingsData } from "@huhu/workbench";
import { HabitsCard } from "../../workbench/src/home/HabitsCard.js";
import { MetricsCard } from "../../workbench/src/home/HomeModule.js";
import { SafeSettingsPage } from "../../../plugins/safe/src/ui/SafeSettingsPage.js";
import { DocumentSession } from "../../../plugins/notes/src/ui/documents/DocumentSession.js";
import { useDailyClock } from "../../../plugins/notes/src/ui/NotesModule.js";
import { act, useLayoutEffect } from "react";
import { createPortal, flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../../../plugins/tasks/src/ui/compact.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../plugins/tasks/src/ui/compact.js")>()),
  TaskMarkdownInput: () => null,
}));

let ui: ReturnType<typeof createUiStore>, root: ReturnType<typeof createRoot>, host: HTMLDivElement;
let registry: ContributionRegistry, client: EngineClient;
let socket: Socket, seq: number;
let respond: (name: string) => unknown;
let writes: string[];
let verify: () => Promise<"same" | "changed" | "offline">;
let receipt: unknown;
let intentKeys: (string | undefined)[];
let durable: boolean;
let unbind: () => void;
let inputs: unknown[];
class Socket {
  onmessage?: (m: { data: string }) => void;
  onclose?: () => void;
  onopen?: () => void;
  constructor(readonly url: string) {
    socket = this;
  }
  send(type: string, reason?: string) {
    this.onmessage?.({
      data: JSON.stringify({
        type,
        reason,
        seq: type === "hello" ? seq : ++seq,
        epoch: "a",
        vaultId: "v",
        payload: {},
      }),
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
  inputs = [];
  intentKeys = [];
  durable = false;
  verify = async () => "same";
  receipt = undefined;
  seq = 0;
  respond = () => undefined;
  client = new EngineClient(
    {
      baseUrl: "http://app.test",
      vaultId: "v",
      host: { kind: "browser", sessionId: "s", draftScopeId: "s", generation: "1" },
    },
    async (_url, init) => {
      const url = new URL(String(_url));
      if (url.pathname.endsWith("/capabilities"))
        return new Response(JSON.stringify(["home.dashboard.get", "home.dashboard.update"].map((name) => ({ name }))), {
          headers: {
            "x-huhu-event-epoch": "a",
            "x-huhu-event-seq": String(seq),
            "x-huhu-dashboard-intent": durable ? "1" : "0",
          },
        });
      if (url.pathname.endsWith("/operations")) {
        expect(url.searchParams.get("intentKey")).toBe(intentKeys[0]);
        return new Response(JSON.stringify(receipt));
      }
      const { capability, input, idempotencyKey, intentKey } = JSON.parse(String(init?.body));
      if (idempotencyKey) {
        inputs.push(input);
        writes.push(idempotencyKey);
        intentKeys.push(intentKey);
      }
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
  unbind = bindBrowserVerifier(client.endpoint, () => verify());
});
afterEach(() => {
  act(() => root.unmount());
  unbind();
  switchBrowserDraftScope(null);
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
  const doc = {
    revision: () => 1,
    saveRevision: saved,
    label: "note.md",
    drain: async () => {},
    save: saved,
    isDirty: () => dirty,
    keepDraft: async () => {},
  };
  const off = registerDirtyDoc(doc);
  let release: (() => void) | undefined;
  try {
    for (const id of ["notes", "tasks", "next"]) await visit(id);
    const prompt = () => document.querySelector('[data-testid="keepalive-settle"]');
    expect(prompt()?.textContent).toContain("请等待操作完成");
    await click(button("保存所有未保存文档并释放notes"));
    expect(saved).toHaveBeenCalledTimes(1);
    const save = vi.fn(async () => true);
    release = registerDirtyDoc({ ...doc, label: "new.md", isDirty: () => true, saveRevision: save, save });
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

test.each(["A", "B"])("确认 A1、B1 后 %s 原地变化，不追写后到正文，重新确认后才提交", async (changed) => {
  await mount(Guard);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const sent: string[] = [];
  const sessions = await Promise.all(
    ["A", "B"].map(async (name) => {
      const doc = new DocumentSession({
        engine: {
          async call<T>(cap: string, input: unknown) {
            if (cap === "notes.read") return { path: name, text: "base", version: "v1" } as T;
            if (cap !== "notes.save") throw Error(cap);
            const { text, expectedVersion } = input as { text: string; expectedVersion: string };
            sent.push(text + "/" + expectedVersion);
            await gate;
            return { version: "v2" } as T;
          },
        },
        id: { path: name, vaultId: "v", epoch: 1 },
        autosave: () => false,
        pollMs: 0,
        browserDraft: { read: () => null, write: () => "d", discard: () => {} },
      });
      await doc.load();
      doc.setText(name + "1");
      const off = registerDirtyDoc({
        label: name,
        drain: () => doc.drainEditors(),
        isDirty: () => doc.getSnapshot().hasUnsaved,
        revision: () => doc.getSnapshot().dirtyRevision,
        saveRevision: (p) => doc.saveRevision(p),
        save: () => doc.flush({ untilClean: true }),
        keepDraft: async () => {},
      });
      return { doc, off };
    }),
  );
  try {
    for (const id of ["one", "notes", "tasks", "next"]) await visit(id);
    const commit = () => click(button("保存所有未保存文档并释放notes"));
    await commit();
    expect(sent).toEqual(["A1/v1"]);
    sessions[changed === "A" ? 0 : 1]!.doc.setText(changed + "2");
    await act(async () => release());
    await tick();
    expect(sent).toEqual(["A1/v1"]);
    expect(ui.getState().activeModule).toBe("tasks");
    await commit();
    await tick();
    await tick();
    expect(sent).toEqual(changed === "A" ? ["A1/v1", "A2/v2", "B1/v1"] : ["A1/v1", "B2/v1"]);
    expect(ui.getState().activeModule).toBe("next");
  } finally {
    release();
    for (const { doc, off } of sessions) {
      off();
      doc.releaseResources();
    }
  }
});

test.each(["new", "detail"])("真实任务编辑器结算隔离后写并只暂存新任务 %s", async (kind) => {
  const task = kind === "detail" ? makeTask("task-1") : null;
  const answer = deferred<unknown>();
  const onCreate = vi.fn();
  const saved = vi.fn();
  switchBrowserDraftScope(client.endpoint);
  respond = (name) =>
    name === "tasks.update"
      ? writes.length === 1
        ? answer.promise
        : { ...task, version: "v3", title: "later" }
      : undefined;
  await act(async () =>
    root.render(
      <EngineProvider client={client}>
        <TaskEditor
          open
          task={task}
          draftScope="fixture"
          folders={[]}
          onCreate={onCreate}
          onClose={() => {}}
          onSaved={saved}
          detail={{
            locked: false,
            lockReason: null,
            completion: null,
            reminders: null,
            dependencies: null,
            status: null,
            actions: null,
          }}
        />
      </EngineProvider>,
    ),
  );
  await tick();
  const field = document.querySelector<HTMLInputElement>('input[aria-required="true"]')!;
  await type(field, "first");
  const first = (await settlementDocs())[0]!;
  const { doc, revision } = first;
  expect(doc).toBeDefined();
  const permit = { revision, current: () => true };
  if (!task) {
    await act(async () => {
      expect(await doc.saveRevision(permit)).toBe("draft");
    });
    expect(JSON.parse(browserDraftStorage(client.endpoint, "tasks-new/fixture")!.read()!).draft.title).toBe("first");
    await type(field, "later");
    expect(await doc.saveRevision(permit)).toBe(false);
    expect(onCreate).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  } else {
    let running!: ReturnType<typeof doc.saveRevision>;
    await act(async () => {
      running = doc.saveRevision(permit);
    });
    expect(inputs).toEqual([expect.objectContaining({ patch: { title: "first" }, expectedVersion: "v1" })]);
    await type(field, "later");
    await act(async () => {
      answer.resolve({ ...task, version: "v2", title: "first" });
      expect(await running).toBe(false);
    });
    expect(saved).toHaveBeenCalledTimes(1);
    expect(field.value).toBe("later");
    expect(writes).toHaveLength(1);
  }
  const latest = (await settlementDocs())[0]!;
  expect(latest.doc).toBe(doc);
  expect(latest.revision).toBeGreaterThan(revision);
  if (task) {
    await act(async () => {
      expect(await doc.saveRevision({ revision: latest.revision, current: () => true })).toBe(true);
    });
    expect(inputs[1]).toMatchObject({ patch: { title: "later" }, expectedVersion: "v2" });
    expect(doc.isDirty()).toBe(false);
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

test("完整首页结束布局编辑后，习惯原输入跨页并经第五页取消、重试只沿用原键", async () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
  const board = defaultDashboardBoard();
  board.instances = [{ instanceId: "habit", widgetType: "widget:kernel:habits", config: {}, hidden: false }];
  board.layout = [{ instanceId: "habit", x: 0, y: 0, w: 3, h: 2 }];
  registry.setEnabledPlugins([]);
  respond = (name) => {
    if (name === "home.dashboard.get") return { vaultId: "v", writable: true, board, source: "stored" };
    if (name === "home.habits.update" && writes.length === 1) throw new Error("offline");
  };
  await mount((props) => <HomeModule ui={ui} registry={registry} {...props} />);
  await tick();
  await click(host.querySelector<HTMLButtonElement>('[data-testid="home-customize"]')!);
  await click(button("取消编辑"));
  const field = host.querySelector<HTMLInputElement>('[data-testid="card-habits"] input')!;
  await type(field, "散步");
  await act(async () => {
    field.form!.requestSubmit();
  });
  await tick();
  expect(writes).toHaveLength(1);
  await visit("one");
  await visit("home");
  expect(host.querySelector('[data-testid="card-habits"] input')).toBe(field);
  expect(field.value).toBe("散步");
  for (const id of ["one", "two", "three", "next"]) await visit(id);
  await click(button("取消"));
  await tick();
  await visit("home");
  expect(field.value).toBe("散步");
  await visit("next");
  await click(button("保存并释放home"));
  await tick();
  await tick();
  expect(ui.getState().activeModule).toBe("next");
  expect(writes).toEqual([writes[0], writes[0]]);
});

test.each(["draft", "lost", "pending", "revoked", "changed", "offline", "again", "otherVault", "readOnly", "conflict"])(
  "真实历史缺口隔离看板及操作号 %s",
  async (mode) => {
    const board = defaultDashboardBoard();
    const view = { vaultId: "v", writable: true, board, source: "stored" };
    let controller!: ReturnType<typeof useDashboard>;
    let complete!: (result: unknown) => void;
    const pending = new Promise((resolve) => {
      complete = resolve;
    });
    durable = true;
    let cache!: ReturnType<typeof useQueryClient>;
    const restricted = queryKey("v", "notes.read", { path: "old" });
    function Dashboard({ registerProtection }: ModuleProps) {
      cache = useQueryClient();
      controller = useDashboard(ui, registerProtection, () => "durable");
      return (
        <output>
          {controller.draft?.requestId}
          {controller.draft && createPortal(<span data-private-layout />, document.body)}
        </output>
      );
    }
    respond = (name) => {
      if (name === "home.dashboard.get") return view;
      if (name === "home.dashboard.update") {
        if (mode === "pending") return pending;
        throw new Error("lost");
      }
    };
    await mount(Dashboard);
    await act(async () => controller.start());
    await act(async () => controller.update({ ...board, layout: board.layout.slice(1) }));
    const key = controller.draft!.requestId;
    if (mode === "lost" || mode === "pending")
      await act(async () => {
        void controller.save();
      });
    const privateNode = document.querySelector("[data-private-layout]")!;
    cache.setQueryData(restricted, "受限正文");
    let allow!: (value: "same" | "changed" | "offline") => void;
    verify = () =>
      new Promise((resolve) => {
        allow = resolve;
      });
    const old = host.querySelector("output")!;
    await act(async () => {
      socket.close();
      await vi.advanceTimersByTimeAsync(1200);
      socket.onopen?.();
      socket.send("resync", "history-gap");
    });
    expect(new URL(socket.url).searchParams.get("lastSeq")).toBe("0");
    expect(new URL(socket.url).searchParams.get("epoch")).toBe("a");
    expect(old.isConnected).toBe(false);
    expect(privateNode.isConnected).toBe(false);
    expect(cache.getQueryData(restricted)).toBeUndefined();
    expect(host.textContent).not.toContain(key);
    expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(false);
    if (mode === "again") {
      const stale = allow;
      await act(async () => socket.send("resync", "history-gap"));
      await act(async () => stale("same"));
      expect(host.textContent).not.toContain(key);
    }
    if (mode === "otherVault") view.vaultId = "other";
    if (mode === "readOnly") view.writable = false;
    if (mode === "conflict") view.board = { ...board, revision: "new" };
    if (mode === "revoked") await act(async () => socket.send("knowledge.policyChanged"));
    await act(async () => {
      complete(view);
      allow(mode === "changed" ? "changed" : mode === "offline" ? "offline" : "same");
    });
    await tick();
    if (mode === "offline") {
      expect(controller.draft).toBeUndefined();
      expect(controller.locked).toBe(true);
      verify = async () => "same";
      await act(async () => {
        await controller.checkLatest();
      });
      await tick();
    }
    if (mode === "revoked" || mode === "changed" || mode === "otherVault" || mode === "readOnly") {
      expect(controller.draft).toBeUndefined();
      return;
    }
    expect(controller.draft?.requestId).toBe(key);
    expect(controller.dirty).toBe(true);
    if (mode === "conflict") expect(controller.notice?.action).toBe("compare");
    if (mode !== "lost" && mode !== "pending") {
      expect(writes).toHaveLength(0);
      return;
    }
    expect(controller.notice?.action).toBe("verify");
    expect(intentKeys).toEqual([key]);
    receipt = { ok: true, data: { capability: "home.dashboard.update", state: "accepted", operationId: "op" } };
    await act(async () => {
      await controller.checkLatest();
      await controller.save();
    });
    expect(writes).toEqual([key]);
    receipt = {
      ok: true,
      data: {
        capability: "home.dashboard.update",
        state: "completed",
        operationId: "op",
        result: { ok: true, data: view },
      },
    };
    await act(async () => {
      await controller.checkLatest();
    });
    expect(controller.draft).toBeUndefined();
    expect(writes).toEqual([key]);
  },
);

test("真实看板在 Web online 和断线恢复保留草稿，未知结果核对后沿用原提交键", async () => {
  const board = defaultDashboardBoard();
  let controller!: ReturnType<typeof useDashboard>;
  function Dashboard({ registerProtection }: ModuleProps) {
    controller = useDashboard(ui, registerProtection);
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
          status: {
            tasksOpen: status,
            tasksToday: status === "ok" ? "unavailable" : "ok",
            notes: "ok",
            plansEnabled: "ok",
          },
          tasksOpen: 0,
          notes: 3,
          plansEnabled: 4,
        }
      : undefined;
  const navigate = vi.fn();
  await mount(() => <MetricsCard title="测试" tasksOpen={undefined} onNavigate={navigate} />);
  const value = (id: string) => host.querySelector('[data-testid="card-' + id + '"]')!.textContent;
  const action = host.querySelector('[data-testid="card-open"]');
  const state = host.querySelector('[data-testid="card-open-status"]');
  if (status === "ok") {
    expect(action?.tagName).toBe("BUTTON");
    expect(state).toBeNull();
  } else {
    expect(action).toBeNull();
    expect(state?.getAttribute("data-status")).toBe(status);
    expect(state?.textContent).not.toMatch(/\d/);
    expect(!!state?.querySelector("button")).toBe(status === "unavailable");
  }
  expect(value(status === "ok" ? "open" : "open-status")).toContain(
    status === "ok" ? "0" : status === "denied" ? "无读取权限" : status === "unavailable" ? "暂不可用" : "已停用",
  );
  expect(value("notes")).toContain("3");
  expect(value("plans")).toContain("4");
  expect(navigate).not.toHaveBeenCalled();
  if (status !== "ok") {
    status = "ok";
    if (state?.querySelector("button")) await click(state.querySelector("button")!);
    else
      await act(async () => {
        window.dispatchEvent(new Event("online"));
      });
    await tick();
    expect(host.querySelector('[data-testid="card-open-status"]')).toBeNull();
  }
  const restored = host.querySelector<HTMLButtonElement>('[data-testid="card-open"]')!;
  expect(restored.disabled).toBe(false);
  await click(restored);
  expect(navigate.mock.calls).toEqual([["tasks"]]);
});
