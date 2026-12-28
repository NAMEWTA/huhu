// @vitest-environment jsdom
import { MotionProvider } from "@huhu/ui";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { LaunchPage } from "../src/launch/LaunchPage.js";
import {
  AppShell,
  ContributionRegistry,
  createUiStore,
  WorkbenchTourDialog,
  type ModuleContribution,
  type ModuleProps,
  type VaultHostState,
} from "../src/index.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const picks = vi.fn(async () => null);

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
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, writable: true, value: vi.fn() });
  picks.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo;
  delete (globalThis as { huhuHost?: unknown }).huhuHost;
  vi.unstubAllGlobals();
});

const q = (testId: string) => document.querySelector<HTMLElement>(`[data-testid=${testId}]`)!;
const click = (element: Element) => act(async () => (element as HTMLElement).click());
const tour = () => document.querySelector<HTMLDialogElement>('[data-testid="workbench-tour"]');

test("A17 启动页一键复制无需选目录，已有示例需确认后才能继续", async () => {
  const demo = { current: false, last: null, next: "/profile/demos/HUHU 示例资料库" };
  const managedDemo = vi.fn().mockResolvedValue({ ok: true });
  const opened = vi.fn();
  const latest = { ...state, demo, path: demo.next };
  const current = vi.fn().mockResolvedValue(latest);
  vi.stubGlobal("huhuHost", { pickOpenPath: picks, vault: { managedDemo, state: current } });
  const launch = async (last: string | null) =>
    act(async () =>
      root.render(
        <MotionProvider preference="reduced">
          <LaunchPage state={{ ...state, demo: { ...demo, last } }} onOpened={opened} />
        </MotionProvider>,
      ),
    );
  await launch(null);
  expect(document.querySelectorAll(".shell-launch-highlights li")).toHaveLength(3);
  expect(q("vault-demo-path").textContent).toContain(demo.next);
  await click(q("vault-demo"));
  expect(managedDemo).toHaveBeenCalledWith(demo.next, true);
  expect(picks).not.toHaveBeenCalled();
  expect(opened).toHaveBeenCalledWith(latest);
  await launch(demo.next);
  await click(q("vault-demo"));
  expect(managedDemo).toHaveBeenCalledTimes(1);
  await click(q("vault-demo-resume"));
  expect(managedDemo).toHaveBeenLastCalledWith(demo.next, false);
  expect(picks).not.toHaveBeenCalled();
});

const state: VaultHostState = {
  path: null,
  readOnly: false,
  recent: [],
  demo: { next: "/profile/demos/HUHU 示例资料库", last: null, current: false },
  error: null,
} as unknown as VaultHostState;

test("启动页：工作台导览与打开/示例/新建/导入入口并存；关闭或跳过后焦点回到导览按钮，其余入口仍可用", async () => {
  (globalThis as { huhuHost?: unknown }).huhuHost = {
    pickOpenPath: picks,
    vault: { open: vi.fn(), openDemo: vi.fn(), importPackage: vi.fn() },
    appMenu: {
      button: false,
      onAction: () => () => undefined,
      update: async () => undefined,
      open: async () => undefined,
      document: async () => undefined,
    },
  };
  // Reduced motion settles each page at once, which jsdom (no layout) needs to finish the tour.
  await act(async () =>
    root.render(
      <MotionProvider preference="reduced">
        <LaunchPage state={state} onOpened={() => undefined} />
      </MotionProvider>,
    ),
  );
  for (const id of ["vault-open", "vault-demo", "vault-new", "vault-import", "vault-tour"])
    expect((q(id) as HTMLButtonElement).disabled).toBe(false);
  expect(q("window-titlebar").contains(q("vault-preview"))).toBe(true);
  expect(q("vault-launch").querySelector("main")?.contains(q("vault-demo"))).toBe(true);
  expect(tour()).toBeNull();

  const trigger = q("vault-tour");
  trigger.focus();
  await click(trigger);
  expect(tour()?.hasAttribute("open")).toBe(true);
  expect(picks).not.toHaveBeenCalled();
  await click(q("tour-skip"));
  expect(tour()).toBeNull();
  expect(document.activeElement).toBe(trigger);

  // 导览不会阻挡原有路径
  await click(q("vault-open"));
  expect(picks).toHaveBeenCalledWith("directory");

  // 完成同样回到触发按钮
  trigger.focus();
  await click(trigger);
  await click(q("tour-next"));
  await click(q("tour-next"));
  expect(q("tour-next").textContent).toBe("完成");
  await click(q("tour-next"));
  expect(tour()).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

test("同名资料库分别显示路径，连点只打开一次，选择器失败后可以重试", async () => {
  const open = vi.fn(async () => ({ ok: false, code: "READ_ONLY_VAULT", message: "目录只读" }));
  const pickOpenPath = vi.fn().mockRejectedValueOnce(new Error("目录不可用")).mockResolvedValue(null);
  (globalThis as { huhuHost?: unknown }).huhuHost = { pickOpenPath, vault: { open } };
  const recent = ["/one/工作", "/two/工作"].map((path) => ({ name: "工作", path, at: "" }));
  await act(async () => root.render(<LaunchPage state={{ ...state, recent }} onOpened={vi.fn()} />));
  const rows = document.querySelectorAll<HTMLButtonElement>('[data-testid="vault-recent"]');
  expect([...rows].map((row) => row.querySelector("small")?.textContent)).toEqual(recent.map(({ path }) => path));
  await act(async () => {
    rows[1]!.click();
    rows[1]!.click();
  });
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith("/two/工作", { kind: "open" });
  await click(q("vault-readonly"));
  expect(open).toHaveBeenLastCalledWith("/two/工作", { kind: "open", readOnly: true });
  await click(q("vault-open"));
  expect(q("vault-error").textContent).toContain("目录不可用");
  await click(q("vault-open"));
  expect(pickOpenPath).toHaveBeenCalledTimes(2);
  expect(open).toHaveBeenCalledTimes(2);
});

const Page = ({ id }: ModuleProps & { id: string }) => <section data-testid={`module-${id}`}>{id}</section>;
const module = (id: string, title: string, order: number): ModuleContribution => ({
  id,
  plugin: "kernel",
  title,
  group: "primary",
  order,
  icon: <i />,
  component: (props: ModuleProps) => <Page id={id} {...props} />,
});

function Workbench() {
  const [registry] = useState(() => {
    const created = new ContributionRegistry();
    created.register({ modules: [module("home", "首页", 1), module("tasks", "任务", 2)] });
    return created;
  });
  const [ui] = useState(() => createUiStore({ activeModule: "tasks", openTabs: ["home", "tasks"] }));
  const [open, setOpen] = useState(false);
  return (
    <>
      <AppShell registry={registry} ui={ui} vaultName="田野手记" engineState="ready" onOpenTour={() => setOpen(true)} />
      <WorkbenchTourDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

test("工作台侧栏：点「工作台导览」侧栏收起后打开同一份导览，跳过后回到原模块并把焦点还给左上角导航按钮", async () => {
  await act(async () => root.render(<Workbench />));
  const nav = q("workbench-nav-button");
  nav.focus();
  await click(nav);
  await click(q("rail-tour"));
  await act(async () => undefined);
  expect(document.querySelector('[data-testid="workbench-drawer"]')).toBeNull();
  expect(tour()?.hasAttribute("open")).toBe(true);
  expect(tour()!.querySelectorAll(".shell-tour-page")).toHaveLength(3);

  await click(q("tour-skip"));
  expect(tour()).toBeNull();
  expect(document.activeElement).toBe(nav);
  // 原任务没有被打断：仍在任务
  expect(q("module-tasks")).not.toBeNull();
  expect(nav.getAttribute("aria-expanded")).toBe("false");
});
