// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Authorizations } from "../src/ui/Authorizations.js";
import { ForwardingPanel } from "../src/ui/ForwardingPanel.js";
import { MonitorSidebar } from "../src/ui/MonitorSidebar.js";
import { SshSharedTools } from "../src/ui/SshSharedTools.js";
import { TransferCenter } from "../src/ui/TransferCenter.js";

// Reuse the desktop renderer for the component test.
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const call = vi.fn(async (_capability: string, _input?: unknown): Promise<unknown> => ({}));
const engine = { call, vaultId: "vault" };
const data = new Map<string, unknown>();
const queries = { invalidateQueries: async () => undefined };
vi.mock("@huhu/workbench", () => ({
  useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }),
  useEngine: () => engine,
  useEngineEvents: () => undefined,
  useQueryClient: () => queries,
  refreshCapabilityRead: async () => undefined,
  useCapability: (name: string) => ({
    data: data.get(name),
    isPending: !data.has(name),
    isError: false,
    error: null,
    refetch: async () => ({}),
  }),
  host: () => ({ copyText: async () => undefined }),
  CapabilityError: class CapabilityError extends Error {},
}));

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  call.mockClear();
  data.clear();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: function close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function render(node: ReactNode) {
  await act(async () => {
    root.render(node);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}
const click = (node: Element | null | undefined) => act(async () => (node as HTMLElement).click());
const fill = (input: HTMLInputElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const pointer = (target: Element, type: string, x: number, y = 0) =>
  act(() => {
    const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y });
    Object.assign(event, { pointerId: 1, isPrimary: true });
    target.dispatchEvent(event);
  });
const names = (nodes: Iterable<Element>) => [...nodes].map((node) => node.textContent);
async function menuLabels(surface: Element) {
  const trigger = surface.querySelector<HTMLButtonElement>("button[aria-haspopup='menu']")!;
  await click(trigger);
  const menu = document.getElementById(trigger.getAttribute("aria-controls")!)!;
  const result = names(menu.querySelectorAll("[role^='menuitem'] > .hu-action-menu-label"));
  await click(trigger);
  return result;
}
const local = { kind: "local", path: "/tmp/a.bin" };
const remote = {
  kind: "remote",
  path: "/home/test/a.bin",
  fileSessionId: "file-session",
  session: { name: "主机", user: "u", host: "h", port: 22 },
};
const job = (transferId: string, state: string, extra: Record<string, unknown> = {}) => ({
  transferId,
  batchId: undefined,
  state,
  source: local,
  target: remote,
  directory: false,
  bytes: 5,
  total: 10,
  bytesPerSecond: 3,
  ...extra,
});

test("传输中心：状态筛选胶囊只显示对应任务，行末只有一个主操作，其余动作在溢出菜单", async () => {
  data.set("ssh.transfers.list", {
    canQueue: true,
    liveLimit: 8,
    parallel: 2,
    batches: [],
    jobs: [
      job("running", "running"),
      job("paused", "paused"),
      job("waiting", "waiting"),
      job("failed", "failed", { message: "远端连接中断", errorCode: "IO" }),
      job("uncertain", "uncertain"),
      job("done", "completed", { bytes: 10 }),
    ],
  });
  await render(<TransferCenter onOrigin={() => {}} />);
  const center = container.querySelector("[data-testid='ssh-transfer-center']")!;
  expect(center.querySelector("details")).toBeNull();
  expect(
    names(center.querySelectorAll("[role='tablist'][aria-label='传输状态'] [role='tab']")).map((text) => text?.trim()),
  ).toEqual(["全部", "进行中", "已完成", "失败"]);
  const row = (id: string) => center.querySelector(`[data-testid='ssh-transfer-row'][data-transfer-id='${id}']`)!;
  const mainActions = Object.fromEntries(
    ["running", "paused", "waiting", "failed", "uncertain", "done"].map((id) => [
      id,
      [...row(id).querySelectorAll(":scope > button:not([aria-haspopup])")].map((button) => button.textContent),
    ]),
  );
  expect(mainActions).toEqual({
    running: ["暂停"],
    paused: ["继续"],
    waiting: ["处理冲突"],
    failed: ["重试原任务"],
    uncertain: ["重查提交结果"],
    done: [],
  });
  expect(await menuLabels(row("running"))).toEqual(["传输详情", "返回原文件会话", "取消传输"]);
  expect(await menuLabels(row("done"))).toEqual(["传输详情", "返回原文件会话"]);

  await click(row("running").querySelector(":scope > button"));
  expect(call).toHaveBeenCalledWith("ssh.transfers.pause", { transferId: "running" }, { write: true });
  await click(row("paused").querySelector(":scope > button"));
  expect(call).toHaveBeenCalledWith("ssh.transfers.resume", { transferId: "paused" }, { write: true });
  await click(row("failed").querySelector(":scope > button"));
  expect(call).toHaveBeenCalledWith("ssh.transfers.retry", { transferId: "failed" }, { write: true });

  await click([...center.querySelectorAll("[role='tab']")].find((tab) => tab.textContent?.trim() === "失败"));
  expect(
    [...center.querySelectorAll("[data-testid='ssh-transfer-row']")].map((node) =>
      node.getAttribute("data-transfer-id"),
    ),
  ).toEqual(["failed"]);
  await click([...center.querySelectorAll("[role='tab']")].find((tab) => tab.textContent?.trim() === "已完成"));
  expect(
    [...center.querySelectorAll("[data-testid='ssh-transfer-row']")].map((node) =>
      node.getAttribute("data-transfer-id"),
    ),
  ).toEqual(["done"]);
});

test("传输分类共用拖动进度，失败批次只链接到当前明细", async () => {
  data.set("ssh.transfers.list", {
    canQueue: true,
    liveLimit: 8,
    parallel: 2,
    jobs: [
      job("failed", "failed", { batchId: "mixed", source: { ...local, path: "/tmp/失败项" } }),
      job("done", "completed", { batchId: "mixed" }),
      job("other", "completed", { batchId: "other" }),
    ],
    batches: [
      { batchId: "mixed", state: "partial", source: local, target: remote, children: ["failed", "done"] },
      { batchId: "other", state: "completed", source: local, target: remote, children: ["other"] },
    ],
  });
  await render(<TransferCenter onOrigin={() => {}} />);
  const bar = container.querySelector<HTMLElement>('[aria-label="传输状态"]')!;
  bar.getBoundingClientRect = () => new DOMRect(0, 0, 400, 40);
  await pointer(bar, "pointerdown", 100);
  await pointer(bar, "pointermove", 150);
  expect(container.querySelector<HTMLElement>(".hu-swipe-indicator")!.style.transform).toBe("translateX(50%)");
  expect(container.querySelector<HTMLElement>(".hu-swipe-track")!.style.transform).toBe("translateX(-50%)");
  await pointer(bar, "pointercancel", 150);
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
  await click(bar.querySelector('[data-value="failed"]'));
  const panel = container.querySelector('[role="tabpanel"]:not([inert])')!;
  expect(
    [...panel.querySelectorAll<HTMLElement>('[data-testid="ssh-transfer-batch"]')].map(
      (batch) => batch.dataset.batchId,
    ),
  ).toEqual(["mixed"]);
  const children = panel.querySelectorAll<HTMLButtonElement>(".ssh-transfer-batch li button");
  expect(children).toHaveLength(1);
  expect(children[0]!.textContent).toContain("失败项");
  await click(children[0]);
  expect(document.activeElement).toBe(panel.querySelector('[data-transfer-id="failed"]'));
  expect(call).not.toHaveBeenCalled();
});

const host = { id: "host", name: "回环", host: "127.0.0.1", port: 22, user: "fixture" };
const rule = {
  id: "rule",
  name: "预览",
  hostId: "host",
  mode: "local",
  relay: "ssh",
  listenPort: 43190,
  target: { host: "127.0.0.1", port: 5173 },
  revision: 3,
  resume: true,
  boundTarget: true,
};

test("新建转发：遮罩和 Esc 保留草稿，保存成功后清空", async () => {
  data.set("ssh.forwarding.rules.list", []);
  data.set("ssh.forwarding.runs.list", []);
  await render(<ForwardingPanel hosts={[host] as never} onReview={() => {}} />);
  const button = (label: string) =>
    [...container.querySelectorAll("button")].find((node) => node.textContent?.trim() === label)!;
  const dialog = () => container.querySelector<HTMLDialogElement>("dialog[open]")!;
  const input = (name: string) => dialog().querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  const open = () => click(button("新建规则"));
  await open();
  await fill(input("name"), "开发转发");
  await fill(input("targetPort"), "8088");
  const pressed = dialog();
  await pointer(pressed, "pointerdown", -10, -10);
  expect(dialog()).not.toBeNull();
  expect(dialog()).toBe(pressed);
  expect(input("name").value).toBe("开发转发");
  expect(input("targetPort").value).toBe("8088");
  expect(call).not.toHaveBeenCalled();
  await pointer(pressed, "pointerup", -10, -10);
  expect(dialog()).toBeNull();
  await open();
  expect(input("name").value).toBe("开发转发");
  expect(input("targetPort").value).toBe("8088");
  await act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(call).not.toHaveBeenCalled();
  await open();
  await click(button("保存规则"));
  expect(call).toHaveBeenCalledWith(
    "ssh.forwarding.rules.save",
    expect.objectContaining({ name: "开发转发", target: { host: "127.0.0.1", port: 8088 } }),
    { write: true },
  );
  await open();
  expect(input("name").value).toBe("");
});

test("端口转发：每条规则一个启停开关，自动端口、计划、指纹、编辑和删除在行末菜单", async () => {
  data.set("ssh.forwarding.rules.list", [rule]);
  data.set("ssh.forwarding.runs.list", []);
  await render(<ForwardingPanel hosts={[host] as never} onReview={() => {}} onPlan={() => {}} />);
  const panel = container.querySelector("[data-testid='ssh-forwarding']")!;
  expect(panel.querySelector("details")).toBeNull();
  const row = panel.querySelector("[data-testid='ssh-forward-rule']")!;
  const toggle = row.querySelector<HTMLElement>("[role='switch']")!;
  expect(toggle.getAttribute("aria-label")).toBe("预览 启用转发");
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  expect(await menuLabels(row)).toEqual(["断线恢复计划…", "编辑…", "删除…"]);
  expect(row.querySelectorAll("[role='status']")).toHaveLength(1);
  await click(toggle);
  expect(call).toHaveBeenCalledWith("ssh.forwarding.runs.start", { id: "rule", expectedRevision: 3 }, { write: true });
});

test("端口转发：监听中的规则开关为开，切换即停止；等待核对指纹时菜单给出核对入口；端口被占用时可改用自动端口", async () => {
  data.set("ssh.forwarding.rules.list", [rule]);
  data.set("ssh.forwarding.runs.list", [
    {
      id: "run",
      ruleId: "rule",
      revision: 3,
      state: "waiting",
      accepted: 0,
      active: 0,
      uploaded: 0,
      downloaded: 0,
      prompt: { promptId: "prompt" },
    },
  ]);
  await render(<ForwardingPanel hosts={[host] as never} onReview={() => {}} />);
  let row = container.querySelector("[data-testid='ssh-forward-rule']")!;
  expect(row.querySelector("[role='switch']")?.getAttribute("aria-checked")).toBe("true");
  expect(await menuLabels(row)).toEqual(["核对主机指纹…", "编辑…", "删除…"]);
  expect(row.querySelector("[role='status']")?.textContent).toBe("等待核对主机指纹");
  await click(row.querySelector("[role='switch']"));
  expect(call).toHaveBeenCalledWith("ssh.forwarding.runs.stop", { id: "rule", expectedRevision: 3 }, { write: true });

  data.set("ssh.forwarding.runs.list", [
    {
      id: "run",
      ruleId: "rule",
      revision: 3,
      state: "failed",
      message: "端口 43190 已被占用",
      accepted: 0,
      active: 0,
      uploaded: 0,
      downloaded: 0,
    },
  ]);
  await render(<ForwardingPanel hosts={[host] as never} onReview={() => {}} />);
  row = container.querySelector("[data-testid='ssh-forward-rule']")!;
  expect(row.querySelector("[role='switch']")?.getAttribute("aria-checked")).toBe("false");
  expect(await menuLabels(row)).toContain("改用自动分配端口并启动");
});

test("配置管理权包含截止日，失效时间按资料库时区跨年显示", async () => {
  const grant = { subject: "cli", expiresOn: "2026-12-31" };
  data.set("gateway.get", {
    mcp: { enabled: false },
    toolAccess: { state: "ready", revision: 7, resources: { "ssh.management": [grant] } },
  });
  await render(<Authorizations hosts={[]} />);
  expect(container.textContent).toContain("2027年1月1日 08:00");
  expect(container.textContent).not.toMatch(/UTC|AM|PM/);
  expect(grant.expiresOn).toBe("2026-12-31");
});

test("SSH 共享工具：能力目录、客户端配置、网关活动分段切换，配置示例不含令牌", async () => {
  data.set("gateway.get", {
    mcp: { enabled: true, url: "http://127.0.0.1:1/mcp" },
    toolAccess: { state: "ready", revision: 7 },
  });
  data.set("capabilities.list", [
    {
      name: "ssh.hosts.list",
      plugin: "ssh",
      title: "主机列表",
      availability: "active",
      exposable: true,
      exposed: true,
    },
  ]);
  data.set("gateway.audit.list", [
    { at: "2026-12-01T00:00:00.000Z", entry: "mcp", capability: "ssh.hosts.list", code: "ok" },
  ]);
  await render(<SshSharedTools />);
  const section = container.querySelector("[data-testid='ssh-shared-tools']")!;
  expect(section.querySelector("details")).toBeNull();
  expect(section.querySelector("[data-testid='ssh-tool-policy-revision']")?.textContent).toBe("7");
  const tabs = [...section.querySelectorAll("[role='tablist'][aria-label='共享工具页签'] [role='tab']")];
  expect(names(tabs).map((text) => text?.trim())).toEqual(["能力目录", "客户端配置", "网关活动"]);
  expect(section.querySelector("li")?.textContent).toContain("ssh.hosts.list");
  expect(section.querySelector("li")?.textContent).toContain("已开放");
  await click(tabs[1]);
  expect(section.querySelector("pre")?.textContent).toContain("Bearer <外部工具访问密钥>");
  expect(section.querySelector("pre")?.textContent).toContain("http://127.0.0.1:1/mcp");
  await click(tabs[2]);
  expect(section.querySelector("time")?.textContent).toContain("12月1日 08:00:00");
  expect(section.querySelector("li")?.textContent).toContain("ssh.hosts.list");
  expect(section.querySelector("li")?.textContent).toContain("ok");
});

test("资源监控：分段周期、指标卡与详细采样弹层；暂停、停靠等次要操作在菜单里", async () => {
  const sample = {
    cpu: 18.5,
    memory: { total: 32 * 1024 ** 3, available: 26 * 1024 ** 3 },
    disk: { mount: "/", total: 100, available: 37 },
    network: { received: 2048, sent: 512 },
    cores: [{ index: 0, percent: 50 }],
    interfaces: [{ name: "eth0", received: 1, sent: 2 }],
  };
  const session = {
    id: "monitor",
    interval: 2,
    host: {
      state: "running",
      platform: "linux",
      interval: 2,
      subscribers: 1,
      latest: { at: 1_700_000_000_000, sample },
      history: [
        { at: 1_700_000_000_000, sample },
        { at: 1_700_000_002_000, sample: null },
      ],
    },
  };
  call.mockImplementation(async (capability: string) => (capability === "ssh.monitor.session.open" ? session : {}));
  data.set("ssh.monitor.session.get", session);
  await render(
    <MonitorSidebar
      hostId="host"
      shellId="shell"
      name="终端"
      shown
      dock="right"
      onDock={() => {}}
      onClose={() => {}}
    />,
  );
  const side = container.querySelector("[data-testid='ssh-monitor-sidebar']")!;
  expect(side.querySelector("details")).toBeNull();
  const periods = [...side.querySelectorAll("[role='tablist'][aria-label='采样周期'] [role='tab']")];
  expect(names(periods).map((text) => text?.trim())).toEqual(["1 秒", "2 秒", "5 秒"]);
  expect(periods[1]?.getAttribute("aria-selected")).toBe("true");
  expect(side.querySelector("[role='status']")?.textContent).toBe("正在采样 · Linux");
  expect(names(side.querySelectorAll("article[aria-label] > strong"))).toEqual([
    "18.5%",
    "6.0 GiB / 32.0 GiB",
    "63%",
    "↓2.0 KiB/秒 ↑512 字节/秒",
  ]);
  expect([...side.querySelectorAll("article[aria-label]")].map((card) => card.getAttribute("aria-label"))).toEqual([
    "CPU",
    "内存",
    "磁盘",
    "网络",
  ]);
  expect(await menuLabels(side)).toEqual(["停靠在左侧", "停靠在右侧", "暂停", "监控 sudo", "服务器工具", "关闭监控"]);
  await click(periods[2]);
  expect(call).toHaveBeenCalledWith(
    "ssh.monitor.session.change",
    { action: "interval", interval: 5, id: "monitor" },
    { write: true },
  );
  await click([...side.querySelectorAll("button")].find((button) => button.textContent === "详细采样"));
  const detail = side.querySelector("dialog")!;
  expect(detail.textContent).toContain("CPU 核心与网络接口");
  expect(detail.textContent).toContain("CPU 0 · 50.0%");
  expect(detail.textContent).toContain("采样空隙");
  expect(detail.querySelector("[role='status']")).toBeNull();
});

test("资源监控：连接抽屉里的监控页签是固定页签，菜单没有停靠与关闭监控", async () => {
  const session = {
    id: "monitor",
    interval: 2,
    host: { state: "running", platform: "linux", interval: 2, subscribers: 1, latest: undefined, history: [] },
  };
  call.mockImplementation(async (capability: string) => (capability === "ssh.monitor.session.open" ? session : {}));
  data.set("ssh.monitor.session.get", session);
  await render(<MonitorSidebar hostId="host" shellId="shell" name="终端" shown />);
  const side = container.querySelector("[data-testid='ssh-monitor-sidebar']")!;
  expect(await menuLabels(side)).toEqual(["暂停", "监控 sudo", "服务器工具"]);
});

test("转发流量沿用共享1024字节单位，本机与外部运行都保留可访问的原始字节", async () => {
  data.set("ssh.forwarding.rules.list", [rule]);
  data.set("ssh.forwarding.runs.list", [
    {
      id: "local-run",
      ruleId: rule.id,
      revision: rule.revision,
      state: "running",
      listener: { device: "local", host: "127.0.0.1", port: rule.listenPort },
      active: 1,
      accepted: 1,
      uploaded: 1536,
      downloaded: 2 * 1024 ** 2,
    },
    {
      id: "external-run",
      ruleId: rule.id,
      revision: rule.revision,
      source: "external",
      state: "interrupted",
      active: 0,
      accepted: 2,
      uploaded: 1024 ** 3,
      downloaded: 7,
    },
  ]);
  await render(<ForwardingPanel hosts={[host] as never} onReview={() => {}} />);
  const local = container.querySelector("[data-testid='ssh-forward-rule']")!;
  const external = container.querySelector(".ssh-transfer-list > li")!;
  expect(local.querySelector("[role='status']")?.textContent).toBe("监听中");
  expect(external.querySelector("[role='status']")?.textContent).toBe("连接中断，待恢复");
  expect(local.textContent).toContain("1.5 KB");
  expect(local.textContent).toContain("2.0 MB");
  expect(external.textContent).toContain("1.0 GB");
  const check = (owner: Element, direction: "uploaded" | "downloaded", summary: string, exact: string) => {
    const count = owner.querySelector(`[data-testid='ssh-forward-${direction}']`)!;
    expect(count.getAttribute("title")).toBe(exact);
    if (summary === exact) {
      expect(count.textContent).toBe(exact);
      expect(count.querySelector("[aria-hidden='true']")).toBeNull();
      expect(count.querySelector(".ssh-visually-hidden")).toBeNull();
    } else {
      expect(count.querySelector("[aria-hidden='true']")?.textContent).toBe(summary);
      expect(count.querySelector(".ssh-visually-hidden")?.textContent).toBe(exact);
    }
  };
  check(local, "uploaded", "1.5 KB", "1536 B");
  check(local, "downloaded", "2.0 MB", "2097152 B");
  check(external, "uploaded", "1.0 GB", "1073741824 B");
  check(external, "downloaded", "7 B", "7 B");
  expect(call).not.toHaveBeenCalled();
});

test("转发小字节保持原完整业务文字，停止与未知字节不虚报零或成功", async () => {
  data.set("ssh.forwarding.rules.list", [rule]);
  const running = {
    id: "run",
    ruleId: rule.id,
    revision: rule.revision,
    state: "running",
    listener: { device: "local", host: "127.0.0.1", port: rule.listenPort },
    active: 1,
    accepted: 1,
    uploaded: 17,
    downloaded: 17,
  };
  const show = () => render(<ForwardingPanel hosts={[host] as never} onReview={() => {}} />);
  const row = () => container.querySelector("[data-testid='ssh-forward-rule']")!;
  data.set("ssh.forwarding.runs.list", [running]);
  await show();
  const node = row();
  // The original A10 native four-mode exact sub-KB assertion remains true.
  expect(node.textContent).toContain("活动 1 · 累计 1 · 上传 17 B · 下载 17 B");
  data.set("ssh.forwarding.runs.list", [{ ...running, active: 0, uploaded: 0, downloaded: 1023 }]);
  await show();
  expect(row()).toBe(node);
  expect(node.textContent).toContain("活动 0 · 累计 1 · 上传 0 B · 下载 1023 B");
  data.set("ssh.forwarding.runs.list", [
    {
      ...running,
      state: "stopped",
      listener: undefined,
      active: 0,
      uploaded: 1024,
      downloaded: Number.NaN,
    },
  ]);
  await show();
  expect(node.querySelector("[role='status']")?.textContent).toBe("已停止");
  expect(node.textContent).toContain("1.0 KB");
  const unknown = node.querySelector("[data-testid='ssh-forward-downloaded']")!;
  expect(unknown.getAttribute("title")).toBe("字节未知");
  expect(unknown.querySelector("[aria-hidden='true']")?.textContent).toBe("—");
  expect(unknown.querySelector(".ssh-visually-hidden")?.textContent).toBe("字节未知");
  expect(unknown.textContent).not.toContain("0 B");
  data.set("ssh.forwarding.runs.list", [
    {
      ...running,
      state: "stopped",
      listener: undefined,
      accepted: 1,
      active: undefined,
      uploaded: undefined,
      downloaded: -1,
    },
  ]);
  await show();
  expect(node.querySelector("[data-testid='ssh-forward-uploaded']")?.getAttribute("title")).toBe("字节未知");
  expect(node.querySelector("[data-testid='ssh-forward-downloaded']")?.getAttribute("title")).toBe("字节未知");
  expect(node.textContent).toContain("活动 未知 · 累计 1");
  data.set("ssh.forwarding.runs.list", [{ ...running, accepted: Number.MAX_SAFE_INTEGER + 1 }]);
  await show();
  expect(node.textContent).toContain("累计 未知");
  expect(node.textContent).toContain("连接计数未知");
  expect(node.textContent).not.toContain("已有连接到达目的地");
  data.set("ssh.forwarding.runs.list", [
    {
      ...running,
      state: "failed",
      listener: undefined,
      active: 0,
      accepted: 0,
      uploaded: 0,
      downloaded: 0,
    },
  ]);
  await show();
  expect(node.querySelector("[role='status']")?.textContent).toBe("启动失败");
  expect(node.querySelector("[data-testid='ssh-forward-uploaded']")).toBeNull();
  expect(node.querySelector("[data-testid='ssh-forward-downloaded']")).toBeNull();
  expect(call).not.toHaveBeenCalled();
});
