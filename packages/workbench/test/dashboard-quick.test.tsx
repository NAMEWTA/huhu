// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { CrossfadeSwitch, MotionProvider } from "@huhu/ui";
import { act, StrictMode, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ContributionRegistry } from "../src/contributions.js";
import { HomeQuickActions } from "../src/home/HomeQuickActions.js";
import { QuickActionsProvider } from "../src/shell/QuickCapture.js";
import { createUiStore } from "../src/state/ui-store.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const fixture = vi.hoisted(() => ({ readOnly: false, names: ["inbox.capture", "tasks.create", "notes.create", "ledger.records.create"] }));
vi.mock("../src/engine-client/react.js", () => ({
  useEngine: () => ({ call: vi.fn() }),
  useCapability: () => ({ data: { readOnly: fixture.readOnly } }),
  useDiscoveredCapabilities: () => ({ data: fixture.names.map((name) => ({ name })) }),
}));

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let registry: ContributionRegistry;
let ui: ReturnType<typeof createUiStore>;
let restore: { current: boolean };
let narrow: boolean;
const media = new EventTarget();
const modules = ["inbox", "tasks", "notes", "ledger"];
const create = vi.fn();
const trigger = () => host.querySelector<HTMLButtonElement>('[data-testid="home-quick"]')!;
const items = () => Array.from(host.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
const slot = () => host.querySelector("[data-quick-dock]")!;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  narrow = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(max-width: 820px)" && narrow,
    addEventListener: media.addEventListener.bind(media),
    removeEventListener: media.removeEventListener.bind(media),
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  fixture.readOnly = false;
  restore = { current: false };
  ui = createUiStore({ activeModule: "home", openTabs: ["home"] });
  registry = new ContributionRegistry();
  create.mockReset();
  registry.register({
    modules: modules.map((id, order) => ({ id, plugin: id, title: id, order, group: "primary" as const, component: () => null, icon: null })),
    commands: [
      { id: "tasks.new", plugin: "tasks", title: "新建任务", run: create },
      { id: "ledger.record", plugin: "ledger", title: "记一笔", run: vi.fn() },
    ],
  });
  registry.setEnabledPlugins(modules);
});

afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function render(active = true, hidden = false) {
  await act(() =>
    root.render(
      <StrictMode>
        <MotionProvider preference="reduced">
          <QuickActionsProvider registry={registry} ready onOpenCapture={vi.fn()}>
            <div className="shell-module-area">
              <div data-quick-dock="" />
              <CrossfadeSwitch mode="instant" activeKey={active ? "home" : null} panes={[{ key: "home", node: <HomeQuickActions ui={ui} restore={restore} hidden={hidden} /> }]} />
            </div>
          </QuickActionsProvider>
        </MotionProvider>
      </StrictMode>,
    ),
  );
}

async function key(value: string) {
  await act(() => {
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true }));
  });
}

test("仅列出已注册命令，按实际授权删项，失去最后一个动作或写权限后销毁", async () => {
  await render();
  await act(() => trigger().click());
  expect(items().map((item) => item.textContent)).toEqual(["快速捕获", "新建任务", "记一笔"]);
  await act(() => {
    registry.register({ commands: [{ id: "notes.new", plugin: "notes", title: "新建笔记", run: vi.fn() }] });
  });
  expect(items().map((item) => item.textContent)).toEqual(["快速捕获", "新建任务", "新建笔记", "记一笔"]);
  expect(trigger().getAttribute("aria-expanded")).toBe("false");
  for (const id of modules) {
    await act(() => registry.setEnabledPlugins(modules.filter((entry) => entry !== id)));
    expect(items()).toHaveLength(3);
    expect(items().some((item) => item.dataset["quickAction"]?.startsWith(id + "."))).toBe(false);
  }
  await act(() => registry.setEnabledPlugins([]));
  expect(trigger()).toBeNull();
  await act(() => registry.setEnabledPlugins(modules));
  fixture.readOnly = true;
  await render();
  expect(trigger()).toBeNull();
});

test("菜单关闭后隐藏并阻止调用，方向键循环，外部焦点保留在目标上", async () => {
  await render();
  const button = trigger();
  const panel = host.querySelector('[role="menu"]')!;
  expect(button.getAttribute("aria-controls")).toBe(panel.id);
  expect(button.getAttribute("aria-haspopup")).toBe("menu");
  const expectClosed = () => {
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(panel.hasAttribute("inert")).toBe(true);
    expect(panel.getAttribute("aria-hidden")).toBe("true");
  };
  expectClosed();
  button.focus();
  await key("ArrowDown");
  expect(panel.hasAttribute("inert")).toBe(false);
  expect(panel.getAttribute("aria-hidden")).toBe("false");
  expect(document.activeElement).toBe(items()[0]);
  await key("ArrowUp");
  expect(document.activeElement).toBe(items().at(-1));
  await key("ArrowDown");
  expect(document.activeElement).toBe(items()[0]);
  await key("Escape");
  expectClosed();
  expect(document.activeElement).toBe(button);
  await act(() => items()[1]!.click());
  expect(create).not.toHaveBeenCalled();

  await act(() => button.click());
  const outside = document.createElement("button");
  document.body.append(outside);
  try {
    await act(() => outside.focus());
    expectClosed();
    expect(document.activeElement).toBe(outside);
  } finally {
    outside.remove();
  }
});

test("移动同一组控件保留选项，失焦和离场清空菜单，重新挂载只调用一次", async () => {
  await render();
  const original = trigger();
  original.focus();
  await key("ArrowUp");
  expect(document.activeElement).toBe(items()[2]);
  await key("Home");
  await key("ArrowDown");
  const selected = items()[1]!;
  for (const next of [true, false, true]) {
    narrow = next;
    await act(() => {
      media.dispatchEvent(new Event("change"));
    });
    expect(trigger()).toBe(original);
    expect(slot().contains(original)).toBe(next);
    expect(document.activeElement).toBe(selected);
  }
  await act(() => {
    window.dispatchEvent(new Event("blur"));
  });
  expect(document.activeElement).toBe(original);
  expect(original.getAttribute("aria-expanded")).toBe("false");
  await key("End");
  await render(false);
  expect(slot().childElementCount).toBe(0);
  expect(original.isConnected).toBe(false);
  await render(true, true);
  expect(trigger()).toBeNull();
  await render();
  await act(() => trigger().click());
  await act(() => items()[1]!.click());
  expect(create).toHaveBeenCalledTimes(1);
  expect(trigger()).toBe(document.activeElement);
  await act(() => root.render(null));
  expect(host.querySelector(".shell-home-quick")).toBeNull();
});

test("任务命令只跟随自己打开的表单，切到其他模块后关闭旧表单不抢回首页", async () => {
  await render();
  const pane = document.createElement("div");
  pane.dataset["pane"] = "tasks";
  const dialog = document.createElement("dialog");
  const field = document.createElement("input");
  const form = document.createElement("form");
  form.append(field);
  dialog.append(form);
  pane.append(dialog);
  document.body.append(pane);
  create.mockImplementation(() => {
    ui.getState().openModule("tasks");
    dialog.open = true;
    field.focus();
  });
  try {
    for (const navigate of [false, true]) {
      await act(() => trigger().click());
      await act(() => items()[1]!.click());
      await render(false);
      if (navigate) ui.getState().openModule("ledger");
      dialog.open = false;
      dialog.dispatchEvent(new Event("close"));
      expect(ui.getState().activeModule).toBe(navigate ? "ledger" : "home");
      if (!navigate) {
        await render();
        expect(document.activeElement).toBe(trigger());
      }
    }
  } finally {
    pane.remove();
  }
});
