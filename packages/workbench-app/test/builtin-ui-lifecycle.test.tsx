// @vitest-environment jsdom
import { builtinPluginMeta } from "@huhu/contracts/builtin-plugin-meta";
import { createHomecliContributions } from "@huhu/plugin-homecli/ui-meta";
import { HomecliModule } from "@huhu/plugin-homecli/ui";
import { HomecliEntryHomeWidget } from "@huhu/plugin-homecli/ui-widget";
import { HomecliSettingsPage } from "@huhu/plugin-homecli/ui-settings";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { builtinUiModule } from "../src/builtin-ui-module.js";
import { BuiltinUiRegistry } from "../src/builtin-ui-registry.js";

const contributions = createHomecliContributions(
  undefined,
  { HomecliModule, HomecliEntryHomeWidget, HomecliSettingsPage },
  () => () => true,
);

function fixture() {
  const registry = new BuiltinUiRegistry();
  const stream = new EventTarget();
  const release: string[] = [];
  let unread = 0;
  const source = {
    ...contributions,
    modules: contributions.modules.map((module) => ({ ...module, badge: () => unread })),
  };
  const load = vi.fn(async () => source);
  const entry = builtinUiModule(builtinPluginMeta.homecli, source, load, (ui) => ui);
  const receive = () => unread++;
  const unregister = registry.registerBuiltin({
    ...entry,
    connect(defer) {
      defer(() => release.push("connection"));
      stream.addEventListener("message", receive);
      defer(() => {
        stream.removeEventListener("message", receive);
        release.push("listener");
      });
    },
  });
  registry.setEnabledPlugins(["homecli"]);
  return {
    registry,
    load,
    entry,
    source,
    unregister,
    release,
    notify: () => stream.dispatchEvent(new Event("message")),
    count: () => unread,
  };
}

test("HomeCLI keeps its contributions and one live badge subscription through concurrent loads, disable and unregister", async () => {
  const { registry, load, release, unregister, notify, count } = fixture();
  const snapshot = registry.getSnapshot();
  expect(snapshot.commands.map(({ id }) => id)).toEqual([
    "homecli.search",
    "homecli.history",
    "homecli.files",
    "homecli.changes",
    "homecli.commands",
  ]);
  expect(snapshot.homeWidgets.map(({ id }) => id)).toEqual(["entry"]);
  expect(snapshot.settingsPages.map(({ id }) => id)).toEqual(["homecli"]);
  notify();
  const first = registry.load("homecli");
  expect(registry.load("homecli")).toBe(first);
  registry.setEnabledPlugins(["homecli"]);
  notify();
  expect(snapshot.modules[0]?.badge?.()).toBe(2);
  expect((await first)?.default).toBe(contributions.modules[0]?.component);
  expect(registry.load("homecli")).toBe(first);
  expect(load).toHaveBeenCalledTimes(1);
  registry.setEnabledPlugins([]);
  notify();
  expect(count()).toBe(2);
  expect(registry.getSnapshot()).toMatchObject({ modules: [], commands: [], settingsPages: [], homeWidgets: [] });
  expect(release).toEqual(["listener", "connection"]);
  registry.setEnabledPlugins(["homecli"]);
  notify();
  expect(count()).toBe(3);
  unregister();
  unregister();
  notify();
  expect(count()).toBe(3);
  expect(release).toEqual(["listener", "connection", "listener", "connection"]);
  expect(registry.getSnapshot()).toMatchObject({ modules: [], commands: [], settingsPages: [], homeWidgets: [] });
  expect(registry.hasModule("homecli")).toBe(false);
  expect(await registry.load("homecli")).toBeUndefined();
});

test("a module missing from the named contribution renders a working retry without losing notifications", async () => {
  const { registry, load, entry, source, unregister, notify, count } = fixture();
  const other = { ...source.modules[0]!, id: "other", component: () => <></> };
  load.mockResolvedValueOnce({ ...source, modules: [other] });
  load.mockResolvedValueOnce({ ...source, modules: [other, ...source.modules] });
  const failure = registry.load("homecli");
  await expect(failure).rejects.toThrow("Builtin module 'homecli' missing in @huhu/plugin-homecli/ui");
  const container = document.createElement("div");
  const root = createRoot(container);
  const retry = vi.fn(() => registry.load("homecli"));
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    const view = await failure.then(
      () => null,
      (error: unknown) => entry.renderLoadError(error, retry),
    );
    await act(() => root.render(view));
    notify();
    expect(container.textContent).toContain("重试");
    container.querySelector("button")!.click();
    expect((await retry.mock.results[0]?.value)?.default).toBe(contributions.modules[0]?.component);
    expect(load).toHaveBeenCalledTimes(2);
    expect(count()).toBe(1);
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
    unregister();
  }
});

test.each(["resolve", "reject"] as const)(
  "a late import (%s) cannot publish into a re-enabled or unregistered scope",
  async (outcome) => {
    const { registry, load, source, notify, count } = fixture();
    let resolve!: (value: typeof source) => void;
    let reject!: (error: Error) => void;
    load.mockReturnValueOnce(
      new Promise<typeof source>((accept, fail) => {
        resolve = accept;
        reject = fail;
      }),
    );
    const first = registry.load("homecli");
    registry.setEnabledPlugins("pending");
    registry.setEnabledPlugins(["homecli"]);
    const second = registry.load("homecli");
    if (outcome === "resolve") resolve(source);
    else reject(new Error("stale failure"));
    expect(await first).toBeUndefined();
    expect((await second)?.default).toBe(contributions.modules[0]?.component);
    expect(registry.load("homecli")).toBe(second);
    registry.removePlugin("homecli");
    notify();
    expect(count()).toBe(0);
    expect(registry.hasModule("homecli")).toBe(false);
  },
);

function dependencies() {
  const registry = new BuiltinUiRegistry();
  const events: string[] = [];
  const stream = new EventTarget();
  const receive = vi.fn();
  const entry = builtinUiModule(
    builtinPluginMeta.homecli,
    contributions,
    async () => contributions,
    (ui) => ui,
  );
  const connection = (id: string) => (defer: (release: () => void) => void) => {
    events.push("start " + id);
    const listen = () => receive(id);
    stream.addEventListener("message", listen);
    defer(() => {
      stream.removeEventListener("message", listen);
      events.push("stop " + id);
    });
    if (id === "dependent")
      defer(() => {
        throw new Error("close failed");
      });
  };
  const dependent = {
    ...entry,
    id: "dependent",
    dependsOn: ["homecli"],
    contributions: { commands: [{ id: "dependent.open", plugin: "dependent", title: "Open", run: vi.fn() }] },
    connect: connection("dependent"),
  };
  return {
    registry,
    events,
    receive,
    dependent,
    homecli: { ...entry, connect: connection("homecli") },
    notify: () => stream.dispatchEvent(new Event("message")),
  };
}

test.each(["disable", "pending", "unregister", "remove"] as const)(
  "starts prerequisites first and releases dependents first on %s despite a failing disposer",
  async (action) => {
    const { registry, events, receive, dependent, homecli, notify } = dependencies();
    registry.registerBuiltin(dependent);
    const unregister = registry.registerBuiltin(homecli);
    registry.setEnabledPlugins(["dependent", "homecli"]);
    expect(events).toEqual(["start homecli", "start dependent"]);
    expect(registry.getSnapshot().commands).toHaveLength(6);
    notify();
    expect(receive.mock.calls).toEqual([["homecli"], ["dependent"]]);
    const loading = registry.load("dependent");
    expect(() => {
      if (action === "remove") registry.removePlugin("homecli");
      else if (action === "unregister") unregister();
      else registry.setEnabledPlugins(action === "pending" ? "pending" : []);
    }).toThrow(AggregateError);
    expect(events).toEqual(["start homecli", "start dependent", "stop dependent", "stop homecli"]);
    notify();
    expect(receive).toHaveBeenCalledTimes(2);
    expect(await loading).toBeUndefined();
    expect(registry.getSnapshot()).toMatchObject({
      pluginsPending: action === "pending",
      modules: [],
      commands: [],
      settingsPages: [],
      homeWidgets: [],
    });
  },
);

test.each(["unknown", "cycle"] as const)(
  "rejects a graph with a dependency error (%s) before opening any connections",
  (kind) => {
    const { registry, events, dependent, homecli } = dependencies();
    registry.registerBuiltin(dependent);
    if (kind === "cycle") registry.registerBuiltin({ ...homecli, dependsOn: ["dependent"] });
    expect(() => registry.setEnabledPlugins(["dependent", "homecli"])).toThrow(
      kind === "unknown"
        ? "dependent.dependsOn: unknown plugin homecli"
        : "dependsOn: cycle dependent -> homecli -> dependent",
    );
    expect(events).toEqual([]);
    expect(registry.getSnapshot().commands).toEqual([]);
  },
);

test("停用上游只撤销依赖链的待办意图，重新启用不能恢复旧意图", () => {
  const { registry, homecli, dependent } = dependencies();
  const discardPending = vi.fn();
  registry.registerBuiltin({
    ...dependent,
    id: "leaf",
    dependsOn: ["dependent", "bridge"],
    contributions: {},
    discardPending,
  });
  registry.registerBuiltin({ ...dependent, id: "other", dependsOn: [], contributions: {} });
  registry.registerBuiltin(dependent);
  registry.registerBuiltin({ ...dependent, id: "bridge", contributions: {} });
  registry.registerBuiltin(homecli);
  registry.setEnabledPlugins(["leaf", "dependent", "bridge", "homecli", "other"]);
  const capture = (id: string) => registry.captureIntent(id, () => true);
  const leaf = capture("leaf");
  const other = capture("other");
  expect(leaf()).toBe(true);
  expect(registry.observePluginIntentState("homecli", "disabled")).toEqual(["homecli", "dependent", "bridge", "leaf"]);
  expect(discardPending).toHaveBeenCalledOnce();
  expect(leaf()).toBe(false);
  expect(capture("leaf")()).toBe(false);
  expect(other()).toBe(true);
  registry.observePluginIntentState("homecli", "active");
  expect(leaf()).toBe(false);
  expect(capture("leaf")()).toBe(true);
});

test("unregistering and replacing a prerequisite cascades through the selected graph only", () => {
  const { registry, events, receive, dependent, homecli, notify } = dependencies();
  const leaf = {
    ...dependent,
    id: "leaf",
    dependsOn: ["dependent"],
    contributions: {},
    connect(defer: (release: () => void) => void) {
      events.push("start leaf");
      defer(() => events.push("stop leaf"));
    },
  };
  registry.registerBuiltin(leaf);
  registry.registerBuiltin({ ...leaf, id: "disabled" });
  registry.registerBuiltin(dependent);
  const unregister = registry.registerBuiltin(homecli);
  registry.setEnabledPlugins(["leaf", "homecli", "dependent"]);
  expect(events).toEqual(["start homecli", "start dependent", "start leaf"]);
  expect(unregister).toThrow(AggregateError);
  expect(events.splice(3)).toEqual(["stop leaf", "stop dependent", "stop homecli"]);
  notify();
  expect(receive).not.toHaveBeenCalled();
  const replacement = registry.registerBuiltin(homecli);
  unregister();
  expect(events.slice(3)).toEqual(["start homecli", "start dependent", "start leaf"]);
  notify();
  expect(receive.mock.calls).toEqual([["homecli"], ["dependent"]]);
  expect(replacement).toThrow(AggregateError);
});

test("never starts a dependent when its prerequisite is disabled or fails to connect", () => {
  const { registry, dependent, homecli, events } = dependencies();
  registry.registerBuiltin(dependent);
  registry.registerBuiltin({
    ...homecli,
    connect(defer) {
      homecli.connect(defer);
      throw new Error("unavailable");
    },
  });
  registry.setEnabledPlugins(["dependent"]);
  expect(events).toEqual([]);
  expect(registry.getSnapshot().commands).toEqual([]);
  expect(() => registry.setEnabledPlugins(["homecli", "dependent"])).toThrow(AggregateError);
  expect(events).toEqual(["start homecli", "stop homecli"]);
  expect(registry.getSnapshot().commands).toEqual([]);
});

test("unregister during an import invalidates its result and an old disposer cannot remove a new registration", async () => {
  const registry = new BuiltinUiRegistry();
  const entry = builtinUiModule(
    builtinPluginMeta.homecli,
    contributions,
    async () => contributions,
    (ui) => ui,
  );
  const old = registry.registerBuiltin(entry);
  registry.setEnabledPlugins(["homecli"]);
  const late = registry.load("homecli");
  old();
  const replacement = registry.registerBuiltin(entry);
  old();
  expect(await late).toBeUndefined();
  expect((await registry.load("homecli"))?.default).toBe(contributions.modules[0]?.component);
  expect(registry.getSnapshot().commands).toHaveLength(5);
  replacement();
  expect(registry.getSnapshot().commands).toHaveLength(0);
});

test("已捕获的页面意图仅在实际确认停用、撤权或来源切换后失效", () => {
  const { registry, entry } = fixture();
  let current = true;
  const original = registry.captureIntent(entry.id, () => current);
  expect(original()).toBe(true);
  registry.setEnabledPlugins("pending");
  expect(original()).toBe(false);
  registry.setEnabledPlugins([entry.id]);
  expect(original()).toBe(true);
  registry.setEnabledPlugins([]);
  registry.setEnabledPlugins([entry.id]);
  expect(original()).toBe(false);
  const next = registry.captureIntent(entry.id, () => current);
  expect(next()).toBe(true);
  registry.discardPendingIntents();
  expect(next()).toBe(false);
  const final = registry.captureIntent(entry.id, () => current);
  current = false;
  expect(final()).toBe(false);
});
