// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { ModuleReadsActive } from "@huhu/workbench";
import type { HuhuEvent } from "@huhu/contracts";
import { act, useRef, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "../../../packages/ui/test/fake-animate.js";
import { MailReader } from "../src/ui/MailReader.js";
import { MailSearch } from "../src/ui/MailSearch.js";
import { prepareMailHtml } from "../src/ui/mail-html.js";

const fixture = vi.hoisted(() => ({
  engine: {
    call: vi.fn(),
    endpoint: { baseUrl: "http://fixture.test" },
    connectionGeneration: 1,
    vaultId: "owned-vault",
  },
  listener: undefined as ((event: HuhuEvent) => void) | undefined,
  target: { source: "received", accountId: "account", folder: "INBOX", localMessageId: "message" },
}));
vi.mock("@huhu/workbench", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/workbench")>();
  return {
    ...actual,
    useEngine: () => fixture.engine,
    host: () => undefined,
    useEngineEvents: (listener: (event: HuhuEvent) => void) => {
      fixture.listener = listener;
    },
  };
});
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
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  fixture.listener = undefined;
  fixture.engine.connectionGeneration = 1;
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
  vi.restoreAllMocks();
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((accept) => (resolve = accept));
  return { promise, resolve };
}

const searchPage = (subject: string) => ({
  cachedMessages: 1,
  total: 1,
  nextOffset: null,
  hits: [{ target: fixture.target, subject, participants: [], senderNames: [], date: "2026-12-16T11:09:00Z" }],
});

test("邮件搜索停放时取消真实在途本地读取，迟到结果不显示，恢复同一查询且健康空闲六十秒零重复", async () => {
  const pending = deferred<ReturnType<typeof searchPage>>();
  fixture.engine.call.mockReset().mockReturnValueOnce(pending.promise).mockResolvedValueOnce(searchPage("恢复结果"));
  function Harness({ active }: { active: boolean }) {
    const trigger = useRef<HTMLButtonElement>(null);
    return (
      <ModuleReadsActive.Provider value={active}>
        <MotionProvider preference="reduced">
          <button ref={trigger}>返回</button>
          <MailSearch
            open
            zone="Asia/Taipei"
            accounts={[]}
            sourceRevision="unchanged"
            returnFocusRef={trigger}
            onClose={() => undefined}
            onLocate={async () => null}
          />
        </MotionProvider>
      </ModuleReadsActive.Provider>
    );
  }
  const render = (active: boolean) => act(() => root.render(<Harness active={active} />));
  await render(true);
  const input = host.querySelector<HTMLInputElement>('input[role="combobox"]')!;
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "同一查询");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => vi.advanceTimersByTime(250));
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  const first = fixture.engine.call.mock.calls[0]![2].signal as AbortSignal;
  await render(false);
  expect(first.aborted).toBe(true);
  await act(async () => pending.resolve(searchPage("迟到旧结果")));
  expect(host.textContent).not.toContain("迟到旧结果");
  await act(async () => vi.advanceTimersByTime(60_000));
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  await render(true);
  await act(async () => vi.advanceTimersByTime(250));
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
  expect(fixture.engine.call.mock.calls[1]![1]).toEqual({ text: "同一查询", offset: 0, limit: 8 });
  expect(host.querySelector('[role="option"]')?.textContent).toContain("恢复结果");
  await act(async () => vi.advanceTimersByTime(60_000));
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
});

const body = (text: string) => ({
  state: "ready",
  body: { text, attachments: [], untrustedHtml: null },
  sourceDigest: text,
});
const localIdentity = { accountId: "account", folder: "INBOX", localMessageId: "ordinary" };
function installReaderGeometry() {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private readonly callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        this.callback([{ isIntersecting: true }]);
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
}
const ordinaryEvent = (id: string): HuhuEvent =>
  ({
    type: "entity.changed",
    epoch: "owned",
    seq: 1,
    vaultId: "owned-vault",
    id: "normal-change",
    at: "2026-12-25T04:00:00Z",
    payload: { kind: "mail-message", id, op: "updated" },
  }) as HuhuEvent;
function ReaderFixture({ active }: { active: boolean }) {
  return (
    <ModuleReadsActive.Provider value={active}>
      <MotionProvider preference="reduced">
        <MailReader
          view="conversation"
          message={{ ...localIdentity, readState: "synced", subject: "普通信" }}
          readOnly
          onRead={async () => ({ isError: false })}
          onCompose={() => undefined}
          onRefresh={async () => undefined}
        />
      </MotionProvider>
    </ModuleReadsActive.Provider>
  );
}

test("阅读正文停放时在途已取消，恢复同一邮件；只响应该账号普通邮件事件且不写", async () => {
  installReaderGeometry();
  const pending = deferred<ReturnType<typeof body>>();
  fixture.engine.call
    .mockReset()
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce(body("恢复正文"))
    .mockResolvedValueOnce(body("新信正文"));
  const render = (active: boolean) => act(async () => root.render(<ReaderFixture active={active} />));
  await render(true);
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  const prior = fixture.engine.call.mock.calls[0]![2].signal as AbortSignal;
  await render(false);
  expect(prior.aborted).toBe(true);
  await act(async () => pending.resolve(body("迟到正文")));
  expect(host.textContent).not.toContain("迟到正文");
  await act(() => fixture.listener?.(ordinaryEvent("account")));
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  await render(true);
  expect(host.textContent).toContain("恢复正文");
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
  await act(() => fixture.listener?.(ordinaryEvent("another-account")));
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
  await act(async () => fixture.listener?.(ordinaryEvent("account")));
  expect(fixture.engine.call).toHaveBeenCalledTimes(3);
  expect(host.textContent).toContain("新信正文");
  expect(fixture.engine.call.mock.calls.map(([name, input]) => [name, input])).toEqual(
    Array.from({ length: 3 }, () => ["mail.conversations.loadBody", localIdentity]),
  );
});

test("同一邮件在新引擎连接代次先撤旧正文及原文并以当前身份重新读取，不接受旧在途", async () => {
  installReaderGeometry();
  const late = deferred<ReturnType<typeof body>>();
  fixture.engine.call
    .mockReset()
    .mockResolvedValueOnce(body("原连接正文"))
    .mockResolvedValueOnce({ state: "ready", source: btoa("prior-source") })
    .mockReturnValueOnce(late.promise)
    .mockResolvedValueOnce(body("新连接正文"));
  await act(async () => root.render(<ReaderFixture active />));
  expect(host.textContent).toContain("原连接正文");
  const original = Array.from(host.querySelectorAll("button")).find((button) => button.textContent === "查看原文")!;
  await act(async () => original.click());
  expect(host.textContent).toContain("prior-source");
  await act(() => fixture.listener?.(ordinaryEvent("account")));
  const prior = fixture.engine.call.mock.calls[2]![2].signal as AbortSignal;
  fixture.engine.connectionGeneration++;
  await act(async () => root.render(<ReaderFixture active />));
  expect(prior.aborted).toBe(true);
  expect(host.textContent).not.toContain("原连接正文");
  expect(host.textContent).not.toContain("prior-source");
  expect(host.textContent).toContain("新连接正文");
  await act(async () => late.resolve(body("过时连接正文")));
  expect(host.textContent).not.toContain("过时连接正文");
  expect(fixture.engine.call.mock.calls.map(([name]) => name)).toEqual([
    "mail.conversations.loadBody",
    "mail.messages.loadSource",
    "mail.conversations.loadBody",
    "mail.conversations.loadBody",
  ]);
});

test("用户已打开原文时停车取消其在途本地读取，恢复只续读该原文；不会接受停车期间的旧源", async () => {
  installReaderGeometry();
  const pending = deferred<{ state: "ready"; source: string }>();
  let sourceCalls = 0;
  fixture.engine.call.mockReset().mockImplementation((name: string) => {
    if (name === "mail.conversations.loadBody") return Promise.resolve(body("同一正文"));
    if (name === "mail.messages.loadSource")
      return ++sourceCalls === 1 ? pending.promise : Promise.resolve({ state: "ready", source: btoa("fresh-source") });
    throw new Error("unexpected capability");
  });
  const render = (active: boolean) => act(async () => root.render(<ReaderFixture active={active} />));
  await render(true);
  const original = Array.from(host.querySelectorAll("button")).find((button) => button.textContent === "查看原文")!;
  await act(() => original.click());
  expect(sourceCalls).toBe(1);
  const request = fixture.engine.call.mock.calls[1]![2].signal as AbortSignal;
  await render(false);
  expect(request.aborted).toBe(true);
  await act(async () => pending.resolve({ state: "ready", source: btoa("parked-old-source") }));
  expect(host.textContent).not.toContain("parked-old-source");
  await render(true);
  expect(sourceCalls).toBe(2);
  expect(host.textContent).toContain("fresh-source");
  expect(fixture.engine.call.mock.calls.map(([name]) => name)).toEqual([
    "mail.conversations.loadBody",
    "mail.messages.loadSource",
    "mail.conversations.loadBody",
    "mail.messages.loadSource",
  ]);
});

test("邮件正文仅保留安全表格语义和文字方向，短引文直接可读", async () => {
  const body = prepareMailHtml(
    '<table dir="RTL" background="https://invalid.test/tracker"><tr><th colspan="2" onclick="bad()">月份</th></tr><tr><td rowspan="3" dir="auto" style="color:red">一月</td><td colspan="0" rowspan="2.5" dir="ltr bad">细节</td></tr><tr><td colspan="999999" rowspan="-1">补充</td></tr></table><blockquote>行胜于言。</blockquote><blockquote type="cite">回复历史</blockquote>',
    (_, children) => children,
  );
  await act(() => root.render(<MotionProvider preference="reduced">{body.content}</MotionProvider>));
  expect(host.querySelector("table")?.dir).toBe("rtl");
  expect(host.querySelector("th")?.colSpan).toBe(2);
  const [first, ...rest] = host.querySelectorAll("td");
  expect(first?.rowSpan).toBe(3);
  expect(first?.dir).toBe("auto");
  for (const item of rest) expect(item.attributes).toHaveLength(0);
  expect(host.querySelector("table")?.querySelector("[onclick],[style],img,iframe")).toBeNull();
  expect(host.querySelector("[background]")).toBeNull();
  const quotes = host.querySelectorAll("blockquote");
  expect(quotes[0]?.closest("[hidden]")).toBeNull();
  expect(quotes[0]?.textContent).toBe("行胜于言。");
  expect(quotes[1]?.closest("[hidden]")).not.toBeNull();
  expect(body.text).toContain("回复历史");
});

test("正文按视口实际溢出提供展开按钮，缩放回读且展开后仍能收起", async () => {
  installReaderGeometry();
  let measure: () => void = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        measure = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  fixture.engine.call.mockResolvedValue(body("随视口排版的正文"));
  await act(async () => root.render(<ReaderFixture active />));
  const viewport = host.querySelector<HTMLElement>(".hu-mail-body-viewport")!;
  const toggle = () => host.querySelector<HTMLButtonElement>(`button[aria-controls="${viewport.id}"]`);
  let available = 480;
  Object.defineProperties(viewport, {
    clientHeight: { get: () => available },
    scrollHeight: { value: 455 },
  });
  await act(() => measure());
  expect(toggle()).toBeNull();
  available = 320;
  await act(() => measure());
  expect(toggle()?.textContent).toBe("展开全文");
  await act(() => toggle()!.click());
  available = 480;
  expect(toggle()?.textContent).toBe("收起正文");
  await act(() => toggle()!.click());
  expect(toggle()).toBeNull();
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
});
