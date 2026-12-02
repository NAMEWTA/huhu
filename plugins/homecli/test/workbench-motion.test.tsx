// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { MotionProvider } from "@huhu/ui";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AgentEnvironmentSettings } from "../src/ui/AgentEnvironmentSettings.js";
import { HcMachinesDialog } from "../src/ui/HcMachinesDialog.js";
import { HomecliModule } from "../src/ui/HomecliModule.js";
import { TargetHistory } from "../src/ui/TargetHistory.js";
import { HistoryPanel } from "../src/ui/history/HistoryPanel.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

const fake = vi.hoisted(() => ({
  desktop: false,
  data: new Map<string, unknown>(),
  call: vi.fn(async (_capability: string, _input?: unknown): Promise<unknown> => ({})),
  historyReads: vi.fn(),
  qc: { invalidateQueries: vi.fn(async () => undefined), getQueryData: vi.fn() },
  refetch: vi.fn(async () => undefined),
}));

vi.mock("@huhu/workbench", async (original) => {
  const actual = await original<typeof import("@huhu/workbench")>();
  const engine = { vaultId: "fixture", endpoint: { baseUrl: "http://127.0.0.1" }, call: fake.call };
  return {
    ...actual,
    host: () => (fake.desktop ? {} : undefined),
    useEngine: () => engine,
    useEngineEvents: () => undefined,
    useQueryClient: () => fake.qc,
    useCapability: (name: string, input: unknown) => {
      if (name === "homecli.history.local.list") fake.historyReads(input);
      return { data: fake.data.get(name), refetch: fake.refetch };
    },
  };
});

let outer: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  fake.desktop = false;
  fake.data.clear();
  fake.call.mockReset();
  fake.historyReads.mockClear();
  fake.qc.getQueryData.mockReset();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  outer = document.body.appendChild(document.createElement("div"));
  root = createRoot(outer);
});
afterEach(async () => {
  await act(() => root.unmount());
  outer.remove();
  vi.unstubAllGlobals();
});

const mount = (node: ReactNode) => act(async () => root.render(<MotionProvider preference="reduced">{node}</MotionProvider>));
const button = (label: string) => [...outer.querySelectorAll("button")].find((item) => item.textContent?.trim() === label || item.getAttribute("aria-label") === label)!;
const click = (node: HTMLElement) => act(async () => node.click());
const dialog = () => outer.querySelector<HTMLDialogElement>("dialog[open]")!;
const dismiss = (kind: "escape" | "backdrop") =>
  act(async () => {
    dialog().dispatchEvent(kind === "escape" ? new Event("cancel", { cancelable: true }) : new MouseEvent("pointerdown", { bubbles: true, clientX: -10, clientY: -10 }));
  });
const fill = (node: HTMLInputElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, value);
    node.dispatchEvent(new Event("input", { bubbles: true }));
  });
const space = { id: "local", name: "开发", root: "/work/example", machineId: "local", createdAt: "2026-01-01", revision: 1 };
const capability = (name: string) => fake.call.mock.calls.filter(([id]) => id === name);
function swipeHistory() {
  const bar = outer.querySelector<HTMLElement>('[aria-label="历史提供方"]')!;
  bar.getBoundingClientRect = () => new DOMRect(0, 0, 500, 40);
  return (type: string, x: number) =>
    act(() => {
      const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x });
      Object.assign(event, { pointerId: 1, isPrimary: true });
      bar.dispatchEvent(event);
    });
}

test("新建 Space 遮罩和 Esc 关闭后保留名称及目录，创建后清空", async () => {
  fake.call.mockResolvedValue(space);
  await mount(<HomecliModule section="" onSection={() => {}} />);
  const open = () => act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "n", ctrlKey: true, shiftKey: true, cancelable: true })));
  const name = () => dialog().querySelector<HTMLInputElement>('[aria-label="Space 名称"]')!;
  const folder = () => dialog().querySelector<HTMLInputElement>('[aria-label="工作目录"]')!;
  await open();
  await fill(name(), "开发");
  await fill(folder(), "/work/example");
  await dismiss("backdrop");
  expect(dialog()).toBeNull();
  await open();
  expect(name().value).toBe("开发");
  expect(folder().value).toBe("/work/example");
  await dismiss("escape");
  expect(capability("homecli.workspaces.local.save")).toHaveLength(0);
  await open();
  await click(button("创建 Space"));
  expect(capability("homecli.workspaces.local.save")).toEqual([["homecli.workspaces.local.save", { name: "开发", root: "/work/example" }, { write: true }]]);
  await open();
  expect(name().value).toBe("");
  expect(folder().value).toBe("");
});

test("添加机器关闭后恢复目标及名称，添加成功清空草稿", async () => {
  fake.call.mockImplementation(async (name) => (name === "homecli.machines.add" ? { kind: "added" } : { engineHost: "fixture", core: null, machines: [], recent: [], aliases: [] }));
  await mount(<HcMachinesDialog desktop />);
  const open = () => click(button("添加机器（HC 机器）"));
  const input = (name: string) => dialog().querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  await open();
  await fill(input("target"), "ssh-fixture");
  await fill(input("name"), "developer");
  await fill(input("session"), "develop");
  await dismiss("backdrop");
  expect(dialog()).toBeNull();
  await open();
  expect(input("target").value).toBe("ssh-fixture");
  expect(input("name").value).toBe("developer");
  expect(input("session").value).toBe("develop");
  await dismiss("escape");
  expect(capability("homecli.machines.add")).toHaveLength(0);
  await open();
  await click(button("添加"));
  expect(capability("homecli.machines.add")).toHaveLength(1);
  expect(input("target").value).toBe("");
  expect(input("name").value).toBe("");
});

test("新建环境只保留普通值和保护变量名称，提交后清空", async () => {
  fake.desktop = true;
  fake.data.set("homecli.sessions.environments.list", { localAvailable: true, profiles: [] });
  await mount(<AgentEnvironmentSettings />);
  const open = () => click(button("新建启动环境"));
  const name = () => dialog().querySelector<HTMLInputElement>("form > label input")!;
  const variable = (index: number, field: number) => dialog().querySelectorAll<HTMLFieldSetElement>("fieldset")[index]!.querySelectorAll("input")[field]!;
  await open();
  await fill(name(), "开发配置");
  await click(button("添加普通变量"));
  await fill(variable(0, 0), "DEBUG");
  await fill(variable(0, 1), "1");
  await click(button("添加保护变量"));
  await fill(variable(1, 0), "FIXTURE_TOKEN");
  await fill(variable(1, 1), "fixture-secret");
  await dismiss("backdrop");
  expect(dialog()).toBeNull();
  await open();
  expect(name().value).toBe("开发配置");
  expect(variable(0, 1).value).toBe("1");
  expect(variable(1, 0).value).toBe("FIXTURE_TOKEN");
  expect(variable(1, 1).value).toBe("");
  await click(button("保存启动环境"));
  expect(capability("homecli.sessions.environments.save")).toEqual([
    ["homecli.sessions.environments.save", { expectedRevision: null, name: "开发配置", provider: "codex", ordinary: [{ name: "DEBUG", value: "1" }], protectedNames: ["FIXTURE_TOKEN"], changes: [] }, { write: true }],
  ]);
  await open();
  expect(name().value).toBe("");
  expect(dialog().querySelector("fieldset")).toBeNull();
});

test("历史分类拖动同步移动内容，只在提交分类时查询该 Space", async () => {
  fake.data.set("homecli.history.local.list", { entries: [], total: 0, nextOffset: null });
  fake.qc.getQueryData.mockImplementation((key: readonly unknown[]) => {
    const input = key[2] as { provider?: string };
    return input.provider === "claude" ? { entries: [{ historyId: "item", title: "缓存会话", provider: "claude", cwd: "/work/example", updatedAt: "2026-01-01" }], total: 1, nextOffset: null } : undefined;
  });
  await mount(<HistoryPanel space={space} writable canLaunch planLaunch={() => null} onLocate={async () => {}} />);
  const pointer = swipeHistory();
  await pointer("pointerdown", 100);
  await pointer("pointermove", 160);
  expect(outer.querySelector<HTMLElement>(".hu-swipe-indicator")!.style.transform).toBe("translateX(60%)");
  expect(outer.querySelector<HTMLElement>(".hu-swipe-track")!.style.transform).toBe("translateX(-60%)");
  expect(outer.querySelector('[role="tabpanel"][data-value="claude"]')?.textContent).toContain("缓存会话");
  expect(fake.historyReads.mock.calls.every(([args]) => args.provider === undefined)).toBe(true);
  await pointer("pointerup", 160);
  expect(fake.historyReads).toHaveBeenLastCalledWith({ spaceId: "local", allSpaces: false, filter: "all", query: "", provider: "claude", offset: 0, limit: 50 });
  expect(outer.querySelector('[role="tabpanel"]:not([inert])')?.getAttribute("data-value")).toBe("claude");
});

test("目标机历史滑动复用已读取的提供方结果，提交时只读取选中的提供方", async () => {
  fake.call.mockImplementation(async (_name, args) => {
    const { provider } = args as { provider: string };
    return { limited: false, entries: [{ sourceId: provider, provider, title: `目标会话 ${provider}`, cwd: "/work/example", updatedAt: "2026-01-01", nativeSessionId: provider }] };
  });
  const target = { machineId: "remote", spaceId: "space", spaceRevision: 7 };
  await mount(<TargetHistory target={target} machine="开发机" connected onTerminal={() => {}} />);
  const reads = () => capability("homecli.history.list");
  const initial = reads().length;
  expect(initial).toBeGreaterThan(1);
  const pointer = swipeHistory();
  await pointer("pointerdown", 100);
  await pointer("pointermove", 160);
  const preview = outer.querySelector('[role="tabpanel"][data-value="claude"]');
  expect(preview?.textContent).toContain("目标会话 claude");
  expect(preview?.textContent).not.toContain("目标会话 codex");
  expect(reads()).toHaveLength(initial);
  await pointer("pointerup", 160);
  expect(reads()).toHaveLength(initial + 1);
  expect(reads().at(-1)?.[1]).toEqual({ ...target, provider: "claude" });
  expect(outer.querySelector('[role="tabpanel"]:not([inert])')?.getAttribute("data-value")).toBe("claude");
});
