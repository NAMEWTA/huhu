// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { TerminalView } from "../src/components/TerminalView.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

const xterm = vi.hoisted(() => ({ input: undefined as ((value: string) => void) | undefined, write: vi.fn(), focus: vi.fn() }));
vi.mock("@xterm/xterm", () => ({
  Terminal: class {
    cols = 80;
    rows = 24;
    options: Record<string, unknown> = {};
    loadAddon() {}
    open() {}
    focus = xterm.focus;
    write(value: Uint8Array, done?: () => void) {
      xterm.write(value, done);
    }
    onData(callback: (value: string) => void) {
      xterm.input = callback;
      return { dispose() {} };
    }
    onKey() {
      return { dispose() {} };
    }
    onBell() {
      return { dispose() {} };
    }
    onSelectionChange() {
      return { dispose() {} };
    }
    clearSelection() {}
    attachCustomKeyEventHandler() {}
    dispose() {}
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

test.each([
  { name: "SSH", acknowledgeOutput: true },
  { name: "HomeCLI", acknowledgeOutput: undefined },
])("$name retains a hidden terminal without accepting input or reconnecting its socket", async ({ acknowledgeOutput }) => {
  const sockets: Socket[] = [];
  class Socket {
    static readonly OPEN = 1;
    readonly readyState = 1;
    readonly send = vi.fn();
    readonly close = vi.fn();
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
  Object.defineProperty(document, "fonts", { configurable: true, value: { ready: Promise.resolve(), addEventListener() {}, removeEventListener() {} } });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(620);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(240);
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const render = (visible: boolean) =>
    act(() => root.render(<TerminalView baseUrl="http://127.0.0.1" token={undefined} sessionId="ssh-fixture" ariaLabel="Terminal fixture" scrollbackSearch {...(acknowledgeOutput && { acknowledgeOutput })} visible={visible} />));
  try {
    await render(true);
    await act(() => frames.splice(0).forEach((frame) => frame(0)));
    const socket = sockets[0]!;
    expect(sockets).toHaveLength(1);
    await render(false);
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
    await render(true);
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
    await act(() => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
    expect(el.querySelector('[role="search"]')).toBeNull();
    expect(xterm.focus).toHaveBeenCalledOnce();
    expect(sockets).toHaveLength(1);
  } finally {
    await act(() => root.unmount());
    el.remove();
    Reflect.deleteProperty(document, "fonts");
    vi.restoreAllMocks();
    xterm.write.mockClear();
    xterm.focus.mockClear();
    vi.unstubAllGlobals();
  }
});
