import { FloatingActionMenu } from "@huhu/ui";
import { useLayoutEffect, useRef, type RefObject } from "react";
import type { StoreApi } from "zustand/vanilla";
import type { UiState } from "../state/ui-store.js";
import { useQuickActions, type QuickAction } from "../shell/QuickActions.js";

// 任务和流水的命令先导航，再挂载各自的 FormDialog。只跟踪这次操作打开的表单。
// 提交成功后由模块选中对象。校验或保存失败后，用户仍可以取消并返回。
function followForm(ui: StoreApi<UiState>, id: string, trigger: HTMLButtonElement, restore: RefObject<boolean>) {
  const origin = ui.getState().activeModule;
  const destination = id.split(".")[0]!;
  const controller = new AbortController();
  const { signal } = controller;
  const stop = () => controller.abort();
  const off = ui.subscribe(({ activeModule, openTabs }) => {
    if (activeModule !== destination || (origin && !openTabs.includes(origin))) stop();
  });
  signal.addEventListener("abort", off);
  function onFocus(event: FocusEvent) {
    const dialog = event.target instanceof Element ? event.target.closest("dialog[open]") : null;
    if (!dialog?.querySelector("form") || !dialog.closest(`[data-pane="${destination}"]`)) return;
    document.removeEventListener("focusin", onFocus, true);
    document.removeEventListener("pointerdown", stop, true);
    document.removeEventListener("keydown", stop, true);
    restore.current = true;
    dialog.addEventListener(
      "submit",
      () => {
        restore.current = false;
      },
      { capture: true, signal },
    );
    const resume = () => {
      if (!dialog.hasAttribute("aria-busy") && !dialog.hasAttribute("data-closing")) restore.current = true;
    };
    dialog.addEventListener("cancel", resume, { signal });
    dialog.addEventListener(
      "pointerdown",
      (event) => {
        if (event.target === dialog) resume();
      },
      { signal },
    );
    dialog.addEventListener(
      "click",
      (event) => {
        const button = event.target instanceof Element ? event.target.closest('button[type="button"]') : null;
        if (!button) return;
        // 手动确认的表单不会触发 submit。成功后留在目标模块，失败后仍可取消返回。
        if (button.hasAttribute("data-form-commit")) restore.current = false;
        else resume();
      },
      { signal },
    );
    dialog.addEventListener(
      "close",
      () => {
        stop();
        const state = ui.getState();
        if (!restore.current || state.activeModule !== destination || document.querySelector("dialog[open]")) return;
        const focus = () => trigger.focus({ preventScroll: true });
        if (!origin || origin === destination) focus();
        else if (state.openTabs.includes(origin)) void state.openModule(origin, { onOpen: focus });
      },
      { signal, once: true },
    );
  }
  // 没有账本时命令可能只打开模块，下一次交互前结束监听。
  document.addEventListener("focusin", onFocus, { capture: true, signal });
  document.addEventListener("pointerdown", stop, { capture: true, signal });
  document.addEventListener("keydown", stop, { capture: true, signal });
  return stop;
}

export function HomeQuickActions({
  hidden,
  ui,
  restore,
}: {
  hidden: boolean;
  ui: StoreApi<UiState>;
  restore: RefObject<boolean>;
}) {
  const actions = useQuickActions();
  const trigger = useRef<HTMLButtonElement>(null);
  const stop = useRef<(() => void) | null>(null);
  useLayoutEffect(() => () => stop.current?.(), [hidden, ui]);
  function invoke(action: QuickAction, button: HTMLButtonElement) {
    stop.current?.();
    if (action.id === "notes.new") {
      action.open(button, { ui, template: "blank" });
      return;
    }
    stop.current = followForm(ui, action.id, button, restore);
    action.open(button);
  }
  if (hidden || !actions.length) return null;
  return (
    <FloatingActionMenu
      key={actions.map((action) => action.id).join(",")}
      label="快捷新建"
      triggerRef={trigger}
      data-testid="global-create"
      items={actions.map((action) => ({
        id: action.id,
        label: action.label,
        icon: action.icon,
        run: (button) => invoke(action, button),
      }))}
    />
  );
}
