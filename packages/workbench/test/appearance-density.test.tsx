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
import { CrossfadeSwitch, MotionProvider, appearanceController } from "@huhu/ui";
import { QueryClient, QueryClientProvider, defaultScheduler, notifyManager } from "@tanstack/react-query";
import { Activity, act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SettingsPagesContext, type SettingsPageContribution } from "../src/contributions.js";
import { invalidateForEvent, queryKey } from "../src/engine-client/query.js";
import { ModuleReadsActive } from "../src/engine-client/react.js";
import { AppearancePage } from "../src/settings/AppearancePage.js";
import { RangeField } from "../src/settings/RangeField.js";
import { t } from "../src/i18n/zh-CN.js";
import { DrawerStatus, ShellFooter, ShellStatusBar, ShellStatusScope, ThemeToggle } from "../src/shell/ShellBars.js";
import { createUiStore } from "../src/state/ui-store.js";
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
  const { useContext } = await import("react");
  const actual = await importOriginal<typeof import("../src/engine-client/react.js")>();
  return {
    ...actual,
    useEngine: () => fixtures.engine,
    useCapability: (name: string, input: unknown) =>
      useQuery({
        queryKey: queryKey(fixtures.engine.vaultId, name, input),
        queryFn: () => fixtures.read(fixtures.engine.vaultId),
        enabled: useContext(actual.ModuleReadsActive),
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

test("键盘字号保存期间恢复默认，即使重置回旧 prop，滑块和首帧应用值仍一致", async () => {
  const first = deferredSettings();
  const reset = deferredSettings();
  const read = deferredSettings();
  fixtures.write
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(reset.promise)
    .mockImplementation(async (vault, patch) => persist(vault, patch));
  // No intervening read may expose the first font size before the real
  // queued reset publishes the same default value as the original prop.
  fixtures.read.mockReturnValue(read.promise);
  await mount();
  const slider = container.querySelector<HTMLInputElement>('input[aria-label="界面字号"]')!;
  const resetButton = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent?.trim() === t.settings.reset,
  )!;
  expect(resetButton).toBeTruthy();
  const setRange = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  const keyChange = (next: number) => {
    setRange.call(slider, String(next));
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const applied = () => document.documentElement.style.getPropertyValue("--font-size");

  await act(() => {
    slider.focus();
    slider.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    keyChange(18);
  });
  // Blur is the real keyboard commit path in RangeField.
  await act(async () => slider.blur());
  expect(fixtures.write).toHaveBeenCalledExactlyOnceWith("a", { appearance: { fontSize: 18 } });
  expect(slider.value).toBe("18");
  expect(applied()).toBe("18px");
  await act(() => {
    resetButton.focus();
    resetButton.click();
  });
  expect(fixtures.write).toHaveBeenCalledTimes(1);
  try {
    await act(async () => first.resolve(persist("a", { appearance: { fontSize: 18 } })));
    expect(fixtures.write).toHaveBeenLastCalledWith("a", {
      appearance: SettingsSchema.shape.appearance.parse(undefined),
    });
    await act(async () =>
      reset.resolve(persist("a", { appearance: SettingsSchema.shape.appearance.parse(undefined) })),
    );
    expect(fixtures.persisted.get("a")?.appearance.fontSize).toBe(14);
    expect(applied()).toBe("14px");
  } finally {
    // The originally delayed refresh arrives only after the latest actual
    // durable reset, then the prior RangeField Promise may finish.
    await act(async () => read.resolve(fixtures.persisted.get("a")!));
  }
  expect(slider.value).toBe("14");
  expect(slider.parentElement?.textContent).toContain("14px");
  expect(fixtures.write).toHaveBeenCalledTimes(2);

  fixtures.read.mockImplementation(async (vault) => fixtures.persisted.get(vault)!);
  await act(() => {
    slider.focus();
    keyChange(15);
  });
  await act(async () => slider.blur());
  expect(fixtures.write).toHaveBeenLastCalledWith("a", { appearance: { fontSize: 15 } });
  expect(fixtures.persisted.get("a")?.appearance.fontSize).toBe(15);
  expect(applied()).toBe("15px");
  expect(slider.value).toBe("15");
});

test("成功保存先于父级 controlled prop 渲染时不回跳，发布后使用正常受控值", async () => {
  let resolve!: (saved: boolean) => void;
  const saved = new Promise<boolean>((done) => {
    resolve = done;
  });
  const onCommit = vi.fn(() => saved);
  const onCancel = vi.fn();
  const render = (value: number) =>
    act(() =>
      root.render(
        <RangeField label="独立原生字号" value={value} min={12} max={18} onCommit={onCommit} onCancel={onCancel} />,
      ),
    );
  await render(14);
  const slider = container.querySelector<HTMLInputElement>('input[aria-label="独立原生字号"]')!;
  const setRange = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(() => {
    slider.focus();
    setRange.call(slider, "18");
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => slider.blur());
  expect(onCommit).toHaveBeenCalledExactlyOnceWith(18);
  await act(async () => resolve(true));
  expect(slider.value).toBe("18");
  expect(onCancel).not.toHaveBeenCalled();
  await render(18);
  expect(slider.value).toBe("18");
  await render(16);
  expect(slider.value).toBe("16");
});

test("上次键盘保存的真实持久回执经过第二次拖动时不夺取预览，取消恢复到该回执", async () => {
  const write = deferredSettings();
  fixtures.write.mockReturnValueOnce(write.promise);
  await mount();
  const slider = container.querySelector<HTMLInputElement>('input[aria-label="界面字号"]')!;
  const setRange = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  const change = (next: number) => {
    setRange.call(slider, String(next));
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const applied = () => document.documentElement.style.getPropertyValue("--font-size");
  await act(() => {
    slider.focus();
    change(16);
  });
  await act(async () => slider.blur());
  expect(fixtures.write).toHaveBeenCalledExactlyOnceWith("a", { appearance: { fontSize: 16 } });
  await act(() => {
    slider.focus();
    slider.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    change(18);
  });
  expect(applied()).toBe("18px");
  await act(async () => write.resolve(persist("a", { appearance: { fontSize: 16 } })));
  expect(fixtures.persisted.get("a")?.appearance.fontSize).toBe(16);
  expect(slider.value).toBe("18");
  expect(applied()).toBe("18px");
  expect(document.activeElement).toBe(slider);
  await act(() => slider.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true })));
  expect(slider.value).toBe("16");
  expect(applied()).toBe("16px");
  expect(fixtures.write).toHaveBeenCalledTimes(1);
});

async function mountRetained(kind: "crossfade" | "activity", visible: boolean) {
  const view = (
    <ModuleReadsActive.Provider value={visible}>
      <SettingsModule section="appearance" onSection={() => undefined} />
    </ModuleReadsActive.Provider>
  );
  const layer =
    kind === "crossfade" ? (
      <CrossfadeSwitch
        activeKey={visible ? "settings" : "other"}
        panes={[
          { key: "settings", node: view },
          { key: "other", node: <div>另一工作区</div> },
        ]}
      />
    ) : (
      <Activity mode={visible ? "visible" : "hidden"}>{view}</Activity>
    );
  await act(async () =>
    root.render(
      <QueryClientProvider client={queries}>
        <SettingsPagesContext.Provider value={pages}>
          <MotionProvider preference="reduced">{layer}</MotionProvider>
        </SettingsPagesContext.Provider>
      </QueryClientProvider>,
    ),
  );
}

// Settings uses the first (ordinary inert retained pane) in the actual
// workbench. Activity variants deliberately exercise a real effect disconnect,
// without claiming that Settings currently runs inside Activity in AppShell.
test.each([
  { kind: "crossfade", firstSettledBeforeHide: false },
  { kind: "activity", firstSettledBeforeHide: false },
  { kind: "activity", firstSettledBeforeHide: true },
] as const)(
  "范围写入与重置交错：$kind 保留原DOM，先成功=$firstSettledBeforeHide，重开保持真实持久值并可继续输入",
  async ({ kind, firstSettledBeforeHide }) => {
    const first = deferredSettings();
    const reset = deferredSettings();
    const read = deferredSettings();
    fixtures.write
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(reset.promise)
      .mockImplementation(async (vault, patch) => persist(vault, patch));
    if (!firstSettledBeforeHide) fixtures.read.mockReturnValue(read.promise);
    await mountRetained(kind, true);
    const slider = container.querySelector<HTMLInputElement>('input[aria-label="界面字号"]')!;
    const button = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
      (item) => item.textContent?.trim() === t.settings.reset,
    )!;
    const setRange = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    const change = (next: number) => {
      setRange.call(slider, String(next));
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const applied = () => document.documentElement.style.getPropertyValue("--font-size");
    await act(() => {
      slider.focus();
      change(18);
    });
    await act(async () => slider.blur());
    expect(fixtures.write).toHaveBeenCalledExactlyOnceWith("a", { appearance: { fontSize: 18 } });
    expect(applied()).toBe("18px");
    await act(() => button.click());
    expect(fixtures.write).toHaveBeenCalledTimes(1);

    if (firstSettledBeforeHide) {
      await act(async () => first.resolve(persist("a", { appearance: { fontSize: 18 } })));
      expect(fixtures.write).toHaveBeenCalledTimes(2);
      expect(queries.getQueryData<Settings>(queryKey("a", "settings.get", {}))?.appearance.fontSize).toBe(18);
    }
    await mountRetained(kind, false);
    if (kind === "crossfade") expect(slider.closest("[hidden]")).not.toBeNull();
    if (!firstSettledBeforeHide) {
      await act(async () => first.resolve(persist("a", { appearance: { fontSize: 18 } })));
    }
    expect(fixtures.write).toHaveBeenLastCalledWith("a", {
      appearance: SettingsSchema.shape.appearance.parse(undefined),
    });
    try {
      await act(async () =>
        reset.resolve(persist("a", { appearance: SettingsSchema.shape.appearance.parse(undefined) })),
      );
      expect(fixtures.persisted.get("a")?.appearance.fontSize).toBe(14);
      expect(applied()).toBe("14px");
    } finally {
      await act(async () => read.resolve(fixtures.persisted.get("a")!));
    }
    // Inactive settings reads are invalidated, not replaced by a new hidden-view
    // cache writer. Reveal must use the genuine stored result through settings.get.
    fixtures.read.mockImplementation(async (vault) => fixtures.persisted.get(vault)!);
    const beforeReopenReads = fixtures.read.mock.calls.length;
    await mountRetained(kind, true);
    await act(async () => {
      await Promise.resolve();
    });
    // The actual Activity disconnect case must re-enable/refetch the original
    // repository query; no directly injected query value repairs the slider.
    if (kind === "activity") expect(fixtures.read.mock.calls.length).toBeGreaterThan(beforeReopenReads);
    expect(container.querySelector('input[aria-label="界面字号"]')).toBe(slider);
    expect(slider.value).toBe("14");
    expect(slider.parentElement?.textContent).toContain("14px");
    expect(applied()).toBe("14px");
    expect(fixtures.write).toHaveBeenCalledTimes(2);

    await act(() => {
      slider.focus();
      change(15);
    });
    expect(document.activeElement).toBe(slider);
    await act(async () => slider.blur());
    expect(fixtures.write).toHaveBeenLastCalledWith("a", { appearance: { fontSize: 15 } });
    expect(fixtures.persisted.get("a")?.appearance.fontSize).toBe(15);
    expect(applied()).toBe("15px");
    expect(slider.value).toBe("15");
  },
);

test("同 Vault 新 Engine 身份回接时，旧字号保存不会覆盖当前根值或卡住新输入", async () => {
  const oldWrite = deferredSettings();
  fixtures.write
    .mockReturnValueOnce(oldWrite.promise)
    .mockImplementation(async (vault, patch) => persist(vault, patch));
  await mount();
  const slider = container.querySelector<HTMLInputElement>('input[aria-label="界面字号"]')!;
  const setRange = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  const change = (next: number) => {
    setRange.call(slider, String(next));
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const applied = () => document.documentElement.style.getPropertyValue("--font-size");
  await act(() => {
    slider.focus();
    change(18);
  });
  await act(async () => slider.blur());
  expect(fixtures.write).toHaveBeenCalledExactlyOnceWith("a", { appearance: { fontSize: 18 } });

  // An adversarial retained fixture reuses the test cache but replaces the
  // Engine identity at the same Vault id. Production EngineProvider actually
  // gives each connectionGeneration a separate QueryClient.
  const next = mergeSettings(defaults, { appearance: { fontSize: 16 } });
  fixtures.persisted.set("a", next);
  await act(() => {
    switchEngine("a");
    queries.setQueryData(queryKey("a", "settings.get", {}), next);
    appearanceController().set(next.appearance);
  });
  await mount();
  expect(slider.value).toBe("16");
  expect(applied()).toBe("16px");

  // Only the detached response is released; it cannot modify the replacement
  // fixture's actual persistent settings.
  await act(async () => oldWrite.resolve(mergeSettings(defaults, { appearance: { fontSize: 18 } })));
  expect(fixtures.persisted.get("a")?.appearance.fontSize).toBe(16);
  expect(queries.getQueryData<Settings>(queryKey("a", "settings.get", {}))?.appearance.fontSize).toBe(16);
  expect(slider.value).toBe("16");
  expect(applied()).toBe("16px");
  await act(() => {
    slider.focus();
    change(15);
  });
  await act(async () => slider.blur());
  expect(fixtures.write).toHaveBeenLastCalledWith("a", { appearance: { fontSize: 15 } });
  expect(fixtures.persisted.get("a")?.appearance.fontSize).toBe(15);
  expect(applied()).toBe("15px");
  expect(slider.value).toBe("15");
});

test("A17 系统外观切换使用矢量日月，保存失败恢复跟随系统并保留主题", async () => {
  const original = { ...defaults.appearance, mode: "system" as const };
  appearanceController().set(original);
  fixtures.write.mockRejectedValueOnce(new Error("写入被拒绝"));
  await mount();
  const icon = () => themeButton().querySelector("svg")!;
  expect(icon().getAttribute("stroke-width")).toBe("1.5");
  expect(icon().getAttribute("fill")).toBe("none");
  const initial = icon().innerHTML;
  await act(async () => void themeButton().click());
  expect(appearanceController().get()).toMatchObject({ theme: original.theme, mode: "system" });
  expect(icon().innerHTML).toEqual(initial);
  expect(fixtures.write).toHaveBeenCalledExactlyOnceWith("a", { appearance: { mode: "dark" } });
});

test.each([
  ["active", false, "mcp", "MCP 已关闭"],
  ["active", true, "mcp", "MCP 已开启"],
  ["inactive", false, "plugins", "管理插件未运行"],
  ["inactive", true, "plugins", "MCP 已开启"],
] as const)(
  "A17 MCP %s / %s 的底栏和抽屉共用真实状态与管理入口",
  async (runtimeState, enabled, destination, caption) => {
    const ui = createUiStore({ activeModule: "home", openTabs: ["home"] });
    queries.setQueryData(queryKey("a", "plugins.list", {}), [{ id: "mcp", runtimeState }]);
    queries.setQueryData(queryKey("a", "gateway.get", {}), { mcp: { enabled } });
    queries.setQueryData(queryKey("a", "vault.info", { view: "metadata" }), { readOnly: true });
    await act(() =>
      root.render(
        <QueryClientProvider client={queries}>
          <ShellStatusScope ui={ui}>
            <ShellFooter engineState="ready" readOnly={false}>
              <ShellStatusBar ui={ui} />
            </ShellFooter>
            <DrawerStatus select={(run) => run()} />
          </ShellStatusScope>
        </QueryClientProvider>,
      ),
    );
    const footer = container.querySelector("footer")!;
    expect(footer.textContent).toContain("资料库只读");
    const trigger = footer.querySelector<HTMLButtonElement>('button[aria-label^="MCP "]')!;
    expect(trigger.title).toContain(caption);
    if (runtimeState === "active" && !enabled) expect(trigger.textContent).toBe("");
    else expect(trigger.textContent).toContain(caption);
    await act(() => trigger.click());
    expect(ui.getState().activeModule).toBe(destination);
    ui.getState().openModule("home");
    const drawer = container.querySelector<HTMLButtonElement>('[data-shell-rail-item][aria-label^="MCP "]')!;
    expect(drawer.title).toBe(trigger.title);
    await act(() => drawer.click());
    expect(ui.getState().activeModule).toBe(destination);
  },
);
