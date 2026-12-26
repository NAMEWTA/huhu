import { X } from "lucide-react";
import {
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEventHandler,
  type KeyboardEventHandler,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { observeDrawerBounds } from "./drawer-bounds.js";
import { useCrossfadePaneActive } from "./CrossfadeSwitch.js";
import { Disclosure } from "./Disclosure.js";
import { canRestoreOverlayFocus, NativeDialogActive } from "./host-ui.js";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";
import { IconButton } from "./ui.js";

export interface DialogProps {
  open: boolean;
  title: string;
  ariaLabel?: string;
  description?: string;
  /** Esc 或点右上角关闭。表单默认不允许点背景关闭，避免误丢草稿。 */
  onClose(): void;
  children: ReactNode;
  /** 底部操作区（按钮）。 */
  actions?: ReactNode;
  titleActions?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** 关闭后优先聚焦的控件，例如已收起菜单的入口。 */
  returnFocusRef?: RefObject<HTMLElement | null>;
  /** 触发控件移除或布局变化时，调用方可根据当前页面返回可聚焦目标。 */
  resolveReturnFocus?: (() => HTMLElement | null) | undefined;
  /** Preserve a caller-owned, still-current local viewport only across normal
   * native close and its synchronous focus handoff. No deferred scroll writes. */
  returnFocusScroll?:
    | {
        owner: HTMLElement;
        target: HTMLElement;
        isCurrent(): boolean;
        /** Optional synchronous focus handoff for a caller with its own selection model. */
        restoreFocus?: (() => boolean) | undefined;
      }
    | undefined;
  testId?: string;
  layout?: "small-form" | "form" | "large-form" | "steps" | "confirmation" | "detail-drawer" | "media-viewer";
  /** Preferred width only. Keep the layout's height, scrolling and viewport limits. */
  formWidth?: "narrow" | "standard" | "wide";
  wide?: boolean;
  /** Compact prototype spacing with a scrollable body and persistent actions. */
  compact?: boolean;
  /** Bring the heading and body in on narrow screens while keeping standard action spacing. */
  narrowGutters?: "compact";
  /** 启用时仅同一指针在遮罩按下并抬起才关闭；默认表单不可点背景关闭。 */
  dismissOnBackdrop?: boolean | "click";
  /** 对话框内操作失败的提示：显示在对话框里（页面上的提示会被遮罩盖住）。 */
  error?: string | null | undefined;
  /** 忙碌时 Esc、关闭按钮和遮罩都被忽略，防止写入中途收起。 */
  busy?: boolean;
  /** 退出动画结束、原生 dialog 已关闭、焦点已交还之后只调用一次。需要在动画后卸载的调用方在这里清理。 */
  onClosed?(): void;
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>;
}

const isUnfocused = (active: Element | null, dialog: HTMLDialogElement) =>
  !active ||
  active === dialog.ownerDocument.body ||
  active === dialog.ownerDocument.documentElement ||
  dialog.contains(active);

function onBackdrop(event: PointerEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false;
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
}

function restoreFocus(
  dialog: HTMLDialogElement,
  explicit: HTMLElement | null | undefined,
  invoker: Element | null,
  fallback?: () => HTMLElement | null,
) {
  const active = dialog.ownerDocument.activeElement;
  // Native close restores its invoker. An explicit target can point to the control that owned a now-closed menu.
  const resolved = canRestoreOverlayFocus(explicit) ? explicit : fallback?.();
  const target = canRestoreOverlayFocus(resolved)
    ? resolved
    : isUnfocused(active, dialog) && canRestoreOverlayFocus(invoker)
      ? invoker
      : null;
  if (target && target !== active) target.focus({ preventScroll: true });
}

/**
 * 模态对话框（原型 .modal 结构）：基于原生 <dialog>，焦点陷阱、Esc、背景惰性由浏览器提供。
 * 入场与退场可反转，退出播放完才 close()。
 * 遮罩同步淡入淡出。减动模式只淡变，播放中切到减动则结束当前空间动画。需要退出动画的调用方让 Dialog 保持挂载并切换 open。
 */
export function Dialog({
  open,
  title,
  ariaLabel,
  description,
  onClose,
  children,
  actions,
  titleActions,
  initialFocusRef,
  returnFocusRef,
  resolveReturnFocus,
  returnFocusScroll,
  testId,
  layout,
  formWidth,
  wide = false,
  compact = false,
  narrowGutters,
  dismissOnBackdrop = false,
  error,
  busy = false,
  onClosed,
  onKeyDown,
}: DialogProps) {
  const { reduced } = useMotionPolicy();
  const paneActive = useCrossfadePaneActive();
  const parentActive = useContext(NativeDialogActive);
  const active = paneActive && parentActive;
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [present, setPresent] = useState(false);
  const drawerVisible = layout === "detail-drawer" && ((open && active) || present);
  const edgeTransform = layout === "detail-drawer" ? "translateX(20px)" : "translateY(10px)";
  useLayoutEffect(() => {
    if (drawerVisible && ref.current) return observeDrawerBounds(ref.current);
  }, [drawerVisible]);
  const latest = useRef({ onClosed, busy, reduced, returnFocusRef, resolveReturnFocus, returnFocusScroll });
  useLayoutEffect(() => {
    latest.current = { onClosed, busy, reduced, returnFocusRef, resolveReturnFocus, returnFocusScroll };
  });
  const run = useRef(0);
  const animations = useRef<Animation[]>([]);
  const invoker = useRef<Element | null>(null);
  const node = useRef<HTMLDialogElement | null>(null);
  const focusedTarget = useRef<HTMLElement | null>(null);
  const backdropPointer = useRef<number | null>(null);
  const closedBy = dismissOnBackdrop ? (open && active && !busy ? "any" : "none") : undefined;
  const fallback =
    closedBy === "any" && typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype);
  useLayoutEffect(() => {
    backdropPointer.current = null;
  }, [fallback]);

  useLayoutEffect(() => {
    const d = ref.current;
    if (!d) return;
    node.current = d;
    const token = ++run.current;
    const moving = (animation: Animation | undefined) => animation?.playState === "running" || animation?.pending;
    const sampled = moving(animations.current[0]) ? getComputedStyle(d) : null;
    const bodyStart = sampled && { opacity: sampled.opacity, transform: sampled.transform };
    const backdropStart = moving(animations.current[1]) ? { opacity: getComputedStyle(d, "::backdrop").opacity } : null;
    for (const animation of animations.current) animation.cancel();
    animations.current = [];
    const play = (frames: Keyframe[], backdrop: Keyframe[], options: KeyframeAnimationOptions) => {
      if (typeof d.animate !== "function") return [];
      const fade = latest.current.reduced;
      const timing = fade ? { ...options, duration: MOTION_TOKENS.reducedFade, easing: "linear" } : options;
      const next = [d.animate(fade ? frames.map(({ opacity }) => ({ opacity })) : frames, timing)];
      try {
        next.push(d.animate(backdrop, { ...timing, pseudoElement: "::backdrop" }));
      } catch {
        // 不支持给 ::backdrop 做 Web Animations 的环境里遮罩直接出现。
      }
      animations.current = next;
      return next;
    };

    if (open && active) {
      const reopening = d.hasAttribute("data-closing");
      d.removeAttribute("data-closing");
      d.removeAttribute("inert");
      const wasOpen = d.open;
      if (reopening || !wasOpen) {
        const explicit = initialFocusRef?.current;
        const target =
          explicit ??
          d
            .querySelector(".hu-modal-body")
            ?.querySelector<HTMLElement>(
              'input:not([type=hidden]):not([hidden]):not(:disabled), textarea:not(:disabled), select:not(:disabled), [data-segment][contenteditable="true"]:not([aria-disabled="true"])',
            );
        if (!wasOpen) {
          invoker.current ??= d.ownerDocument.activeElement;
          // Let showModal focus the intended field directly, before it defaults to the header button.
          const mark =
            target &&
            d.contains(target) &&
            !target.closest("[hidden], [inert], :disabled") &&
            !target.hasAttribute("autofocus");
          if (mark) target.setAttribute("autofocus", "");
          try {
            d.showModal();
          } finally {
            if (mark) target.removeAttribute("autofocus");
          }
        }
        if (!explicit && canRestoreOverlayFocus(target) && d.ownerDocument.activeElement !== target) target.focus();
      }
      setPresent(true);
      play(
        [
          bodyStart ?? { opacity: latest.current.reduced ? 0 : 0.25, transform: edgeTransform },
          { opacity: 1, transform: "none" },
        ],
        [backdropStart ?? { opacity: 0 }, { opacity: 1 }],
        {
          duration: MOTION_TOKENS.enter,
          easing: MOTION_TOKENS.easeOut,
        },
      );
      return;
    }

    if (!d.open) {
      setPresent(false);
      if (!open) invoker.current = null;
      return;
    }
    const finish = () => {
      if (token !== run.current) return;
      animations.current = [];
      const lease = active && !open ? latest.current.returnFocusScroll : undefined;
      const currentScroll = () =>
        lease &&
        lease.owner.isConnected &&
        lease.owner.ownerDocument === d.ownerDocument &&
        lease.owner.contains(lease.target) &&
        canRestoreOverlayFocus(lease.target) &&
        lease.isCurrent();
      // Capture the user's latest position immediately before native close:
      // an earlier opening/exit-animation snapshot would overwrite later scrolling.
      const position = lease && currentScroll() ? { top: lease.owner.scrollTop, left: lease.owner.scrollLeft } : null;
      d.close();
      d.removeAttribute("data-closing");
      d.removeAttribute("inert");
      setPresent(false);
      // A model-backed target may need to finish its selection handoff even
      // when the native close already focused the same element. The caller
      // owns that model; the dialog only runs it inside the validated close.
      const focusedElement = () => {
        let focused = d.ownerDocument.activeElement;
        while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
        return focused;
      };
      const restoredByOwner =
        lease && position && currentScroll() && lease.restoreFocus?.() === true && focusedElement() === lease.target;
      if (active && !restoredByOwner)
        restoreFocus(d, latest.current.returnFocusRef?.current, invoker.current, latest.current.resolveReturnFocus);
      if (lease && position && currentScroll()) {
        // Native close can scroll its restored invoker or editor selection even
        // before the explicit preventScroll focus. Only correct this close's
        // same, still-current target; never a later input or another pane.
        if (focusedElement() === lease.target) {
          if (lease.owner.scrollTop !== position.top) lease.owner.scrollTop = position.top;
          if (lease.owner.scrollLeft !== position.left) lease.owner.scrollLeft = position.left;
        }
      }
      if (!open) {
        invoker.current = null;
        latest.current.onClosed?.();
      }
    };
    // A native modal can outlive its pane's inert boundary. Release it before the next paint.
    if (!active) {
      finish();
      return;
    }
    d.setAttribute("data-closing", "");
    // 退出动画期间内容不再接收键盘与指针：Esc 取消之后的 Enter 不能再提交表单或危险操作。
    d.setAttribute("inert", "");
    const exit = play(
      [bodyStart ?? { opacity: 1, transform: "none" }, { opacity: 0, transform: edgeTransform }],
      [backdropStart ?? { opacity: 1 }, { opacity: 0 }],
      {
        duration: MOTION_TOKENS.exit,
        easing: MOTION_TOKENS.easeExit,
        fill: "forwards",
      },
    );
    if (exit.length > 0) void Promise.allSettled(exit.map((animation) => animation.finished)).then(finish);
    else finish();
  }, [open, active, edgeTransform]);

  // Read the committed element on every render so a step can reuse the same ref with a new target.
  useLayoutEffect(() => {
    const d = ref.current;
    const target = initialFocusRef?.current;
    if (!open || !active || !d?.open || !target || !d.contains(target)) {
      focusedTarget.current = null;
      return;
    }
    if (focusedTarget.current === target || target.closest("[hidden], [inert], :disabled")) return;
    if (d.ownerDocument.activeElement !== target) target.focus();
    focusedTarget.current = target;
  });

  // A preference change during a spatial transition settles that transition immediately.
  const previousReduced = useRef(reduced);
  useLayoutEffect(() => {
    if (reduced && !previousReduced.current) for (const animation of animations.current) animation.finish();
    previousReduced.current = reduced;
  }, [reduced]);

  // 组件在打开状态下被卸载（调用方用 open && <Dialog/>）：不播放动画，直接关闭并补焦点。
  useLayoutEffect(() => {
    return () => {
      run.current++;
      for (const animation of animations.current) animation.cancel();
      const d = node.current;
      if (!d?.open) return;
      const explicit = latest.current.returnFocusRef?.current;
      const target = invoker.current;
      const fallback = latest.current.resolveReturnFocus;
      d.close();
      const restored = d.ownerDocument.activeElement;
      queueMicrotask(() => {
        const active = d.ownerDocument.activeElement;
        if (!d.open && (active === restored || isUnfocused(active, d))) restoreFocus(d, explicit, target, fallback);
      });
    };
  }, []);

  if (!open && !present) return null;
  const request = () => {
    if (latest.current.busy || ref.current?.hasAttribute("data-closing")) return;
    onClose();
  };
  return (
    <dialog
      ref={ref}
      className={`hu-modal${wide ? " hu-modal-wide" : ""}${compact ? " hu-modal-compact" : ""}`}
      data-dialog-layout={layout}
      data-form-width={formWidth}
      aria-labelledby={ariaLabel ? undefined : titleId}
      aria-label={ariaLabel}
      aria-busy={busy || undefined}
      closedby={closedBy}
      data-dialog-narrow-gutters={narrowGutters}
      data-testid={testId}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault(); // 由 open 状态统一关闭，避免 DOM 与状态不一致
        request();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) {
          event.preventDefault();
          return;
        }
        if (
          !event.defaultPrevented &&
          event.target instanceof Element &&
          event.target.closest("dialog") === event.currentTarget
        )
          onKeyDown?.(event);
      }}
      onPointerDown={(event) => {
        if (fallback) backdropPointer.current = event.button === 0 && onBackdrop(event) ? event.pointerId : null;
      }}
      onPointerCancel={() => {
        backdropPointer.current = null;
      }}
      onPointerUp={(event) => {
        const pressed = backdropPointer.current;
        backdropPointer.current = null;
        if (fallback && pressed !== null && pressed === event.pointerId && onBackdrop(event)) request();
      }}
    >
      <NativeDialogActive.Provider value={active && open && present}>
        <div className="hu-modal-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          {titleActions ? (
            <div className="hu-modal-head-actions">
              {titleActions}
              <IconButton icon={X} label="关闭" onClick={request} disabled={busy} />
            </div>
          ) : (
            <IconButton icon={X} label="关闭" onClick={request} disabled={busy} />
          )}
        </div>
        <div className="hu-modal-body">
          {error ? (
            <p role="alert" className="hu-field-error">
              {error}
            </p>
          ) : null}
          {children}
        </div>
        {actions ? (
          <div className="hu-modal-footer" data-control-toolbar="">
            {actions}
          </div>
        ) : null}
      </NativeDialogActive.Provider>
    </dialog>
  );
}

export interface FormDialogProps extends Omit<DialogProps, "children" | "actions"> {
  main: ReactNode;
  aside?: ReactNode;
  advanced?: ReactNode;
  actions(formId: string): ReactNode;
  onChange?: FormEventHandler<HTMLFormElement>;
  onSubmit: FormEventHandler<HTMLFormElement>;
}

/** The body is the only scrollable area. Submit buttons in the fixed footer target the form by ID. */
export function FormDialog({
  main,
  aside,
  advanced,
  actions,
  onChange,
  onSubmit,
  wide = Boolean(aside),
  ...dialog
}: FormDialogProps) {
  const formId = useId();
  return (
    <Dialog {...dialog} wide={wide} actions={actions(formId)}>
      <form id={formId} className="hu-form-columns" onChange={onChange} onSubmit={onSubmit}>
        <div className="hu-form-grid">
          <div className="hu-form-primary">{main}</div>
          {aside ? <div className="hu-form-aside">{aside}</div> : null}
        </div>
        {advanced ? (
          <div className="hu-form-advanced">
            <Disclosure label="高级">{advanced}</Disclosure>
          </div>
        ) : null}
      </form>
    </Dialog>
  );
}
