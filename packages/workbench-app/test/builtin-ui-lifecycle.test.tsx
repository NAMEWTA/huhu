// @vitest-environment jsdom
import { builtinPluginMeta } from "@huhu/contracts/builtin-plugin-meta";
import { contributions } from "@huhu/plugin-homecli/ui";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { builtinUiModule, BuiltinUiRegistry } from "../src/builtin-ui-registry.js";

function fixture() {
  const registry = new BuiltinUiRegistry();
  const stream = new EventTarget();
  const release: string[] = [];
  let unread = 0;
  const source = { ...contributions, modules: contributions.modules.map((module) => ({ ...module, badge: () => unread })) };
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
  return { registry, load, entry, source, unregister, release, notify: () => stream.dispatchEvent(new Event("message")), count: () => unread };
}

test("HomeCLI keeps its contributions and one live badge subscription through concurrent loads, disable and unregister", async () => {
  const { registry, load, release, unregister, notify, count } = fixture();
  const snapshot = registry.getSnapshot();
  expect(snapshot.commands.map(({ id }) => id)).toEqual(["homecli.search", "homecli.history", "homecli.files", "homecli.changes", "homecli.commands"]);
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

test.each(["resolve", "reject"] as const)("a late import (%s) cannot publish into a re-enabled or unregistered scope", async (outcome) => {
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
});

test("the last connection releases first and a throwing release cannot keep commands or listeners live", () => {
  const { registry, entry, release, notify, count } = fixture();
  registry.registerBuiltin({
    ...entry,
    id: "dependent",
    contributions: {},
    connect(defer) {
      defer(() => release.push("dependent"));
      defer(() => {
        throw new Error("close failed");
      });
    },
  });
  registry.setEnabledPlugins(["homecli", "dependent"]);
  expect(() => registry.setEnabledPlugins("pending")).toThrow(AggregateError);
  expect(release).toEqual(["dependent", "listener", "connection"]);
  notify();
  expect(count()).toBe(0);
  expect(registry.getSnapshot()).toMatchObject({ pluginsPending: true, modules: [], commands: [], settingsPages: [], homeWidgets: [] });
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
