// @vitest-environment jsdom
import { createUiStore } from "@huhu/workbench";
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test, vi } from "vitest";
import { saveStartupPreferences } from "../../../plugins/ssh/src/ui/startup-preferences.js";
import { builtinUiModules, BuiltinUiRegistry } from "../src/builtin-ui-registry.js";
import { DesktopWorkbenchApp } from "../src/desktop-workbench.js";
import type { DesktopViews } from "../src/workbench.js";

const probe = vi.hoisted(() => ({
  imported: vi.fn(),
  loading: undefined as Promise<void> | undefined,
  engine: { vaultId: "fixture", call: vi.fn() },
  registry: undefined as BuiltinUiRegistry | undefined,
  active: false,
}));
vi.mock("../src/workbench.js", () => ({
  WorkbenchApp({ desktopViews: { Startup } }: { desktopViews: DesktopViews }) {
    return <Startup registry={probe.registry!} />;
  },
}));
vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
  useEngine: () => probe.engine,
  useCapability: () => ({
    isSuccess: true,
    data: [{ id: "ssh", desiredEnabled: true, runtimeState: probe.active ? "active" : "inactive" }],
  }),
}));
vi.mock("@huhu/plugin-ssh/ui-runtime", async (original) => {
  probe.imported();
  await probe.loading;
  return original<typeof import("@huhu/plugin-ssh/ui-runtime")>();
});

const first = "host-owned-" + "a".repeat(32);
const second = "host-owned-" + "b".repeat(32);
const run = { id: "retained", source: "saved", panes: [{ hostId: first, phase: "reconnect" }] };
const connect = (hostId: string) => ["ssh.connect", { hostId, background: true }, { write: true }];
const reads = "ssh.workspace.runs.list";

function setup(restore: "manual" | "all") {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  probe.engine = { vaultId: "fixture", call: vi.fn().mockResolvedValue([]) };
  const registry = (probe.registry = new BuiltinUiRegistry());
  const ssh = builtinUiModules(registry, createUiStore(), null, () => true).find((entry) => entry.id === "ssh")!;
  const unregister = registry.registerBuiltin(ssh);
  registry.setEnabledPlugins(["ssh"]);
  saveStartupPreferences({ vaultId: probe.engine.vaultId }, { hostIds: [first, second], restore });
  const container = document.createElement("div");
  const root = createRoot(container);
  onTestFinished(async () => {
    await act(async () => root.unmount());
    unregister();
    localStorage.clear();
    vi.unstubAllGlobals();
  });
  const render = async (active: boolean) => {
    probe.active = active;
    await act(async () => {
      root.render(
        <StrictMode>
          <DesktopWorkbenchApp endpoint={null} state="ready" />
        </StrictMode>,
      );
    });
  };
  return { render, registry, container, call: probe.engine.call };
}

test("等待激活不导入桌面恢复逻辑，停用时迟到的模块不能连接，再启后只恢复一次", async () => {
  const { render, registry, container, call } = setup("all");
  let release!: () => void;
  probe.loading = new Promise<void>((resolve) => {
    release = resolve;
  });
  await render(false);
  expect(probe.imported).not.toHaveBeenCalled();
  await render(true);
  await vi.waitFor(() => expect(probe.imported).toHaveBeenCalledOnce());
  expect(container.textContent).toBe("");
  saveStartupPreferences(probe.engine, { hostIds: [], restore: "manual" });
  await act(async () => {
    registry.observePluginIntentState("ssh", "disabled");
  });
  await act(async () => {
    release();
    await vi.dynamicImportSettled();
  });
  expect(call).not.toHaveBeenCalled();
  call.mockResolvedValueOnce([run, { ...run, id: "outside", source: "external" }]);
  await act(async () => {
    registry.observePluginIntentState("ssh", "active");
  });
  expect(call.mock.calls).toEqual([
    [reads, {}, { signal: expect.any(AbortSignal) }],
    ["ssh.workspace.runs.reconnect", { id: run.id }, { write: true }],
    connect(second),
  ]);
  await render(false);
  await render(true);
  expect(call).toHaveBeenCalledTimes(3);
});

test("插件列表仍为 active 时停用并立即重启，旧读取不触发重连，新的读取失败仍连接默认主机", async () => {
  const { call, registry, render } = setup("all");
  let late!: (value: unknown[]) => void;
  call
    .mockReturnValueOnce(
      new Promise((resolve) => {
        late = resolve;
      }),
    )
    .mockRejectedValueOnce(new Error("offline"));
  await render(true);
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  expect(call).toHaveBeenCalledOnce();
  const signal = call.mock.calls[0]![2].signal as AbortSignal;
  saveStartupPreferences(probe.engine, { hostIds: [], restore: "manual" });
  await act(async () => {
    registry.observePluginIntentState("ssh", "disabled");
    registry.observePluginIntentState("ssh", "active");
  });
  expect(signal.aborted).toBe(true);
  await act(async () => late([run]));
  expect(call.mock.calls.map(([id]) => id)).toEqual([reads, reads, "ssh.connect", "ssh.connect"]);
  expect(call.mock.calls.slice(-2)).toEqual([connect(first), connect(second)]);
});

test("同库更换引擎时撤回旧读取，手动恢复跳过读取并保留默认后台连接", async () => {
  const { render, call } = setup("all");
  let fail!: (reason: Error) => void;
  call.mockReturnValueOnce(
    new Promise((_, reject) => {
      fail = reject;
    }),
  );
  await render(true);
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  const signal = call.mock.calls[0]![2].signal as AbortSignal;
  saveStartupPreferences(probe.engine, { hostIds: [second], restore: "manual" });
  probe.engine = { vaultId: probe.engine.vaultId, call: vi.fn().mockResolvedValue(undefined) };
  await render(true);
  expect(signal.aborted).toBe(true);
  await act(async () => fail(new Error("cancelled")));
  expect(call).toHaveBeenCalledOnce();
  expect(probe.engine.call.mock.calls).toEqual([connect(second)]);
});

test("策略变更撤回在途读取并按新代次重查，关闭引擎不再重试或连接", async () => {
  const { call, registry, render } = setup("all");
  let release!: (value: unknown[]) => void;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  call.mockReturnValue(pending);
  await render(true);
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  expect(call).toHaveBeenCalledOnce();
  await act(async () => registry.discardPendingIntents());
  expect(call.mock.calls[0]![2].signal.aborted).toBe(true);
  expect(call.mock.calls[1]![2].signal.aborted).toBe(false);
  await act(async () => registry.closeIntentSource());
  expect(call.mock.calls[1]![2].signal.aborted).toBe(true);
  await act(async () => release([run]));
  expect(call.mock.calls.map(([id]) => id)).toEqual([reads, reads]);
});
