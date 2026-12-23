// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, useRef, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "../../../packages/ui/test/fake-animate.js";
import { MailReader } from "../src/ui/MailReader.js";
import { MailSearch } from "../src/ui/MailSearch.js";
import { prepareMailHtml } from "../src/ui/mail-html.js";

const fixture = vi.hoisted(() => ({
  engine: { call: vi.fn(), endpoint: { baseUrl: "http://fixture.test" } },
  target: { source: "received", accountId: "account", folder: "INBOX", localMessageId: "message" },
}));
vi.mock("@huhu/workbench", () => ({
  useEngine: () => fixture.engine,
  host: () => undefined,
  useEngineEvents: () => undefined,
}));
vi.mock("../src/ui/MailAiAssistant.js", () => ({ MailAiAssistant: () => null }));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let animations: FakeAnimation[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  fixture.engine.call.mockReset().mockResolvedValue({
    cachedMessages: 1,
    nextOffset: null,
    total: 1,
    hits: [
      { target: fixture.target, subject: "定位原件", participants: [], senderNames: [], date: "2026-12-16T11:09:00Z" },
    ],
  });
  animations = installFakeAnimate();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  removeFakeAnimate();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("展开、收起 HTML 引用保留原文与引用节点", async () => {
  const original = "On Dec 16, 2026 at 11:09 AM UTC";
  const body = prepareMailHtml("<p>你好</p><blockquote>" + original + "</blockquote>", (_, children) => children);
  await act(() => root.render(<MotionProvider preference="reduced">{body.content}</MotionProvider>));
  const trigger = host.querySelector<HTMLButtonElement>("button[aria-controls]")!;
  const panel = document.getElementById(trigger.getAttribute("aria-controls")!)!;
  const quote = panel.querySelector("blockquote");
  expect(body.text).toContain(original);
  expect(panel.hidden).toBe(true);
  await act(() => trigger.click());
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(panel.hidden).toBe(false);
  expect(quote?.textContent).toBe(original);
  await act(() => trigger.click());
  expect(panel.hidden).toBe(true);
  expect(panel.querySelector("blockquote")).toBe(quote);
});

test("回车定位搜索结果时，在原生模态关闭并还原焦点后交给原邮件", async () => {
  const locate = vi.fn(async () => {
    return () => {
      expect(host.querySelector("dialog[open]")).toBeNull();
      host.querySelector<HTMLElement>('[aria-label="已定位邮件"]')!.focus();
    };
  });
  function Harness() {
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    return (
      <MotionProvider preference="full">
        <button ref={trigger} onClick={() => setOpen(true)}>
          搜索邮件
        </button>
        <div role="group" aria-label="已定位邮件" tabIndex={-1} />
        <MailSearch
          open={open}
          zone="Asia/Taipei"
          accounts={[]}
          sourceRevision="r1"
          returnFocusRef={trigger}
          onClose={() => setOpen(false)}
          onLocate={locate}
        />
      </MotionProvider>
    );
  }
  await act(() => root.render(<Harness />));
  await act(() => host.querySelector("button")!.click());
  const input = host.querySelector("input")!;
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "定位原件");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => vi.advanceTimersByTime(250));
  expect(host.querySelector('[role="option"]')?.textContent).toContain("定位原件");
  const time = host.querySelector("time")!;
  expect(time.textContent).toMatch(/^(2026年)?12月16日 19:09$/);
  expect(time.title).toBe("2026年12月16日 19:09");
  expect(time.dateTime).toBe("2026-12-16T11:09:00Z");
  await act(
    async () =>
      void input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })),
  );
  expect(locate).toHaveBeenCalledWith(fixture.target, expect.any(AbortSignal));
  expect(host.querySelector("dialog[data-closing][open]")).not.toBeNull();
  expect(document.activeElement).not.toBe(host.querySelector('[aria-label="已定位邮件"]'));
  await act(async () => animations.forEach((animation) => animation.finish()));
  expect(document.activeElement).toBe(host.querySelector('[aria-label="已定位邮件"]'));
});

test("阅读大信只展示摘要，离线失败可在原处重试并回读正文", async () => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private readonly visible: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        this.visible([{ isIntersecting: true }]);
      }
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const identity = { accountId: "account", folder: "INBOX", localMessageId: "large" };
  const revoked = vi.fn();
  fixture.engine.call
    .mockReset()
    .mockResolvedValueOnce({ state: "download-required", bytes: 3 * 1024 * 1024 })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ state: "ready" })
    .mockResolvedValueOnce({
      state: "ready",
      body: { text: "完整正文", attachments: [], untrustedHtml: null },
      sourceDigest: "digest",
    });
  await act(async () =>
    root.render(
      <MotionProvider preference="reduced">
        <MailReader
          view="conversation"
          message={{ ...identity, readState: "synced", subject: "大信" }}
          readOnly={false}
          onRead={async () => ({ isError: false })}
          onCompose={vi.fn()}
          onRefresh={vi.fn()}
          onRevoked={revoked}
        />
      </MotionProvider>,
    ),
  );
  const button = (label: string) =>
    Array.from(host.querySelectorAll("button")).find((node) => node.textContent === label)!;
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain("离线");
  expect(button("查看原文").disabled).toBe(true);
  await act(async () => button("按需下载正文").click());
  expect(host.textContent).toContain("下载失败");
  await act(async () => button("重试下载正文").click());
  expect(host.textContent).toContain("完整正文");
  expect(button("查看原文").disabled).toBe(false);
  expect(revoked).not.toHaveBeenCalled();
  expect(fixture.engine.call.mock.calls.map(([name, input]) => [name, input])).toEqual([
    ["mail.conversations.loadBody", identity],
    ["mail.messages.downloadSource", identity],
    ["mail.messages.downloadSource", identity],
    ["mail.conversations.loadBody", identity],
  ]);
});
