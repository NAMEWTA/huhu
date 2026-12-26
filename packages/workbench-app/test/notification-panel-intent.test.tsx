// @vitest-environment jsdom
import { act, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { MotionProvider } from "@huhu/ui";
import { NotificationBell } from "../../workbench/src/notifications/NotificationBell.js";
import type { NotificationPanelProps } from "../../workbench/src/notifications/NotificationPanel.js";
const fixtures = vi.hoisted(() => ({
  request: vi.fn<() => Promise<ComponentType<NotificationPanelProps>>>(),
  feedback: vi.fn(),
  query: vi.fn(),
  notices: [{ id: "row", read: false }],
  failed: false,
  emit: (_event: { type: string; vaultId: string; payload: { id: string } }) => {},
  endpoint: {
    baseUrl: "http://localhost",
    vaultId: "a",
    host: { kind: "browser", sessionId: "first", generation: "1", draftScopeId: "a" },
  },
}));
vi.mock("@huhu/ui/deferred", () => ({ deferredUi: () => ({ preload: fixtures.request }) }));
vi.mock("@huhu/ui", async (original) => ({
  ...(await original<typeof import("@huhu/ui")>()),
  useWorkbenchFeedback: () => fixtures.feedback,
}));
vi.mock("../../workbench/src/engine-client/react.js", () => ({
  useEngineEvents: (listener: typeof fixtures.emit) => {
    fixtures.emit = listener;
  },
  useEngine: () => ({ endpoint: fixtures.endpoint, vaultId: fixtures.endpoint.vaultId }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useCapability: (name: string) => {
    fixtures.query(name);
    return { data: fixtures.notices, isError: fixtures.failed, isPending: false };
  },
}));
function hold<T>() {
  let resolve!: (value: T) => void, reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { resolve, reject, promise };
}
afterEach(() => {
  fixtures.failed = false;
  fixtures.notices = [{ id: "row", read: false }];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("只有当前会话实时新建且回读仍未读的通知轻摆，同数替换可触发，首次加载、回流、重试和降动效不回放", async () => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  const render = async (ids: string[], reduced = false) => {
    fixtures.notices = ids.map((id) => ({ id, read: false }));
    await act(() =>
      root.render(
        <MotionProvider preference={reduced ? "reduced" : "full"}>
          <NotificationBell />
        </MotionProvider>,
      ),
    );
  };
  const notify = (id: string, vaultId = "a") =>
    fixtures.emit({ type: "notification.created", vaultId, payload: { id } });
  const ringing = () => box.querySelector("[data-bell-arrival]");
  const previous = fixtures.request.mock.calls.length;
  try {
    await render(["a"]);
    expect(ringing()).toBeNull();
    await render(["a", "old"]);
    expect(ringing()).toBeNull();
    notify("old");
    await render(["old"]);
    expect(ringing()).toBeNull();
    notify("next");
    await render(["next"]);
    expect(ringing()).not.toBeNull();
    await act(() => void ringing()!.dispatchEvent(new Event("animationend", { bubbles: true })));
    expect(ringing()).toBeNull();
    notify("first");
    await render(["first"]);
    const previousIcon = ringing()!;
    expect(previousIcon).not.toBeNull();
    notify("second");
    await render(["second"]);
    const currentIcon = ringing()!;
    expect(currentIcon).not.toBeNull();
    expect(currentIcon).not.toBe(previousIcon);
    await act(() => {
      previousIcon.dispatchEvent(new Event("animationcancel", { bubbles: true }));
      previousIcon.dispatchEvent(new Event("animationend", { bubbles: true }));
      currentIcon.firstElementChild!.dispatchEvent(new Event("animationend", { bubbles: true }));
    });
    expect(ringing()).toBe(currentIcon);
    await act(() => void currentIcon.dispatchEvent(new Event("animationcancel", { bubbles: true })));
    expect(ringing()).toBeNull();
    await render([]);
    notify("next");
    await render(["next"]);
    expect(ringing()).toBeNull();
    notify("miss");
    fixtures.failed = true;
    await render([]);
    fixtures.failed = false;
    await render(["miss"]);
    expect(ringing()).toBeNull();
    notify("other", "b");
    await render(["other"]);
    expect(ringing()).toBeNull();
    notify("session");
    fixtures.endpoint.host.sessionId += "1";
    await render(["session"]);
    expect(ringing()).toBeNull();
    notify("quiet");
    await render(["quiet"], true);
    expect(ringing()).toBeNull();
    await render(["quiet"]);
    expect(ringing()).toBeNull();
    expect(fixtures.request.mock.calls).toHaveLength(previous);
  } finally {
    await act(() => root.unmount());
    box.remove();
  }
});
test("the bell remains truthful while its presentation loads; obsolete focus, session and failed requests do not open it", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  const box = document.body.appendChild(document.createElement("div")),
    other = document.body.appendChild(document.createElement("button"));
  const root = createRoot(box);
  function Probe(p: NotificationPanelProps) {
    return p.open ? (
      <button data-realized-panel="" onClick={() => p.setOpen(false)}>
        close
      </button>
    ) : null;
  }
  const draw = () =>
    act(async () => {
      root.render(<NotificationBell />);
    });
  const click = (button: HTMLElement) =>
    act(async () => {
      button.focus();
      button.click();
    });
  const key = (ime: boolean) =>
    act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", isComposing: ime, bubbles: true, cancelable: true }),
      );
    });
  const waits = Array.from({ length: 5 }, () => hold<ComponentType<NotificationPanelProps>>());
  let count = 0;
  fixtures.request.mockImplementation(() => waits[count++]!.promise);
  try {
    await draw();
    const button = box.querySelector<HTMLButtonElement>('[data-testid="bell"]')!;
    expect(button.getAttribute("aria-label")).toBe("通知，1 条未读");
    expect(fixtures.query).toHaveBeenCalledWith("notifications.list");
    expect(fixtures.request).not.toHaveBeenCalled();
    await click(button);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    await key(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    await key(false);
    await act(async () => waits[0]!.resolve(Probe));
    expect(box.querySelector("[data-realized-panel]")).toBeNull();
    await click(button);
    await act(async () => other.focus());
    await act(async () => waits[1]!.resolve(Probe));
    expect(document.activeElement).toBe(other);
    expect(box.querySelector("[data-realized-panel]")).toBeNull();
    await click(button);
    await act(async () => waits[2]!.reject(Error("private transport path")));
    expect(fixtures.feedback).toHaveBeenCalledTimes(1);
    expect(String(fixtures.feedback.mock.calls[0]?.[0])).not.toContain("private");
    await click(button);
    fixtures.endpoint.host.sessionId = "next";
    await draw();
    await act(async () => waits[3]!.resolve(Probe));
    expect(box.querySelector("[data-realized-panel]")).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    await click(button);
    await act(async () => waits[4]!.resolve(Probe));
    expect(button.getAttribute("aria-expanded")).toBe("true");
    await click(box.querySelector<HTMLElement>("[data-realized-panel]")!);
    await click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(fixtures.request).toHaveBeenCalledTimes(5);
  } finally {
    await act(async () => root.unmount());
    box.remove();
    other.remove();
  }
});

test("通知实际展开先等抽屉样式，取消后不复活，样式失败允许原处重试", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  const first = hold<void>();
  const last = hold<void>();
  const preparePanelStyles = vi
    .fn<() => Promise<void>>()
    .mockReturnValueOnce(first.promise)
    .mockRejectedValueOnce(new Error("private stylesheet"))
    .mockReturnValueOnce(last.promise);
  fixtures.feedback.mockClear();
  fixtures.request.mockResolvedValue(() => <div data-panel="" />);
  try {
    await act(() => root.render(<NotificationBell preparePanelStyles={preparePanelStyles} />));
    const bell = box.querySelector<HTMLButtonElement>('[data-testid="bell"]')!;
    expect(preparePanelStyles).not.toHaveBeenCalled();
    await act(() => bell.click());
    expect(bell.getAttribute("aria-busy")).toBe("true");
    expect(box.querySelector("[data-panel]")).toBeNull();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      first.resolve();
    });
    expect(bell.getAttribute("aria-expanded")).toBe("false");
    await act(() => bell.click());
    expect(fixtures.feedback).toHaveBeenCalledExactlyOnceWith("通知面板未能加载，请再次打开通知重试。", "error");
    expect(box.querySelector("[data-panel]")).toBeNull();
    await act(() => bell.click());
    expect(bell.getAttribute("aria-busy")).toBe("true");
    await act(() => last.resolve());
    expect(bell.getAttribute("aria-expanded")).toBe("true");
    expect(box.querySelector("[data-panel]")).not.toBeNull();
    expect(preparePanelStyles).toHaveBeenCalledTimes(3);
  } finally {
    await act(() => root.unmount());
    box.remove();
  }
});
