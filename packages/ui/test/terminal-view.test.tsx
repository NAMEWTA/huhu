// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { TerminalView, type TerminalInput, type TerminalViewProps } from "../src/components/TerminalView.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

const xterm = vi.hoisted(() => ({
  input: undefined as ((value: string) => void) | undefined,
  key: undefined as ((value: { key: string }) => void) | undefined,
  write: vi.fn(),
  focus: vi.fn(),
  dispose: vi.fn(),
}));
vi.mock("@xterm/xterm", () => ({
  Terminal: class {
    cols = 80;
    rows = 24;
    options: Record<string, unknown> = {};
    loadAddon() {}
    open() {}
    focus = xterm.focus;
    write(value: Uint8Array | string, done?: () => void) {
      xterm.write(value, done);
    }
    onData(callback: (value: string) => void) {
      xterm.input = callback;
      return { dispose() {} };
    }
    onKey(callback: (value: { key: string }) => void) {
      xterm.key = callback;
      return { dispose() {} };
    }
    onBell() {
      return { dispose() {} };
    }
    onSelectionChange() {
      return { dispose() {} };
    }
    private selection?: { start: { x: number; y: number } } | undefined;
    buffer = {
      active: {
        length: 2,
        getLine(row: number) {
          const line = ["aaa", "aa"][row];
          if (!line) return;
          return {
            translateToString: (_trim: boolean, from: number, to: number) => line.slice(from, to),
            getCell: (column: number) => ({ getWidth: () => 1, getChars: () => line[column] ?? "" }),
          };
        },
      },
    };
    getSelectionPosition() {
      return this.selection;
    }
    select(x: number, y: number) {
      this.selection = { start: { x, y } };
    }
    scrollToLine() {}
    clearSelection() {
      this.selection = undefined;
    }
    attachCustomKeyEventHandler() {}
    dispose = xterm.dispose;
  },
}));
vi.mock("@xterm/addon-fit", () => ({
  FitAddon: class {
    proposeDimensions() {
      return { cols: 80, rows: 24 };
    }
    fit() {}
  },
}));

function terminalFixture() {
  const sockets: Socket[] = [];
  class Socket {
    static readonly OPEN = 1;
    readyState = 1;
    readonly send = vi.fn();
    readonly close = vi.fn();
    onopen?: () => void;
    onclose?: (event?: Pick<CloseEvent, "code" | "reason">) => void;
    onmessage?: (event: { data: string | ArrayBufferLike }) => void;
    constructor() {
      sockets.push(this);
    }
  }
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("matchMedia", () => ({ addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { ready: Promise.resolve(), addEventListener() {}, removeEventListener() {} },
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(620);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(240);
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const render = (props: Partial<TerminalViewProps> = {}) =>
    act(() =>
      root.render(
        <TerminalView
          baseUrl="http://127.0.0.1"
          token={undefined}
          sessionId="terminal-fixture"
          ariaLabel="Terminal fixture"
          scrollbackSearch
          {...props}
        />,
      ),
    );
  const fit = () => act(() => frames.splice(0).forEach((frame) => frame(0)));
  const close = async () => {
    await act(() => root.unmount());
    el.remove();
    Reflect.deleteProperty(document, "fonts");
    vi.restoreAllMocks();
    xterm.write.mockClear();
    xterm.focus.mockClear();
    xterm.dispose.mockClear();
    vi.unstubAllGlobals();
  };
  return { el, sockets, render, fit, close };
}

test.each([
  { name: "SSH", acknowledgeOutput: true },
  { name: "HomeCLI", acknowledgeOutput: false },
])(
  "$name retains a hidden terminal without accepting input or reconnecting its socket",
  async ({ acknowledgeOutput }) => {
    const { el, sockets, render, fit, close } = terminalFixture();
    try {
      await render({ acknowledgeOutput });
      await fit();
      const socket = sockets[0]!;
      expect(sockets).toHaveLength(1);
      await render({ acknowledgeOutput, visible: false });
      xterm.input?.("hidden");
      expect(socket.send).not.toHaveBeenCalled();
      const bytes = Uint8Array.of(1, 2, 3);
      await act(() => {
        socket.onmessage?.({ data: JSON.stringify({ type: "output-window", generation: 4, position: 7 }) });
        socket.onmessage?.({ data: bytes.buffer });
      });
      expect(socket.send).not.toHaveBeenCalled();
      for (const [, done] of xterm.write.mock.calls) done?.();
      expect(xterm.write.mock.calls.at(-1)?.[0]).toEqual(bytes);
      expect(socket.send.mock.calls.map(([frame]) => JSON.parse(frame))).toEqual(
        acknowledgeOutput
          ? [
              { type: "output-ack", generation: 4, position: 7 },
              { type: "output-ack", generation: 4, position: 10 },
            ]
          : [],
      );
      await render({ acknowledgeOutput });
      xterm.input?.("shown");
      expect(socket.send).toHaveBeenLastCalledWith(new TextEncoder().encode("shown"));
      expect(sockets).toHaveLength(1);
      expect(xterm.focus).not.toHaveBeenCalled();

      const button = el.querySelector<HTMLButtonElement>('button[aria-label="查找终端回滚"]')!;
      const output = el.querySelector('[role="application"]')!;
      expect(button.querySelector("svg")).not.toBeNull();
      expect(button.closest(".hu-terminal-search")?.nextElementSibling).toBe(output);
      await act(() => button.click());
      const input = el.querySelector<HTMLInputElement>('input[aria-label="查找终端回滚"]')!;
      expect(document.activeElement).toBe(input);
      await act(() =>
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })),
      );
      expect(el.querySelector('[role="search"]')).toBeNull();
      expect(xterm.focus).toHaveBeenCalledOnce();
      expect(sockets).toHaveLength(1);
    } finally {
      await close();
    }
  },
);

test("pausing keeps the renderer and its output, then resumes only through a fresh control frame", async () => {
  const { el, sockets, render, fit, close } = terminalFixture();
  const control = vi.fn();
  const exit = vi.fn();
  const show = (paused: boolean) => render({ paused, onTerminalControl: control, onExit: exit });
  const response = (id: string) => ({ data: JSON.stringify({ type: "mode", mode: "control", controlId: id }) });
  const first = Uint8Array.of(1, 2, 3);
  try {
    await show(false);
    await fit();
    const renderer = el.querySelector(".hu-terminal");
    const oldSocket = sockets[0]!;
    await act(() => {
      oldSocket.onopen?.();
      oldSocket.onmessage?.(response("old-control"));
      oldSocket.onmessage?.({ data: first.buffer });
    });
    expect(control).toHaveBeenLastCalledWith({ id: "old-control", canInput: true });
    expect(xterm.write).toHaveBeenLastCalledWith(first, undefined);
    await show(true);
    await fit();
    expect(oldSocket.close).toHaveBeenCalledOnce();
    expect(control).toHaveBeenLastCalledWith(undefined);
    expect(sockets).toHaveLength(1);
    expect(el.querySelector(".hu-terminal")).toBe(renderer);
    expect(el.querySelector("[data-state=paused]")?.hasAttribute("inert")).toBe(true);
    expect(xterm.dispose).not.toHaveBeenCalled();
    await act(() => {
      xterm.input?.("offline-input");
      oldSocket.onmessage?.({ data: Uint8Array.of(4).buffer });
      oldSocket.onmessage?.(response("stale-control"));
    });
    expect(oldSocket.send).not.toHaveBeenCalled();
    expect(xterm.write).toHaveBeenCalledTimes(1);
    expect(control).toHaveBeenLastCalledWith(undefined);

    await show(false);
    await fit();
    expect(sockets).toHaveLength(2);
    const freshSocket = sockets[1]!;
    await act(() => freshSocket.onopen?.());
    xterm.input?.("before-grant");
    expect(freshSocket.send).not.toHaveBeenCalled();
    expect(xterm.write).toHaveBeenCalledTimes(1);
    const snapshot = Uint8Array.of(8, 9);
    await act(() => {
      freshSocket.onmessage?.({ data: snapshot.buffer });
      freshSocket.onmessage?.(response("new-control"));
      oldSocket.onclose?.();
    });
    expect(xterm.write.mock.calls.map(([data]) => data)).toEqual([first, "\x1bc", snapshot]);
    expect(el.querySelector(".hu-terminal")).toBe(renderer);
    expect(control).toHaveBeenLastCalledWith({ id: "new-control", canInput: true });
    expect(exit).not.toHaveBeenCalled();
    xterm.input?.("after-grant");
    expect(freshSocket.send.mock.calls).toEqual([[new TextEncoder().encode("after-grant")]]);
  } finally {
    await close();
  }
});

// Node's TextEncoder can produce a Uint8Array from a different realm than
// jsdom's Uint8Array. Keep the real byte frame contract; never silently drop
// either a foreign-realm byte view or an unexpected non-binary frame.
function sentKeyFrames(calls: readonly unknown[][]): string[] {
  const keys: string[] = [];
  for (const [frame, ...extra] of calls) {
    expect(extra).toEqual([]);
    if (typeof frame === "string") {
      expect(JSON.parse(frame)).toEqual({ type: "resize", cols: 80, rows: 24 });
      continue;
    }
    expect(ArrayBuffer.isView(frame)).toBe(true);
    expect(Object.prototype.toString.call(frame)).toBe("[object Uint8Array]");
    if (!ArrayBuffer.isView(frame) || Object.prototype.toString.call(frame) !== "[object Uint8Array]")
      throw new Error("Unexpected terminal transport frame");
    keys.push(new TextDecoder().decode(frame as Uint8Array));
  }
  return keys;
}

test("changing the committed input receiver hands over a fresh handle without rebuilding the terminal or socket", async () => {
  const { el, sockets, render, fit, close } = terminalFixture();
  const first = vi.fn<(input: TerminalInput | undefined) => void>();
  const second = vi.fn<(input: TerminalInput | undefined) => void>();
  // In Vitest 3.2.7, terminalFixture.close() restores all mocks after the real
  // React unmount; this resets even standalone vi.fn histories. Keep only the
  // receiver's actual deliveries so the post-unmount assertion remains observable.
  const delivered: (TerminalInput | undefined)[] = [];
  const third = vi.fn((input: TerminalInput | undefined) => {
    delivered.push(input);
  });
  let countWhileMounted = -1;
  let finalInput: TerminalInput | undefined;
  const control = { data: JSON.stringify({ type: "mode", mode: "control", controlId: "ordinary" }) };
  const observe = { data: JSON.stringify({ type: "mode", mode: "observe", controlId: "ordinary" }) };
  try {
    await render({ onTerminalInput: first });
    await fit();
    const socket = sockets[0]!,
      renderer = el.querySelector(".hu-terminal");
    await act(() => {
      socket.onopen?.();
      socket.onmessage?.(control);
    });
    const initial = first.mock.calls.at(-1)?.[0];
    expect(initial).toBeTypeOf("function");
    socket.send.mockClear();
    initial?.sendKeys?.("one");
    expect(sentKeyFrames(socket.send.mock.calls)).toEqual(["one"]);
    await render({ onTerminalInput: second });
    await fit();
    expect(first).toHaveBeenLastCalledWith(undefined);
    expect(first).toHaveBeenCalledTimes(2);
    const next = second.mock.calls.at(-1)?.[0];
    expect(next).toBeTypeOf("function");
    expect(next).not.toBe(initial);
    expect(sockets).toHaveLength(1);
    expect(socket.close).not.toHaveBeenCalled();
    expect(xterm.dispose).not.toHaveBeenCalled();
    expect(el.querySelector(".hu-terminal")).toBe(renderer);
    expect(initial?.("old", false)).toBe("unavailable");
    initial?.sendKeys?.("old");
    expect(sentKeyFrames(socket.send.mock.calls)).toEqual(["one"]);
    next?.sendKeys?.("two");
    expect(sentKeyFrames(socket.send.mock.calls)).toEqual(["one", "two"]);
    await render({});
    await fit();
    expect(second).toHaveBeenLastCalledWith(undefined);
    next?.sendKeys?.("retired");
    expect(sentKeyFrames(socket.send.mock.calls)).toEqual(["one", "two"]);
    await render({ onTerminalInput: third });
    await fit();
    const reattached = third.mock.calls.at(-1)?.[0];
    expect(reattached).toBeTypeOf("function");
    reattached?.sendKeys?.("three");
    expect(sentKeyFrames(socket.send.mock.calls)).toEqual(["one", "two", "three"]);
    await act(() => socket.onmessage?.(observe));
    expect(third).toHaveBeenLastCalledWith(undefined);
    expect(reattached?.("demoted", false)).toBe("unavailable");
    await act(() => socket.onmessage?.(control));
    reattached?.sendKeys?.("before-new-grant");
    expect(sentKeyFrames(socket.send.mock.calls)).toEqual(["one", "two", "three"]);
    const latest = third.mock.calls.at(-1)?.[0];
    expect(latest).not.toBe(reattached);
    latest?.sendKeys?.("four");
    expect(sentKeyFrames(socket.send.mock.calls)).toEqual(["one", "two", "three", "four"]);
    await render({ sessionId: "fresh-ordinary", onTerminalInput: third });
    await fit();
    expect(socket.close).toHaveBeenCalledOnce();
    expect(sockets).toHaveLength(2);
    expect(latest?.("wrong-session", false)).toBe("unavailable");
    expect(third).toHaveBeenLastCalledWith(undefined);
    await act(() => socket.onmessage?.(control));
    expect(third).toHaveBeenLastCalledWith(undefined);
    const newSocket = sockets[1]!;
    await act(() => {
      newSocket.onopen?.();
      newSocket.onmessage?.(control);
    });
    const fresh = third.mock.calls.at(-1)?.[0];
    latest?.sendKeys?.("wrong");
    fresh?.sendKeys?.("new");
    expect(sentKeyFrames(newSocket.send.mock.calls)).toEqual(["new"]);
    expect(sentKeyFrames(socket.send.mock.calls)).toEqual(["one", "two", "three", "four"]);
    expect(fresh).toBeTypeOf("function");
    expect(delivered.at(-1)).toBe(fresh);
    finalInput = fresh;
    countWhileMounted = delivered.length;
  } finally {
    await close();
  }
  expect(delivered).toHaveLength(countWhileMounted + 1);
  expect(delivered.at(-1)).toBeUndefined();
  expect(finalInput?.("after-unmount", false)).toBe("unavailable");
});

test("ordinary terminal key notifications require a committed receiver for the currently granted input", async () => {
  const { sockets, render, fit, close } = terminalFixture();
  const observer = vi.fn(),
    receiver = vi.fn<(input: TerminalInput | undefined) => void>();
  try {
    await render({ onTerminalKey: observer });
    await fit();
    const socket = sockets[0]!;
    await act(() => {
      socket.onopen?.();
      socket.onmessage?.({ data: JSON.stringify({ type: "mode", mode: "control", controlId: "test" }) });
    });
    xterm.key?.({ key: "without-receiver" });
    expect(observer).not.toHaveBeenCalled();
    await render({ onTerminalInput: receiver, onTerminalKey: observer });
    await fit();
    xterm.key?.({ key: "with-receiver" });
    expect(observer).toHaveBeenCalledExactlyOnceWith("with-receiver");
    await render({ onTerminalKey: observer });
    await fit();
    xterm.key?.({ key: "detached" });
    expect(observer).toHaveBeenCalledTimes(1);
    expect(sockets).toHaveLength(1);
  } finally {
    await close();
  }
});

test.each([
  {
    name: "HomeCLI",
    acknowledgeOutput: false,
    code: 1013,
    reason: "Terminal input not accepted before attach",
    rejected: true,
  },
  {
    name: "ordinary disconnect",
    acknowledgeOutput: false,
    code: 1011,
    reason: "Core transport disconnected",
    rejected: false,
  },
  { name: "unrelated retry", acknowledgeOutput: false, code: 1013, reason: "another reason", rejected: false },
  {
    name: "SSH",
    acknowledgeOutput: true,
    code: 1013,
    reason: "Terminal input not accepted before attach",
    rejected: false,
  },
])(
  "$name distinguishes unattached input rejection from a normal disconnect",
  async ({ acknowledgeOutput, code, reason, rejected }) => {
    const { el, sockets, render, fit, close } = terminalFixture();
    const exit = vi.fn();
    try {
      await render({ acknowledgeOutput, onExit: exit });
      await fit();
      const socket = sockets[0]!;
      await act(() => socket.onopen?.());
      xterm.input?.("sent before disconnect");
      expect(socket.send).toHaveBeenCalledWith(new TextEncoder().encode("sent before disconnect"));
      await act(() => {
        socket.readyState = 3;
        socket.onclose?.(new CloseEvent("close", { code, reason }));
      });
      const overlay = el.querySelector('.hu-terminal-overlay [role="status"]');
      expect(overlay?.textContent).toBe(
        rejected ? "终端尚未附着，本次连接中待发送的输入未提交。重新附着后请手动输入。" : "连接已断开",
      );
      if (rejected) expect(overlay?.getAttribute("role")).toBe("status");
      expect(exit).toHaveBeenCalledExactlyOnceWith("lost");
      expect(sockets).toHaveLength(1);
      expect(socket.send).not.toHaveBeenCalledWith(new TextEncoder().encode("not replayed"));
      xterm.input?.("not replayed");
      expect(socket.send).not.toHaveBeenCalledWith(new TextEncoder().encode("not replayed"));
      await render({ acknowledgeOutput, onExit: exit, sessionId: "new-attachment" });
      await fit();
      expect(sockets).toHaveLength(2);
      expect(el.textContent).not.toContain("本次连接中待发送的输入未提交");
      expect(sockets[1]?.send).not.toHaveBeenCalledWith(new TextEncoder().encode("not replayed"));
      expect(sockets[1]?.send).not.toHaveBeenCalledWith(new TextEncoder().encode("sent before disconnect"));
    } finally {
      await close();
    }
  },
);

test("scrollback Escape respects IME, clears the query before closing and returns focus only on close", async () => {
  const { el, sockets, render, fit, close } = terminalFixture();
  const parent = vi.fn();
  document.body.addEventListener("keydown", parent);
  try {
    await render();
    await fit();
    await act(() => el.querySelector<HTMLButtonElement>('button[aria-label="查找终端回滚"]')!.click());
    const form = el.querySelector("form")!;
    const input = form.querySelector("input")!;
    const status = form.querySelector('[role="status"]')!;
    const escape = async (options: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, ...options });
      await act(() => {
        document.activeElement!.dispatchEvent(event);
      });
      expect(parent).not.toHaveBeenCalled();
      return event.defaultPrevented;
    };
    const find = async () => {
      await act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "aa");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(() => {
        form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      });
      expect(status.textContent).toBe("1/3");
    };
    await find();
    for (const options of [{ isComposing: true }, { keyCode: 229 }]) {
      expect(await escape(options)).toBe(false);
      expect(input.value).toBe("aa");
      expect(status.textContent).toBe("1/3");
      expect(document.activeElement).toBe(input);
    }
    expect(await escape()).toBe(true);
    expect(input.value).toBe("");
    expect(status.textContent).toBe("");
    expect(document.activeElement).toBe(input);
    await find();
    expect(await escape()).toBe(true);
    expect(await escape({ keyCode: 229 })).toBe(false);
    expect(document.activeElement).toBe(input);
    const controls = form.querySelectorAll("button");
    expect(controls).toHaveLength(3);
    for (const button of controls) {
      await find();
      button.focus();
      expect(await escape({ isComposing: true })).toBe(false);
      expect(document.activeElement).toBe(button);
      expect(input.value).toBe("aa");
      expect(await escape()).toBe(true);
      expect(input.value).toBe("");
      expect(status.textContent).toBe("");
      expect(document.activeElement).toBe(input);
    }
    controls[2]!.focus();
    expect(xterm.focus).not.toHaveBeenCalled();
    expect(await escape()).toBe(true);
    expect(el.querySelector('[role="search"]')).toBeNull();
    expect(xterm.focus).toHaveBeenCalledOnce();
    expect(sockets).toHaveLength(1);
    expect(sockets[0]!.send).not.toHaveBeenCalled();
  } finally {
    document.body.removeEventListener("keydown", parent);
    await close();
  }
});

test("scrollback counts overlapping hits, wraps both ways and ignores IME navigation without sending keys", async () => {
  const { el, sockets, render, fit, close } = terminalFixture();
  try {
    await render();
    await fit();
    await act(() => el.querySelector<HTMLButtonElement>('button[aria-label="查找终端回滚"]')!.click());
    const form = el.querySelector("form")!;
    const input = form.querySelector("input")!;
    const status = form.querySelector('[role="status"]')!;
    function change(value: string) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    const next = () =>
      act(() => {
        form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      });
    const back = (isComposing = false) =>
      act(() => {
        input.dispatchEvent(
          new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter", shiftKey: true, isComposing }),
        );
      });
    await act(() => change("aa"));
    await next();
    expect(status.textContent).toBe("1/3");
    await back(true);
    expect(status.textContent).toBe("1/3");
    await back();
    expect(status.textContent).toBe("3/3");
    await next();
    await next();
    expect(status.textContent).toBe("2/3");
    await act(() => change("absent"));
    expect(status.textContent).toBe("");
    await next();
    expect(status.textContent).toContain("无匹配");
    expect(input.classList.contains("hu-entry-input")).toBe(true);
    expect(form.querySelectorAll("button.hu-btn, button.hu-icon-btn")).toHaveLength(3);
    expect(sockets).toHaveLength(1);
    expect(sockets[0]!.send).not.toHaveBeenCalled();
  } finally {
    await close();
  }
});

test("the observer badge shares the top search strip, clear of the bottom TUI row", async () => {
  const { el, render, fit, close } = terminalFixture();
  try {
    await render({ observe: true });
    await fit();
    const observer = el.querySelector<HTMLElement>('[data-testid="terminal-observer"]')!;
    expect(observer.textContent).toContain("不能输入");
    expect(observer.closest(".hu-terminal-search")).not.toBeNull();
    expect(observer.style.position).toBe("static");
    expect(observer.style.pointerEvents).toBe("none");
  } finally {
    await close();
  }
});

test.each([true, false])(
  "a lost attachment only retries explicitly and never replays input (SSH=%s)",
  async (acknowledgeOutput) => {
    const { el, sockets, render, fit, close } = terminalFixture();
    try {
      await render({ acknowledgeOutput });
      await fit();
      const socket = sockets[0]!;
      await act(() => socket.onopen?.());
      xterm.input?.("before");
      await act(() => {
        socket.readyState = 3;
        socket.onclose?.(new CloseEvent("close"));
      });
      const reconnect = el.querySelector<HTMLButtonElement>(".hu-terminal-overlay button")!;
      expect(reconnect?.textContent).toBe("重新连接");
      expect(sockets).toHaveLength(1);
      await act(() => reconnect.click());
      await fit();
      expect(sockets).toHaveLength(2);
      const fresh = sockets[1]!;
      await act(() => fresh.onopen?.());
      expect(fresh.send).not.toHaveBeenCalledWith(new TextEncoder().encode("before"));
      const grant = { data: JSON.stringify({ type: "mode", mode: "control", controlId: "replacement" }) };
      await act(() => socket.onmessage?.(grant));
      xterm.input?.("stale");
      expect(fresh.send).not.toHaveBeenCalledWith(new TextEncoder().encode("stale"));
      await act(() => fresh.onmessage?.(grant));
      xterm.input?.("after");
      expect(fresh.send).toHaveBeenLastCalledWith(new TextEncoder().encode("after"));
      expect(el.querySelector(".hu-terminal-overlay button")).toBeNull();
      await act(() => fresh.onmessage?.({ data: JSON.stringify({ type: "closed" }) }));
      expect(el.textContent).toContain("程序已结束");
      expect(el.querySelector(".hu-terminal-overlay button")).toBeNull();
    } finally {
      await close();
    }
  },
);
