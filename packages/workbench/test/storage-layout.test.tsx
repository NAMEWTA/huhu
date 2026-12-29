// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { SettingsSchema, mergeSettings, type Settings } from "@huhu/contracts";
import { MotionProvider, appearanceController } from "@huhu/ui";
import { QueryClient, QueryClientProvider, defaultScheduler, notifyManager } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SettingsPagesContext, type ModuleProtection, type SettingsPageContribution } from "../src/contributions.js";
import { queryKey } from "../src/engine-client/query.js";
import { SettingsModule } from "../src/settings/SettingsModule.js";
import { StoragePage } from "../src/settings/StoragePage.js";
import { DateTimePage } from "../src/settings/DateTimePage.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };

const fixture = vi.hoisted(() => ({
  engine: {
    vaultId: "a",
    endpoint: { baseUrl: "http://storage.test", vaultId: "a", host: { kind: "desktop" as const, token: "fixture" } },
    call: vi.fn<(capability: string, input: { patch?: unknown }) => Promise<unknown>>(),
  },
  feedback: vi.fn(),
  persisted: new Map<string, Settings>(),
  write: vi.fn<(vaultId: string, patch: unknown) => Promise<Settings>>(),
  read: vi.fn<(vaultId: string, name: string) => Promise<unknown>>(),
  action: vi.fn<(name: string, input: unknown) => Promise<unknown>>(),
}));

vi.mock("@huhu/ui", async (original) => ({
  ...(await original<typeof import("@huhu/ui")>()),
  useWorkbenchFeedback: () => fixture.feedback,
}));

vi.mock("../src/engine-client/react.js", async (importOriginal) => {
  const { useQuery, useQueryClient } = await import("@tanstack/react-query");
  return {
    ...(await importOriginal<typeof import("../src/engine-client/react.js")>()),
    useEngine: () => fixture.engine,
    useCapability: (name: string, input: unknown = {}) => {
      const vaultId = fixture.engine.vaultId;
      return useQuery({ queryKey: queryKey(vaultId, name, input), queryFn: () => fixture.read(vaultId, name) });
    },
    useDiscoveredCapabilities: () => ({ data: [] }),
    useQueryClient,
  };
});

const defaults = mergeSettings(SettingsSchema.parse({}), { dateTime: { zone: "UTC" } });
const pages: SettingsPageContribution[] = [
  { id: "data", plugin: "kernel", title: "数据与存储", icon: null, order: 60, component: StoragePage },
  { id: "datetime", plugin: "kernel", title: "日期与时间", icon: null, order: 30, component: DateTimePage },
];
const promptPatch = { storage: { promptBackupBeforeClose: true } };
const zonePatch = { dateTime: { zone: "Asia/Shanghai" } };
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let queries: QueryClient;
let releaseAppearance: (() => void) | undefined;
let protection: ModuleProtection | undefined;

function switchEngine(vaultId: string) {
  const endpoint = { ...fixture.engine.endpoint, vaultId };
  fixture.engine = {
    vaultId,
    endpoint,
    call: vi.fn((capability: string, input: { patch?: unknown }) =>
      capability === "settings.update" ? fixture.write(vaultId, input.patch) : fixture.action(capability, input),
    ),
  };
  releaseAppearance?.();
  releaseAppearance = appearanceController().bindVault(endpoint);
}
function persist(vaultId: string, patch: unknown) {
  const result = mergeSettings(fixture.persisted.get(vaultId)!, patch);
  fixture.persisted.set(vaultId, result);
  return result;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, failed) => {
    resolve = done;
    reject = failed;
  });
  return { promise, resolve, reject };
}
function register(value: ModuleProtection) {
  protection = value;
  return () => {
    if (protection === value) protection = undefined;
  };
}
const mount = (section = "data") =>
  act(() =>
    root.render(
      <QueryClientProvider client={queries}>
        <SettingsPagesContext.Provider value={pages}>
          <MotionProvider preference="reduced">
            <SettingsModule section={section} onSection={() => undefined} registerProtection={register} />
          </MotionProvider>
        </SettingsPagesContext.Provider>
      </QueryClientProvider>,
    ),
  );
const click = (button: HTMLButtonElement) => act(async () => button.click());
const storageTab = (name: string) =>
  [...container.querySelectorAll<HTMLButtonElement>('[role="tablist"][aria-label="数据与存储分区"] [role="tab"]')].find(
    (item) => item.textContent?.trim() === name,
  )!;
const prompt = () => container.querySelector<HTMLButtonElement>('[role="switch"][aria-label="关闭前提示导出数据包"]')!;
const checked = () => prompt().getAttribute("aria-checked") === "true";
const message = (id: string) => container.querySelector(`[data-testid="${id}"]`)?.textContent;
const actionButton = (id: string) => container.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 800, 600));
  notifyManager.setScheduler(queueMicrotask);
  fixture.feedback.mockClear();
  fixture.persisted.clear();
  fixture.persisted.set("a", defaults);
  fixture.persisted.set("b", defaults);
  fixture.write.mockReset().mockImplementation(async (id, patch) => persist(id, patch));
  fixture.action.mockReset().mockRejectedValue(new Error("未登记的普通合成调用"));
  fixture.read.mockReset().mockImplementation(async (id, name) => {
    if (name === "settings.get") return fixture.persisted.get(id)!;
    if (name === "vault.info")
      return {
        name: "合成资料库",
        counts: { files: 2, notes: 1 },
        indexing: false,
        readOnly: false,
        indexScopeAllowed: true,
      };
    if (name === "vault.pendingOperations") return [];
    if (name === "vault.managedFiles") return { files: [], truncated: false };
    throw new Error("未登记的普通合成读取");
  });
  switchEngine("a");
  queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  appearanceController().set(defaults.appearance);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  releaseAppearance?.();
  releaseAppearance = undefined;
  queries.clear();
  protection = undefined;
  notifyManager.setScheduler(defaultScheduler);
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openPrompt() {
  await mount();
  await act(async () => {});
  await click(storageTab("导出与迁移"));
  expect(prompt()).not.toBeNull();
}

test("B14 受管文件合计与索引分开，截断、筛选和读取失败都不误报总量", async () => {
  const read = fixture.read.getMockImplementation()!;
  let phase: "initial" | "unavailable" | "refreshed" = "initial";
  fixture.read.mockImplementation(async (id, name) => {
    if (name === "vault.managedFiles") {
      if (phase === "unavailable") throw new Error("合成列表暂不可读");
      if (phase === "refreshed")
        return { truncated: false, files: [{ path: "清单.json", domain: "tasks", size: 768, mtimeMs: 3 }] };
      return {
        truncated: true,
        files: [
          { path: "正文.md", domain: "notes", size: 512, mtimeMs: 1 },
          { path: "清单.json", domain: "tasks", size: 1024, mtimeMs: 2 },
        ],
      };
    }
    if (name === "vault.info")
      return {
        name: "合成资料库",
        counts: { files: 31, notes: 17 },
        indexing: false,
        readOnly: false,
        indexScopeAllowed: true,
      };
    return read(id, name);
  });
  await mount();
  await act(async () => {});
  expect(queries.getQueryData(queryKey("a", "vault.info", {}))).toMatchObject({ counts: { files: 31, notes: 17 } });
  expect(queries.getQueryData(queryKey("a", "vault.managedFiles", {}))).toMatchObject({ truncated: true });
  const metrics = () =>
    [...container.querySelectorAll(".shell-storage-metrics strong")].map((node) => node.textContent);
  expect(metrics()).toEqual(["2", "1.5 KB"]);
  expect(container.textContent).toContain("仅统计已返回的受管文件");
  const domain = container.querySelector<HTMLSelectElement>('[data-testid="storage-domain"]')!;
  await act(async () => {
    domain.value = "tasks";
    domain.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(message("storage-browser")).toContain("清单.json");
  expect(message("storage-browser")).not.toContain("正文.md");
  expect(metrics()).toEqual(["2", "1.5 KB"]);
  await click(storageTab("索引与恢复"));
  expect(message("storage-counts")).toBe("31 个文件 · 17 篇笔记已建立索引");
  expect(metrics()).toEqual(["2", "1.5 KB"]);
  await click(storageTab("文件结构"));
  phase = "unavailable";
  await act(async () => queries.invalidateQueries({ queryKey: queryKey("a", "vault.managedFiles", {}) }));
  expect(message("storage-browser")).toContain("合成列表暂不可读");
  expect(metrics()).toEqual(["—", "—"]);
  expect(container.textContent).not.toContain("仅统计已返回的受管文件");
  phase = "refreshed";
  const retry = [...container.querySelectorAll("button")].find((node) => node.textContent === "重试读取文件列表")!;
  await click(retry);
  expect(metrics()).toEqual(["1", "768 B"]);
  expect(container.textContent).not.toContain("仅统计已返回的受管文件");
  expect(message("storage-browser")).not.toContain("合成列表暂不可读");
  expect(fixture.write).not.toHaveBeenCalled();
  expect(fixture.action).not.toHaveBeenCalled();
});

test.each(["只读", "离开分区后撤权", "清除缓存"])("B14 备份提示等候期间%s，重授后也不能补发旧选择", async (change) => {
  const prior = deferred<Settings>();
  fixture.write.mockReturnValueOnce(prior.promise);
  await mount("datetime");
  await act(async () => {
    const zone = container.querySelector<HTMLSelectElement>('[data-testid="settings-zone"]')!;
    zone.value = "Asia/Shanghai";
    zone.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(fixture.write.mock.calls).toEqual([["a", zonePatch]]);
  await openPrompt();
  await click(prompt());
  expect(prompt().disabled).toBe(true);
  const key = queryKey("a", "vault.info", {});
  const info = queries.getQueryData<object>(key)!;
  if (change === "离开分区后撤权") await mount("datetime");
  await act(async () => {
    if (change === "清除缓存") queries.removeQueries({ queryKey: key, exact: true });
    else queries.setQueryData(key, { ...info, readOnly: true });
    queries.setQueryData(key, { ...info, readOnly: false });
  });
  if (change !== "只读") await openPrompt();
  await act(async () => prior.resolve(persist("a", zonePatch)));
  expect(fixture.write.mock.calls).toEqual([["a", zonePatch]]);
  expect(checked()).toBe(false);
  expect(prompt().disabled).toBe(false);
  expect(protection?.isProtected()).toBe(false);
  expect(container.textContent).toContain("资料库权限已变化，请重新设置备份提示。");
  await click(prompt());
  expect(fixture.write.mock.calls).toEqual([
    ["a", zonePatch],
    ["a", promptPatch],
  ]);
  expect(checked()).toBe(true);
});

test("B14 后续日期设置成功仍提示备份选择的拒发原因", async () => {
  const prior = deferred<Settings>();
  fixture.write.mockReturnValueOnce(prior.promise);
  async function selectZone(value: string) {
    await mount("datetime");
    await act(async () => {
      const zone = container.querySelector<HTMLSelectElement>('[data-testid="settings-zone"]')!;
      zone.value = value;
      zone.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  await selectZone("Asia/Shanghai");
  await openPrompt();
  await click(prompt());
  await selectZone("Asia/Taipei");
  const key = queryKey("a", "vault.info", {});
  const info = queries.getQueryData<object>(key)!;
  await act(async () => {
    queries.setQueryData(key, { ...info, readOnly: true });
    queries.setQueryData(key, info);
  });
  await act(async () => prior.resolve(persist("a", zonePatch)));
  expect(fixture.write.mock.calls).toEqual([
    ["a", zonePatch],
    ["a", { dateTime: { zone: "Asia/Taipei" } }],
  ]);
  expect(fixture.feedback).toHaveBeenCalledWith(expect.stringContaining("资料库权限已变化"), "error");
  expect(protection?.isProtected()).toBe(false);
});

test("B14 备份提示与日期设置走同一保护队列，回读成功后重开仍保留已保存值", async () => {
  const first = deferred<Settings>();
  const second = deferred<Settings>();
  fixture.write.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  await openPrompt();
  expect(checked()).toBe(false);
  await click(prompt());
  expect(fixture.write.mock.calls).toEqual([["a", promptPatch]]);
  expect(protection?.isProtected()).toBe(true);
  expect(prompt().disabled).toBe(true);
  expect(checked()).toBe(false);
  expect(container.textContent).toContain("正在保存备份提示设置");
  await click(prompt());
  expect(fixture.write).toHaveBeenCalledTimes(1);

  await mount("datetime");
  const zone = container.querySelector<HTMLSelectElement>('[data-testid="settings-zone"]')!;
  await act(async () => {
    zone.value = "Asia/Shanghai";
    zone.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(fixture.write.mock.calls).toEqual([["a", promptPatch]]);
  expect(protection?.isProtected()).toBe(true);
  await act(async () => first.resolve(persist("a", promptPatch)));
  expect(fixture.write.mock.calls).toEqual([
    ["a", promptPatch],
    ["a", zonePatch],
  ]);
  expect(protection?.isProtected()).toBe(true);
  await act(async () => second.resolve(persist("a", zonePatch)));
  expect(protection?.isProtected()).toBe(false);
  expect(fixture.persisted.get("a")?.storage.promptBackupBeforeClose).toBe(true);
  expect(fixture.persisted.get("a")?.dateTime.zone).toBe("Asia/Shanghai");

  // Unmount the settings UI and remove its prior read cache; the reopened
  // component must obtain the durable setting from the ordinary query.
  await act(() => root.unmount());
  queries.clear();
  const oldReads = fixture.read.mock.calls.length;
  root = createRoot(container);
  await openPrompt();
  expect(fixture.read.mock.calls.slice(oldReads)).toContainEqual(["a", "settings.get"]);
  expect(checked()).toBe(true);
  expect(prompt().disabled).toBe(false);
});

test("B14 备份提示保存失败保留原读值和可重试状态，下一次真实回执才更新开关", async () => {
  fixture.write.mockRejectedValueOnce(new Error("合成设置暂不可保存"));
  await openPrompt();
  await click(prompt());
  expect(container.textContent).toContain("合成设置暂不可保存");
  expect(checked()).toBe(false);
  expect(prompt().disabled).toBe(false);
  expect(protection?.isProtected()).toBe(false);
  expect(fixture.persisted.get("a")?.storage.promptBackupBeforeClose).toBe(false);
  await click(prompt());
  expect(fixture.write.mock.calls).toEqual([
    ["a", promptPatch],
    ["a", promptPatch],
  ]);
  expect(container.textContent).not.toContain("合成设置暂不可保存");
  expect(checked()).toBe(true);
  expect(fixture.persisted.get("a")?.storage.promptBackupBeforeClose).toBe(true);
});

test("B14 前一 Vault 的迟到失败不改变新 Vault 的提示开关、保护和当前写入", async () => {
  const old = deferred<Settings>();
  const next = deferred<Settings>();
  fixture.write.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
  await openPrompt();
  await click(prompt());
  expect(protection?.isProtected()).toBe(true);
  switchEngine("b");
  await mount();
  // A fresh scope must not inherit the old owner of an in-flight save.
  if (!prompt()) await click(storageTab("导出与迁移"));
  expect(checked()).toBe(false);
  expect(prompt().disabled).toBe(false);
  await click(prompt());
  expect(fixture.write.mock.calls).toEqual([
    ["a", promptPatch],
    ["b", promptPatch],
  ]);
  await act(async () => old.reject(new Error("旧资料库保存失败")));
  expect(container.textContent).not.toContain("旧资料库保存失败");
  expect(protection?.isProtected()).toBe(true);
  expect(prompt().disabled).toBe(true);
  expect(checked()).toBe(false);
  await act(async () => next.resolve(persist("b", promptPatch)));
  expect(protection?.isProtected()).toBe(false);
  expect(checked()).toBe(true);
  expect(fixture.persisted.get("a")?.storage.promptBackupBeforeClose).toBe(false);
  expect(fixture.persisted.get("b")?.storage.promptBackupBeforeClose).toBe(true);
});

test.each([false, true])(
  "B14 只读库不打开导入导出选择器，权限恢复后也不接收撤权前的路径，同批撤权=%s",
  async (batched) => {
    const save = deferred<string>();
    const open = deferred<string>();
    const pickSavePath = vi.fn(() => save.promise);
    const pickOpenPath = vi.fn(() => open.promise);
    vi.stubGlobal("huhuHost", { pickSavePath, pickOpenPath });
    await openPrompt();
    const key = queryKey("a", "vault.info", {});
    const initial = queries.getQueryData<object>(key)!;
    const access = (readOnly: boolean) =>
      act(async () => {
        queries.setQueryData(key, { ...initial, readOnly });
      });
    const choose = () =>
      [...container.querySelectorAll<HTMLButtonElement>("button")].filter(
        (item) => item.textContent?.trim() === "选择…",
      );
    const zip = () => container.querySelector<HTMLInputElement>("[data-testid=storage-import-zip]")!;
    await click(choose()[0]!);
    await click(actionButton("storage-export"));
    expect(pickOpenPath).toHaveBeenCalledExactlyOnceWith("zip");
    expect(pickSavePath).toHaveBeenCalledOnce();
    if (batched) {
      await act(async () => {
        queries.setQueryData(key, { ...initial, readOnly: true });
        queries.setQueryData(key, initial);
      });
    } else {
      await access(true);
      expect(choose().map((button) => button.disabled)).toEqual([true, true]);
      expect(prompt().disabled).toBe(true);
      expect(zip().disabled).toBe(true);
      expect(actionButton("storage-import-target").disabled).toBe(true);
      await access(false);
    }
    await act(async () => {
      open.resolve("/synthetic/stale.zip");
      save.resolve("/synthetic/revoked.zip");
    });
    expect(zip().value).toBe("");
    expect(fixture.action).not.toHaveBeenCalled();
    expect(actionButton("storage-export").disabled).toBe(false);
    expect(prompt().disabled).toBe(false);
    await access(true);
    expect(actionButton("storage-export").disabled).toBe(true);
    expect(actionButton("storage-import").disabled).toBe(true);
    for (const button of [...choose(), actionButton("storage-export"), actionButton("storage-import"), prompt()])
      await click(button);
    expect(pickOpenPath).toHaveBeenCalledOnce();
    expect(pickSavePath).toHaveBeenCalledOnce();
    expect(fixture.action).not.toHaveBeenCalled();
    expect(fixture.write).not.toHaveBeenCalled();
  },
);

test("B14 资料库统计未返回时仍可选分区，但不能按未知权限导入、重建或清除", async () => {
  const pending = deferred<unknown>();
  const read = fixture.read.getMockImplementation()!;
  fixture.read.mockImplementation((id, name) => (name === "vault.info" ? pending.promise : read(id, name)));
  await mount();
  expect(storageTab("索引与恢复")).toBeTruthy();
  await click(storageTab("导出与迁移"));
  expect(storageTab("导出与迁移").getAttribute("aria-selected")).toBe("true");
  expect(actionButton("storage-import")).toBeNull();
  expect(actionButton("storage-export")).toBeNull();
  await click(storageTab("索引与恢复"));
  expect(storageTab("索引与恢复").getAttribute("aria-selected")).toBe("true");
  expect(message("storage-counts")).toBeUndefined();
  expect(actionButton("storage-reindex")).toBeNull();
  expect(actionButton("storage-index-clear")).toBeNull();
  expect(container.querySelector('[data-testid="settings-storage"] [role="status"]')?.textContent).toContain("加载中");
  await act(async () => pending.resolve(await read("a", "vault.info")));
  expect(storageTab("索引与恢复").getAttribute("aria-selected")).toBe("true");
  expect(message("storage-counts")).toContain("2 个文件 · 1 篇笔记");
  expect(actionButton("storage-reindex").disabled).toBe(false);
  expect(actionButton("storage-index-clear").disabled).toBe(false);
  expect(fixture.action).not.toHaveBeenCalled();
});

test("B14 读取统计失败后重试，沿用所选分区和最新权限", async () => {
  const read = fixture.read.getMockImplementation()!;
  const pending = deferred<unknown>();
  let attempts = 0;
  fixture.read.mockImplementation(async (id, name) => {
    if (name !== "vault.info") return read(id, name);
    if (++attempts === 1) return pending.promise;
    return {
      name: "受限示例",
      counts: { files: 4, notes: 3 },
      indexing: false,
      readOnly: false,
      indexScopeAllowed: false,
    };
  });
  await mount();
  await click(storageTab("索引与恢复"));
  await act(async () => pending.reject(new Error("统计读取中断")));
  const error = container.querySelector('[role="alert"]')!;
  expect(error.textContent).toContain("统计读取中断");
  expect(actionButton("storage-index-clear")).toBeNull();
  await click(error.querySelector("button")!);
  expect(attempts).toBe(2);
  expect(storageTab("索引与恢复").getAttribute("aria-selected")).toBe("true");
  expect(message("storage-counts")).toContain("4 个文件 · 3 篇笔记");
  expect(actionButton("storage-index-clear").disabled).toBe(true);
  expect(actionButton("storage-reindex").disabled).toBe(true);
  expect(fixture.action).not.toHaveBeenCalled();
});

test("B14 受限工作台可看统计，重建、取消和清除随资料库权限变化", async () => {
  const data = {
    name: "合成资料库",
    counts: { files: 2, notes: 1 },
    indexing: true,
    readOnly: false,
    indexScopeAllowed: false,
  };
  const key = queryKey("a", "vault.info", {});
  queries.setQueryData(key, data);
  await mount();
  await click(storageTab("索引与恢复"));
  expect(message("storage-counts")).toContain("2 个文件 · 1 篇笔记");
  expect(actionButton("storage-reindex-cancel").disabled).toBe(true);
  await act(async () => {
    queries.setQueryData(key, { ...data, indexing: false });
  });
  expect(actionButton("storage-reindex").disabled).toBe(true);
  expect(actionButton("storage-index-clear").disabled).toBe(true);
  await act(async () => {
    queries.setQueryData(key, { ...data, indexing: false, indexScopeAllowed: true });
  });
  expect(actionButton("storage-reindex").disabled).toBe(false);
  expect(actionButton("storage-index-clear").disabled).toBe(false);
  // jsdom has no native modal implementation. Restore its original prototype after the test.
  const prototype = HTMLDialogElement.prototype;
  const original = Object.getOwnPropertyDescriptors(prototype);
  Object.assign(prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  try {
    await click(actionButton("storage-index-clear"));
    expect(document.querySelector("dialog[open]")?.textContent).toContain("确认清除");
    await act(async () => {
      queries.setQueryData(key, { ...data, indexing: false });
    });
    expect(document.querySelector("dialog[open]")).toBeNull();
    await act(async () => {
      queries.setQueryData(key, { ...data, indexing: false, indexScopeAllowed: true });
    });
    expect(actionButton("storage-index-clear").disabled).toBe(false);
    expect(document.querySelector("dialog[open]")).toBeNull();
    expect(fixture.action).not.toHaveBeenCalled();
  } finally {
    for (const name of ["showModal", "close"] as const) {
      const descriptor = original[name];
      if (descriptor) Object.defineProperty(prototype, name, descriptor);
      else Reflect.deleteProperty(prototype, name);
    }
  }
});

test("B14 索引取消、失败和重试仅按实际回执显示状态，取消后还可重建", async () => {
  const running = deferred<{ completed: boolean }>();
  const cancelled = deferred<{ cancelled: boolean }>();
  let rebuilds = 0;
  fixture.action.mockImplementation(async (name) => {
    if (name === "vault.reindexCancel") return cancelled.promise;
    if (name === "vault.reindex") {
      if (++rebuilds === 1) return running.promise;
      if (rebuilds === 2) throw new Error("合成索引暂不可重建");
      return { completed: true };
    }
    throw new Error("未登记的普通合成调用");
  });
  await mount();
  await click(storageTab("索引与恢复"));
  const rebuild = () => actionButton("storage-reindex");
  await click(rebuild());
  expect(rebuild().disabled).toBe(true);
  await click(actionButton("storage-reindex-cancel"));
  expect(fixture.action.mock.calls.map(([name]) => name)).toEqual(["vault.reindex", "vault.reindexCancel"]);
  await act(async () => cancelled.resolve({ cancelled: true }));
  expect(message("storage-reindex-msg")).toBeUndefined();
  await act(async () => running.resolve({ completed: false }));
  expect(message("storage-reindex-msg")).toContain("已取消重建，原来的索引继续使用");
  expect(rebuild().disabled).toBe(false);
  await click(rebuild());
  expect(message("storage-reindex-msg")).toContain("合成索引暂不可重建");
  await click(rebuild());
  expect(message("storage-reindex-msg")).toBe("索引已重建");
  expect(fixture.action.mock.calls.map(([name]) => name)).toEqual([
    "vault.reindex",
    "vault.reindexCancel",
    "vault.reindex",
    "vault.reindex",
  ]);
});
