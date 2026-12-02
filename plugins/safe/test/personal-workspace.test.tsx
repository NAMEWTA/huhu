// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const SESSION = { instanceId: "11111111-1111-4111-8111-111111111111", generation: 1 };
const SECRET = "p@ss-Plaintext-7391";
const A1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const A2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";

const harness = vi.hoisted(() => ({
  listener: undefined as undefined | ((event: { type: string; vaultId: string; payload: unknown }) => void),
  calls: [] as { capability: string; input: unknown }[],
  entries: [] as { entryId: string; revision: number; name: string }[],
  deleteImpl: undefined as undefined | (() => Promise<unknown>),
}));

vi.mock("@huhu/workbench", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/workbench")>();
  const engine = {
    vaultId: "vault-safe",
    call: async (capability: string, input: Record<string, unknown>) => {
      harness.calls.push({ capability, input });
      switch (capability) {
        case "safe.entries.list":
          return { revision: 1, entries: harness.entries.map(({ entryId, revision }) => ({ entryId, revision })) };
        case "safe.tags.list":
          return { revision: 1, tags: [] };
        case "safe.entries.get": {
          const entry = harness.entries.find(({ entryId }) => entryId === input["entryId"])!;
          const stamp = "2026-12-02T08:00:00.000Z";
          return {
            ...entry,
            url: "https://example.test",
            tagIds: [],
            createdAt: stamp,
            updatedAt: stamp,
            accounts: [{ accountId: entry.entryId.endsWith("1") ? A1 : A2, account: entry.name + "-账号", phone: "", email: "", note: "", hasPassword: true, createdAt: stamp, updatedAt: stamp }],
          };
        }
        case "safe.accounts.reveal":
          return { password: SECRET };
        case "safe.entries.delete":
          return harness.deleteImpl ? harness.deleteImpl() : { status: "deleted" };
        default:
          return null;
      }
    },
  };
  return {
    ...actual,
    useEngine: () => engine,
    useEngineEvents: (listener: typeof harness.listener) => {
      harness.listener = listener;
    },
  };
});

const { PersonalWorkspace } = await import("../src/ui/PersonalWorkspace.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let outerWidth = 1000;
let innerWidth = 700;
let hold = false;

beforeEach(() => {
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
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const id = this.getAttribute("data-testid");
    const width = id === "safe-pane" ? outerWidth : id === "safe-account-pane" ? innerWidth : 0;
    return { width, height: 600, top: 0, left: 0, right: width, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
  // 转场动画停在半途：用来证明离场层里没有明文。
  hold = false;
  (Element.prototype as unknown as { animate: unknown }).animate = function () {
    return { finished: hold ? new Promise(() => undefined) : Promise.resolve(), cancel() {}, finish() {} };
  };
  harness.calls = [];
  harness.listener = undefined;
  harness.deleteImpl = undefined;
  harness.entries = [
    { entryId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1", revision: 1, name: "第一条" },
    { entryId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2", revision: 1, name: "第二条" },
  ];
  outerWidth = 1000;
  innerWidth = 700;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
});

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function mount(preference: "system" | "reduced" | "full" = "full") {
  await act(() =>
    root.render(
      <MotionProvider preference={preference}>
        <PersonalWorkspace {...SESSION} onSessionEnded={() => undefined} onLock={() => undefined} />
      </MotionProvider>,
    ),
  );
  await settle();
  await settle();
}

const click = (element: Element | null | undefined) => act(async () => void (element as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const button = (name: string) => Array.from(host.ownerDocument.querySelectorAll("button")).find((entry) => entry.textContent?.trim() === name || entry.getAttribute("aria-label") === name);
const rows = () => host.querySelectorAll('[data-testid="safe-item"]').length;

async function openFirstDetail() {
  await click(host.querySelector('[data-testid="safe-item"]'));
  await settle();
  await click(host.querySelector('[data-testid="safe-account-row"]'));
  await settle();
}

async function reveal() {
  await click(button("显示密码"));
  await settle();
  expect(host.textContent).toContain(SECRET);
}

test("Safe 条目行的「…」揭示删除按钮，确认框初始焦点在取消，拒收时条目与行都保留", async () => {
  await mount();
  expect(rows()).toBe(2);
  harness.deleteImpl = () => Promise.reject(new Error("回收站拒收了这次删除"));
  await click(button("第一条的操作"));
  await click(button("删除 第一条"));
  const dialog = document.querySelector('[data-testid="safe-remove-confirmation"]');
  expect(dialog?.textContent).toContain("「第一条」");
  expect(document.activeElement?.textContent).toBe("取消");
  await click(button("确认删除条目"));
  await settle();
  expect(document.querySelector('[data-testid="safe-remove-confirmation"] [role="alert"]')?.textContent).toContain("回收站拒收");
  expect(rows()).toBe(2);
  expect(host.querySelector('[data-testid="safe-entry-row"][data-collapsing]')).toBeNull();
});

test("收到删除回执后才收起该行，随后重新读取目录", async () => {
  await mount();
  await click(button("第一条的操作"));
  await click(button("删除 第一条"));
  harness.entries = harness.entries.slice(1);
  await click(button("确认删除条目"));
  await settle();
  await settle();
  expect(harness.calls.some(({ capability }) => capability === "safe.entries.delete")).toBe(true);
  expect(rows()).toBe(1);
  expect(host.textContent).not.toContain("第一条");
});

test("减少动效下删除回执立即收起，动画停在半途也不留行", async () => {
  hold = true;
  await mount("reduced");
  await click(button("第一条的操作"));
  await click(button("删除 第一条"));
  harness.entries = harness.entries.slice(1);
  await click(button("确认删除条目"));
  await settle();
  await settle();
  expect(rows()).toBe(1);
});

test("锁库事件在同一次提交里清空目录和已显示的密码，页面上没有任何明文", async () => {
  await mount();
  await openFirstDetail();
  await reveal();
  await act(async () => {
    harness.listener?.({ type: "safe.locked", vaultId: "vault-safe", payload: { ...SESSION, reason: "manual" } });
  });
  expect(document.body.textContent).not.toContain(SECRET);
  expect(document.body.textContent).not.toContain("第一条");
  expect(host.querySelector('[data-testid="safe-item"]')).toBeNull();
});

test("单栏返回时转场里保留的详情节点不再显示已展示的密码", async () => {
  outerWidth = 400;
  innerWidth = 400;
  await mount();
  await openFirstDetail();
  await reveal();
  hold = true; // 返回动画停在半途，详情仍留在离场层里
  await click(host.querySelector(".hu-master-detail-back[data-testid='safe-account-pane-back']"));
  expect(document.body.textContent).not.toContain(SECRET);
  // 回到同一账号后密码保持隐藏，必须重新读取。
  hold = false;
  await click(host.querySelector('[data-testid="safe-account-row"]'));
  await settle();
  expect(host.querySelector('[data-testid="secret-value"]')?.textContent).toBe("••••••••");
});

test("打开删除确认时已显示的密码立即收起", async () => {
  await mount();
  await openFirstDetail();
  await reveal();
  await click(button("删除账号"));
  expect(document.body.textContent).not.toContain(SECRET);
});
