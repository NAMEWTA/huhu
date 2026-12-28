// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useRef, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ActionMenu } from "../src/components/ActionMenu.js";
import { AnchoredPopover, placeAnchoredPopover } from "../src/components/AnchoredPopover.js";
import { Combobox } from "../src/components/Combobox.js";
import { ContextMenu } from "../src/components/ContextMenu.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const key = (target: Element, key: string) =>
  act(() => target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

test("fallback flips and clamps the placement at the bottom-right corner", () => {
  const viewport = { left: 0, top: 0, right: 390, bottom: 800 };
  const anchor = { left: 340, right: 373, top: 755, bottom: 780 };
  const size = { width: 160, height: 180 };
  expect(placeAnchoredPopover(anchor, size, viewport, "start")).toEqual({ left: 213, top: 570 });
  expect(placeAnchoredPopover(anchor, { width: 370, height: 780 }, viewport, "start")).toEqual({ left: 12, top: 12 });
});

test("fallback retains the overlay under the host dialog and returns keyboard focus through Esc", async () => {
  function Fixture() {
    const anchor = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    return (
      <dialog open>
        <button ref={anchor} aria-expanded={open} onClick={() => setOpen(true)}>
          入口
        </button>
        <ContextMenu anchor={anchor.current} open={open} onOpenChange={setOpen} aria-label="操作">
          <button role="menuitem" disabled>
            不可用
          </button>
          <button role="menuitem">第一项</button>
          <button role="menuitem">末项</button>
        </ContextMenu>
      </dialog>
    );
  }
  await act(() => root.render(<Fixture />));
  const trigger = host.querySelector("button")!;
  await act(() => trigger.click());
  const menu = host.querySelector('[role="menu"]')!;
  expect(menu.closest("dialog")).toBe(host.querySelector("dialog"));
  expect(document.activeElement?.textContent).toBe("第一项");
  await key(menu.lastElementChild!, "End");
  expect(document.activeElement?.textContent).toBe("末项");
  await key(menu.lastElementChild!, "ArrowDown");
  expect(document.activeElement?.textContent).toBe("第一项");
  await key(menu, "Escape");
  expect(document.activeElement).toBe(trigger);
  expect(host.querySelector('[role="menu"]')).toBeNull();
  expect(host.querySelector("dialog")?.open).toBe(true);
});

test("搜索弹窗内的二级菜单逐层收起，合成输入不抢 Esc，焦点逐级返回", async () => {
  function Fixture() {
    const trigger = useRef<HTMLButtonElement>(null);
    const more = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    const [child, setChild] = useState(false);
    return (
      <dialog open>
        <input type="search" aria-label="搜索" />
        <button ref={trigger} onClick={() => setOpen(true)}>
          操作
        </button>
        <ContextMenu anchor={trigger.current} open={open} onOpenChange={setOpen} aria-label="操作">
          <button ref={more} role="menuitem" aria-haspopup="menu" onClick={() => setChild(true)}>
            更多
          </button>
          <ActionMenu
            anchor={more.current}
            open={child}
            onOpenChange={setChild}
            label="更多"
            items={[{ id: "remove", label: "删除", tone: "danger", run: vi.fn() }]}
          />
        </ContextMenu>
      </dialog>
    );
  }
  await act(() => root.render(<Fixture />));
  const trigger = host.querySelector("button")!;
  await act(() => trigger.click());
  const more = host.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
  await act(() => more.click());
  const remove = host.querySelector('[data-tone="danger"]')!;
  expect(document.activeElement).toBe(remove);
  await act(() =>
    remove.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true, cancelable: true }),
    ),
  );
  expect(host.querySelectorAll('[role="menu"]')).toHaveLength(2);
  await key(remove, "Escape");
  expect(host.querySelectorAll('[role="menu"]')).toHaveLength(1);
  expect(document.activeElement).toBe(more);
  await key(more, "Escape");
  expect(host.querySelector('[role="menu"]')).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(host.querySelector("dialog")?.open).toBe(true);
});

test("a closing surface is inert and reopening cancels the pending exit", async () => {
  let finishExit!: () => void;
  const exit = new Promise<void>((resolve) => {
    finishExit = resolve;
  });
  function Fixture({ open }: { open: boolean }) {
    const anchor = useRef<HTMLButtonElement>(null);
    return (
      <>
        <button ref={anchor}>入口</button>
        <AnchoredPopover
          anchor={anchor.current}
          open={open}
          onOpenChange={() => undefined}
          aria-label="操作"
          autoFocus={false}
        >
          <button>内容</button>
        </AnchoredPopover>
      </>
    );
  }
  const render = (open: boolean) => act(() => root.render(<Fixture open={open} />));
  await render(false);
  await render(true);
  const layer = document.querySelector<HTMLElement>(".hu-anchored-popover")!;
  Object.defineProperty(layer, "getAnimations", { value: () => [{ finished: exit }] });
  await render(false);
  expect(layer.hasAttribute("data-closing")).toBe(true);
  expect(layer.hasAttribute("inert")).toBe(true);
  await render(true);
  await act(() => finishExit());
  expect(document.querySelector(".hu-anchored-popover")).toBe(layer);
  expect(layer.hasAttribute("inert")).toBe(false);
});

test("an ordinary menu action runs in its original click once without waiting for its exit", async () => {
  let finish!: () => void;
  const exit = new Promise<void>((done) => {
    finish = done;
  });
  const order: string[] = [];
  function Example() {
    const anchor = useRef<HTMLButtonElement>(null);
    const target = useRef<HTMLInputElement>(null);
    const [open, setOpen] = useState(false);
    return (
      <>
        <button ref={anchor} onClick={() => setOpen(true)}>
          菜单
        </button>
        <input ref={target} aria-label="目标" />
        <ActionMenu
          anchor={anchor.current}
          open={open}
          label="操作"
          onOpenChange={setOpen}
          onClosed={() => order.push("closed")}
          items={[
            {
              id: "show",
              label: "查看",
              run: () => {
                order.push("run");
                target.current?.focus();
              },
            },
          ]}
        />
      </>
    );
  }
  await act(() => root.render(<Example />));
  await act(() => host.querySelector("button")!.click());
  const item = document.querySelector<HTMLButtonElement>('[data-menu-action="show"]')!;
  const layer = item.closest<HTMLElement>(".hu-anchored-popover")!;
  Object.defineProperty(layer, "getAnimations", { value: () => [{ finished: exit }] });
  await act(() => {
    order.push("down");
    item.click();
    item.click();
    order.push("returned");
  });
  expect(order).toEqual(["down", "run", "returned"]);
  expect(layer.hasAttribute("inert")).toBe(true);
  const successor = host.querySelector("input");
  expect(document.activeElement).toBe(successor);
  await act(() => finish());
  expect(order).toEqual(["down", "run", "returned", "closed"]);
  expect(document.activeElement).toBe(successor);
});

test("普通操作关闭后立即重开，上一轮退场不能吞掉新点击或抢走焦点", async () => {
  const run = vi.fn();
  const closed = vi.fn();
  let finish!: () => void;
  const exit = new Promise<void>((resolve) => {
    finish = resolve;
  });
  function Fixture() {
    const [open, setOpen] = useState(false);
    const anchor = useRef<HTMLButtonElement>(null);
    return (
      <>
        <button ref={anchor} onClick={() => setOpen(!open)}>
          知识库视图
        </button>
        <ActionMenu
          label="知识库视图"
          anchor={anchor.current}
          open={open}
          onOpenChange={setOpen}
          onClosed={closed}
          items={[
            { id: "wiki", label: "Wiki", run: () => run("wiki") },
            { id: "memory", label: "记忆", run: () => run("memory") },
          ]}
        />
      </>
    );
  }
  await act(() => root.render(<Fixture />));
  const trigger = host.querySelector("button")!;
  await act(() => trigger.click());
  const wiki = document.querySelector<HTMLButtonElement>('[data-menu-action="wiki"]')!;
  const layer = wiki.closest<HTMLElement>(".hu-anchored-popover")!;
  Object.defineProperty(layer, "getAnimations", { value: () => [{ finished: exit }] });
  await act(() => wiki.click());
  expect(layer.hasAttribute("inert")).toBe(true);
  await act(() => trigger.click());
  expect(layer.hasAttribute("inert")).toBe(false);
  await act(() => finish());
  expect(closed).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(wiki);
  const memory = document.querySelector<HTMLButtonElement>('[data-menu-action="memory"]')!;
  await act(() => memory.click());
  expect(run.mock.calls).toEqual([["wiki"], ["memory"]]);
  expect(closed).toHaveBeenCalledTimes(1);
});

test("A18 菜单退场后只打开一次后继弹层，旧层不夺焦，Esc 回到共同入口", async () => {
  let finish!: () => void;
  const exit = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const dispatched = vi.fn();
  function Example() {
    const anchor = useRef<HTMLButtonElement>(null);
    const field = useRef<HTMLInputElement>(null);
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState(false);
    return (
      <>
        <button ref={anchor} onClick={() => setOpen(true)}>
          操作
        </button>
        <ActionMenu
          anchor={anchor.current}
          open={open}
          label="操作"
          onOpenChange={setOpen}
          items={[
            {
              id: "edit",
              label: "编辑",
              resolveNextFocus: () => field.current,
              run: () => {
                dispatched();
                setEditing(true);
              },
            },
          ]}
        />
        <AnchoredPopover anchor={anchor.current} open={editing} onOpenChange={setEditing} aria-label="编辑">
          <input ref={field} aria-label="新名称" data-popover-focus />
        </AnchoredPopover>
      </>
    );
  }
  await act(() => root.render(<Example />));
  const trigger = host.querySelector("button")!;
  await act(() => trigger.click());
  const action = document.querySelector<HTMLButtonElement>('[data-menu-action="edit"]')!;
  const closing = action.closest(".hu-anchored-popover")!;
  Object.defineProperty(closing, "getAnimations", { value: () => [{ finished: exit }] });
  await act(() => {
    action.click();
    action.click();
  });
  expect(closing.hasAttribute("inert")).toBe(true);
  expect(dispatched).not.toHaveBeenCalled();
  await act(() => finish());
  const field = document.querySelector<HTMLInputElement>('[aria-label="新名称"]')!;
  expect(dispatched).toHaveBeenCalledTimes(1);
  expect(closing.isConnected).toBe(false);
  expect(field).not.toBeNull();
  expect(document.activeElement).toBe(field);
  await key(field, "Escape");
  expect(document.activeElement).toBe(trigger);
});

test("an action runs once after the exit and can send focus to its successor", async () => {
  const run = vi.fn();
  const disabled = vi.fn();
  let finishExit!: () => void;
  const exit = new Promise<void>((resolve) => {
    finishExit = resolve;
  });

  function Fixture() {
    const anchor = useRef<HTMLButtonElement>(null);
    const successor = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    return (
      <>
        <button ref={anchor} onClick={() => setOpen(true)}>
          入口
        </button>
        <button ref={successor}>后继</button>
        <ActionMenu
          label="分类"
          anchor={anchor.current}
          open={open}
          onOpenChange={setOpen}
          items={[
            { id: "unavailable", label: "不可用", disabled: true, run: disabled },
            { id: "save", label: "保存", run, resolveNextFocus: () => successor.current },
          ]}
        />
      </>
    );
  }

  await act(() => root.render(<Fixture />));
  await act(() => host.querySelector("button")!.click());
  const action = document.querySelector<HTMLButtonElement>('[data-menu-action="save"]')!;
  expect(document.activeElement).toBe(action);
  const layer = action.closest<HTMLElement>(".hu-anchored-popover")!;
  Object.defineProperty(layer, "getAnimations", { value: () => [{ finished: exit }] });
  await act(() => {
    action.click();
    action.click();
  });
  expect(layer.hasAttribute("inert")).toBe(true);
  expect(run).not.toHaveBeenCalled();
  await act(() => host.querySelector("button")!.click());
  expect(layer.hasAttribute("inert")).toBe(true);
  await act(() => finishExit());
  expect(disabled).not.toHaveBeenCalled();
  expect(run).toHaveBeenCalledTimes(1);
  expect(layer.isConnected).toBe(false);
  expect(document.activeElement).toBe(host.querySelector("button:last-of-type"));
});

test.each(["removed", "hidden"] as const)(
  "a %s invoker closes the menu and returns focus to the author's fallback",
  async (state) => {
    const dismissed = vi.fn();
    const closed = vi.fn();
    function Fixture({ unavailable }: { unavailable: boolean }) {
      const anchor = useRef<HTMLButtonElement>(null);
      const successor = useRef<HTMLButtonElement>(null);
      const [open, setOpen] = useState(false);
      return (
        <>
          {unavailable && state === "removed" ? null : (
            <button ref={anchor} hidden={unavailable} onClick={() => setOpen(true)}>
              入口
            </button>
          )}
          <button ref={successor}>后继</button>
          <ActionMenu
            label="分类"
            anchor={anchor.current}
            open={open}
            onOpenChange={(next) => {
              dismissed(next);
              setOpen(next);
            }}
            onClosed={closed}
            resolveReturnFocus={() => successor.current}
            items={[{ id: "save", label: "保存", run: vi.fn() }]}
          />
        </>
      );
    }

    const render = (unavailable: boolean) => act(() => root.render(<Fixture unavailable={unavailable} />));
    await render(false);
    await act(() => host.querySelector("button")!.click());
    expect(document.activeElement?.textContent).toBe("保存");
    await render(true);
    expect(dismissed).toHaveBeenCalledExactlyOnceWith(false);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(host.querySelector("button:last-of-type"));
  },
);

test("Tab focus keeps the combobox closed; arrows open and Enter selects", async () => {
  const changed = vi.fn();
  await act(() =>
    root.render(<Combobox label="文件" value="" options={[{ value: "甲" }, { value: "乙" }]} onChange={changed} />),
  );
  const input = host.querySelector("input")!;
  await act(() => input.focus());
  expect(input.getAttribute("aria-expanded")).toBe("false");
  await key(input, "ArrowDown");
  expect(input.getAttribute("aria-expanded")).toBe("true");
  expect(document.querySelector('[role="listbox"]')?.textContent).toContain("甲");
  expect(document.activeElement).toBe(input);
  await key(input, "Enter");
  expect(changed).toHaveBeenCalledExactlyOnceWith("甲");
  expect(input.getAttribute("aria-expanded")).toBe("false");
});

test("子层不抢焦点时，留在父层的 Esc 仍只收起子层", async () => {
  function Fixture() {
    const entry = useRef<HTMLButtonElement>(null);
    const sub = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    const [child, setChild] = useState(false);
    return (
      <dialog open>
        <button ref={entry} onClick={() => setOpen(true)}>
          打开
        </button>
        <AnchoredPopover anchor={entry.current} open={open} onOpenChange={setOpen} aria-label="外层">
          <button ref={sub} onClick={() => setChild(true)}>
            更多
          </button>
          <AnchoredPopover
            anchor={sub.current}
            open={child}
            onOpenChange={setChild}
            autoFocus={false}
            aria-label="内层"
          >
            <button>选项</button>
          </AnchoredPopover>
        </AnchoredPopover>
      </dialog>
    );
  }
  await act(() => root.render(<Fixture />));
  const entry = host.querySelector("button")!;
  await act(() => entry.click());
  const sub = host.querySelectorAll("button")[1]!;
  await act(() => sub.click());
  expect(document.activeElement).toBe(sub);
  expect(host.querySelectorAll(".hu-anchored-popover[data-open]")).toHaveLength(2);
  await key(sub, "Escape");
  expect(host.querySelectorAll(".hu-anchored-popover[data-open]")).toHaveLength(1);
  expect(document.activeElement).toBe(sub);
  await key(sub, "Escape");
  expect(document.activeElement).toBe(entry);
});

test("a controlled busy surface consumes Escape without losing focus or poisoning the next permitted dismissal", async () => {
  const requested = vi.fn();
  const escapedParent = vi.fn();
  function Fixture({ busy }: { busy: boolean }) {
    const anchor = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    return (
      <dialog open onKeyDown={escapedParent}>
        <button ref={anchor} onClick={() => setOpen(true)} aria-expanded={open}>
          入口
        </button>
        <button data-outside>邻项</button>
        <AnchoredPopover
          anchor={anchor.current}
          open={open}
          canDismiss={() => !busy}
          onOpenChange={(value) => {
            requested(value);
            if (!busy) setOpen(value);
          }}
          role="dialog"
          aria-label="保存浮层"
        >
          <button data-popover-focus>当前内容</button>
        </AnchoredPopover>
      </dialog>
    );
  }
  const render = (busy: boolean) => act(() => root.render(<Fixture busy={busy} />));
  await render(false);
  const anchor = host.querySelector<HTMLButtonElement>("[aria-expanded]")!;
  await act(() => anchor.click());
  await render(true);
  const surface = host.querySelector<HTMLElement>('[aria-label="保存浮层"]')!;
  const content = surface.querySelector<HTMLButtonElement>("[data-popover-focus]")!;
  await act(() => content.focus());
  const composing = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, isComposing: true });
  await act(() => content.dispatchEvent(composing));
  expect(composing.defaultPrevented).toBe(false);
  expect(document.activeElement).toBe(content);
  escapedParent.mockClear();
  const refused = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  await act(() => content.dispatchEvent(refused));
  expect(refused.defaultPrevented).toBe(true);
  expect(escapedParent).not.toHaveBeenCalled();
  expect(requested).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(content);
  expect(anchor.getAttribute("aria-expanded")).toBe("true");
  const outside = host.querySelector<HTMLButtonElement>("[data-outside]")!;
  await act(() => outside.dispatchEvent(new Event("pointerdown", { bubbles: true, cancelable: true })));
  expect(requested).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(content);
  await render(false);
  await key(content, "Escape");
  expect(requested).toHaveBeenCalledExactlyOnceWith(false);
  expect(anchor.getAttribute("aria-expanded")).toBe("false");
  expect(host.querySelector('[aria-label="保存浮层"]')).toBeNull();
  expect(document.activeElement).toBe(anchor);
  expect(host.querySelector("dialog")?.open).toBe(true);
});

test("a guarded parent does not intercept the deepest child Escape before its own dismissal is allowed", async () => {
  const parentClose = vi.fn();
  function Fixture({ busy }: { busy: boolean }) {
    const trigger = useRef<HTMLButtonElement>(null);
    const more = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    const [child, setChild] = useState(false);
    return (
      <dialog open>
        <button ref={trigger} onClick={() => setOpen(true)} aria-expanded={open}>
          提醒
        </button>
        <AnchoredPopover
          anchor={trigger.current}
          open={open}
          canDismiss={() => !busy}
          onOpenChange={(value) => {
            parentClose(value);
            if (!busy) setOpen(value);
          }}
          role="dialog"
          aria-label="提醒"
        >
          <button ref={more} aria-haspopup="menu" onClick={() => setChild(true)}>
            日期
          </button>
          <ActionMenu
            label="日期"
            anchor={more.current}
            open={child}
            onOpenChange={setChild}
            items={[{ id: "today", label: "今天", run: vi.fn() }]}
          />
        </AnchoredPopover>
      </dialog>
    );
  }
  const render = (busy: boolean) => act(() => root.render(<Fixture busy={busy} />));
  await render(false);
  const trigger = host.querySelector<HTMLButtonElement>("[aria-expanded]")!;
  await act(() => trigger.click());
  const more = host.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
  await act(() => more.click());
  await render(true);
  const menu = host.querySelector('[role="menu"]')!;
  expect(menu).toBeTruthy();
  const item = menu.querySelector('[role="menuitem"]')!;
  await key(item, "Escape");
  expect(host.querySelector('[role="menu"]')).toBeNull();
  expect(document.activeElement).toBe(more);
  expect(parentClose).not.toHaveBeenCalled();
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  await key(more, "Escape");
  expect(document.activeElement).toBe(more);
  expect(parentClose).not.toHaveBeenCalled();
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  await render(false);
  await key(more, "Escape");
  expect(parentClose).toHaveBeenCalledExactlyOnceWith(false);
  expect(document.activeElement).toBe(trigger);
  expect(host.querySelector('[aria-label="提醒"]')).toBeNull();
  expect(host.querySelector("dialog")?.open).toBe(true);
});
