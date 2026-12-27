// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import type { PluginStatus } from "@huhu/contracts";
import { MotionProvider } from "@huhu/ui";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SettingsPagesContext, type ModuleProps, type SettingsPageContribution } from "../src/contributions.js";
import { EngineProvider } from "../src/engine-client/react.js";
import { PluginCenterModule } from "../src/plugins/PluginCenterModule.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const endpoint = {
  baseUrl: "http://localhost:4000",
  vaultId: "fixture",
  host: { kind: "desktop", token: "test" },
} as const;
const plugin = (id: string, patch: Partial<PluginStatus> = {}): PluginStatus => ({
  id,
  title: id,
  version: "1.0.0",
  description: "插件说明",
  origin: "builtin",
  activation: "vault-open",
  defaultEnabled: false,
  selectionSource: "default",
  desiredEnabled: false,
  runtimeState: "inactive",
  reasonCode: "plugin-disabled",
  dependsOn: [],
  optionalDeps: [],
  permissions: [],
  contributes: { modules: [], settingsPages: [], capabilities: [] },
  missingOrDisabledDeps: [],
  ...patch,
});
const ok = (data: unknown) => ({ ok: true, data });
const failed = (code: string, details?: Record<string, unknown>) => ({
  ok: false,
  error: { code, message: code, retryable: false, ...(details && { details }) },
});
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 10));
const changeCall = (capability: string) =>
  capability === "plugins.setEnabled" || capability === "plugins.resetToDefault" || capability === "plugins.install";

let target: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let rows: PluginStatus[];
let requests: { capability: string; input: Record<string, unknown> }[];
let readOnly: boolean;
let narrow: boolean;
let preferences: "missing" | "ready" | "unrecognized";
let readList: () => Promise<unknown>;
let listDenied: boolean;
let reply: (capability: string, input: Record<string, unknown>) => unknown | Promise<unknown>;

beforeEach(() => {
  target = document.body.appendChild(document.createElement("div"));
  root = createRoot(target);
  rows = [];
  requests = [];
  readOnly = false;
  narrow = false;
  preferences = "missing";
  readList = async () => rows;
  listDenied = false;
  reply = () => failed("NOT_FOUND");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", (query: string) =>
    Object.assign(new EventTarget(), { matches: query === "(max-width: 820px)" && narrow }),
  );
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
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
  vi.stubGlobal("fetch", async (_url: string, options?: RequestInit) => {
    const { capability, input } = JSON.parse(String(options?.body)) as (typeof requests)[number];
    requests.push({ capability, input });
    const result =
      capability === "plugins.list"
        ? listDenied
          ? failed("PERMISSION_DENIED")
          : ok(await readList())
        : capability === "vault.info"
          ? ok({ readOnly })
          : capability === "plugins.preferences.status"
            ? ok({ state: preferences, revision: 1 })
            : capability === "plugins.commands.list"
              ? ok([])
              : await reply(capability, input);
    return Response.json(result);
  });
});

afterEach(async () => {
  await act(() => root.unmount());
  target.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function mount(
  section = "installed",
  onNavigate: NonNullable<ModuleProps["onNavigate"]> = () => undefined,
  settingsPages: SettingsPageContribution[] = [],
) {
  function View() {
    const [active, setActive] = useState(section);
    return <PluginCenterModule section={active} onSection={setActive} onNavigate={onNavigate} />;
  }
  await act(async () => {
    root.render(
      <MotionProvider preference="reduced">
        <EngineProvider endpoint={endpoint}>
          <SettingsPagesContext.Provider value={settingsPages}>
            <View />
          </SettingsPagesContext.Provider>
        </EngineProvider>
      </MotionProvider>,
    );
  });
  await act(flush);
}

const byId = <T extends HTMLElement = HTMLElement>(id: string) => target.querySelector<T>(`[data-testid="${id}"]`)!;
const button = (label: string, within: ParentNode = target) =>
  [...within.querySelectorAll("button")].find(
    (node) => node.textContent?.trim() === label || node.getAttribute("aria-label") === label,
  )!;
const currentDialog = () => target.querySelector<HTMLDialogElement>("dialog[open]")!;
const selection = () => target.querySelector<HTMLButtonElement>('[data-testid="plugin-detail"] button[role="switch"]')!;
const writes = () => requests.filter(({ capability }) => changeCall(capability));
async function click(node: HTMLElement) {
  await act(async () => {
    node.focus();
    node.click();
    await flush();
  });
  await act(flush);
}

test("首屏等待权威列表，意图与启动失败或按需状态分开，窄屏从抽屉返回详情", async () => {
  narrow = true;
  preferences = "unrecognized";
  rows = [
    plugin("任务", {
      defaultEnabled: true,
      selectionSource: "user",
      desiredEnabled: true,
      runtimeState: "failed",
      reasonCode: "activation-failed",
      error: "合成失败",
    }),
    plugin("索引", { activation: "on-demand", desiredEnabled: true, reasonCode: "awaiting-activation" }),
  ];
  let release!: (value: unknown) => void;
  readList = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  await mount();
  expect(byId("plugin-loading").textContent).toContain("正在读取插件状态");
  expect(selection()).toBeNull();
  expect(byId("plugin-preferences-unrecognized").textContent).toContain("下次手动更改");

  await act(async () => {
    release(rows);
    await flush();
  });
  expect(selection().getAttribute("aria-checked")).toBe("true");
  expect(byId("plugin-detail").textContent).toContain("默认开启 · 用户选择");
  expect(byId("plugin-runtime-reason").textContent).toContain("合成失败");
  expect(byId("plugin-retry")).not.toBeNull();
  await click(byId("plugin-list-open"));
  expect(currentDialog()).toBe(byId("plugin-list-drawer"));
  await click(button("索引", currentDialog()));
  expect(currentDialog()).toBeNull();
  expect(document.activeElement?.textContent).toBe("索引");
  expect(byId("plugin-runtime-reason").textContent).toContain("首次使用此插件功能时启动");
  expect(writes()).toHaveLength(0);
});

test("依赖确认使用服务端精确集合，取消和新确认前没有提交，重置使用独立入口", async () => {
  rows = [plugin("汇总", { dependsOn: ["邮件"], selectionSource: "user" }), plugin("邮件")];
  let latest = ["邮件"];
  reply = (capability, input) => {
    if (capability === "plugins.resetToDefault") {
      rows = rows.map((p) => (p.id === "汇总" ? plugin(p.id) : p));
      return ok({ ...rows[0], alsoEnabled: [], alsoDisabled: [] });
    }
    if (capability !== "plugins.setEnabled") return failed("NOT_FOUND");
    const key = input["enabled"] ? "alsoEnabled" : "alsoDisabled";
    const expected = input["enabled"] ? latest : ["汇总"];
    if (JSON.stringify(input[key]) !== JSON.stringify(expected))
      return failed("INVALID_INPUT", {
        reason: "dependency-confirmation",
        alsoEnabled: input["enabled"] ? expected : [],
        alsoDisabled: input["enabled"] ? [] : expected,
      });
    rows = rows.map((p) =>
      p.id === input["id"] || (expected.includes(p.id) && input["enabled"])
        ? {
            ...p,
            selectionSource: "user" as const,
            desiredEnabled: Boolean(input["enabled"]),
            runtimeState: input["enabled"] ? ("active" as const) : ("inactive" as const),
            ...(input["enabled"] ? {} : { reasonCode: "plugin-disabled" as const }),
          }
        : p,
    );
    return ok({ ...rows.find(({ id }) => id === input["id"]), alsoEnabled: [], alsoDisabled: [] });
  };
  await mount();
  await click(selection());
  expect(byId("plugin-also-enable").textContent).toBe("邮件");
  await click(button("取消", currentDialog()));
  expect(currentDialog()).toBeNull();
  expect(document.activeElement).toBe(selection());
  expect(writes()).toHaveLength(1);
  expect(selection().getAttribute("aria-checked")).toBe("false");

  await click(selection());
  latest = ["邮件", "基础"];
  await click(byId("plugin-dependency-confirm"));
  expect(byId("plugin-also-enable").textContent).toBe("邮件基础");
  await click(byId("plugin-dependency-confirm"));
  expect(writes().at(-1)?.input).toMatchObject({
    id: "汇总",
    expectedVersion: "1.0.0",
    alsoEnabled: ["邮件", "基础"],
    alsoDisabled: [],
  });
  expect(selection().getAttribute("aria-checked")).toBe("true");
  await click(button("邮件"));
  await click(selection());
  expect(byId("plugin-also-disable").textContent).toBe("汇总");
  await click(byId("plugin-dependency-confirm"));
  expect(writes().at(-1)?.input).toMatchObject({ id: "邮件", enabled: false, alsoEnabled: [], alsoDisabled: ["汇总"] });
  await click(button("汇总"));
  expect(selection().getAttribute("aria-checked")).toBe("true");
  const beforeRestore = writes().length;
  await click(byId("plugin-restore"));
  expect(document.activeElement).toBe(button("取消", currentDialog()));
  await click(button("取消", currentDialog()));
  expect(writes()).toHaveLength(beforeRestore);
  expect(document.activeElement).toBe(byId("plugin-restore"));
  await click(byId("plugin-restore"));
  await click(byId("plugin-restore-confirm"));
  expect(writes().at(-1)).toEqual({
    capability: "plugins.resetToDefault",
    input: { id: "汇总", expectedVersion: "1.0.0" },
  });
  expect(selection().getAttribute("aria-checked")).toBe("false");
});

test("声明的能力按当前连接标明授权，未核实项不推断为已开放", async () => {
  const capabilities = ["tasks.list", "tasks.create", "tasks.internal", "tasks.unknown"];
  rows = [
    plugin("任务", {
      optionalDeps: ["日历"],
      permissions: ["files.read"],
      contributes: { modules: [], settingsPages: [], capabilities },
    }),
  ];
  reply = (name) =>
    name === "capabilities.list"
      ? ok([
          { plugin: "任务", name: "tasks.list", exposable: true, selected: true, exposed: false },
          { plugin: "任务", name: "tasks.create", exposable: true, selected: false },
          { plugin: "任务", name: "tasks.internal", exposable: false, selected: false },
          { plugin: "其他", name: "tasks.unknown", exposable: true, selected: true },
        ])
      : failed("NOT_FOUND");
  await mount();
  const detail = byId("plugin-permissions-runtime");
  expect(detail.textContent).toContain("日历");
  expect(detail.textContent).toContain("files.read");
  expect(selection().getAttribute("aria-checked")).toBe("false");
  await vi.waitFor(async () => {
    await act(flush);
    expect(
      [...byId("plugin-capabilities").querySelectorAll("code")].map((code) => code.parentElement?.textContent),
    ).toEqual([
      "tasks.list已选择开放，当前不可用",
      "tasks.create未开放",
      "tasks.internal不可对外开放",
      "tasks.unknown未核实",
    ]);
  });
  expect(writes()).toHaveLength(0);
});

test("依赖未运行时保留开启选择，可以从同一个开关直接关闭", async () => {
  rows = [
    plugin("汇总", {
      desiredEnabled: true,
      defaultEnabled: true,
      reasonCode: "dependency-disabled",
      dependsOn: ["邮件"],
      missingOrDisabledDeps: ["邮件"],
    }),
    plugin("邮件"),
  ];
  reply = () => {
    rows[0] = { ...rows[0]!, desiredEnabled: false, selectionSource: "user", reasonCode: "plugin-disabled" };
    return ok({ ...rows[0], alsoEnabled: [], alsoDisabled: [] });
  };
  await mount();
  expect(selection().getAttribute("aria-checked")).toBe("true");
  expect(byId("plugin-runtime-reason").textContent).toContain("所需插件 邮件");
  await click(selection());
  expect(writes()).toEqual([
    { capability: "plugins.setEnabled", input: { id: "汇总", expectedVersion: "1.0.0", enabled: false } },
  ]);
  expect(selection().getAttribute("aria-checked")).toBe("false");
  expect(byId("plugin-runtime-reason").dataset.reason).toBe("plugin-disabled");
});

test("重新信任取消后保持原状，过期回执重新读取摘要、权限与偏好", async () => {
  rows = [
    plugin("扩展", {
      origin: "external",
      desiredEnabled: true,
      reasonCode: "hash-mismatch",
      contentDigest: "old-digest",
      permissions: ["notes.read"],
    }),
  ];
  reply = (_capability, input) => {
    if (input["trustContent"] === "old-digest") {
      rows = [{ ...rows[0]!, contentDigest: "new-digest", permissions: ["notes.read", "tasks.read"] }];
      return failed("VERSION_CONFLICT");
    }
    rows = [
      plugin("扩展", { origin: "external", selectionSource: "user", desiredEnabled: true, runtimeState: "active" }),
    ];
    return ok({ ...rows[0], alsoEnabled: [], alsoDisabled: [] });
  };
  await mount();
  await click(button("外部 1"));
  await click(byId("plugin-trust"));
  expect(byId("plugin-trust-digest").textContent).toBe("old-digest");
  await click(button("取消", currentDialog()));
  expect(writes()).toHaveLength(0);
  await click(byId("plugin-trust"));
  const reads = requests.filter((r) => r.capability === "plugins.preferences.status").length;
  await click(byId("plugin-trust-confirm"));
  expect(byId("plugin-trust-updated").textContent).toContain("请重新核对");
  expect(byId("plugin-trust-digest").textContent).toBe("new-digest");
  expect(currentDialog().textContent).toContain("tasks.read");
  expect(requests.filter((r) => r.capability === "plugins.preferences.status").length).toBeGreaterThan(reads);
  await click(byId("plugin-trust-confirm"));
  expect(writes().map(({ input }) => input["trustContent"])).toEqual(["old-digest", "new-digest"]);
  expect(selection().getAttribute("aria-checked")).toBe("true");
  expect(currentDialog()).toBeNull();
});

test("写入结果不明确时重读权威状态，保留开启意图与失败重试入口", async () => {
  rows = [plugin("任务", { defaultEnabled: true })];
  reply = () => {
    rows = [
      plugin("任务", {
        defaultEnabled: true,
        selectionSource: "user",
        desiredEnabled: true,
        runtimeState: "failed",
        reasonCode: "activation-failed",
      }),
    ];
    preferences = "ready";
    return failed("INTERNAL", { outcome: "unknown" });
  };
  await mount();
  const reads = requests.filter((r) => r.capability === "plugins.list").length;
  await click(selection());
  expect(requests.filter((r) => r.capability === "plugins.list").length).toBeGreaterThan(reads);
  expect(byId("plugin-change-error").textContent).toContain("结果仍待确认");
  expect(byId("plugin-runtime-reason").textContent).toContain("启动失败，启用设置已保存");
  expect(selection().getAttribute("aria-checked")).toBe("true");
  expect(byId<HTMLButtonElement>("plugin-retry").disabled).toBe(false);
});

test("发现页用服务端摘要提交安装，内容变化后重新预览并恢复普通安装选择", async () => {
  let digest = "preview-one";
  const manifest = plugin("会议归档", { origin: "external", permissions: ["notes.read"] });
  reply = (capability, input) => {
    if (capability === "plugins.examples")
      return ok([
        { id: manifest.id, manifest, installed: rows.length > 0, publisher: "Huhu", tags: [], source: "/example" },
      ]);
    if (capability === "plugins.inspect")
      return ok({
        manifest,
        contentDigest: digest,
        permissions: [{ name: "notes.read", capabilities: ["notes.list"] }],
      });
    if (capability === "plugins.install") {
      if (input["expectedDigest"] === "preview-one") {
        digest = "preview-two";
        return failed("VERSION_CONFLICT");
      }
      rows = [manifest];
      return ok(manifest);
    }
    return failed("NOT_FOUND");
  };
  await mount("discover");
  await click(byId("plugin-example-install"));
  expect(byId("plugin-install-digest").textContent).toBe("preview-one");
  expect(byId("plugin-install-default").textContent).toContain("默认关闭");
  await click(byId("plugin-install-enable"));
  await click(byId("plugin-install-confirm"));
  expect(writes()[0]?.input).toEqual({
    source: "/example",
    grants: ["notes.read"],
    enable: true,
    expectedDigest: "preview-one",
  });
  expect(byId("plugin-install-preview-updated").textContent).toContain("重新核对");
  expect(byId("plugin-install-digest").textContent).toBe("preview-two");
  expect(byId<HTMLInputElement>("plugin-install-enable").checked).toBe(false);
  await click(byId("plugin-install-confirm"));
  expect(writes()[1]?.input).toEqual({ source: "/example", grants: ["notes.read"], expectedDigest: "preview-two" });
  expect(byId("plugin-detail").textContent).toContain("会议归档");
  expect(byId("plugin-action-result").textContent).toContain("已安装，当前未运行");
});

test("只读 Vault 保留详情与启动原因，停用与恢复默认不可操作", async () => {
  readOnly = true;
  rows = [
    plugin("扩展", {
      origin: "external",
      defaultEnabled: true,
      selectionSource: "user",
      desiredEnabled: true,
      reasonCode: "read-only",
    }),
  ];
  await mount();
  await click(button("外部 1"));
  expect(byId("plugin-readonly").textContent).toContain("只读");
  expect(byId("plugin-runtime-reason").textContent).toContain("无法启动外部扩展");
  expect(selection().disabled).toBe(true);
  expect(button("启用扩展").disabled).toBe(true);
  expect(byId<HTMLButtonElement>("plugin-restore").disabled).toBe(true);
  expect(byId<HTMLButtonElement>("plugin-uninstall").disabled).toBe(true);
  expect(writes()).toHaveLength(0);
});

test("列表单独启停其他插件，详情不跳转，重复写入受锁保护", async () => {
  rows = [plugin("任务"), plugin("邮件")];
  let release!: () => void;
  reply = async () => {
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    rows[1] = plugin("邮件", {
      desiredEnabled: true,
      runtimeState: "active",
      reasonCode: undefined,
      selectionSource: "user",
    });
    return ok({ ...rows[1], alsoEnabled: [], alsoDisabled: [] });
  };
  await mount();
  const toggle = button("启用邮件");
  expect(toggle.closest('[data-testid="plugin-row"]')).toBeNull();
  await click(toggle);
  expect(toggle.disabled).toBe(true);
  await click(toggle);
  expect(writes()).toEqual([
    { capability: "plugins.setEnabled", input: { id: "邮件", enabled: true, expectedVersion: "1.0.0" } },
  ]);
  await act(async () => {
    release();
    await flush();
  });
  await act(flush);
  expect(button("启用邮件").getAttribute("aria-checked")).toBe("true");
  expect(button("任务").getAttribute("aria-current")).toBe("true");
  expect(selection().getAttribute("aria-checked")).toBe("false");
});

test("键盘调整插件顺序后选择不变，既不启停插件也不写入其他资料库", async () => {
  rows = [plugin("任务"), plugin("知识库"), plugin("邮件")];
  await mount();
  const grip = button("调整邮件的位置");
  await act(async () => {
    grip.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    await flush();
  });
  expect(
    [...target.querySelectorAll('[data-testid="plugin-row"]')].map((node) => node.getAttribute("data-plugin")),
  ).toEqual(["任务", "邮件", "知识库"]);
  expect(button("任务").getAttribute("aria-current")).toBe("true");
  expect(writes()).toHaveLength(0);
  expect(window.localStorage.getItem("huhu.plugin-order.fixture")).toBe(JSON.stringify(["任务", "邮件", "知识库"]));
  expect(window.localStorage.getItem("huhu.plugin-order.other")).toBeNull();
});

test("保存启用选择失败才回退，已保存但启动失败要求保持开关及同一重试入口", async () => {
  rows = [plugin("任务")];
  let attempt = 0;
  reply = (capability) => {
    if (capability !== "plugins.setEnabled") return failed("NOT_FOUND");
    if (++attempt === 1) return failed("PERMISSION_DENIED");
    rows = [
      plugin("任务", {
        selectionSource: "user",
        desiredEnabled: true,
        runtimeState: attempt === 2 ? "failed" : "active",
        reasonCode: attempt === 2 ? "activation-failed" : undefined,
      }),
    ];
    return ok({ ...rows[0], alsoEnabled: [], alsoDisabled: [] });
  };
  await mount();
  const reads = requests.filter((r) => r.capability === "plugins.list").length;
  await click(selection());
  expect(requests.filter((r) => r.capability === "plugins.list").length).toBeGreaterThan(reads);
  expect(selection().getAttribute("aria-checked")).toBe("false");
  expect(byId("plugin-change-error").textContent).toContain("PERMISSION_DENIED");
  expect(byId("plugin-retry")).toBeNull();

  await click(selection());
  expect(selection().getAttribute("aria-checked")).toBe("true");
  expect(byId("plugin-action-result").textContent).toContain("选择已保存，插件启动失败");
  expect(byId("plugin-runtime-reason").dataset.reason).toBe("activation-failed");
  await click(byId("plugin-retry"));
  expect(selection().getAttribute("aria-checked")).toBe("true");
  expect(byId("plugin-retry")).toBeNull();
  expect(writes()).toEqual(
    Array.from({ length: 3 }, () => ({
      capability: "plugins.setEnabled",
      input: { id: "任务", expectedVersion: "1.0.0", enabled: true },
    })),
  );
});

test("运行与工具开放独立，正常贡献路由到真实设置注册，停用后不再提供贡献入口", async () => {
  const contributed = { modules: ["tasks"], settingsPages: ["tasks-preferences"], capabilities: ["tasks.list"] };
  rows = [
    plugin("任务", {
      desiredEnabled: true,
      runtimeState: "active",
      reasonCode: undefined,
      selectionSource: "user",
      contributes: contributed,
    }),
  ];
  reply = (capability) => {
    if (capability === "capabilities.list")
      return ok([{ plugin: "任务", name: "tasks.list", exposable: true, selected: true }]);
    if (capability !== "plugins.setEnabled") return failed("NOT_FOUND");
    rows = [plugin("任务", { selectionSource: "user", contributes: contributed })];
    return ok({ ...rows[0], alsoEnabled: [], alsoDisabled: [] });
  };
  const navigate = vi.fn();
  await mount("installed", navigate, [
    { id: "tasks-preferences", plugin: "任务", title: "任务设置", icon: null, order: 0, component: () => null },
  ]);
  await click(byId("plugin-open"));
  await click(byId("plugin-settings"));
  expect(navigate.mock.calls).toEqual([["tasks"], ["settings", "tasks-preferences"]]);
  expect(writes()).toHaveLength(0);
  expect(byId("plugin-capabilities").textContent).toContain("tasks.list已选择开放");
  await click(selection());
  expect(selection().getAttribute("aria-checked")).toBe("false");
  expect(byId("plugin-open")).toBeNull();
  expect(byId("plugin-settings")).toBeNull();
  expect(byId("plugin-capabilities").textContent).toContain("tasks.list已选择开放");
  expect(writes()).toEqual([
    { capability: "plugins.setEnabled", input: { id: "任务", expectedVersion: "1.0.0", enabled: false } },
  ]);
});

test("工具授权读取失败只显示未核实，真实重读仍区分未知与明确未开放", async () => {
  rows = [
    plugin("任务", {
      contributes: { modules: [], settingsPages: [], capabilities: ["tasks.list", "tasks.create"] },
    }),
  ];
  let ready = false;
  reply = (capability) => {
    if (capability !== "capabilities.list") return failed("NOT_FOUND");
    return ready
      ? ok([
          { plugin: "任务", name: "tasks.list", exposable: true, selected: null },
          { plugin: "任务", name: "tasks.create", exposable: true, selected: false },
        ])
      : failed("PERMISSION_DENIED");
  };
  await mount();
  const grants = () =>
    [...byId("plugin-capabilities").querySelectorAll("code")].map((code) => code.parentElement?.textContent);
  await vi.waitFor(async () => {
    await act(flush);
    expect(byId("plugin-capabilities").textContent).toContain("当前连接无法核实工具授权");
    expect(grants()).toEqual(["tasks.list未核实", "tasks.create未核实"]);
  });
  ready = true;
  const reads = requests.filter((r) => r.capability === "capabilities.list").length;
  await click(button("重试读取授权", byId("plugin-capabilities")));
  expect(requests.filter((r) => r.capability === "capabilities.list").length).toBeGreaterThan(reads);
  expect(grants()).toEqual(["tasks.list未确认授权", "tasks.create未开放"]);
  expect(writes()).toHaveLength(0);
});

test("卸载扩展的明确确认与默认保留数据保持独立，取消不发写请求", async () => {
  rows = [plugin("扩展", { origin: "external", reasonCode: "invalid-manifest" })];
  reply = (capability) => {
    if (capability !== "plugins.uninstall") return failed("NOT_FOUND");
    rows = [];
    return ok({});
  };
  await mount();
  await click(button("外部 1"));
  await click(byId("plugin-uninstall"));
  expect(currentDialog()).toBe(byId("plugin-uninstall-dialog"));
  expect(currentDialog().querySelector("input")?.checked).toBe(false);
  expect(currentDialog().querySelector("input")?.disabled).toBe(true);
  await click(button("取消", currentDialog()));
  expect(requests.filter((r) => r.capability === "plugins.uninstall")).toHaveLength(0);
  await click(byId("plugin-uninstall"));
  expect(currentDialog().querySelector("input")?.checked).toBe(false);
  await click(byId("plugin-uninstall-confirm"));
  expect(requests.filter((r) => r.capability === "plugins.uninstall")).toEqual([
    {
      capability: "plugins.uninstall",
      input: {
        id: "扩展",
        expectedVersion: "1.0.0",
        expectedInstallationId: null,
        expectedDigest: null,
        eraseData: false,
      },
    },
  ]);
  expect(byId("plugin-action-result").textContent).toContain("扩展已卸载");
  expect(currentDialog()).toBeNull();
});

test("卸载提交遭遇换包冲突，即使列表仍是原摘要也作废本次擦除确认", async () => {
  const installationId = "5aef08aa-fc76-44f4-980f-3aea42996553";
  rows = [plugin("扩展", { origin: "external", installationId, contentDigest: "1.0.0:first" })];
  reply = () => failed("VERSION_CONFLICT");
  await mount();
  await click(button("外部 1"));
  await click(byId("plugin-uninstall"));
  await click(currentDialog().querySelector("input")!);
  await click(byId("plugin-uninstall-confirm"));
  expect(requests.filter((r) => r.capability === "plugins.uninstall")).toEqual([
    {
      capability: "plugins.uninstall",
      input: {
        id: "扩展",
        expectedVersion: "1.0.0",
        expectedInstallationId: installationId,
        expectedDigest: "1.0.0:first",
        eraseData: true,
      },
    },
  ]);
  expect(currentDialog()).toBeNull();
  expect(byId("plugin-change-error").textContent).toContain("重新确认卸载");
  await click(byId("plugin-uninstall"));
  expect(currentDialog().querySelector("input")?.checked).toBe(false);
});

test.each(["TypeError", "INTERNAL"])("卸载时遇到 %s，回读未变化也关闭旧确认并清除擦除选择", async (failure) => {
  const installationId = "bd804d45-2a62-4dce-86b5-4d9abcdfdc11";
  rows = [plugin("扩展", { origin: "external", installationId, contentDigest: "1.0.0:first" })];
  reply = (capability) => {
    if (capability !== "plugins.uninstall") return failed("NOT_FOUND");
    if (failure === "TypeError") throw new TypeError("Failed to fetch");
    return failed("INTERNAL");
  };
  await mount();
  await click(button("外部 1"));
  await click(byId("plugin-uninstall"));
  await click(currentDialog().querySelector("input")!);
  const reads = () => requests.filter((r) => r.capability === "plugins.list").length;
  const before = reads();
  await click(byId("plugin-uninstall-confirm"));
  expect(reads()).toBeGreaterThan(before);
  expect(currentDialog()).toBeNull();
  expect(byId("plugin-change-error").textContent).toContain("卸载结果仍待确认");
  await click(byId("plugin-uninstall"));
  expect(currentDialog().querySelector("input")?.checked).toBe(false);
  const calls = requests.filter((r) => r.capability === "plugins.uninstall");
  expect(calls).toHaveLength(1);
  expect(calls[0]?.input).toMatchObject({ expectedInstallationId: installationId, eraseData: true });
});

function gridEntries() {
  const grid = byId("plugin-permissions-runtime").querySelector("dl.hu-key-value-grid");
  return [...(grid?.querySelectorAll(":scope > div") ?? [])].map((row) => [
    row.querySelector("dt")?.textContent,
    row.querySelector("dd")?.textContent,
  ]);
}

function requiredPermissions() {
  const list = byId<HTMLDListElement>("plugin-required-permissions");
  expect(list.tagName).toBe("DL");
  expect(list.querySelector("dt")?.textContent).toBe("所需权限");
  return {
    codes: [...list.querySelectorAll("dd code")].map((node) => node.textContent),
    text: list.querySelector("dd")?.textContent,
  };
}

test("内置详情用共享七项定义网格，权限独立且列表键盘排序与两处开关仍按原选择", async () => {
  rows = [plugin("核心测试", { dependsOn: ["必需项"], optionalDeps: ["可选项"] }), plugin("必需项"), plugin("可选项")];
  reply = (capability, input) => {
    if (capability !== "plugins.setEnabled") return failed("NOT_FOUND");
    rows = rows.map((p): PluginStatus =>
      p.id === input["id"]
        ? {
            ...p,
            desiredEnabled: Boolean(input["enabled"]),
            selectionSource: "user",
            runtimeState: input["enabled"] ? "active" : "inactive",
            reasonCode: input["enabled"] ? undefined : "plugin-disabled",
          }
        : p,
    );
    return ok({ ...rows.find((p) => p.id === input["id"])!, alsoEnabled: [], alsoDisabled: [] });
  };
  await mount();
  await click(button("核心测试"));
  expect(gridEntries()).toEqual([
    ["生效范围", "当前资料库"],
    ["目标状态", "已停用"],
    ["运行状态", "已停用"],
    ["选择来源", "插件默认"],
    ["激活时机", "打开资料库时"],
    ["所需插件", "必需项"],
    ["可选依赖", "可选项"],
  ]);
  expect(requiredPermissions()).toEqual({ codes: [], text: "内置清单" });
  const grip = button("调整可选项的位置");
  await act(async () => {
    grip.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    await flush();
  });
  expect(
    [...target.querySelectorAll('[data-testid="plugin-row"]')].map((node) => node.getAttribute("data-plugin")),
  ).toEqual(["核心测试", "可选项", "必需项"]);
  expect(button("核心测试").getAttribute("aria-current")).toBe("true");
  expect(writes()).toHaveLength(0);
  await click(button("启用核心测试"));
  expect(gridEntries()).toContainEqual(["目标状态", "已启用"]);
  expect(gridEntries()).toContainEqual(["运行状态", "运行中"]);
  expect(selection().getAttribute("aria-checked")).toBe("true");
  await click(selection());
  expect(selection().getAttribute("aria-checked")).toBe("false");
  expect(gridEntries()).toContainEqual(["目标状态", "已停用"]);
  expect(gridEntries()).toContainEqual(["选择来源", "用户选择"]);
  expect(writes()).toEqual([
    { capability: "plugins.setEnabled", input: { id: "核心测试", enabled: true, expectedVersion: "1.0.0" } },
    { capability: "plugins.setEnabled", input: { id: "核心测试", enabled: false, expectedVersion: "1.0.0" } },
  ]);
});

test("外部详情八项包含真实摘要信任变化，权限代码与工具授权独立，取消和确认仍是原动作", async () => {
  const permissions = ["notes.read", "tasks.read"];
  const contributes = { modules: [], settingsPages: [], capabilities: ["external.notes"] };
  const original = plugin("外部扩展", {
    origin: "external",
    activation: "on-demand",
    desiredEnabled: true,
    selectionSource: "user",
    reasonCode: "hash-mismatch",
    contentDigest: "synthetic-current-digest",
    permissions,
    contributes,
  });
  rows = [original];
  reply = (capability, input) => {
    if (capability === "capabilities.list")
      return ok([{ plugin: original.id, name: "external.notes", exposable: true, selected: null }]);
    if (capability !== "plugins.setEnabled" || input["trustContent"] !== original.contentDigest)
      return failed("PERMISSION_DENIED");
    rows = [{ ...original, runtimeState: "active", reasonCode: undefined }];
    return ok({ ...rows[0], alsoEnabled: [], alsoDisabled: [] });
  };
  await mount();
  await click(button("外部 1"));
  expect(gridEntries()).toEqual([
    ["生效范围", "当前资料库"],
    ["目标状态", "已启用"],
    ["运行状态", "未运行"],
    ["选择来源", "用户选择"],
    ["激活时机", "首次使用时"],
    ["所需插件", "无"],
    ["可选依赖", "无"],
    ["本机信任", "需重新核对"],
  ]);
  expect(requiredPermissions().codes).toEqual(permissions);
  expect(byId("plugin-capabilities").textContent).toContain("external.notes未确认授权");
  await click(byId("plugin-trust"));
  expect(byId("plugin-trust-digest").textContent).toBe(original.contentDigest);
  expect([...currentDialog().querySelectorAll("li code")].map((node) => node.textContent)).toEqual(permissions);
  await click(button("取消", currentDialog()));
  expect(writes()).toHaveLength(0);
  expect(selection().getAttribute("aria-checked")).toBe("true");
  expect(gridEntries()).toContainEqual(["本机信任", "需重新核对"]);
  await click(byId("plugin-trust"));
  await click(byId("plugin-trust-confirm"));
  expect(writes()).toEqual([
    {
      capability: "plugins.setEnabled",
      input: { id: original.id, expectedVersion: "1.0.0", enabled: true, trustContent: original.contentDigest },
    },
  ]);
  expect(selection().getAttribute("aria-checked")).toBe("true");
  expect(gridEntries()).toContainEqual(["本机信任", "已核对当前包"]);
  expect(gridEntries()).toContainEqual(["运行状态", "运行中"]);
  expect(requiredPermissions().codes).toEqual(permissions);
  expect(byId("plugin-capabilities").textContent).toContain("external.notes未确认授权");
});

test("外部未声明权限不造出代码项，仍独立展示无和八项状态", async () => {
  rows = [
    plugin("空权限扩展", {
      origin: "external",
      desiredEnabled: true,
      runtimeState: "active",
      reasonCode: undefined,
      permissions: [],
    }),
  ];
  await mount();
  await click(button("外部 1"));
  expect(gridEntries()).toHaveLength(8);
  expect(gridEntries()).toContainEqual(["本机信任", "已核对当前包"]);
  expect(requiredPermissions()).toEqual({ codes: [], text: "无" });
  expect(writes()).toHaveLength(0);
});

test.each(["恢复", "撤权"])("选择保存后列表断流不会回退开关或重复写入，重读%s后丢弃旧回执", async (outcome) => {
  rows = [plugin("任务")];
  reply = () => {
    readList = async () => {
      throw new TypeError("连接中断");
    };
    return ok({
      ...plugin("任务", {
        selectionSource: "user",
        desiredEnabled: true,
        runtimeState: "failed",
        reasonCode: "activation-failed",
        error: "启动未完成",
      }),
      alsoEnabled: [],
      alsoDisabled: [],
    });
  };
  await mount();
  await click(selection());
  expect(selection().getAttribute("aria-checked")).toBe("true");
  expect(button("启用任务").getAttribute("aria-checked")).toBe("true");
  expect(selection().disabled).toBe(true);
  expect(byId("plugin-runtime-reason").textContent).toContain("启动未完成");
  expect(byId<HTMLButtonElement>("plugin-retry").disabled).toBe(true);
  await click(byId("plugin-retry"));
  expect(writes()).toHaveLength(1);
  listDenied = outcome === "撤权";
  readList = async () => rows;
  await click(button("重试读取"));
  expect(target.textContent).not.toContain("启动未完成");
  expect(target.textContent).not.toContain("选择已保存");
  expect(byId("plugin-retry")).toBeNull();
  if (listDenied) expect(byId("plugin-detail")).toBeNull();
  else {
    expect(selection().getAttribute("aria-checked")).toBe("false");
    expect(selection().disabled).toBe(false);
  }
  expect(writes()).toHaveLength(1);
});

test("插件中心分别显示开放选择、运行可用性和主体授权边界", async () => {
  rows = [
    plugin("任务", {
      desiredEnabled: true,
      runtimeState: "active",
      reasonCode: undefined,
      contributes: { modules: [], settingsPages: [], capabilities: ["tasks.list", "tasks.create"] },
    }),
    plugin("mcp", {
      desiredEnabled: true,
      runtimeState: "active",
      reasonCode: undefined,
      contributes: { modules: ["mcp"], settingsPages: [], capabilities: [] },
    }),
  ];
  reply = (name) =>
    name === "capabilities.list"
      ? ok([
          { plugin: "任务", name: "tasks.list", exposable: true, selected: true, exposed: true },
          { plugin: "任务", name: "tasks.create", exposable: true, selected: true, exposed: false },
        ])
      : failed("NOT_FOUND");
  const navigate = vi.fn();
  await mount("installed", navigate);
  await click(button("任务"));
  await vi.waitFor(async () => {
    await act(flush);
    const [available, withheld] = byId("plugin-capabilities").querySelectorAll(".shell-plugin-capability");
    expect(available?.textContent).toContain("已选择开放，主体授权须另行核实");
    expect(withheld?.textContent).toContain("已选择开放，当前不可用");
  });
  await click(button("在能力目录核对 tasks.list"));
  expect(navigate).toHaveBeenCalledWith("mcp");
  expect(writes()).toEqual([]);
});
