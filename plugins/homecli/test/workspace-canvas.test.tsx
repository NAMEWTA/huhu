// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ComponentProps, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Pane, PaneLeaf } from "../src/shared/workspace-layout.js";
import { dropDirection, hasPane, WorkspaceCanvas } from "../src/ui/WorkspaceCanvas.js";
import { WorkspaceDirectory } from "../src/ui/WorkspaceDirectory.js";
import { diagnosticScrollTop, terminalIntersection, type TerminalGeometry } from "./fixtures/terminal-visibility.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

vi.mock("@huhu/ui/terminal", async (original) => ({
  ...(await original<typeof import("@huhu/ui/terminal")>()),
  TerminalView: ({ ariaLabel, visible, paused }: { ariaLabel: string; visible: boolean; paused?: boolean }) => (
    <textarea
      className="xterm-helper-textarea"
      aria-label={ariaLabel}
      data-interactive={visible && !paused}
      data-paused={paused}
    />
  ),
}));

const original: PaneLeaf = { kind: "leaf", id: "original", sessionId: "original-session" };
const sibling: PaneLeaf = { kind: "leaf", id: "sibling", sessionId: "sibling-session" };
const split = (axis: "rows" | "columns"): Pane => ({
  kind: "split",
  id: "split",
  axis,
  ratio: 0.5,
  first: sibling,
  second: original,
});
const threePanes = (): Pane => ({
  kind: "split",
  id: "outer",
  axis: "columns",
  ratio: 0.5,
  first: { kind: "leaf", id: "left", sessionId: null },
  second: split("rows"),
});
const props = {
  zoom: null,
  retained: null,
  endpoint: {
    baseUrl: "http://127.0.0.1",
    vaultId: "fixture",
    host: {
      kind: "browser" as const,
      sessionId: "test-session",
      draftScopeId: "test-draft-scope",
      generation: "test-generation",
    },
  },
  editable: true,
  launchable: true,
  showReview: false,
  sessions: [
    { id: "original-session", spaceId: "space", provider: "shell", name: "原终端", state: "running", terminalId: "t1" },
    {
      id: "sibling-session",
      spaceId: "space",
      provider: "shell",
      name: "另一终端",
      state: "running",
      terminalId: "t2",
    },
  ],
  onFocus: vi.fn(),
  onRequest: vi.fn(),
  onMoveStart: vi.fn(),
  onMoveDrop: vi.fn(),
  onMoveCancel: vi.fn(),
  onClose: vi.fn(),
  onZoom: vi.fn(),
  onResize: vi.fn(),
  onReview: vi.fn(),
  onTerminalControl: vi.fn(),
  onInterrupt: vi.fn(),
  status: () => null,
} satisfies Omit<ComponentProps<typeof WorkspaceCanvas>, "pane" | "active">;

let outer: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let canvasHeight: number;
let notifyResize: () => void;
const canvas = () => outer.querySelector<HTMLDivElement>('[data-testid="homecli-workspace-canvas"]')!;
const leaf = () => outer.querySelector<HTMLElement>('[data-pane-id="original"]')!;
const input = () => leaf().querySelector("textarea")!;
const render = (axis: "columns" | "rows", active = "original") =>
  act(() => root.render(<WorkspaceCanvas {...props} pane={split(axis)} active={active} />));

beforeEach(() => {
  // 两个 215px 窗格、6px 轨道和 64px 行程共 500px。
  canvasHeight = 486;
  props.onFocus.mockClear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("CSS", { escape: (value: string) => value });
  HTMLDialogElement.prototype.showModal ??= function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.removeAttribute("open");
  };
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        notifyResize = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  outer = document.createElement("div");
  document.body.append(outer);
  root = createRoot(outer);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(620);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => canvasHeight);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this === canvas()) return new DOMRect(0, 180, 620, canvasHeight);
    if (this.classList.contains("homecli-workspace-pane-body")) {
      const pane = this.closest("[data-pane-id]")!.getBoundingClientRect();
      return new DOMRect(pane.left, pane.top + 74, pane.width, pane.height - 75);
    }
    return new DOMRect(
      0,
      180 + Number.parseFloat(this.style.top) - canvas().scrollTop,
      620,
      Number.parseFloat(this.style.height),
    );
  });
});

afterEach(async () => {
  await act(() => root.unmount());
  outer.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("工作目录复制仅在宿主写入成功后反馈，旧会话回执不会点亮新会话", async () => {
  vi.useFakeTimers();
  let completeFirst!: () => void;
  const first = new Promise<void>((resolve) => {
    completeFirst = resolve;
  });
  const copyText = vi
    .fn<(path: string) => Promise<void>>()
    .mockReturnValueOnce(first)
    .mockRejectedValueOnce(new Error("剪贴板不可用"))
    .mockResolvedValueOnce(undefined);
  vi.stubGlobal("huhuHost", { copyText });
  const directory = "/tmp/很长的工作区目录/当前工作树";
  const show = (scope: string, path: string) =>
    act(() => root.render(<WorkspaceDirectory scope={scope} directory={path} />));
  const copy = () => outer.querySelector<HTMLButtonElement>('[aria-label="复制工作目录"]')!;
  const feedback = () => outer.querySelector<HTMLElement>(".hu-copy-feedback")!;
  await show("旧会话", directory);
  await act(() => copy().click());
  expect(copyText).toHaveBeenLastCalledWith(directory);
  expect(feedback().dataset.status).toBe("pending");
  expect(outer.querySelector(".homecli-directory-tail")?.textContent).toBe("当前工作树");
  await show("新会话", "/tmp/新目录");
  await act(() => completeFirst());
  expect(feedback().dataset.status).toBe("idle");
  await act(() => copy().click());
  expect(copyText).toHaveBeenLastCalledWith("/tmp/新目录");
  expect(feedback().dataset.status).toBe("error");
  expect(outer.querySelector('[role="status"]')?.textContent).toContain("可重试");
  const dialog = outer.querySelector<HTMLDialogElement>('dialog[data-testid="manual-copy"]')!;
  expect(dialog.open).toBe(true);
  expect(dialog.querySelector("textarea")?.value).toBe("/tmp/新目录");
  await act(() => dialog.querySelector("button")!.click());
  expect(dialog.open).toBe(false);
  await act(() => copy().click());
  expect(feedback().dataset.status).toBe("success");
  await act(() => void vi.advanceTimersByTime(1000));
  expect(feedback().dataset.status).toBe("idle");
});

test("单窗格操作移入标签栏，分屏关闭仅触发一次且不拖动", async () => {
  const onClose = vi.fn(),
    onMoveStart = vi.fn();
  const render = (pane: ComponentProps<typeof WorkspaceCanvas>["pane"]) =>
    act(() =>
      root.render(
        <WorkspaceCanvas
          {...props}
          renderFrame={(actions, canvas) => (
            <>
              <div data-actions>{actions}</div>
              {canvas}
            </>
          )}
          pane={pane}
          active={original.id}
          onMoveStart={onMoveStart}
          onClose={onClose}
        />,
      ),
    );
  await render(original);
  expect(leaf().querySelector("header")).toBeNull();
  const controls = outer.querySelector("[data-actions]")!;
  expect(controls.querySelector('[data-testid="workspace-split-right"]')).not.toBeNull();
  const handle = controls.querySelector<HTMLButtonElement>('[data-testid="workspace-pane-drag"]')!;
  expect(handle.getAttribute("aria-label")).toBe("移动分栏");
  await act(() => handle.click());
  expect(onMoveStart).toHaveBeenCalledOnce();
  expect(onMoveStart).toHaveBeenCalledWith(original);
  onMoveStart.mockClear();
  await render(split("columns"));
  const close = leaf().querySelector<HTMLButtonElement>('[aria-label="终止并关闭原终端"]')!;
  await act(() => {
    close.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    close.click();
  });
  expect(onMoveStart).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledWith(original.id, close);
});

test("远端窗格待核对时保留原终端，原进程失效后移除", async () => {
  const renderState = (state: string) =>
    act(() =>
      root.render(
        <WorkspaceCanvas
          {...props}
          pane={original}
          active={original.id}
          remote
          sessions={[{ ...props.sessions[0]!, state }]}
          status={() => <span data-testid="pane-status">待核对</span>}
        />,
      ),
    );
  await renderState("running");
  const renderer = input();
  await renderState("unknown");
  expect(input()).toBe(renderer);
  expect(renderer.dataset.paused).toBe("true");
  expect(renderer.dataset.interactive).toBe("false");
  expect(leaf().querySelector('.homecli-pane-drag-handle [data-testid="pane-status"]')).not.toBeNull();
  await renderState("running");
  expect(input()).toBe(renderer);
  expect(renderer.dataset.paused).toBe("false");
  await renderState("invalid");
  expect(input()).toBeNull();
});

test("窗格将 HC 地址与工作树分开显示，切换焦点保留终端实例", async () => {
  const checkout = {
    root: "/work/review",
    branch: "review",
    head: null,
    primary: false,
    availability: "available",
  } as const;
  const sessions = [{ ...props.sessions[0]!, cwd: "/work/review/packages/ui" }, props.sessions[1]!];
  const renderPanes = (active: string) =>
    act(() =>
      root.render(
        <WorkspaceCanvas
          {...props}
          pane={split("columns")}
          active={active}
          sessions={sessions}
          worktrees={[checkout]}
        />,
      ),
    );
  await renderPanes(original.id);
  const address = leaf().querySelector("header code");
  const directory = leaf().querySelector(".homecli-pane-directory");
  expect(address?.textContent).toBe("t1");
  expect(directory?.querySelector("strong")?.textContent).toBe(checkout.branch);
  expect(directory?.querySelector("code")?.textContent).toBe(checkout.root);
  expect(leaf().dataset.active).toBe("true");
  const renderer = input();
  await renderPanes(sibling.id);
  expect(leaf().dataset.active).toBe("false");
  expect(input()).toBe(renderer);
});

test("focusing the lower terminal reveals its bottom inside the canvas", async () => {
  await render("rows", sibling.id);
  expect(leaf().getBoundingClientRect().bottom).toBeGreaterThan(canvas().getBoundingClientRect().bottom);
  outer.scrollTop = 23;
  await act(() => input().focus());
  expect(document.activeElement).toBe(input());
  expect(props.onFocus).toHaveBeenCalledWith(original.id, original.sessionId);
  expect(leaf().getBoundingClientRect().bottom).toBe(canvas().getBoundingClientRect().bottom);
  expect(outer.scrollTop).toBe(23);

  const upperInput = outer.querySelector<HTMLTextAreaElement>('[data-pane-id="sibling"] textarea')!;
  await act(() => upperInput.focus());
  expect(canvas().scrollTop).toBe(0);
  expect(document.activeElement).toBe(upperInput);
  expect(outer.scrollTop).toBe(23);
});

test("三栏键盘切入高于画布的左栏时保留输入行，切回下栏仍露出末行", async () => {
  canvasHeight = 362;
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(44);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1113);
  const left = { kind: "leaf", id: "left", sessionId: "left-session" } as const;
  const pane = { kind: "split", id: "outer", axis: "columns", ratio: 0.5, first: left, second: split("rows") } as const;
  const sessions = [...props.sessions, { ...props.sessions[0]!, id: left.sessionId, terminalId: "t3" }];
  const show = (active: string) =>
    act(() => root.render(<WorkspaceCanvas {...props} sessions={sessions} pane={pane} active={active} />));
  await show(original.id);
  const tall = outer.querySelector<HTMLElement>('[data-pane-id="left"]')!;
  const terminal = tall.querySelector("textarea")!;
  const rows = document.createElement("div");
  rows.className = "xterm-rows";
  const row = rows.appendChild(document.createElement("div"));
  row.appendChild(document.createElement("span")).className = "xterm-cursor";
  terminal.after(rows);
  vi.spyOn(row, "getBoundingClientRect").mockImplementation(
    () => new DOMRect(0, tall.getBoundingClientRect().top + 99, 499, 17),
  );
  const move = async (key: string, active: string) => {
    await act(() => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent("keydown", { key, altKey: true, bubbles: true, cancelable: true }),
      );
    });
    await show(active);
  };
  await act(() => input().focus());
  expect(canvas().scrollTop).toBe(314);
  await move("ArrowUp", sibling.id);
  expect(document.activeElement).toBe(outer.querySelector('[data-pane-id="sibling"] textarea'));
  expect(canvas().scrollTop).toBe(0);
  await move("ArrowLeft", left.id);
  expect(document.activeElement).toBe(terminal);
  expect(canvas().scrollTop).toBe(0);
  await move("ArrowDown", original.id);
  expect(document.activeElement).toBe(input());
  expect(canvas().scrollTop).toBe(314);
  await move("ArrowLeft", left.id);
  expect(document.activeElement).toBe(terminal);
  expect(row.getBoundingClientRect().top).toBe(canvas().getBoundingClientRect().top);
});

test("三栏粗指针画布能区分窗口内的下栏和实际露出的屏幕，失败对照仍保留上栏", async () => {
  canvasHeight = 362;
  await act(() => root.render(<WorkspaceCanvas {...props} pane={threePanes()} active={sibling.id} />));
  vi.spyOn(canvas().querySelector<HTMLElement>(".homecli-workspace-track")!, "offsetWidth", "get").mockReturnValue(44);
  await act(() => notifyResize());
  const upper = outer.querySelector<HTMLElement>('[data-pane-id="sibling"]')!;
  const terminal = input();
  expect(leaf().getBoundingClientRect().top - upper.getBoundingClientRect().top).toBe(360);

  // R6 双栏首行相对画布偏移 82px。用模拟交集区分相同窗口内的两种滚动位置。
  const geometry = (node: HTMLElement): TerminalGeometry => {
    const box = (top: number, bottom: number) => ({ left: 350, top, right: 610, bottom });
    const top = node.getBoundingClientRect().top - canvas().getBoundingClientRect().top + 441 + 82;
    const intersection = box(Math.max(441, top), Math.min(803, top + 221));
    const isIntersecting = intersection.bottom > intersection.top;
    return {
      window: { left: 0, top: 0, right: 1440, bottom: 900 },
      main: null,
      canvas: { ...box(441, 803), clientHeight: canvasHeight, scrollTop: canvas().scrollTop, scrollHeight: 676 },
      screen: box(top, top + 221),
      firstRow: box(top, top + 17),
      cursorRow: null,
      observed: { isIntersecting, intersection: isIntersecting ? intersection : box(0, 0) },
    };
  };
  const lower = geometry(leaf());
  expect(terminalIntersection(lower)).toMatchObject({
    inWindow: { height: 17 },
    inCanvas: { height: 0 },
    visible: false,
  });
  expect(diagnosticScrollTop(geometry(upper), { ...lower, observed: null })).toBeNull();
  const noTravel = { ...lower, canvas: { ...lower.canvas!, scrollHeight: canvasHeight } };
  expect(diagnosticScrollTop(geometry(upper), noTravel)).toBeNull();
  const offset = diagnosticScrollTop(geometry(upper), lower);
  expect(offset).not.toBeNull();
  expect(canvas().scrollTop).toBe(0);
  canvas().scrollTop = offset!;
  expect(terminalIntersection(geometry(upper)).visible).toBe(true);
  expect(terminalIntersection(geometry(leaf()))).toMatchObject({ visible: true, firstRow: { height: 17 } });
  expect(diagnosticScrollTop(geometry(upper), geometry(leaf()))).toBeNull();
  const touching = {
    ...geometry(leaf()),
    observed: { isIntersecting: true, intersection: { left: 350, right: 610, top: 803, bottom: 803 } },
  };
  expect(terminalIntersection(touching).visible).toBe(false);
  canvas().scrollTop = 676 - canvasHeight;
  expect(terminalIntersection(geometry(upper)).visible).toBe(false);
  expect(input()).toBe(terminal);
  expect(props.onFocus).not.toHaveBeenCalled();
});

test("新下栏只有外壳获焦，运行就绪即露出首行和上栏，刷新不抢回滚动", async () => {
  canvasHeight = 362;
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(44);
  outer.className = "homecli-main";
  outer.scrollTop = 23;
  Object.defineProperty(outer, "scrollHeight", { value: 600 });
  const show = (state: string) => {
    const sessions = props.sessions.map((item) => (item.id === original.sessionId ? { ...item, state } : item));
    return act(() =>
      root.render(<WorkspaceCanvas {...props} pane={threePanes()} active={original.id} sessions={sessions} />),
    );
  };
  await show("starting");
  await act(() => leaf().focus({ preventScroll: true }));
  expect(canvas().scrollTop).toBe(0);
  const viewport = canvas().getBoundingClientRect();
  // R7 的正文屏幕在分栏顶部下方 82px，首行高 17px，整屏高 221px。
  expect(leaf().getBoundingClientRect().top + 82).toBeGreaterThan(viewport.bottom);
  await show("running");
  const upper = outer.querySelector<HTMLElement>('[data-pane-id="sibling"]')!;
  const terminal = input();
  expect(leaf().getBoundingClientRect().top + 82 + 17).toBeLessThanOrEqual(viewport.bottom);
  expect(upper.getBoundingClientRect().top + 82 + 221).toBeGreaterThan(viewport.top);
  expect(document.activeElement).toBe(leaf());
  expect(outer.scrollTop).toBe(23);
  canvas().scrollTop = 12;
  await show("running");
  await act(() => notifyResize());
  expect(canvas().scrollTop).toBe(12);
  await act(() => terminal.focus());
  expect(leaf().getBoundingClientRect().bottom).toBe(viewport.bottom);
  expect(document.activeElement).toBe(terminal);
  canvas().scrollTop = 20;
  await show("running");
  expect(canvas().scrollTop).toBe(20);
  expect(input()).toBe(terminal);
});

test("切回、重新定位和还原时仅滚入当前活动栏，隐藏或已有正文焦点时不抢位置", async () => {
  canvasHeight = 362;
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(44);
  const show = (active: string, visible = true, zoom: string | null = null) =>
    act(() =>
      root.render(<WorkspaceCanvas {...props} pane={threePanes()} active={active} visible={visible} zoom={zoom} />),
    );
  await show(original.id, false);
  const terminal = input();
  expect(canvas().scrollTop).toBe(0);
  canvasHeight = 0;
  await act(() => notifyResize());
  await show(original.id);
  expect(canvas().scrollTop).toBe(0);
  canvasHeight = 362;
  await act(() => notifyResize());
  const placed = canvas().scrollTop;
  expect(placed).toBeGreaterThan(0);
  await show(sibling.id);
  expect(canvas().scrollTop).toBe(0);
  await show(original.id);
  expect(canvas().scrollTop).toBe(placed);
  await show(original.id, true, original.id);
  canvas().scrollTop = 0;
  await show(original.id);
  expect(canvas().scrollTop).toBe(placed);
  await show(sibling.id);
  const upper = outer.querySelector<HTMLTextAreaElement>('[data-pane-id="sibling"] textarea')!;
  await act(() => upper.focus());
  await show(original.id);
  expect(canvas().scrollTop).toBe(0);
  expect(document.activeElement).toBe(upper);
  await act(() => leaf().focus({ preventScroll: true }));
  expect(canvas().scrollTop).toBe(placed);
  expect(document.activeElement).toBe(leaf());
  expect(input()).toBe(terminal);
});

test("聚焦下栏时工作区滚过 Space 标题，让终端末行进入可视区", async () => {
  outer.className = "homecli-main";
  Object.defineProperty(outer, "scrollHeight", { value: 600 });
  vi.spyOn(outer, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100, 620, canvasHeight));
  await render("rows", sibling.id);
  await act(() => input().focus());
  expect(canvas().scrollTop).toBe(14);
  expect(outer.scrollTop).toBe(80);
  expect(document.activeElement).toBe(input());
});

test("reordering and shrinking keep the focused terminal visible without remounting it", async () => {
  await render("columns");
  const originalInput = input();
  await act(() => originalInput.focus());
  expect(canvas().scrollTop).toBe(0);
  await render("rows");
  expect(canvas().scrollTop).toBe(14);

  canvasHeight = 478;
  await act(() => notifyResize());
  expect(canvas().scrollTop).toBe(22);
  expect(leaf().getBoundingClientRect().bottom).toBe(canvas().getBoundingClientRect().bottom);
  expect(input()).toBe(originalInput);
  expect(document.activeElement).toBe(originalInput);
});

test("390px 连续向右分栏时内层仍能键盘和拖动调节", async () => {
  const onResize = vi.fn();
  const pane: Pane = {
    kind: "split",
    id: "outer",
    axis: "columns",
    ratio: 0.5,
    first: { kind: "leaf", id: "other", sessionId: null },
    second: split("columns"),
  };
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
  await act(() => root.render(<WorkspaceCanvas {...props} pane={pane} active="original" onResize={onResize} />));
  vi.spyOn(canvas().querySelector<HTMLElement>(".homecli-workspace-track")!, "offsetWidth", "get").mockReturnValue(44);
  await act(() => notifyResize());
  const inner = canvas().querySelectorAll<HTMLElement>('[aria-orientation="vertical"]')[1]!;
  const terminal = input();
  expect(Number(inner.getAttribute("aria-valuemin"))).toBeLessThan(50);
  expect(Number(inner.getAttribute("aria-valuemax"))).toBeGreaterThan(50);
  await act(() => void inner.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
  expect(onResize).toHaveBeenCalledExactlyOnceWith("split", 0.55);
  inner.setPointerCapture = vi.fn();
  inner.hasPointerCapture = () => false;
  const send = (type: string, clientX: number) =>
    act(() => {
      const event = Object.assign(new MouseEvent(type, { bubbles: true, clientX }), { isPrimary: true, pointerId: 4 });
      inner.dispatchEvent(event);
    });
  await send("pointerdown", 250);
  await send("pointermove", 260);
  await send("pointerup", 260);
  expect(onResize).toHaveBeenCalledTimes(2);
  expect(onResize).toHaveBeenLastCalledWith("split", expect.closeTo(0.5 + 10 / 528, 5));
  expect(input()).toBe(terminal);
});

test("分隔轨变宽时两层分栏各自预留空间，保留终端和键盘调节余量", async () => {
  const onResize = vi.fn();
  const pane: Pane = {
    kind: "split",
    id: "outer",
    axis: "columns",
    ratio: 0.5,
    first: split("rows"),
    second: { kind: "leaf", id: "other", sessionId: null },
  };
  await act(() => root.render(<WorkspaceCanvas {...props} pane={pane} active="original" onResize={onResize} />));
  const terminal = input();
  const vertical = canvas().querySelector<HTMLElement>('[aria-orientation="vertical"]')!;
  const horizontal = canvas().querySelector<HTMLElement>('[aria-orientation="horizontal"]')!;
  const right = canvas().querySelector<HTMLElement>('[data-pane-id="other"]')!;
  const upper = canvas().querySelector<HTMLElement>('[data-pane-id="sibling"]')!;
  expect([vertical.style.width, horizontal.style.height]).toEqual(["6px", "6px"]);
  const ruler = canvas().querySelector<HTMLElement>(".homecli-workspace-track")!;
  const width = vi.spyOn(ruler, "offsetWidth", "get").mockReturnValue(44);
  horizontal.focus();
  await act(() => notifyResize());
  expect(document.activeElement).toBe(horizontal);
  expect([vertical.style.width, horizontal.style.height]).toEqual(["44px", "44px"]);
  expect(vertical.style.left).toBe(leaf().style.width);
  expect(horizontal.style.width).toBe(vertical.style.left);
  expect(Number.parseFloat(right.style.left)).toBe(Number.parseFloat(vertical.style.left) + 44);
  expect(horizontal.style.top).toBe(upper.style.height);
  expect(Number.parseFloat(leaf().style.top)).toBe(Number.parseFloat(horizontal.style.top) + 44);
  expect(Number.parseFloat(leaf().style.height)).toBeGreaterThanOrEqual(284);
  await act(() => void horizontal.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
  expect(onResize).toHaveBeenCalledExactlyOnceWith("split", 0.55);
  width.mockReturnValue(6);
  await act(() => notifyResize());
  expect([vertical.style.width, horizontal.style.height]).toEqual(["6px", "6px"]);
  expect(input()).toBe(terminal);
});

test("retained panes preserve their terminal instance and cannot accept focus while hidden", async () => {
  await render("columns");
  const terminal = input();
  await act(() => root.render(<WorkspaceCanvas {...props} pane={sibling} cached={[original]} active={sibling.id} />));
  expect(leaf().hidden).toBe(true);
  expect(input()).toBe(terminal);
  expect(terminal.dataset.interactive).toBe("false");
  await render("columns");
  expect(input()).toBe(terminal);
  expect(input().dataset.interactive).toBe("true");
});

test("Alt arrows focus a spatial neighbor and Shift Alt arrows request a center swap", async () => {
  const swap = vi.fn();
  await act(() =>
    root.render(<WorkspaceCanvas {...props} pane={split("columns")} active={original.id} onSwap={swap} />),
  );
  await act(() => {
    input().focus();
    input().dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true, bubbles: true, cancelable: true }),
    );
  });
  expect(document.activeElement).toBe(outer.querySelector('[data-pane-id="sibling"] textarea'));
  await act(() => {
    input().dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true, shiftKey: true, bubbles: true, cancelable: true }),
    );
  });
  expect(swap).toHaveBeenCalledWith(original.id, sibling.id);
});

test("unopened Space hides its empty placeholder while keeping restored panes visible", () => {
  expect(hasPane({ kind: "leaf", id: "empty", sessionId: null })).toBe(false);
  expect(hasPane({ kind: "leaf", id: "restored", sessionId: null, unbound: true })).toBe(true);
  expect(hasPane(original)).toBe(true);
});

test("HomeCLI 标签切换保留缓存分栏的唯一终端、输入与选区", async () => {
  await act(() => root.render(<WorkspaceCanvas {...props} pane={original} cached={[sibling]} active={original.id} />));
  const terminal = input();
  terminal.value = "keep selection";
  terminal.setSelectionRange(1, 5);
  await act(() => root.render(<WorkspaceCanvas {...props} pane={sibling} cached={[original]} active={sibling.id} />));
  expect(input()).toBe(terminal);
  expect(terminal.dataset["interactive"]).toBe("false");
  expect(outer.querySelectorAll('textarea[data-interactive="true"]')).toHaveLength(1);
  expect(terminal.closest(".hu-crossfade")).toBeNull();
  await act(() => root.render(<WorkspaceCanvas {...props} pane={original} cached={[sibling]} active={original.id} />));
  expect(input()).toBe(terminal);
  expect(terminal.value).toBe("keep selection");
  expect([terminal.selectionStart, terminal.selectionEnd]).toEqual([1, 5]);
});

test("桌面同向嵌套分隔即使在最小宽度也有行程，双击只复位当前层", async () => {
  const onResize = vi.fn();
  const pane: Pane = {
    kind: "split",
    id: "outer",
    axis: "columns",
    ratio: 0.15,
    first: split("columns"),
    second: { kind: "leaf", id: "other", sessionId: null },
  };
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
  await act(() => root.render(<WorkspaceCanvas {...props} pane={pane} active="original" onResize={onResize} />));
  const bars = canvas().querySelectorAll<HTMLElement>('[data-testid="workspace-divider"]');
  for (const bar of bars) {
    expect(Number(bar.getAttribute("aria-valuemax"))).toBeGreaterThan(Number(bar.getAttribute("aria-valuemin")));
    expect(bar.style.width).toBe("6px");
  }
  await act(() => void bars[1]!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
  expect(onResize).toHaveBeenCalledExactlyOnceWith("split", 0.5);

  await act(() =>
    root.render(<WorkspaceCanvas {...props} editable={false} pane={pane} active="original" onResize={onResize} />),
  );
  const locked = canvas().querySelector<HTMLElement>('[data-divider="split"]')!;
  expect(locked.getAttribute("aria-disabled")).toBe("true");
  await act(() => void locked.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
  expect(onResize).toHaveBeenCalledTimes(1);
  expect(dropDirection(new DOMRect(0, 0, 100, 100), 27, 60)).toBe("left");
  expect(dropDirection(new DOMRect(0, 0, 100, 100), 28, 60)).toBe("center");
});
