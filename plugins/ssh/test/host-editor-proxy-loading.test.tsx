// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ProxyProfile } from "../src/shared/outbound-proxy.js";
import { HostEditorDialog } from "../src/ui/HostEditorDialog.js";
import type { Host } from "../src/ui/host-record.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const fake = vi.hoisted(() => ({
  data: new Map<string, unknown>(),
  call: vi.fn(async (_capability: string, _input?: unknown): Promise<unknown> => undefined),
  onClose: vi.fn(),
  onSaved: vi.fn(async () => undefined),
  onTemporary: vi.fn(async () => undefined),
}));
vi.mock("@huhu/workbench", async (original) => {
  const refetch = async () => undefined;
  const engine = {
    vaultId: "fixture",
    endpoint: { baseUrl: "http://127.0.0.1", host: { kind: "desktop" as const, token: "fixture" } },
    call: fake.call,
  };
  return {
    ...(await original<typeof import("@huhu/workbench")>()),
    host: () => ({}),
    useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }),
    useEngine: () => engine,
    useEngineEvents: () => undefined,
    useQueryClient: () => ({ invalidateQueries: refetch }),
    useCapability: (name: string) => ({ data: fake.data.get(name), refetch }),
  };
});

const missingId = "11111111-1111-4111-8111-111111111111";
const profile: ProxyProfile = {
  id: "22222222-2222-4222-8222-222222222222",
  revision: "33333333-3333-4333-8333-333333333333",
  name: "合成可用代理",
  protocol: "http-connect",
  host: "proxy.example.test",
  port: 8080,
  authenticated: false,
  available: true,
};
const existing: Host = {
  id: "fixture-host",
  revision: "fixture-revision",
  name: "合成主机",
  host: "host.example.test",
  port: 22,
  user: "fixture",
  tags: [],
  jumpHostIds: [],
  auth: { source: "ssh", kind: "agent" },
  authState: {},
  configured: true,
  outboundProxy: { mode: "profile", profileId: missingId },
};
const query = "ssh.outboundProxies.list";
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  fake.data.clear();
  fake.call.mockClear();
  fake.onClose.mockClear();
  fake.onSaved.mockClear();
  fake.onTemporary.mockClear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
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
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function mount(editing: Host | null) {
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <HostEditorDialog
          editing={editing}
          hosts={editing ? [editing] : []}
          directory={undefined}
          onClose={fake.onClose}
          onSaved={fake.onSaved}
          onTemporary={fake.onTemporary}
        />
      </MotionProvider>,
    ),
  );
}
function dialog() {
  const node = container.querySelector<HTMLDialogElement>('dialog[open][data-testid="ssh-host-dialog"]');
  expect(node).not.toBeNull();
  return node!;
}
function button(label: string) {
  const node = [...dialog().querySelectorAll("button")].find((item) => item.textContent?.trim() === label);
  expect(node).toBeDefined();
  return node!;
}
async function advanced() {
  const disclosure = button("高级");
  if (disclosure.getAttribute("aria-expanded") === "false") await act(() => disclosure.click());
  expect(disclosure.getAttribute("aria-expanded")).toBe("true");
  return proxyField();
}
function proxyField() {
  const field = dialog().querySelector<HTMLSelectElement>('select[name="outboundProxy"]');
  expect(field).not.toBeNull();
  return field!;
}
const options = (field: HTMLSelectElement) =>
  [...field.options].map((option) => [option.value, option.textContent?.trim()]);
const defaults = [
  ["inherit", "沿用 Vault 默认"],
  ["direct", "直接连接首段"],
];
function noBusinessWrite() {
  expect(fake.call).not.toHaveBeenCalled();
  expect(fake.onSaved).not.toHaveBeenCalled();
  expect(fake.onTemporary).not.toHaveBeenCalled();
}

test("桌面新建主机代理目录尚未读取时仍可配置，迟到列表不重建字段或改变已选直连", async () => {
  expect(fake.data.has(query)).toBe(false);
  await mount(null);
  expect(document.activeElement).toBe(dialog().querySelector('[name="name"]'));
  const select = await advanced();
  expect(options(select)).toEqual(defaults);
  expect(select.value).toBe("inherit");
  await act(() => {
    select.focus();
    select.value = "direct";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(select.value).toBe("direct");
  expect(document.activeElement).toBe(select);

  fake.data.set(query, { profiles: [profile] });
  await mount(null);
  expect(proxyField()).toBe(select);
  expect(options(select)).toEqual([...defaults, [profile.id, profile.name]]);
  expect(select.value).toBe("direct");
  expect(document.activeElement).toBe(select);
  noBusinessWrite();
  await act(() => button("取消").click());
  expect(fake.onClose).toHaveBeenCalledOnce();
  noBusinessWrite();
});

test("桌面编辑主机代理目录未读及结果缺少原配置时保留原值和不可用选项", async () => {
  expect(fake.data.has(query)).toBe(false);
  await mount(existing);
  const select = await advanced();
  const unavailable = [missingId, "原代理配置不可用"];
  expect(options(select)).toEqual([...defaults, unavailable]);
  expect(select.value).toBe(missingId);
  await act(() => select.focus());

  fake.data.set(query, { profiles: [] });
  await mount(existing);
  expect(proxyField()).toBe(select);
  expect(options(select)).toEqual([...defaults, unavailable]);
  expect(select.value).toBe(missingId);
  fake.data.set(query, { profiles: [profile] });
  await mount(existing);
  expect(proxyField()).toBe(select);
  expect(options(select)).toEqual([...defaults, unavailable, [profile.id, profile.name]]);
  expect(select.value).toBe(missingId);
  expect(document.activeElement).toBe(select);
  await act(() => button("取消").click());
  expect(fake.onClose).toHaveBeenCalledOnce();
  noBusinessWrite();
});
