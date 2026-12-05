// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { SettingsSchema, mergeSettings, type AppearanceDensity, type DesktopWorkbenchEndpoint, type Settings } from "@huhu/contracts";
import { MotionProvider, appearanceController } from "@huhu/ui";
import { QueryClient, QueryClientProvider, defaultScheduler, notifyManager } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SettingsPagesContext, type SettingsPageContribution } from "../src/contributions.js";
import { invalidateForEvent, queryKey } from "../src/engine-client/query.js";
import { AppearancePage } from "../src/settings/AppearancePage.js";
import { SettingsModule } from "../src/settings/SettingsModule.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const fixtures = vi.hoisted(() => ({
  persisted: new Map<string, Settings>(),
  read: vi.fn<(vaultId: string) => Promise<Settings>>(),
  write: vi.fn<(vaultId: string, patch: unknown) => Promise<Settings>>(),
  engine: {
    vaultId: "a",
    endpoint: { baseUrl: "http://appearance.test", vaultId: "a", host: { kind: "desktop", token: "fixture" } } satisfies DesktopWorkbenchEndpoint,
    call: vi.fn<(capability: string, input: { patch: unknown }) => Promise<Settings>>(),
  },
}));

vi.mock("../src/engine-client/react.js", async () => {
  const { useQuery, useQueryClient } = await import("@tanstack/react-query");
  return {
    useEngine: () => fixtures.engine,
    useCapability: (name: string, input: unknown) => useQuery({ queryKey: queryKey(fixtures.engine.vaultId, name, input), queryFn: () => fixtures.read(fixtures.engine.vaultId) }),
    useQueryClient,
  };
});

const pages: SettingsPageContribution[] = [{ id: "appearance", plugin: "kernel", title: "外观", icon: null, order: 10, component: AppearancePage }];
const defaults = SettingsSchema.parse({});
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let queries: QueryClient;
let releaseVaultAppearance: (() => void) | undefined;

function switchEngine(vaultId: string) {
  const endpoint = { ...fixtures.engine.endpoint, vaultId };
  fixtures.engine = { vaultId, endpoint, call: vi.fn((_name, { patch }) => fixtures.write(vaultId, patch)) };
  releaseVaultAppearance?.();
  releaseVaultAppearance = appearanceController().bindVault(endpoint);
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  notifyManager.setScheduler(queueMicrotask);
  fixtures.persisted.clear();
  fixtures.persisted.set("a", defaults);
  fixtures.read.mockReset().mockImplementation(async (vault) => fixtures.persisted.get(vault)!);
  fixtures.write.mockReset();
  switchEngine("a");
  queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queries.setQueryData(queryKey("a", "settings.get", {}), defaults);
  appearanceController().set(defaults.appearance);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  releaseVaultAppearance?.();
  releaseVaultAppearance = undefined;
  queries.clear();
  notifyManager.setScheduler(defaultScheduler);
  container.remove();
  vi.unstubAllGlobals();
});

function mount() {
  return act(() =>
    root.render(
      <QueryClientProvider client={queries}>
        <SettingsPagesContext.Provider value={pages}>
          <MotionProvider preference="reduced">
            <SettingsModule section="appearance" onSection={() => undefined} />
          </MotionProvider>
        </SettingsPagesContext.Provider>
      </QueryClientProvider>,
    ),
  );
}

const radio = (density: AppearanceDensity) => container.querySelector<HTMLInputElement>(`input[type="radio"][value="${density}"]`)!;
const status = () => container.querySelector('[role="status"].shell-appearance-density-status')?.textContent;
const appliedDensity = () => document.documentElement.dataset["density"];

async function choose(density: AppearanceDensity) {
  await act(async () => {
    radio(density).focus();
    radio(density).click();
  });
}

function persist(vaultId: string, patch: unknown) {
  const next = mergeSettings(fixtures.persisted.get(vaultId)!, patch);
  fixtures.persisted.set(vaultId, next);
  return next;
}

function deferredSettings() {
  let resolve!: (value: Settings) => void;
  const promise = new Promise<Settings>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("写入失败回到已保存档位，保持焦点并提示原因，重试成功后应用", async () => {
  fixtures.write.mockRejectedValueOnce(new Error("当前 Vault 只读")).mockImplementation(async (vault, patch) => persist(vault, patch));
  await mount();
  expect(radio("default").checked).toBe(true);
  await choose("touch");
  expect(status()).toContain("当前 Vault 只读");
  expect(radio("default").checked).toBe(true);
  expect(appliedDensity()).toBe("default");
  expect(document.activeElement).toBe(radio("touch"));

  await choose("touch");
  expect(status()).toBe("已保存设置。");
  expect(radio("touch").checked).toBe(true);
  expect(appliedDensity()).toBe("touch");
  expect(fixtures.persisted.get("a")?.appearance.density).toBe("touch");
});

test("保存回执赶上设置刷新时，保留正在操作的单选和焦点", async () => {
  const write = deferredSettings();
  const read = deferredSettings();
  fixtures.write.mockReturnValueOnce(write.promise);
  fixtures.read.mockReturnValue(read.promise);
  await mount();
  const compact = radio("compact");
  await choose("compact");
  await act(async () => {
    void invalidateForEvent(queries, "a", { type: "entity.changed", payload: { kind: "settings", id: "settings", op: "updated" } });
  });
  expect(fixtures.read).toHaveBeenCalled();
  const saved = persist("a", { appearance: { density: "compact" } });
  try {
    await act(async () => write.resolve(saved));
    expect(radio("compact")).toBe(compact);
    expect(document.activeElement).toBe(compact);
    expect(compact.checked).toBe(true);
  } finally {
    await act(async () => read.resolve(saved));
  }
  expect(document.activeElement).toBe(compact);
});

test("快速改选会按顺序写入，中途成功回执不覆盖更新的选项", async () => {
  const first = deferredSettings();
  const second = deferredSettings();
  fixtures.write.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  await mount();
  await choose("compact");
  await choose("touch");
  expect(fixtures.write.mock.calls).toEqual([["a", { appearance: { density: "compact" } }]]);
  expect(radio("touch").checked).toBe(true);
  expect(appliedDensity()).toBe("default");

  await act(async () => first.resolve(persist("a", { appearance: { density: "compact" } })));
  expect(fixtures.write).toHaveBeenLastCalledWith("a", { appearance: { density: "touch" } });
  expect(radio("touch").checked).toBe(true);
  expect(appliedDensity()).toBe("default");

  await act(async () => second.resolve(persist("a", { appearance: { density: "touch" } })));
  expect(radio("touch").checked).toBe(true);
  expect(appliedDensity()).toBe("touch");
  expect(fixtures.persisted.get("a")?.appearance.density).toBe("touch");
});

test("连续选择中最后一次失败时，回退到队列中最近一次成功持久化的档位", async () => {
  const first = deferredSettings();
  fixtures.write.mockReturnValueOnce(first.promise).mockRejectedValueOnce(new Error("写入失败"));
  await mount();
  await choose("compact");
  await choose("touch");
  await act(async () => first.resolve(persist("a", { appearance: { density: "compact" } })));

  expect(status()).toContain("写入失败");
  expect(radio("compact").checked).toBe(true);
  expect(appliedDensity()).toBe("compact");
  expect(document.activeElement).toBe(radio("touch"));
});

test("切换 Vault 后忽略先前 Vault 的迟到写回", async () => {
  const previous = deferredSettings();
  fixtures.write.mockReturnValueOnce(previous.promise);
  await mount();
  await choose("touch");

  const other = mergeSettings(defaults, { appearance: { density: "compact" } });
  fixtures.persisted.set("b", other);
  queries.setQueryData(queryKey("b", "settings.get", {}), other);
  switchEngine("b");
  appearanceController().set(other.appearance);
  await mount();

  await act(async () => previous.resolve(persist("a", { appearance: { density: "touch" } })));
  expect(appliedDensity()).toBe("compact");
  expect(radio("compact").checked).toBe(true);
  expect(status()).toBe("");
  expect(fixtures.persisted.get("a")?.appearance.density).toBe("touch");
});

test("离开设置页后，同 Vault 的密度保存仍更新根属性", async () => {
  const write = deferredSettings();
  fixtures.write.mockReturnValueOnce(write.promise);
  await mount();
  await choose("touch");
  await act(() => root.render(null));
  await act(async () => write.resolve(persist("a", { appearance: { density: "touch" } })));
  expect(appliedDensity()).toBe("touch");
});
