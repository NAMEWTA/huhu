// @vitest-environment jsdom
import { act, useState } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { ConfirmDialog } from "@huhu/ui";
import { renderUi } from "./render-ui.js";

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
});

function pointer(target: Element, type: string, x: number, pointerId = 1) {
  target.dispatchEvent(new PointerEvent(type, { pointerId, bubbles: true, clientX: x, clientY: 50, button: 0 }));
}

test("遮罩须同一指针按下抬起，双向跨界、空隙、取消及不同指针均不误关", async () => {
  const cancel = vi.fn();
  const { host } = await renderUi(
    <ConfirmDialog open title="确认" onCancel={cancel} onConfirm={vi.fn()}>
      说明
    </ConfirmDialog>,
  );
  const dialog = host.querySelector("dialog")!;
  vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 20, 100, 100));
  expect(dialog.getAttribute("closedby")).toBe("any");
  pointer(dialog, "pointerdown", 50);
  pointer(dialog, "pointerup", 10);
  pointer(dialog, "pointerdown", 10);
  pointer(dialog, "pointerup", 50);
  pointer(dialog, "pointerdown", 50);
  pointer(dialog, "pointerup", 50);
  pointer(dialog.querySelector("h2")!, "pointerdown", 10);
  pointer(dialog, "pointerup", 10);
  pointer(dialog, "pointerdown", 10);
  pointer(dialog, "pointercancel", 10);
  pointer(dialog, "pointerup", 10);
  pointer(dialog, "pointerdown", 10);
  pointer(dialog, "pointerup", 10, 2);
  pointer(dialog, "pointerdown", 10);
  expect(cancel).not.toHaveBeenCalled();
  pointer(dialog, "pointerup", 10);
  expect(cancel).toHaveBeenCalledOnce();
});

test("危险操作初焦取消，Esc 的原生 cancel 请求只还焦实际触发者", async () => {
  const confirm = vi.fn();
  function Page() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button">其他操作</button>
        <button type="button" onClick={() => setOpen(true)}>
          删除
        </button>
        <ConfirmDialog
          open={open}
          title="删除记录？"
          danger
          confirmLabel="删除记录"
          cancelLabel="保留"
          onCancel={() => setOpen(false)}
          onConfirm={confirm}
        >
          此操作无法撤销。
        </ConfirmDialog>
      </>
    );
  }
  const { host } = await renderUi(<Page />);
  const trigger = host.querySelectorAll("button")[1]!;
  trigger.focus();
  await act(() => trigger.click());
  const dialog = host.querySelector("dialog")!;
  expect(document.activeElement?.textContent).toBe("保留");
  expect(dialog.querySelector(".hu-btn-danger")?.textContent).toBe("删除记录");
  const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  await act(() => {
    // jsdom does not translate an unconsumed Escape into a native dialog cancel.
    if (document.activeElement!.dispatchEvent(escape)) dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
  });
  expect(host.querySelector("dialog")).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(confirm).not.toHaveBeenCalled();
});

test("加载时禁用确认、取消、关闭和遮罩，恢复后允许确认", async () => {
  const onCancel = vi.fn();
  const onConfirm = vi.fn();
  const view = (loading: boolean) => (
    <ConfirmDialog open title="保存" {...{ onCancel, onConfirm, loading }}>
      保存修改？
    </ConfirmDialog>
  );
  const { host, render } = await renderUi(view(true));
  const dialog = host.querySelector("dialog")!;
  expect(dialog.getAttribute("aria-busy")).toBe("true");
  expect(dialog.getAttribute("closedby")).toBe("none");
  expect([...dialog.querySelectorAll("button")].every((button) => button.disabled)).toBe(true);
  dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
  pointer(dialog, "pointerdown", -10);
  pointer(dialog, "pointerup", -10);
  expect(onCancel).not.toHaveBeenCalled();
  await render(view(false));
  await act(() => dialog.querySelector<HTMLButtonElement>(".hu-btn-primary")!.click());
  expect(onConfirm).toHaveBeenCalledOnce();
});
