// @vitest-environment jsdom
import { defaultDashboardBoard, SettingsSchema, type PluginStatus } from "@huhu/contracts";
import { WorkbenchToaster } from "@huhu/ui";
import { PluginCenterModule } from "@huhu/workbench/plugin-center-module";
import {
  AppShell,
  bindBrowserVerifier,
  browserSessionLifetime,
  useQueryClient,
  queryKey,
  EngineClient,
  EngineProvider,
  ContributionRegistry,
  createUiStore,
  checkExitParticipants,
  localExitRequest,
  registerExitParticipant,
  type ExitRequest,
  CommandPalette,
  type ModuleProps,
  type ModuleContribution,
} from "@huhu/workbench";
import { TaskEditor } from "../../../plugins/tasks/src/ui/TaskEditor.js";
import { makeTask, deferred } from "../../../plugins/tasks/test/ui-task-fixture.js";
import { settlementDocs } from "../../workbench/src/state/flushers.js";
import { switchBrowserDraftScope, browserDraftStorage } from "../../workbench/src/state/browser-drafts.js";
import { CapabilityError } from "../../workbench/src/engine-client/client.js";
import { useDashboard } from "../../workbench/src/home/useDashboard.js";
import { registerDirtyDoc, useSettingsData } from "@huhu/workbench";
import { SettingsModule } from "@huhu/workbench/settings-module";
import { HabitsCard, useHabitWork } from "../../workbench/src/home/HabitsCard.js";
import { HomeModule, MetricsCard } from "../../workbench/src/home/HomeModule.js";
import { SafeSettingsPage } from "../../../plugins/safe/src/ui/SafeSettingsPage.js";
import { SafeModule } from "../../../plugins/safe/src/ui/SafeModule.js";
import { HomecliModule } from "../../../plugins/homecli/src/ui/HomecliModule.js";
import { lockCurrentSafe } from "../../../plugins/safe/src/ui/useSafeStatus.js";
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
let fixtureFetch: typeof fetch;
let seq: number;
let respond: (name: string) => unknown;
let writes: string[];
let verify: () => Promise<"same" | "changed" | "offline">;
let receipt: unknown;
let lookups: Record<string, string>[];
let proofReads: string[];
let proofEpoch: string;
let proofSeq: string | undefined;
let intentKeys: (string | undefined)[];
let durable: boolean;
let unbind: () => void;
let inputs: unknown[];
class Socket {
  static current: Socket;
  epoch = "a";
  onmessage?: (m: { data: string }) => void;
  onclose?: () => void;
  onopen?: () => void;
  constructor(readonly url: string) {
    Socket.current = this;
  }
  send(type: string, reason?: string, payload: unknown = {}) {
    this.onmessage?.({
      data: JSON.stringify({
        type,
        reason,
        seq: type === "hello" ? seq : ++seq,
        epoch: this.epoch,
        vaultId: "v",
        payload,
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
  await renderShell();
}
async function renderShell() {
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
  await act(async () => Socket.current.send("hello"));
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
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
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
  lookups = [];
  proofReads = [];
  proofEpoch = "a";
  proofSeq = undefined;
  seq = 0;
  respond = () => undefined;
  fixtureFetch = async (_url, init) => {
    const url = new URL(String(_url));
    if (url.pathname.endsWith("/capabilities")) {
      proofReads.push("catalog:" + seq);
      return new Response(JSON.stringify(["home.dashboard.get", "home.dashboard.update"].map((name) => ({ name }))), {
        headers: {
          "x-huhu-event-epoch": "a",
          "x-huhu-event-seq": String(seq),
          "x-huhu-dashboard-intent": durable ? "1" : "0",
        },
      });
    }
    if (url.pathname.endsWith("/operations")) {
      lookups.push(Object.fromEntries(url.searchParams));
      if (intentKeys[0]) expect(url.searchParams.get("intentKey")).toBe(intentKeys[0]);
      else expect(url.searchParams.has("operationId")).toBe(true);
      return new Response(JSON.stringify(receipt));
    }
    const { capability, input, idempotencyKey, intentKey } = JSON.parse(String(init?.body));
    if (idempotencyKey) {
      inputs.push(input);
      writes.push(idempotencyKey);
      intentKeys.push(intentKey);
    }
    if (capability === "home.dashboard.get") proofReads.push("board:" + seq);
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
      headers: { "x-huhu-event-epoch": proofEpoch, "x-huhu-event-seq": proofSeq ?? String(seq) },
    });
  };
  client = new EngineClient(
    {
      baseUrl: "http://app.test",
      vaultId: "v",
      host: { kind: "browser", sessionId: "s", draftScopeId: "s", generation: "1" },
    },
    fixtureFetch,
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

test.each(["回执前", "回执后", "回执后失权再恢复"])(
  "知识库停用%s重同步，详情和撤销绑定原选择与写权限",
  async (mode) => {
    const saved = deferred<void>();
    const refresh = deferred<void>();
    let cache!: ReturnType<typeof useQueryClient>;
    let enabled = true;
    let readOnly = false;
    let refreshing = false;
    const plugin = (id: string, title: string, desiredEnabled: boolean): PluginStatus => ({
      id,
      title,
      description: "",
      version: "1.0.0",
      origin: "builtin",
      activation: "vault-open",
      defaultEnabled: true,
      selectionSource: "user",
      desiredEnabled,
      runtimeState: desiredEnabled ? "active" : "inactive",
      ...(desiredEnabled ? {} : { reasonCode: "plugin-disabled" }),
      permissions: [],
      dependsOn: [],
      optionalDeps: [],
      missingOrDisabledDeps: [],
      contributes: { modules: [id], settingsPages: [], capabilities: [] },
    });
    const notes = () => plugin("notes", "知识库", enabled);
    const metadata = { view: "metadata", id: "v", name: "演示", readOnly, indexing: false, formatVersion: 1 };
    respond = async (name) => {
      if (name === "vault.info") {
        if (refreshing) await refresh.promise;
        return { ...metadata, readOnly };
      }
      if (name === "plugins.preferences.status") return { state: "ready", revision: 1 };
      if (name === "plugins.list") return [plugin("tasks", "任务", true), notes()];
      if (name === "plugins.setEnabled") {
        enabled = (inputs.at(-1) as { enabled: boolean }).enabled;
        if (!enabled) await saved.promise;
        return { ...notes(), alsoEnabled: [], alsoDisabled: [] };
      }
      return undefined;
    };
    function Plugins(props: ModuleProps) {
      cache = useQueryClient();
      return (
        <>
          <WorkbenchToaster />
          <PluginCenterModule {...props} />
        </>
      );
    }
    registry.register({ modules: [moduleOf("plugins", Plugins)] });
    await mount();
    await visit("plugins");
    await tick();
    const toggle = () =>
      host.querySelector<HTMLButtonElement>('[data-pane="plugin:notes"][data-layer="active"] [role="switch"]')!;
    const undo = () => host.querySelector<HTMLButtonElement>("[data-sonner-toast] [data-action]");
    await click(host.querySelector<HTMLButtonElement>('[data-testid="plugin-row"][data-plugin="notes"]')!);
    await tick();
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    await click(toggle());
    const target = { id: "notes", expectedVersion: "1.0.0" };
    expect(inputs).toEqual([{ ...target, enabled: false }]);
    if (mode !== "回执前") {
      await act(() => saved.resolve());
      await tick();
      expect(undo()?.textContent).toBe("撤销");
    }

    const full = queryKey("v", "vault.info");
    const versions = queryKey("v", "vault.info", { includeVersions: true });
    const key = queryKey("v", "vault.info", { view: "metadata" });
    cache.setQueryData(full, { counts: { notes: 7 } });
    cache.setQueryData(versions, { version: "private" });
    refreshing = true;
    proofEpoch = Socket.current.epoch = "b";
    await act(() => Socket.current.send("resync"));
    await tick();
    expect(cache.getQueryData(full)).toBeUndefined();
    expect(cache.getQueryData(versions)).toBeUndefined();
    expect(cache.getQueryData(key)).toEqual(metadata);
    expect(cache.getQueryState(key)?.fetchStatus).toBe("fetching");
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    if (mode === "回执前") await act(() => saved.resolve());
    readOnly = mode === "回执后失权再恢复";
    await act(() => refresh.resolve());
    await tick();
    if (readOnly) {
      expect(toggle().disabled).toBe(true);
      readOnly = false;
      await act(() => Socket.current.send("knowledge.policyChanged"));
      await tick();
      expect(toggle().disabled).toBe(false);
    }
    expect(undo()?.closest("[data-sonner-toast]")?.textContent).toContain("已停用「知识库」");
    await click(undo()!);
    await tick();
    if (mode === "回执后失权再恢复") {
      expect(writes).toHaveLength(1);
      expect(toggle().getAttribute("aria-checked")).toBe("false");
    } else {
      expect(inputs).toEqual([
        { ...target, enabled: false },
        { ...target, enabled: true },
      ]);
      expect(writes).toHaveLength(2);
      expect(toggle().getAttribute("aria-checked")).toBe("true");
    }
  },
);

test.each(["版本", "摘要", "安装标识"])("插件中心重同步后同 ID 扩展的%s变化，旧擦除确认失效", async (field) => {
  const plugin: PluginStatus = {
    id: "example",
    title: "示例扩展",
    description: "",
    version: "1.0.0",
    origin: "external",
    contentDigest: "1.0.0:first",
    installationId: "c27bc108-0193-460e-b1bf-b93990236902",
    activation: "vault-open",
    defaultEnabled: false,
    selectionSource: "default",
    desiredEnabled: false,
    runtimeState: "inactive",
    permissions: [],
    dependsOn: [],
    optionalDeps: [],
    missingOrDisabledDeps: [],
    contributes: { modules: [], settingsPages: [], capabilities: [] },
  };
  respond = (name) => {
    if (name === "vault.info") return { view: "metadata", id: "v", readOnly: false };
    if (name === "plugins.preferences.status") return { state: "ready", revision: 1 };
    if (name === "plugins.list") return [plugin];
    return undefined;
  };
  registry.register({ modules: [moduleOf("plugins", PluginCenterModule)] });
  await mount();
  await visit("plugins");
  await tick();
  const origins = host.querySelector('[role="tablist"][aria-label="插件来源"]')!;
  await click([...origins.querySelectorAll("button")].find((node) => node.textContent?.trim() === "外部 1")!);
  await tick();
  const dialog = () => host.querySelector<HTMLDialogElement>('[data-testid="plugin-uninstall-dialog"][open]');
  const open = async () => {
    await click(host.querySelector<HTMLButtonElement>('[data-testid="plugin-uninstall"]')!);
    await tick();
    return dialog()!.querySelector("input")!;
  };
  const resync = async (epoch: string) => {
    proofEpoch = Socket.current.epoch = epoch;
    await act(() => Socket.current.send("resync"));
    await tick();
  };
  await click(await open());
  await resync("b");
  expect(dialog()!.querySelector("input")?.checked).toBe(true);
  if (field === "版本") plugin.version = "2.0.0";
  else if (field === "安装标识") plugin.installationId = "14da399a-a081-49a2-bde1-33979f0ec92e";
  else plugin.contentDigest = "1.0.0:replacement";
  await resync("c");
  expect(dialog()).toBeNull();
  expect(host.querySelector('[data-testid="plugin-change-error"]')?.textContent).toContain("重新确认卸载");
  expect((await open()).checked).toBe(false);
  expect(writes).toEqual([]);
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
    else Socket.current.send("safe.locked");
  });
  expect(old.every((field) => !field.isConnected)).toBe(true);
  expect(portal.isConnected).toBe(false);
  expect(fields()).toHaveLength(0);
  for (const id of ids) expect(clear).toHaveBeenCalledWith(id);
  await act(async () => {
    if (mode === "section") ui.getState().setSection("settings", "safe");
    else if (mode === "module") void ui.getState().openModule("settings");
    else Socket.current.send("safe.unlocked");
  });
  await tick();
  await tick();
  expect(fields().map((field) => field.value)).toEqual(["", "", ""]);
});

async function checkLostLockEvent(mode: string) {
  const instanceId = "11111111-1111-4111-8111-111111111111";
  const session = { instanceId, generation: 1 };
  const next = { instanceId, generation: 2 };
  const initial = {
    ...session,
    initialized: true,
    locked: false,
    corrupt: false,
    cooldownSeconds: 0,
    autoLockMinutes: 0,
    lockOnLeave: false,
  };
  const latest = { ...initial, ...next, locked: true };
  const gate = deferred<typeof latest>();
  let phase: "initial" | "offline" | "verify" | "normal" = "initial";
  let failedReads = 0;
  let verifiedReads = 0;
  let catalogReads = 0;
  let cache!: ReturnType<typeof useQueryClient>;
  const secret = "A05-隔离夹具目录";
  const key = queryKey("v", "safe.entries.summaryList", { session });
  const stamp = "2026-12-23T00:00:00.000Z";
  respond = (name) => {
    if (name === "safe.status") {
      if (phase === "offline") {
        failedReads++;
        throw new TypeError("状态读取失败");
      }
      if (phase === "verify") {
        verifiedReads++;
        return gate.promise;
      }
      return phase === "initial" ? initial : latest;
    }
    if (name === "safe.lock") {
      phase = "offline";
      // The engine applied the first lock; only its response was lost.
      throw new TypeError("锁定回执丢失");
    }
    if (name === "safe.entries.summaryList") {
      catalogReads++;
      return {
        revision: 1,
        entries: [
          {
            entryId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1",
            revision: 1,
            name: secret,
            url: "https://example.test",
            tagIds: [],
            createdAt: stamp,
            updatedAt: stamp,
            accounts: [
              {
                accountId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
                account: "fixture-account",
                phone: "",
                email: "",
                note: "",
                hasPassword: true,
                createdAt: stamp,
                updatedAt: stamp,
              },
            ],
          },
        ],
      };
    }
    if (name === "safe.tags.list") return { revision: 1, tags: [] };
    return undefined;
  };
  registry.register({ modules: [moduleOf("safe", SafeModule)] });
  function Home() {
    cache = useQueryClient();
    return null;
  }
  const password = () => host.querySelector<HTMLInputElement>('[data-testid="safe-locked"] input[type="password"]');
  const submit = () => host.querySelector<HTMLButtonElement>('[data-testid="safe-locked"] button[type="submit"]');
  const command = () =>
    act(async () => {
      void lockCurrentSafe(() => client);
    });
  const settle = async () => {
    await tick();
    await tick();
  };
  await mount(Home);
  await visit("safe");
  await settle();
  const row = host.querySelector('[data-testid="safe-item"]')!;
  expect(row?.textContent).toContain(secret);
  expect(catalogReads).toBe(1);
  cache.setQueryData(key, secret);

  if (mode.startsWith("remote")) {
    phase = "offline";
    const event = {
      ...next,
      reason: "manual",
      ...(mode === "remote-instance" && { instanceId: "22222222-2222-4222-8222-222222222222" }),
      ...(mode === "remote-gap" && { generation: 3 }),
    };
    await act(() => Socket.current.send("safe.locked", undefined, event));
    await settle();
    expect(failedReads).toBeGreaterThan(0);
    expect(row.isConnected).toBe(false);
    expect(cache.getQueryData(key)).toBeUndefined();
    expect(cache.getQueryData(queryKey("v", "safe.status"))).toBeUndefined();
    expect(host.textContent).not.toContain(secret);
    expect(inputs).toEqual([]);
    expect(catalogReads).toBe(1);
    if (mode === "remote-instance" || mode === "remote-gap") {
      expect(password()).toBeNull();
      return;
    }
    const original = password();
    expect(original?.value).toBe("");
    await visit("home");
    expect(original?.isConnected).toBe(false);
    const before = failedReads;
    await visit("safe");
    await settle();
    expect(failedReads).toBeGreaterThan(before);
    expect(host.textContent).toContain("读取保险箱状态失败");
    const field = password()!;
    expect(field.value).toBe("");
    await type(field, "fixture-only");
    expect(submit()?.disabled).toBe(true);
    await act(() => {
      field.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    if (mode !== "remote") {
      if (mode === "remote-revoke") await act(() => Socket.current.send("knowledge.policyChanged"));
      else {
        const later =
          mode === "remote-switch"
            ? { ...event, instanceId: "22222222-2222-4222-8222-222222222222" }
            : { ...event, generation: 3 };
        await act(() => Socket.current.send("safe.locked", undefined, later));
      }
      await settle();
      expect(field.isConnected).toBe(false);
      expect(password()).toBeNull();
    } else {
      phase = "normal";
      await click(button("重新读取状态"));
      await settle();
      expect(password()).toBe(field);
      expect(field.value).toBe("fixture-only");
      expect(submit()?.disabled).toBe(false);
    }
    expect(catalogReads).toBe(1);
    expect(inputs).toEqual([]);
    return;
  }

  await command();
  await settle();
  expect(inputs).toEqual([{ session }]);
  expect(row.isConnected).toBe(false);
  expect(host.textContent).not.toContain(secret);
  expect(failedReads).toBeGreaterThan(0);
  expect(password()).toBeNull();

  // Same original WS connection: the valid lock event may arrive after the original pane unmounted.
  if (mode === "late-lock") {
    await visit("home");
    expect(host.querySelector('[data-testid="safe-module"]')).toBeNull();
  }
  await act(() => Socket.current.send("safe.locked", undefined, { ...next, reason: "manual" }));
  await settle();
  expect(cache.getQueryData(key)).toBeUndefined();
  if (mode === "late-lock") {
    await visit("safe");
    await settle();
  }
  expect(host.textContent).not.toContain(secret);
  expect(password(), host.textContent ?? "").not.toBeNull();
  expect(password()!.value).toBe("");
  const old = password()!;
  await visit("home");
  expect(old.isConnected).toBe(false);
  expect(host.querySelector('[data-testid="safe-module"]')).toBeNull();
  expect(cache.getQueryData(queryKey("v", "safe.status"))).toBeUndefined();
  const before = failedReads;
  await visit("safe");
  await settle();
  expect(failedReads).toBeGreaterThan(before);
  expect(password(), host.textContent ?? "").not.toBeNull();
  expect(password()!.value).toBe("");
  await type(password()!, "fixture-only");
  expect(submit()?.disabled).toBe(true);
  await act(() => {
    password()!
      .closest("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  expect(inputs).toEqual([{ session }]);
  expect(catalogReads).toBe(1);

  if (mode !== "verify" && mode !== "late-lock") {
    const draft = password()!;
    if (mode === "revoke") await act(() => Socket.current.send("knowledge.policyChanged"));
    if (mode === "inactive") {
      await visit("home");
      expect(host.querySelector('[data-testid="safe-module"]')).toBeNull();
      await act(() => Socket.current.send("plugin.stateChanged", undefined, { id: "safe", state: "disabled" }));
      await act(() => Socket.current.send("plugin.stateChanged", undefined, { id: "safe", state: "active" }));
      await visit("safe");
    }
    if (mode === "disconnect") {
      await act(() => Socket.current.close());
      expect(draft.isConnected).toBe(false);
      expect(password()).toBeNull();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1200);
        Socket.current.onopen?.();
      });
    }
    if (mode === "epoch") {
      proofEpoch = Socket.current.epoch = "b";
      await act(() => Socket.current.send("hello"));
    }
    if (mode === "unlocked") {
      await visit("home");
      expect(host.querySelector('[data-testid="safe-module"]')).toBeNull();
      await act(() => Socket.current.send("safe.unlocked"));
      await visit("safe");
    }
    if (mode === "replacement") {
      const original = client;
      client = new EngineClient(original.endpoint, fixtureFetch);
      expect(client.connectionGeneration).not.toBe(original.connectionGeneration);
      await renderShell();
      expect(password()).toBeNull();
      await visit("home");
      await visit("safe");
    }
    if (mode === "closing") await act(() => Socket.current.send("engine.closing"));
    if (mode === "abort") await act(() => browserSessionLifetime(client.endpoint)!.abort());
    await settle();
    expect(draft.isConnected).toBe(false);
    expect(password()).toBeNull();
    expect(cache.getQueryData(key)).toBeUndefined();
    expect(host.textContent).not.toContain(secret);
    expect(inputs).toEqual([{ session }]);
    expect(catalogReads).toBe(1);
    if (mode === "abort") return;
    // The same original lock remains unresolved, and cannot be re-issued even on a new client.
    const beforeVerify = failedReads;
    await command();
    await settle();
    expect(failedReads).toBeGreaterThan(beforeVerify);
    expect(inputs).toEqual([{ session }]);
    expect(password()).toBeNull();
    return;
  }
  phase = "verify";
  await command();
  await settle();
  expect(verifiedReads).toBe(1);
  expect(password()).toBeNull();
  expect(inputs).toEqual([{ session }]);
  phase = "normal";
  await act(() => gate.resolve(latest));
  await settle();
  expect(password()?.value).toBe("");
  await type(password()!, "fixture-only");
  expect(submit()?.disabled).toBe(false);
  expect(inputs).toEqual([{ session }]);
  expect(catalogReads).toBe(1);
  expect(host.textContent).not.toContain(secret);
}
test.each(["remote", "remote-instance", "remote-gap", "remote-revoke", "remote-switch", "remote-next"])(
  "A05 他端锁事件清空真实查询后只保留有依据的禁提交表单 (%s)",
  checkLostLockEvent,
);
test.each([
  "verify",
  "late-lock",
  "revoke",
  "inactive",
  "disconnect",
  "epoch",
  "unlocked",
  "replacement",
  "closing",
  "abort",
])("A05 + A13 回执丢失后真实锁事件、离页重挂与未知状态核对不再发令 (%s)", checkLostLockEvent);

test.each([
  ["browser", "epoch"],
  ["browser", "policy"],
  ["desktop", "epoch"],
  ["desktop", "policy"],
] as const)("U01 + A13 同 client 的真实 WS 来源边界取消旧图谱，普通重连不关闭（%s/%s）", async (endpointKind, mode) => {
  const local = "homecli.workspaces.local";
  const project = {
    id: "local",
    name: "隔离仓库",
    root: "/fixture/project",
    machineId: "local",
    createdAt: "2026-12-01T00:00:00.000Z",
    revision: 1,
    colorSlot: 0,
    hidden: false,
  };
  const oldCommit = "1".repeat(40);
  const lateCommit = "2".repeat(40);
  const freshCommit = "3".repeat(40);
  const commit = (id: string, subject: string) => ({
    id,
    parents: [],
    author: "Fixture",
    at: "2026-12-01T00:00:00.000Z",
    subject,
  });
  const history = (id: string, subject: string) => ({
    kind: "history",
    head: id,
    branch: "refs/heads/main",
    commits: [commit(id, subject)],
    refs: [],
    next: null,
  });
  respond = (name) => {
    if (name === `${local}.list`) return [project];
    if (name === "homecli.layout.local.get")
      return { spaceId: project.id, version: 1, writable: false, layout: { tabs: [] } };
    if (name === "homecli.machines.list")
      return {
        ownership: "owned",
        engineHost: "fixture",
        local: { os: "linux", arch: "x64", keepsRunningAfterLogout: true },
        core: { id: "same-fixture-core", host: "fixture", version: "1.0.0" },
        machines: [],
        recent: [],
      };
    if (name === "homecli.runtime.coreStatus") return { state: "connected", version: "1.0.0" };
    if (name === "homecli.runtime.status")
      return {
        host: "fixture",
        phase: "ready",
        executable: { path: "/fixture/core", version: "1.0.0", source: "existing", manager: null },
        daemon: { version: "1.0.0", generation: 1 },
        ownership: "owned",
      };
    if (name === `${local}.gitSummary`) return { branch: "main", ahead: 0, behind: 0, linked: false };
    if (name === `${local}.changes`)
      return { revision: "status", branch: "main", files: [{ path: "draft.md", state: "M" }] };
    if (name === `${local}.diff`)
      return "diff --git a/draft.md b/draft.md\n--- a/draft.md\n+++ b/draft.md\n@@ -1 +1 @@\n-before\n+after\n";
    if (name === "homecli.sessions.list" || name === "homecli.sessions.agents") return [];
    return undefined;
  };
  const reads: { input: unknown; signal: AbortSignal; resolve(data: unknown): void }[] = [];
  // Real EngineClient transport and EventStream/EngineProvider, with ordinary
  // controlled HTTP responses and WS frames. A late transport result can
  // still arrive after abort; it must never remount the old graph.
  const normalFetch = fixtureFetch;
  const endpoint =
    endpointKind === "browser"
      ? client.endpoint
      : {
          baseUrl: client.endpoint.baseUrl,
          vaultId: client.endpoint.vaultId,
          host: { kind: "desktop" as const, token: "fixture" },
        };
  client = new EngineClient(endpoint, async (url, init) => {
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    if (body?.capability !== `${local}.gitHistory`) return normalFetch(url, init);
    expect(body.idempotencyKey).toBeUndefined();
    expect(body.input).toMatchObject({ spaceId: project.id, spaceRevision: project.revision });
    const headers = { "x-huhu-event-epoch": proofEpoch, "x-huhu-event-seq": String(seq) };
    const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }), { headers });
    if (body.input.request.kind === "history") {
      const signal = init?.signal;
      if (!signal) throw new Error("缺少图谱取消信号");
      return new Promise<Response>((resolve) =>
        reads.push({ input: body.input, signal, resolve: (data) => resolve(response(data)) }),
      );
    }
    expect(body.input.request.kind).toBe("commit");
    return response({
      kind: "commit",
      commit: { ...commit(body.input.request.id, "提交详情"), message: "提交详情" },
      parent: null,
      changes: [],
      restricted: false,
      truncated: false,
    });
  });
  const originalClient = client;
  const generation = client.connectionGeneration;
  registry.register({ modules: [moduleOf("homecli", HomecliModule)] });
  const graph = () => host.querySelector<HTMLElement>('[data-testid="commit-graph"]');
  const changes = () => host.querySelector<HTMLElement>('aside[aria-label="工作区变更"]');
  const search = () => graph()?.querySelector<HTMLInputElement>('input[type="search"]');
  const open = async () => {
    await click(button("打开图谱"));
    await tick();
    expect(graph()?.textContent).toContain("正在读取提交");
  };
  const expectRow = (id: string) => expect(graph()?.querySelector(`tr[data-commit="${id}"]`) ?? null).not.toBeNull();
  await mount();
  await visit("homecli");
  await tick();
  await click(button("Ctrl+Shift+P 命令"));
  const commands = document.querySelector<HTMLDialogElement>("dialog[open]")!;
  await click([...commands.querySelectorAll("button")].find((item) => item.textContent?.trim() === "工作区变更")!);
  await tick();
  expect(changes()).not.toBeNull();
  // The unrelated workspace-change selection must survive a graph-only boundary.
  await click(changes()!.querySelector<HTMLButtonElement>('[aria-label="切换为路径列表"]')!);
  const draft = () => changes()?.querySelector<HTMLButtonElement>(".hu-file-path-row");
  await click(draft()!);
  await tick();
  expect(draft()?.getAttribute("aria-pressed")).toBe("true");

  await open();
  expect(reads).toHaveLength(1);
  const scope = reads[0]!.input;
  await act(async () => reads[0]!.resolve(history(oldCommit, "旧图谱普通内容")));
  await tick();
  expectRow(oldCommit);
  await type(search()!, "旧浏览筛选");
  expect(search()?.value).toBe("旧浏览筛选");
  // A refresh leaves the next ordinary history request in flight.
  await click(graph()!.querySelector<HTMLButtonElement>('[aria-label="刷新提交"]')!);
  await tick();
  expect(reads).toHaveLength(2);
  expect(reads[1]!.input).toEqual(scope);
  expect(reads[1]!.signal.aborted).toBe(false);

  // Resume the same WS epoch with no missing frame. This is not a source
  // boundary and must not close the graph or discard its selection.
  const socket = Socket.current;
  await act(async () => {
    socket.close();
    await vi.advanceTimersByTimeAsync(1200);
    Socket.current.onopen?.();
  });
  await tick();
  expect(Socket.current).not.toBe(socket);
  expect(new URL(Socket.current.url).searchParams.get("epoch")).toBe("a");
  expect(graph()).not.toBeNull();
  expect(search()?.value).toBe("旧浏览筛选");
  expect(reads).toHaveLength(2);
  expect(reads[1]!.signal.aborted).toBe(false);

  if (mode === "epoch") {
    // A genuine changed hello epoch in EventStream, not a new EngineClient.
    proofEpoch = Socket.current.epoch = "b";
    await act(() => Socket.current.send("hello"));
  } else await act(() => Socket.current.send("knowledge.policyChanged"));
  await tick();
  expect(client).toBe(originalClient);
  expect(client.connectionGeneration).toBe(generation);
  expect(graph(), host.textContent ?? "").toBeNull();
  expect(reads[1]!.signal.aborted).toBe(true);
  expect(changes()?.hidden).toBe(false);
  expect(draft()?.getAttribute("aria-pressed")).toBe("true");
  expect(reads).toHaveLength(2);

  await act(async () => reads[1]!.resolve(history(lateCommit, "迟到的旧图谱普通内容")));
  await tick();
  expect(graph()).toBeNull();
  expect(host.textContent).not.toContain("迟到的旧图谱普通内容");
  expect(reads).toHaveLength(2);
  // The user's next explicit action starts afresh in the same authorized
  // directory. It must not reuse the previous graph's remembered filter.
  await open();
  expect(reads).toHaveLength(3);
  expect(reads[2]!.input).toEqual(scope);
  expect(search()?.value).toBe("");
  await act(async () => reads[2]!.resolve(history(freshCommit, "当前范围图谱")));
  await tick();
  expectRow(freshCommit);
  expect(graph()?.querySelector(`tr[data-commit="${lateCommit}"]`)).toBeNull();
  expect(graph()?.querySelector(`tr[data-commit="${oldCommit}"]`)).toBeNull();
  expect(writes).toEqual([]);
});

function HabitsPage({ registerProtection }: ModuleProps) {
  const habits = useHabitWork(registerProtection);
  return <HabitsCard work={habits.forInstance("habit")} />;
}

test("真实习惯草稿跨页保留，结算选择保存后只写一次", async () => {
  await mount(HabitsPage);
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
  await mount(HabitsPage);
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
  await act(async () => Socket.current.send("knowledge.policyChanged"));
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

const habitField = () => host.querySelector<HTMLInputElement>('[data-testid="card-habits"] form input')!;
async function habitPreview(reset: boolean) {
  await click(host.querySelector<HTMLButtonElement>('[data-testid="home-customize"]')!);
  if (reset) {
    await click(button("恢复默认布局"));
    await click(button("返回草稿"));
    expect(habitField().value).toBe("散步");
    await click(button("恢复默认布局"));
    await click(button("恢复草稿默认布局"));
  } else await click(host.querySelector<HTMLInputElement>('[data-instance-id="habit"] label input[type=checkbox]')!);
  expect(!!host.querySelector('[data-instance-id="habit"]')).toBe(!reset);
  expect(habitField()).toBeNull();
}
async function habitHome(onWrite: () => unknown) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
  const board = defaultDashboardBoard();
  board.instances = [{ instanceId: "habit", widgetType: "widget:kernel:habits", config: {}, hidden: false }];
  board.layout = [{ instanceId: "habit", x: 0, y: 0, w: 3, h: 2 }];
  registry.setEnabledPlugins([]);
  respond = (name) => {
    if (name === "home.dashboard.get") return { vaultId: "v", writable: true, board, source: "stored" };
    if (name === "home.habits.update") return onWrite();
  };
  await mount((props) => <HomeModule ui={ui} registry={registry} {...props} />);
  await tick();
  await type(habitField(), "散步");
}
test.each(["hide", "reset", "hide-failed", "reset-failed"])(
  "先输入习惯再预览 %s 并取消，仍须按原键结算",
  async (mode) => {
    const failed = mode.endsWith("failed");
    await habitHome(() => {
      if (failed && writes.length === 1) throw Error("offline");
    });
    if (failed) await act(async () => habitField().form!.requestSubmit());
    await habitPreview(mode.startsWith("reset"));
    await click(button("取消编辑"));
    await tick();
    expect(habitField().isConnected).toBe(true);
    expect(habitField().value).toBe("散步");
    if (failed) expect(host.textContent).toContain("offline");
    expect(writes).toHaveLength(Number(failed));
    for (const id of ["one", "two", "three", "next"]) await visit(id);
    expect(ui.getState().activeModule).toBe("three");
    await click(button("取消"));
    await tick();
    await visit("home");
    expect(habitField().value).toBe("散步");
    await visit("next");
    await click(button("保存并释放home"));
    await tick();
    await tick();
    expect(ui.getState().activeModule).toBe("next");
    expect(writes).toEqual(Array(failed ? 2 : 1).fill(writes[0]));
    expect(inputs).toEqual(Array(failed ? 2 : 1).fill({ action: "add", title: "散步" }));
  },
);
test.each(["newer", "revoked", "block"])("习惯添加悬而未决时不允许重复写、丢输入或串身份 %s", async (mode) => {
  let finish!: () => void;
  const waiting = new Promise<void>((resolve) => {
    finish = resolve;
  });
  await habitHome(() => waiting);
  await act(async () => habitField().form!.requestSubmit());
  await habitPreview(false);
  if (mode === "block") {
    await click(button("保存布局"));
    expect(writes).toHaveLength(1);
    expect(host.textContent).toContain("请先处理习惯");
  }
  await click(button("取消编辑"));
  await tick();
  expect(habitField().value).toBe("散步");
  expect(habitField().form!.querySelector("button")!.disabled).toBe(true);
  await act(async () => habitField().form!.requestSubmit());
  expect(writes).toHaveLength(1);
  if (mode === "newer") {
    for (const id of ["one", "two", "three", "next"]) await visit(id);
    for (const action of ["放弃更改并释放home", "保存并释放home"]) {
      await click(button(action));
      await tick();
      expect(ui.getState().activeModule).toBe("three");
      expect(writes).toHaveLength(1);
    }
    await click(button("取消"));
    await tick();
    await visit("home");
    expect(habitField().value).toBe("散步");
  }
  if (mode === "revoked") {
    await act(async () => Socket.current.send("knowledge.policyChanged"));
    await tick();
    expect(habitField().value).toBe("");
  }
  await type(habitField(), "读书");
  await act(async () => finish());
  await tick();
  expect(habitField().value).toBe("读书");
  await act(async () => habitField().form!.requestSubmit());
  expect(writes).toHaveLength(2);
  expect(writes[1]).not.toBe(writes[0]);
  expect(inputs[1]).toEqual({ action: "add", title: "读书" });
});

test("首页未结习惯不转交新卡，回到原实例才显示输入", async () => {
  let actions!: ReturnType<typeof useHabitWork>;
  function Page({ registerProtection }: ModuleProps) {
    actions = useHabitWork(registerProtection);
    return <HabitsCard work={actions.forInstance("original")} />;
  }
  await mount(Page);
  await type(habitField(), "散步");
  expect(actions.forInstance("replacement")).toBeNull();
  expect(actions.forInstance("original")?.title).toBe("散步");
  await type(habitField(), "");
  expect(actions.forInstance("replacement")?.title).toBe("");
  expect(writes).toHaveLength(0);
});
test.each(["toggle", "delete", "revoke"])("习惯勾选或撤销窗口期间仍受保护 %s", async (mode) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  respond = (name) => {
    if (name === "home.habits.get") return { habits: [{ title: "喝水", id: "h", done: false }] };
    if (name === "home.habits.update") return pending;
  };
  await mount(HabitsPage);
  const row = host.querySelector<HTMLElement>('[data-testid="habit-row"]')!;
  await click(row.querySelector<HTMLElement>(mode === "toggle" ? "input" : "button")!);
  if (mode === "revoke") {
    await act(async () => Socket.current.send("knowledge.policyChanged"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });
    expect(writes).toHaveLength(0);
    return;
  }
  for (const id of ["one", "two", "three", "next"]) await visit(id);
  expect(ui.getState().activeModule).toBe("three");
  await click(button("放弃更改并释放home"));
  await tick();
  expect(ui.getState().activeModule).toBe("three");
  await click(button("取消"));
  if (mode === "delete") {
    expect(writes).toHaveLength(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });
  }
  expect(inputs).toEqual([{ action: mode === "delete" ? "remove" : "toggle", id: "h" }]);
  await act(async () => release());
  await tick();
  await visit("next");
  expect(ui.getState().activeModule).toBe("next");
});

test.each([
  "unreadable",
  "invalid",
  "unrecognized",
  "fallbackConflict",
  "accepted",
  "fallbackEpoch",
  "fallbackStale",
  "fallbackMissing",
  "fallbackPolicy",
  "draft",
  "lost",
  "pending",
  "revoked",
  "changed",
  "offline",
  "again",
  "otherVault",
  "readOnly",
  "conflict",
])("真实历史缺口隔离看板及操作号 %s", async (mode) => {
  const fallback = [
    "unreadable",
    "invalid",
    "unrecognized",
    "fallbackConflict",
    "accepted",
    "fallbackEpoch",
    "fallbackStale",
    "fallbackMissing",
    "fallbackPolicy",
  ].includes(mode);
  const operationId = "adff56c2-95fe-4400-8d42-faa77b026349";
  const accepted = { capability: "home.dashboard.update", state: "accepted", operationId };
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
  const edited = { ...board, instances: board.instances.map((item, i) => (i ? item : { ...item, title: "待核布局" })) };
  await act(async () => controller.update(fallback ? edited : { ...board, layout: board.layout.slice(1) }));
  const key = controller.draft!.requestId;
  if (mode === "lost" || mode === "pending")
    await act(async () => {
      void controller.save();
    });
  if (mode === "accepted") {
    await act(async () => {
      await controller.save();
    });
    receipt = { ok: true, data: accepted };
    await act(async () => {
      await controller.checkLatest();
    });
    expect(lookups).toEqual([{ capability: "home.dashboard.update", intentKey: key }]);
  }
  const privateNode = document.querySelector("[data-private-layout]")!;
  cache.setQueryData(restricted, "受限正文");
  let allow!: (value: "same" | "changed" | "offline") => void;
  verify = () =>
    new Promise((resolve) => {
      allow = resolve;
    });
  const old = host.querySelector("output")!;
  await act(async () => {
    Socket.current.close();
    await vi.advanceTimersByTimeAsync(1200);
    Socket.current.onopen?.();
    Socket.current.send("resync", "history-gap");
  });
  expect(new URL(Socket.current.url).searchParams.get("lastSeq")).toBe("0");
  expect(new URL(Socket.current.url).searchParams.get("epoch")).toBe("a");
  expect(old.isConnected).toBe(false);
  expect(privateNode.isConnected).toBe(false);
  expect(cache.getQueryData(restricted)).toBeUndefined();
  expect(host.textContent).not.toContain(key);
  expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(false);
  if (mode === "again") {
    const stale = allow;
    await act(async () => Socket.current.send("resync", "history-gap"));
    await act(async () => stale("same"));
    expect(host.textContent).not.toContain(key);
  }
  if (fallback) {
    proofReads = [];
    if (mode === "fallbackEpoch") proofEpoch = "b";
    if (mode === "fallbackStale" || mode === "fallbackMissing") proofSeq = mode === "fallbackStale" ? "0" : "";
    else view.source = ["invalid", "unrecognized"].includes(mode) ? mode : "unreadable";
    view.writable = false;
  }
  if (mode === "otherVault") view.vaultId = "other";
  if (mode === "readOnly") view.writable = false;
  if (mode === "conflict") view.board = { ...board, revision: "new" };
  if (mode === "revoked") await act(async () => Socket.current.send("knowledge.policyChanged"));
  await act(async () => {
    complete(view);
    allow(mode === "changed" ? "changed" : mode === "offline" ? "offline" : "same");
  });
  await tick();
  if (fallback) {
    expect(proofReads.slice(0, 2)).toEqual(["catalog:1", "board:1"]);
    expect(controller.draft).toBeUndefined();
    if (mode === "fallbackEpoch") {
      expect(controller.locked).toBe(false);
      expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
      return;
    }
    expect(controller.locked).toBe(true);
    expect(controller.notice?.action).toBe("verify");
    expect(cache.getQueryData(restricted)).toBeUndefined();
    expect(host.textContent).not.toContain(key);
    expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(false);
    expect(writes).toHaveLength(mode === "accepted" ? 1 : 0);
    if (mode === "fallbackPolicy") await act(async () => Socket.current.send("knowledge.policyChanged"));
    proofSeq = undefined;
    view.source = "stored";
    view.writable = true;
    if (mode === "fallbackConflict") view.board = { ...board, revision: "new" };
    verify = async () => "same";
    await act(async () => {
      await controller.checkLatest();
    });
    await tick();
    if (mode === "fallbackPolicy") {
      expect(controller.draft).toBeUndefined();
      expect(controller.locked).toBe(false);
      return;
    }
    expect(controller.draft).toMatchObject({ requestId: key, base: board, board: edited });
    if (mode === "fallbackConflict") expect(controller.notice?.action).toBe("compare");
    if (mode === "accepted") {
      expect(lookups).toHaveLength(1);
      for (const response of [
        { ok: false, error: { code: "NOT_FOUND", message: "未找到" } },
        {
          ok: true,
          data: {
            ...accepted,
            operationId: "b1b26053-c7ea-4361-8550-19b6b920d65e",
            state: "completed",
            result: { ok: true, data: view },
          },
        },
        { ok: true, data: accepted },
      ]) {
        receipt = response;
        await act(async () => {
          await controller.checkLatest();
        });
        expect(controller.locked).toBe(true);
        expect(controller.retry).toBe(false);
        expect(controller.draft?.requestId).toBe(key);
      }
      view.board = { ...edited, revision: "new" };
      receipt = { ok: true, data: { ...accepted, state: "completed", result: { ok: true, data: view } } };
      await act(async () => {
        await controller.checkLatest();
      });
      await tick();
      expect(controller.draft).toBeUndefined();
      expect(controller.snapshot.data?.board.revision).toBe("new");
      expect(lookups).toEqual(Array(5).fill({ capability: "home.dashboard.update", intentKey: key }));
      expect(writes).toEqual([key]);
      return;
    }
  }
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
    expect(controller.locked).toBe(false);
    expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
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
});

test.each(["draft", "operation"])("完整首页未读到原件时拒绝离开，手动核验后恢复 %s", async (mode) => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
  const board = defaultDashboardBoard();
  board.instances = [{ instanceId: "habit", widgetType: "widget:kernel:habits", config: {}, hidden: false }];
  board.layout = [{ instanceId: "habit", x: 0, y: 0, w: 3, h: 2 }];
  registry.setEnabledPlugins([]);
  const operationId = "1ab90e11-4dfc-4d71-b2ae-578f92550dc0";
  const view = { vaultId: "v", writable: true, board, source: "stored" };
  let unavailable = false;
  respond = (name) => {
    if (name === "home.dashboard.get")
      return unavailable ? { ...view, source: "unreadable", writable: false, board: defaultDashboardBoard() } : view;
    if (name === "home.dashboard.update")
      throw new CapabilityError("INTERNAL", "回执丢失", { outcome: "unknown", operationId });
  };
  await mount((props) => <HomeModule ui={ui} registry={registry} {...props} />);
  await tick();
  const checkbox = () => host.querySelector<HTMLInputElement>('[data-instance-id="habit"] label input[type=checkbox]')!;
  await click(host.querySelector<HTMLButtonElement>('[data-testid="home-customize"]')!);
  await click(checkbox());
  expect(checkbox().checked).toBe(true);
  if (mode === "operation") await click(button("保存布局"));
  expect(writes).toHaveLength(mode === "operation" ? 1 : 0);
  let checks = 0;
  verify = async () => {
    checks++;
    unavailable = true;
    return "same";
  };
  await act(async () => {
    Socket.current.close();
    await vi.advanceTimersByTimeAsync(1200);
    Socket.current.onopen?.();
    Socket.current.send("resync", "history-gap");
  });
  await tick();
  expect(checkbox()).toBeNull();
  expect(button("核对已提交布局")).toBeDefined();
  expect(button("核对已提交布局").disabled).toBe(false);
  await visit("settings");
  expect(ui.getState().activeModule).toBe("home");
  await click(button("核对已提交布局"));
  await tick();
  expect(checkbox()).toBeNull();
  verify = async () => {
    checks++;
    unavailable = false;
    return "same";
  };
  await click(button("核对已提交布局"));
  await tick();
  expect(checks).toBe(3);
  expect(checkbox().checked).toBe(true);
  expect(lookups).toHaveLength(0);
  if (mode === "operation") {
    expect(intentKeys).toEqual([undefined]);
    view.board = { ...board, instances: board.instances.map((x) => ({ ...x, hidden: true })), revision: "new" };
    receipt = {
      ok: true,
      data: { capability: "home.dashboard.update", operationId, state: "completed", result: { ok: true, data: view } },
    };
    await click(button("核对已提交布局"));
    await tick();
    expect(lookups).toEqual([{ operationId }]);
    expect(checkbox()).toBeNull();
    expect(host.textContent).toContain("已核对原操作");
  }
  expect(writes).toHaveLength(mode === "operation" ? 1 : 0);
});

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
    Socket.current.close();
    await vi.advanceTimersByTimeAsync(1000);
    Socket.current.onopen?.();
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
  await act(async () => Socket.current.send("resync"));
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

test.each(["vault", "window"] as const)(
  "完整首页先同意%s退出，后续参与者等待时的新布局草稿使原许可失效",
  async (reason) => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
    const board = defaultDashboardBoard();
    board.instances = [{ instanceId: "habit", widgetType: "widget:kernel:habits", config: {}, hidden: false }];
    board.layout = [{ instanceId: "habit", x: 0, y: 0, w: 3, h: 2 }];
    registry.setEnabledPlugins([]);
    let stored = board;
    respond = (name) => {
      if (name === "home.dashboard.update") {
        stored = {
          ...board,
          revision: "saved-late-layout",
          instances: board.instances.map((item) => ({ ...item, hidden: true })),
        };
      }
      if (name === "home.dashboard.get" || name === "home.dashboard.update")
        return { vaultId: "v", writable: true, board: stored, source: "stored" };
    };
    await mount((props) => <HomeModule ui={ui} registry={registry} {...props} />);
    await tick();
    let decide!: (allowed: boolean) => void;
    const choice = new Promise<boolean>((resolve) => {
      decide = resolve;
    });
    const later = vi.fn((request: ExitRequest) => request.waitForUser(choice));
    const unregister = registerExitParticipant(later);
    try {
      const exit = () => checkExitParticipants({ ...localExitRequest("vault"), reason });
      let pending!: Promise<boolean>;
      await act(() => {
        pending = exit();
      });
      await tick();
      expect(later).toHaveBeenCalledOnce();
      await click(host.querySelector<HTMLButtonElement>('[data-testid="home-customize"]')!);
      const checkbox = () =>
        host.querySelector<HTMLInputElement>('[data-instance-id="habit"] label input[type=checkbox]')!;
      expect(checkbox().checked).toBe(false);
      await click(checkbox());
      expect(checkbox().checked).toBe(true);
      await act(async () => {
        decide(true);
        expect(await pending).toBe(false);
      });
      expect(ui.getState().activeModule).toBe("home");
      expect(checkbox().checked).toBe(true);
      expect(writes).toHaveLength(0);
      expect(later).toHaveBeenCalledOnce();
      unregister();
      // Only an explicit save of the newer actual layout can release this gate.
      await click(button("保存布局"));
      await tick();
      expect(writes).toHaveLength(1);
      expect(inputs[0]).toMatchObject({
        baseRevision: board.revision,
        instances: [{ instanceId: "habit", hidden: true }],
      });
      expect(host.querySelector('[data-instance-id="habit"] label input[type=checkbox]')).toBeNull();
      await act(async () => expect(await exit()).toBe(true));
      expect(writes).toHaveLength(1);
    } finally {
      decide(false);
      unregister();
    }
  },
);
