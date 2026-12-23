// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import {
  SettingsSchema,
  mergeSettings,
  type AppearanceDensity,
  type DesktopWorkbenchEndpoint,
  type Settings,
} from "@huhu/contracts";
import { MotionProvider, appearanceController } from "@huhu/ui";
import { QueryClient, QueryClientProvider, defaultScheduler, notifyManager } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SettingsPagesContext, type SettingsPageContribution } from "../src/contributions.js";
import { invalidateForEvent, queryKey } from "../src/engine-client/query.js";
import { AppearancePage } from "../src/settings/AppearancePage.js";
import { t } from "../src/i18n/zh-CN.js";
import { ThemeToggle } from "../src/shell/ShellBars.js";
import { SettingsModule } from "../src/settings/SettingsModule.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const fixtures = vi.hoisted(() => ({
  persisted: new Map<string, Settings>(),
  read: vi.fn<(vaultId: string) => Promise<Settings>>(),
  write: vi.fn<(vaultId: string, patch: unknown) => Promise<Settings>>(),
  engine: {
    vaultId: "a",
    endpoint: {
      baseUrl: "http://appearance.test",
      vaultId: "a",
      host: { kind: "desktop", token: "fixture" },
    } satisfies DesktopWorkbenchEndpoint,
    call: vi.fn<(capability: string, input: { patch: unknown }) => Promise<Settings>>(),
  },
}));

vi.mock("../src/engine-client/react.js", async (importOriginal) => {
  const { useQuery, useQueryClient } = await import("@tanstack/react-query");
  return {
    ...(await importOriginal<typeof import("../src/engine-client/react.js")>()),
    useEngine: () => fixtures.engine,
    useCapability: (name: string, input: unknown) =>
      useQuery({
        queryKey: queryKey(fixtures.engine.vaultId, name, input),
        queryFn: () => fixtures.read(fixtures.engine.vaultId),
      }),
    useQueryClient,
  };
});

const pages: SettingsPageContribution[] = [
  { id: "appearance", plugin: "kernel", title: "外观", icon: null, order: 10, component: AppearancePage },
];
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
            <ThemeToggle />
            <SettingsModule section="appearance" onSection={() => undefined} />
          </MotionProvider>
        </SettingsPagesContext.Provider>
      </QueryClientProvider>,
    ),
  );
}

const densityTab = (density: AppearanceDensity) =>
  [
    ...container.querySelectorAll<HTMLButtonElement>(
      `[role="tablist"][aria-label="${t.settings.density}"] [role="tab"]`,
    ),
  ].find((button) => button.textContent?.trim() === t.settings.densityOptions[density])!;
const selected = (button: HTMLButtonElement) => button.getAttribute("aria-selected") === "true";
const status = () => container.querySelector('[role="status"].shell-appearance-density-status')?.textContent;
const appliedDensity = () => document.documentElement.dataset["density"];

async function choose(density: AppearanceDensity) {
  await act(async () => {
    densityTab(density).focus();
    densityTab(density).click();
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

test("四张预览随系统明暗更新，显式模式和当前焦点不受系统切换影响", async () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", () => media);
  fixtures.write.mockImplementation(async (vault, patch) => persist(vault, patch));
  await mount();
  const samples = () => [...container.querySelectorAll<HTMLElement>('[aria-hidden="true"][data-theme]')];
  expect(samples().map((sample) => sample.dataset["theme"])).toEqual(["claude", "apple", "notion", "vercel"]);
  const card = container.querySelector<HTMLButtonElement>('[data-testid="theme-apple"]')!;
  card.focus();
  await act(async () => card.click());
  expect(card.getAttribute("aria-pressed")).toBe("true");
  const changeMode = (dark: boolean) =>
    act(() => {
      media.matches = dark;
      media.dispatchEvent(new Event("change"));
    });
  await changeMode(true);
  expect(samples().map((sample) => sample.dataset["mode"])).toEqual(Array(4).fill("dark"));
  expect(document.activeElement).toBe(card);
  const light = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
    (tab) => tab.textContent?.trim() === t.settings.modeLight,
  )!;
  await act(async () => light.click());
  await changeMode(false);
  await changeMode(true);
  expect(samples().map((sample) => sample.dataset["mode"])).toEqual(Array(4).fill("light"));
  expect(fixtures.persisted.get("a")?.appearance).toMatchObject({ theme: "apple", mode: "light" });
  expect(fixtures.write).toHaveBeenCalledTimes(2);
});

test("写入失败回到已保存档位，保持焦点并提示原因，重试成功后应用", async () => {
  fixtures.write
    .mockRejectedValueOnce(new Error("当前 Vault 只读"))
    .mockImplementation(async (vault, patch) => persist(vault, patch));
  await mount();
  expect(selected(densityTab("default"))).toBe(true);
  await choose("touch");
  expect(status()).toContain("当前 Vault 只读");
  expect(selected(densityTab("default"))).toBe(true);
  expect(appliedDensity()).toBe("default");
  expect(document.activeElement).toBe(densityTab("touch"));

  await choose("touch");
  expect(status()).toBe("已保存设置。");
  expect(selected(densityTab("touch"))).toBe(true);
  expect(appliedDensity()).toBe("touch");
  expect(fixtures.persisted.get("a")?.appearance.density).toBe("touch");
});

test("保存回执赶上设置刷新时，保留正在操作的单选和焦点", async () => {
  const write = deferredSettings();
  const read = deferredSettings();
  fixtures.write.mockReturnValueOnce(write.promise);
  fixtures.read.mockReturnValue(read.promise);
  await mount();
  const compact = densityTab("compact");
  await choose("compact");
  await act(async () => {
    void invalidateForEvent(queries, "a", {
      type: "entity.changed",
      payload: { kind: "settings", id: "settings", op: "updated" },
    });
  });
  expect(fixtures.read).toHaveBeenCalled();
  const saved = persist("a", { appearance: { density: "compact" } });
  try {
    await act(async () => write.resolve(saved));
    expect(densityTab("compact")).toBe(compact);
    expect(document.activeElement).toBe(compact);
    expect(selected(compact)).toBe(true);
  } finally {
    await act(async () => read.resolve(saved));
  }
  expect(document.activeElement).toBe(compact);
});

const themeButton = () => container.querySelector<HTMLButtonElement>('[data-testid="theme-toggle"]')!;
const clickTheme = () => act(() => themeButton().click());

test("明暗连按立即预览，合并等待中的选择，迟到的回执不覆盖最后一次点击", async () => {
  const first = deferredSettings();
  const second = deferredSettings();
  fixtures.write.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  await mount();
  themeButton().focus();
  await clickTheme();
  expect(themeButton().title).toBe("切换到浅色");
  await clickTheme();
  await clickTheme();
  await clickTheme();
  expect(themeButton().title).toBe("切换到深色");
  expect(document.documentElement.dataset["mode"]).toBe("light");
  expect(fixtures.write).toHaveBeenCalledExactlyOnceWith("a", { appearance: { mode: "dark" } });
  await act(async () => first.resolve(persist("a", { appearance: { mode: "dark" } })));
  expect(document.documentElement.dataset["mode"]).toBe("light");
  expect(fixtures.write).toHaveBeenLastCalledWith("a", { appearance: { mode: "light" } });
  await act(async () => second.resolve(persist("a", { appearance: { mode: "light" } })));
  expect(fixtures.write).toHaveBeenCalledTimes(2);
  expect(fixtures.persisted.get("a")?.appearance.mode).toBe("light");
  expect(document.activeElement).toBe(themeButton());
});

test("末次明暗保存失败时恢复已写入的模式，重试仍可切换", async () => {
  const first = deferredSettings();
  fixtures.write
    .mockReturnValueOnce(first.promise)
    .mockRejectedValueOnce(new Error("无法写入"))
    .mockImplementation(async (vault, patch) => persist(vault, patch));
  await mount();
  await clickTheme();
  await clickTheme();
  await act(async () => first.resolve(persist("a", { appearance: { mode: "dark" } })));
  expect(themeButton().getAttribute("aria-pressed")).toBe("true");
  expect(document.documentElement.dataset["mode"]).toBe("dark");
  await clickTheme();
  expect(fixtures.persisted.get("a")?.appearance.mode).toBe("light");
  expect(document.documentElement.dataset["mode"]).toBe("light");
});

test("切换资料库后明暗按钮可立即操作，前一个资料库的回执不影响当前模式", async () => {
  const first = deferredSettings();
  fixtures.write.mockReturnValueOnce(first.promise).mockImplementation(async (vault, patch) => persist(vault, patch));
  await mount();
  await clickTheme();
  fixtures.persisted.set("b", defaults);
  queries.setQueryData(queryKey("b", "settings.get", {}), defaults);
  switchEngine("b");
  await act(() => appearanceController().set({ ...defaults.appearance, mode: "dark" }));
  await mount();
  await clickTheme();
  await act(async () => first.resolve(persist("a", { appearance: { mode: "dark" } })));
  expect(themeButton().getAttribute("aria-pressed")).toBe("false");
  expect(fixtures.persisted.get("b")?.appearance.mode).toBe("light");
  expect(document.documentElement.dataset["mode"]).toBe("light");
});

test("快速改选会按顺序写入，中途成功回执不覆盖更新的选项", async () => {
  const first = deferredSettings();
  const second = deferredSettings();
  fixtures.write.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  await mount();
  await choose("compact");
  await choose("touch");
  expect(fixtures.write.mock.calls).toEqual([["a", { appearance: { density: "compact" } }]]);
  expect(selected(densityTab("touch"))).toBe(true);
  expect(appliedDensity()).toBe("default");

  await act(async () => first.resolve(persist("a", { appearance: { density: "compact" } })));
  expect(fixtures.write).toHaveBeenLastCalledWith("a", { appearance: { density: "touch" } });
  expect(selected(densityTab("touch"))).toBe(true);
  expect(appliedDensity()).toBe("default");

  await act(async () => second.resolve(persist("a", { appearance: { density: "touch" } })));
  expect(selected(densityTab("touch"))).toBe(true);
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
  expect(selected(densityTab("compact"))).toBe(true);
  expect(appliedDensity()).toBe("compact");
  expect(document.activeElement).toBe(densityTab("touch"));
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
  expect(selected(densityTab("compact"))).toBe(true);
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

test("指针拖动实时预览，释放后只保存一次，失败回到已保存的字号", async () => {
  const write = deferredSettings();
  fixtures.write.mockReturnValueOnce(write.promise).mockRejectedValueOnce(new Error("字号无法保存"));
  await mount();
  const slider = container.querySelector<HTMLInputElement>('input[aria-label="界面字号"]')!;
  const setRange = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  const dragTo = (value: number) => {
    setRange.call(slider, String(value));
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const preview = () => document.documentElement.style.getPropertyValue("--font-size");

  await act(() => {
    slider.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    dragTo(15);
    dragTo(17);
  });
  expect(preview()).toBe("17px");
  expect(fixtures.write).not.toHaveBeenCalled();

  await act(async () => slider.dispatchEvent(new MouseEvent("pointerup", { bubbles: true })));
  expect(fixtures.write).toHaveBeenCalledExactlyOnceWith("a", { appearance: { fontSize: 17 } });
  await act(async () => write.resolve(persist("a", { appearance: { fontSize: 17 } })));
  await act(async () => {
    slider.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    dragTo(18);
    slider.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
  });
  expect(fixtures.write).toHaveBeenCalledTimes(2);
  expect(preview()).toBe("17px");
  expect(slider.value).toBe("17");
});

test("指针取消会恢复导航宽度，不会保存预览值", async () => {
  await mount();
  const slider = container.querySelector<HTMLInputElement>('input[aria-label="导航栏宽度"]')!;
  const setRange = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  const preview = () => document.documentElement.style.getPropertyValue("--sidebar-w");
  await act(() => {
    slider.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    setRange.call(slider, "268");
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(preview()).toBe("268px");
  await act(() => {
    slider.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
  });
  expect(preview()).toBe("220px");
  expect(slider.value).toBe("220");
  expect(fixtures.write).not.toHaveBeenCalled();
});
