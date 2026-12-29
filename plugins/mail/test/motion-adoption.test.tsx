// @vitest-environment jsdom
import postcss from "postcss";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { Activity, act, useMemo, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const conversation = (id: string, who: string, subject: string) => ({
  conversationId: id,
  participants: [who],
  unread: 0,
  count: 2,
  latest: {
    source: "received",
    accountId: "acct",
    folder: "INBOX",
    localMessageId: `m-${id}`,
    subject,
    date: "2026-12-01T04:00:00Z",
  },
});
const conversations = [conversation("c1", "张三", "周报"), conversation("c2", "李四", "发票")];

vi.mock("@huhu/workbench", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/workbench")>();
  const engine = {
    vaultId: "vault-mail",
    endpoint: { baseUrl: "http://mail.test", vaultId: "vault-mail", host: { kind: "desktop", token: "fixture" } },
    call: async () => null,
  };
  const result = (data: unknown) => ({
    data,
    error: null,
    isPending: false,
    isError: false,
    isFetching: false,
    isSuccess: true,
    refetch: async () => undefined,
  });
  return {
    ...actual,
    useEngine: () => engine,
    useHasCapability: () => false,
    useQueryClient: () => ({ invalidateQueries: async () => undefined }),
    useEngineEvents: () => undefined,
    useCapability: (name: string) =>
      name === "mail.conversations.list" ? result({ conversations, nextOffset: null }) : result(undefined),
  };
});

const { syncLabel } = await import("../src/ui/mail-module-model.js");
const { Mailbox } = await import("../src/ui/MailModule.js");
const { useMailRefreshMotion } = await import("../src/ui/mail-observation.js");
const { MailAccountRow } = await import("../src/ui/MailAccountRow.js");
const { MailAccountRemovalDialog } = await import("../src/ui/MailAccountRemovalDialog.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let width = 900;
const observers = new Map<Element, (entries: unknown[]) => void>();

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  observers.clear();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: (entries: unknown[]) => void) {}
      observe(element: Element) {
        observers.set(element, this.callback);
      }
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
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const w = this.classList.contains("hu-mail-workspace")
      ? width
      : this.getAttribute("data-testid") === "mail-pane"
        ? 560
        : 0;
    return { width: w, height: 600, top: 0, left: 0, right: w, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const resizeTo = (next: number) =>
  act(async () => {
    width = next;
    observers.get(host.querySelector(".hu-mail-workspace")!)!([{ contentRect: { width: next } }]);
  });
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
const click = (element: Element | null | undefined) =>
  act(
    async () =>
      void (element as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })),
  );
const mountMailbox = async (
  remembered?: { id: string; offset: number; contactFilter: string },
  onConversation = vi.fn(),
) => {
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <div className="hu-mail-workspace">
          <Mailbox
            account={undefined}
            folder="INBOX"
            accounts={[]}
            zone="Asia/Taipei"
            period="all"
            time={undefined as never}
            location={null}
            periodControl={{ current: null }}
            onPeriod={() => undefined}
            readOnly={false}
            listActions={null}
            onReading={() => undefined}
            onReadingTarget={() => undefined}
            remembered={remembered}
            onConversation={onConversation}
            onCompose={() => undefined}
            onCheckDelivery={() => undefined}
            contactWidth={300}
            onContactWidth={() => undefined}
            externalSyncing={false}
            spinning={false}
            onFolderSync={() => undefined}
          />
        </div>
      </MotionProvider>,
    ),
  );
  await settle();
};
const rowOf = (who: string) =>
  Array.from(host.querySelectorAll<HTMLElement>('[data-testid="mail-conversation-row"]')).find((row) =>
    row.textContent?.includes(who),
  )!;
const pane = () => host.querySelector<HTMLElement>('[data-testid="mail-pane"]')!;
const master = () => host.querySelector<HTMLElement>(".hu-master-detail-master")!;

test("切回账号时恢复筛选后的联系人和页窗", async () => {
  const remember = vi.fn();
  const selection = { id: "c2", offset: 20, contactFilter: "李四" };
  await mountMailbox(selection, remember);
  expect(host.querySelector<HTMLInputElement>('input[placeholder="按联系人筛选"]')?.value).toBe("李四");
  expect(rowOf("李四").getAttribute("aria-current")).toBe("true");
  await click(rowOf("李四"));
  expect(remember).toHaveBeenCalledWith(selection);
});

test("宽度足够时联系人栏与阅读栏并排，没有返回键，分隔条仍可拖动", async () => {
  width = 900;
  await mountMailbox();
  expect(pane().getAttribute("data-layout")).toBe("split");
  await click(rowOf("李四"));
  expect(master().hasAttribute("inert")).toBe(false);
  expect(host.querySelector('[data-testid="mail-pane-back"]')).toBeNull();
  expect(host.querySelector('[role="separator"]')?.getAttribute("aria-label")).toBe("调整联系人栏宽度");
});

test("单栏时选中对话推入阅读栏；返回邮件列表保住联系人栏的节点与滚动位置，焦点回到那一行", async () => {
  width = 500;
  await mountMailbox();
  expect(pane().getAttribute("data-layout")).toBe("stack");
  const list = host.querySelector<HTMLElement>(".hu-mail-conversation-scroll")!;
  list.scrollTop = 80;
  const row = rowOf("李四");
  row.focus();
  await click(row);
  expect(master().hasAttribute("inert")).toBe(true);
  const back = host.querySelector<HTMLElement>('[data-testid="mail-pane-back"]')!;
  expect(back.textContent).toBe("返回邮件列表");
  await click(back);
  await settle();
  expect(master().hasAttribute("inert")).toBe(false);
  expect(host.querySelector(".hu-mail-conversation-scroll")).toBe(list);
  expect(list.scrollTop).toBe(80);
  expect(document.activeElement).toBe(rowOf("李四"));
});

// Follow the own module sheets actually delivered by the Mail UI entry.
function publishedMailCss() {
  const entry = new FileURL("../src/ui/mail.css", import.meta.url);
  const css = postcss.parse(readFileSync(entry, "utf8"));
  css.walkAtRules("import", (rule) => {
    const sibling = /^"(\.\/mail-[a-z-]+\.css)"$/.exec(rule.params)?.[1];
    if (!sibling) throw new Error("Unexpected Mail stylesheet owner");
    const child = postcss.parse(readFileSync(new FileURL(sibling, entry), "utf8"));
    child.walkAtRules("import", () => {
      throw new Error("Unexpected nested Mail stylesheet");
    });
    rule.replaceWith(...child.nodes);
  });
  return css.toString();
}

test("联系人栏的定位覆盖只适用于并排布局", () => {
  const css = publishedMailCss();
  expect(css).toMatch(
    /\.hu-mail-contact-columns \.hu-master-detail\[data-layout="split"\] > \.hu-master-detail-master\s*\{[^}]*position: relative;/,
  );
  expect(css).not.toMatch(/\.hu-mail-contact-columns \.hu-master-detail-master\s*\{[^}]*position:/);
});

test("已发布的 Mail 样式保留各栏、正文展开与宽屏覆盖的原顺序", () => {
  const css = publishedMailCss();
  const anchors = [
    ".hu-mail-account-columns {",
    ".hu-mail-account-row {",
    ".hu-mail-compose-window {",
    '.hu-mail-body-viewport[data-expanded="true"] {',
    "@container mail (min-width: 700px) {",
    "@container mail (min-width: 920px) {",
  ].map((text) => css.indexOf(text));
  expect(anchors.every((at, i) => at >= 0 && (i === 0 || at > anchors[i - 1]!))).toBe(true);
  expect(css).toMatch(/\.hu-mail-body-viewport\[data-expanded="true"\]\s*\{\s*max-block-size: none;/);
  expect(css).toMatch(
    /@media \(pointer: coarse\)\s*\{\s*\.hu-mail-subject-line > button\s*\{\s*min-inline-size: 44px;\s*min-block-size: 44px;/,
  );
});

test("阅读布局以 Mail 容器的 700px 为界，跨阈值保留会话、滚动与阅读栏", async () => {
  width = 700;
  await mountMailbox();
  const list = host.querySelector<HTMLElement>(".hu-mail-conversation-scroll")!;
  list.scrollTop = 60;
  await click(rowOf("李四"));
  await resizeTo(699.5);
  expect(pane().getAttribute("data-layout")).toBe("stack");
  expect(pane().getAttribute("data-detail")).toBe("open");
  expect(host.querySelector(".hu-mail-conversation-scroll")).toBe(list);
  expect(list.scrollTop).toBe(60);
  expect(rowOf("李四").getAttribute("aria-current")).toBe("true");
  await resizeTo(650);
  expect(pane().getAttribute("data-layout")).toBe("stack");
  await resizeTo(700);
  expect(pane().getAttribute("data-layout")).toBe("split");
  expect(host.querySelector('[data-testid="mail-pane-back"]')).toBeNull();
  expect(rowOf("李四").getAttribute("aria-current")).toBe("true");
});

test("删除邮箱确认的初始焦点在取消上", async () => {
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <MailAccountRemovalDialog
          target={{ accountId: "acct", expectedRevision: "r1", label: "工作邮箱" }}
          onClose={() => undefined}
          onProgress={() => undefined}
        />
      </MotionProvider>,
    ),
  );
  await settle();
  const dialog = document.querySelector("dialog")!;
  const cancel = Array.from(dialog.querySelectorAll("button")).find((entry) => entry.textContent?.trim() === "取消")!;
  expect(document.activeElement).toBe(cancel);
  expect(
    Array.from(dialog.querySelectorAll("button"))
      .find((entry) => entry.textContent?.trim() === "删除此邮箱")
      ?.hasAttribute("disabled"),
  ).toBe(true);
});

test("刷新中隐藏或减动立即停转，恢复后仍按本次起点计时，超十秒保留忙态", async () => {
  vi.useFakeTimers();
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  const refresh = vi.fn();
  function RefreshOwner({ busy, layout }: { busy: boolean; layout: string }) {
    const accounts = useMemo(() => new Map<string, string | null>(busy ? [["acct", null]] : []), [busy]);
    const icons = useMailRefreshMotion(accounts);
    return (
      <MailAccountRow
        key={layout}
        accountId="acct"
        title="示例邮箱"
        selected
        busy={busy}
        spinning={icons.has("acct")}
        unread={1}
        onSelect={vi.fn()}
        onRefresh={refresh}
      />
    );
  }
  const render = async (busy: boolean, reduced = false, layout = "inline", mode: "visible" | "hidden" = "visible") =>
    act(() =>
      root.render(
        <MotionProvider preference={reduced ? "reduced" : "full"}>
          <Activity mode={mode}>
            <RefreshOwner busy={busy} layout={layout} />
          </Activity>
        </MotionProvider>,
      ),
    );
  const spinning = () => !!host.querySelector(".hu-mail-account-refresh .hu-spin");
  const button = () => host.querySelector<HTMLButtonElement>('button[aria-label="刷新 示例邮箱"]')!;
  const visible = async (state: DocumentVisibilityState) => {
    visibility.mockReturnValue(state);
    await act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
  };
  try {
    await render(true);
    expect(spinning()).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    await visible("hidden");
    expect(spinning()).toBe(false);
    await visible("visible");
    expect(spinning()).toBe(true);
    await render(true, true, "drawer");
    expect(spinning()).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6999);
    });
    await render(true);
    expect(spinning()).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(spinning()).toBe(false);
    await render(true, false, "drawer");
    expect(spinning()).toBe(false);
    expect(button().getAttribute("aria-busy")).toBe("true");
    await click(button());
    expect(refresh).not.toHaveBeenCalled();
    await render(false);
    expect(spinning()).toBe(false);
    expect(button().getAttribute("aria-busy")).not.toBe("true");
    await click(button());
    expect(refresh).toHaveBeenCalledOnce();
    await render(true);
    expect(spinning()).toBe(true);
    await visible("hidden");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_001);
    });
    await visible("visible");
    expect(spinning()).toBe(false);
    await render(false);
    await render(true);
    expect(spinning()).toBe(true);
    await render(true, false, "inline", "hidden");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_001);
    });
    await render(true);
    expect(spinning()).toBe(false);
    expect(button().getAttribute("aria-busy")).toBe("true");
  } finally {
    vi.useRealTimers();
  }
});

test("打开邮箱时按计划同步的实际起点限时，账号之间各自计时", async () => {
  vi.useFakeTimers();
  try {
    const ongoing = new Map([
      ["old", new Date(Date.now() - 15_000).toISOString()],
      ["recent", new Date(Date.now() - 9_000).toISOString()],
    ]);
    function Observer({ accounts }: { accounts: Map<string, string> }) {
      const spinning = useMailRefreshMotion(accounts);
      return <output>{[...spinning].map((id) => id ?? "all").join(",")}</output>;
    }
    await act(() =>
      root.render(
        <MotionProvider preference="full">
          <Observer accounts={ongoing} />
        </MotionProvider>,
      ),
    );
    expect(host.querySelector("output")?.textContent).toBe("recent");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_001);
    });
    expect(host.querySelector("output")?.textContent).toBe("");
    const next = new Map([["old", new Date().toISOString()]]);
    await act(() =>
      root.render(
        <MotionProvider preference="full">
          <Observer accounts={next} />
        </MotionProvider>,
      ),
    );
    expect(host.querySelector("output")?.textContent?.split(",").sort()).toEqual(["all", "old"]);
  } finally {
    vi.useRealTimers();
  }
});

test("首次同步提示和历史、错误提示互不冲突", () => {
  const pending = { refreshing: true, externalSyncing: true, isError: false };
  expect(syncLabel(null, false, pending)).toBe("正在同步目录…");
  expect(syncLabel(undefined, false, { ...pending, refreshing: false })).toBe("正在同步邮箱…");
  expect(syncLabel(null, false, { ...pending, isError: true })).toBe("正在同步目录… · 无法读取目录同步状态");
  expect(syncLabel(null, false, { ...pending, refreshing: false, externalSyncing: false })).toBe("等待首次同步");
  expect(syncLabel({ transport: "imap", range: "folder", limit: 200 }, false, pending)).toContain(
    "正在同步目录… · IMAP",
  );
});
