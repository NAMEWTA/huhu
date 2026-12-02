// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, useRef, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installFakeAnimate, removeFakeAnimate, type FakeAnimation } from "../../../packages/ui/test/fake-animate.js";
import { MailSearch } from "../src/ui/MailSearch.js";

const fixture = vi.hoisted(() => ({
  engine: { call: vi.fn() },
  target: { source: "received", accountId: "account", folder: "INBOX", localMessageId: "message" },
}));
vi.mock("@huhu/workbench", () => ({ useEngine: () => fixture.engine }));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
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
    hits: [{ target: fixture.target, subject: "定位原件", participants: [], senderNames: [], date: null }],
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
        <MailSearch open={open} zone="Asia/Taipei" accounts={[]} sourceRevision="r1" returnFocusRef={trigger} onClose={() => setOpen(false)} onLocate={locate} />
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
  await act(async () => void input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
  expect(locate).toHaveBeenCalledWith(fixture.target, expect.any(AbortSignal));
  expect(host.querySelector("dialog[data-closing][open]")).not.toBeNull();
  expect(document.activeElement).not.toBe(host.querySelector('[aria-label="已定位邮件"]'));
  await act(async () => animations.forEach((animation) => animation.finish()));
  expect(document.activeElement).toBe(host.querySelector('[aria-label="已定位邮件"]'));
});
