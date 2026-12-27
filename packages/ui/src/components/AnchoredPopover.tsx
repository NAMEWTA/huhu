import { useContext, useId, useLayoutEffect, useRef, useState, type HTMLAttributes, type Ref } from "react";
import { Root as PortalRoot, Portal } from "@radix-ui/react-popover";
import { useCrossfadePaneActive } from "./CrossfadeSwitch.js";
import { canRestoreOverlayFocus, invokerOverlayContainer, NativeDialogActive, restoreOverlayFocus } from "./host-ui.js";

const GUTTER = 8;
const GAP = 5;
const FOCUSABLE = '[data-popover-focus], [tabindex="0"], input:not(:disabled), button:not(:disabled), a[href]';

// A submenu is portalled beside its parent. Follow the invokers across portals
// so focusing the child does not dismiss the parent or give it the child's Esc.
const invokers = new WeakMap<Element, HTMLElement>();
function ownsSurface(layer: Element, target: Element) {
  let current = target.closest(".hu-anchored-popover");
  while (current) {
    if (current === layer) return true;
    current = invokers.get(current)?.closest(".hu-anchored-popover") ?? null;
  }
  return false;
}

type Rect = Pick<DOMRectReadOnly, "left" | "right" | "top" | "bottom">;
type Align = "start" | "end";
type Size = { width: number; height: number };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

export function placeAnchoredPopover(anchor: Rect, size: Size, view: Rect, align: Align, rtl = false) {
  const fromRight = (align === "end") !== rtl;
  const preferred = fromRight ? anchor.right - size.width : anchor.left;
  const flipped = fromRight ? anchor.left : anchor.right - size.width;
  const fits = (left: number) => left >= view.left + GUTTER && left + size.width <= view.right - GUTTER;
  const left = clamp(
    !fits(preferred) && fits(flipped) ? flipped : preferred,
    view.left + GUTTER,
    view.right - size.width - GUTTER,
  );
  const below = anchor.bottom + GAP;
  const above = anchor.top - GAP - size.height;
  const top = clamp(
    below + size.height <= view.bottom - GUTTER || above < view.top + GUTTER ? below : above,
    view.top + GUTTER,
    view.bottom - size.height - GUTTER,
  );
  return { left, top };
}

export interface AnchoredPopoverProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  "onChange" | "style" | "className" | "dangerouslySetInnerHTML"
> {
  style?: never;
  className?: never;
  variant?: "menu" | "context" | "options" | "calendar" | "tabs" | "search" | "field" | "filter" | "panel" | "list";
  anchor: HTMLElement | null;
  open: boolean;
  onOpenChange(open: boolean): void;
  onClosed?(): void;
  resolveReturnFocus?: (() => HTMLElement | null) | undefined;
  point?: { x: number; y: number };
  align?: Align;
  matchAnchor?: boolean;
  autoFocus?: boolean;
  dismissOnOutside?: boolean;
  dismissOnEscape?: boolean;
  /** A transient controlled owner may refuse user dismissal without losing focus. */
  canDismiss?: () => boolean;
  returnFocus?: HTMLElement | null;
  surfaceRef?: Ref<HTMLDivElement>;
}

const surfaces = {
  menu: "hu-action-menu",
  context: "hu-action-menu",
  options: "hu-combobox-list",
  calendar: "hu-date-popover",
  tabs: "hu-tabstrip-popup",
  search: "hu-search-surface",
  field: "hu-form-surface",
  filter: "hu-form-surface",
  panel: "hu-form-surface",
  list: "hu-form-surface",
};

/** Controlled nonmodal surface. Keep its anchor available until the exit finishes. */
export function AnchoredPopover({
  anchor,
  open,
  onOpenChange,
  onClosed,
  resolveReturnFocus,
  point,
  align = "start",
  matchAnchor = false,
  autoFocus = true,
  dismissOnOutside = true,
  dismissOnEscape = true,
  canDismiss,
  returnFocus,
  surfaceRef,
  className: _className,
  style: _style,
  variant,
  children,
  ...props
}: AnchoredPopoverProps) {
  const paneActive = useCrossfadePaneActive();
  const dialogActive = useContext(NativeDialogActive);
  const visible = open && paneActive && dialogActive && canRestoreOverlayFocus(anchor);
  const native = typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.showPopover === "function";
  const anchorName = `--hu-popover-${useId().replace(/[^a-z0-9_-]/gi, "")}`;
  const cssAnchor =
    native &&
    !point &&
    typeof CSS !== "undefined" &&
    CSS.supports("position-area", "block-end") &&
    CSS.supports("position-try-fallbacks", "flip-block, flip-inline, flip-block flip-inline");
  const discrete =
    native &&
    typeof CSS !== "undefined" &&
    CSS.supports("overlay", "auto") &&
    CSS.supports("transition-behavior", "allow-discrete");
  const layer = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const [present, setPresent] = useState(false);
  const shown = useRef(false);
  const presenting = useRef(false);
  const lastPosition = useRef<{ left: number; top: number } | null>(null);
  const latest = useRef({ onOpenChange, onClosed, autoFocus, returnFocus, resolveReturnFocus, canDismiss });
  useLayoutEffect(() => {
    latest.current = { onOpenChange, onClosed, autoFocus, returnFocus, resolveReturnFocus, canDismiss };
    if (open && presenting.current && !canRestoreOverlayFocus(anchor)) onOpenChange(false);
  });

  useLayoutEffect(() => {
    const node = layer.current;
    const body = surface.current;
    const finishClose = () => {
      if (!presenting.current) return;
      presenting.current = false;
      setPresent(false);
      latest.current.onClosed?.();
    };
    if (!node || !body || !anchor) {
      if (!visible && presenting.current) {
        shown.current = false;
        if (paneActive && dialogActive) restoreOverlayFocus(null, latest.current.resolveReturnFocus);
        finishClose();
      }
      return;
    }
    if (!visible) {
      if (!presenting.current) return;
      let live = true;
      const saved = lastPosition.current;
      if (saved) {
        node.removeAttribute("data-css-anchor");
        node.style.left = `${saved.left}px`;
        node.style.top = `${saved.top}px`;
      }
      const focused = anchor.ownerDocument.activeElement;
      if (
        paneActive &&
        dialogActive &&
        (!canRestoreOverlayFocus(focused) || focused === anchor.ownerDocument.body || body.contains(focused))
      ) {
        restoreOverlayFocus(latest.current.returnFocus, latest.current.resolveReturnFocus);
      }
      const hide = () => {
        if (!shown.current) return;
        shown.current = false;
        if (native && node.isConnected) node.hidePopover();
      };
      if (discrete || !paneActive || !dialogActive) hide();
      if (open && (!paneActive || !dialogActive)) latest.current.onOpenChange(false);
      const finish = () => {
        if (!live) return;
        hide();
        finishClose();
      };
      const running = [...(node.getAnimations?.() ?? []), ...(body.getAnimations?.() ?? [])];
      if (!paneActive || !dialogActive || !running.length) finish();
      else void Promise.allSettled(running.map(({ finished }) => finished)).then(finish);
      return () => {
        live = false;
      };
    }

    invokers.set(node, anchor);
    node.toggleAttribute("data-css-anchor", cssAnchor);
    if (cssAnchor) {
      node.style.removeProperty("left");
      node.style.removeProperty("top");
    }
    if (native && !shown.current) {
      node.showPopover();
      shown.current = true;
    }
    presenting.current = true;
    setPresent(true);
    const doc = anchor.ownerDocument;
    const win = doc.defaultView;
    const visual = win?.visualViewport;
    const position = () => {
      if (!canRestoreOverlayFocus(anchor)) {
        latest.current.onOpenChange(false);
        return;
      }
      const origin = point
        ? { left: point.x, right: point.x, top: point.y, bottom: point.y }
        : anchor.getBoundingClientRect();
      const left = visual?.offsetLeft ?? 0;
      const top = visual?.offsetTop ?? 0;
      const width = visual?.width ?? doc.documentElement.clientWidth;
      const height = visual?.height ?? doc.documentElement.clientHeight;
      const bounds = { left, top, right: left + width, bottom: top + height };
      body.style.setProperty("--hu-popup-max-width", `${Math.max(0, width - 2 * GUTTER)}px`);
      body.style.setProperty("--hu-popup-max-height", `${Math.max(0, height - 2 * GUTTER)}px`);
      if (matchAnchor) body.style.inlineSize = `${origin.right - origin.left}px`;
      // Measure the untransformed layer, even while its surface is scaling.
      let rect = node.getBoundingClientRect();
      if (
        !cssAnchor ||
        (width > 0 &&
          (rect.left < bounds.left ||
            rect.right > bounds.right ||
            rect.top < bounds.top ||
            rect.bottom > bounds.bottom))
      ) {
        node.removeAttribute("data-css-anchor");
        const next = placeAnchoredPopover(
          origin,
          rect,
          bounds,
          align,
          win?.getComputedStyle(anchor).direction === "rtl",
        );
        node.style.left = `${next.left}px`;
        node.style.top = `${next.top}px`;
        rect = node.getBoundingClientRect();
      }
      lastPosition.current = { left: rect.left, top: rect.top };
      const x = (origin.left + origin.right) / 2;
      node.style.setProperty(
        "--hu-popup-origin",
        `${clamp(x - rect.left, 0, rect.width)}px ${rect.top >= origin.bottom ? "top" : "bottom"}`,
      );
    };
    const originalAnchorName = anchor.style.getPropertyValue("anchor-name");
    if (cssAnchor) {
      const names = originalAnchorName && originalAnchorName !== "none" ? `${originalAnchorName}, ` : "";
      anchor.style.setProperty("anchor-name", `${names}${anchorName}`);
    }
    position();
    if (latest.current.autoFocus && !body.contains(doc.activeElement)) {
      const target =
        body.querySelector<HTMLElement>("[data-popover-focus]") ?? body.querySelector<HTMLElement>(FOCUSABLE) ?? body;
      target.focus({ preventScroll: true });
      if (body.scrollHeight > body.clientHeight) target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
    let closing = false;
    const dismiss = () => {
      if (closing) return true;
      if (latest.current.canDismiss?.() === false) return false;
      closing = true;
      latest.current.onOpenChange(false);
      return true;
    };
    const outside = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && !anchor.contains(target) && !ownsSurface(node, target)) dismiss();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (event.target instanceof Element) {
        // A submenu may leave focus on its trigger. Only the deepest open layer handles Escape.
        for (const child of doc.querySelectorAll(".hu-anchored-popover[data-open]")) {
          if (child !== node && ownsSurface(node, child)) return;
        }
        if (event.target.closest("dialog[open]") !== node.closest("dialog[open]")) return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (dismiss()) restoreOverlayFocus(latest.current.returnFocus ?? anchor, latest.current.resolveReturnFocus);
    };
    if (dismissOnOutside) {
      doc.addEventListener("pointerdown", outside, true);
      doc.addEventListener("focusin", outside, true);
    }
    // A navigation hint also listens at document capture and forwards Escape to
    // its drawer. An open child surface must handle it before that listener.
    const navigationWindow = node.closest('dialog[open][data-variant="navigation"]') ? win : null;
    if (dismissOnEscape) {
      if (navigationWindow) navigationWindow.addEventListener("keydown", escape, true);
      else doc.addEventListener("keydown", escape, true);
    }
    win?.addEventListener("resize", position);
    win?.addEventListener("scroll", position, true);
    visual?.addEventListener("resize", position);
    visual?.addEventListener("scroll", position);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(position) : null;
    observer?.observe(anchor);
    observer?.observe(body);
    return () => {
      invokers.delete(node);
      if (cssAnchor) {
        if (originalAnchorName) anchor.style.setProperty("anchor-name", originalAnchorName);
        else anchor.style.removeProperty("anchor-name");
      }
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("focusin", outside, true);
      if (navigationWindow) navigationWindow.removeEventListener("keydown", escape, true);
      else doc.removeEventListener("keydown", escape, true);
      win?.removeEventListener("resize", position);
      win?.removeEventListener("scroll", position, true);
      visual?.removeEventListener("resize", position);
      visual?.removeEventListener("scroll", position);
      observer?.disconnect();
    };
  }, [
    visible,
    open,
    anchor,
    align,
    cssAnchor,
    discrete,
    native,
    paneActive,
    dialogActive,
    point?.x,
    point?.y,
    matchAnchor,
    dismissOnOutside,
    dismissOnEscape,
  ]);

  const container = anchor && (visible || present) ? invokerOverlayContainer(anchor) : null;
  if (!container) return null;
  return (
    <PortalRoot open>
      <Portal container={container} forceMount>
        <div
          ref={layer}
          popover={native ? "manual" : undefined}
          className="hu-anchored-popover"
          data-open={visible ? "" : undefined}
          data-closing={!visible ? "" : undefined}
          data-css-anchor={cssAnchor ? "" : undefined}
          data-discrete={discrete ? "" : undefined}
          data-align={align}
          style={{ positionAnchor: cssAnchor ? anchorName : undefined }}
          inert={!visible}
          aria-hidden={!visible || undefined}
        >
          <div
            {...props}
            ref={(element) => {
              surface.current = element;
              if (typeof surfaceRef === "function") surfaceRef(element);
              else if (surfaceRef) surfaceRef.current = element;
            }}
            className={`hu-anchored-surface ${variant ? surfaces[variant] : ""}`.trimEnd()}
            data-surface={variant}
            tabIndex={props.tabIndex ?? -1}
          >
            {children}
          </div>
        </div>
      </Portal>
    </PortalRoot>
  );
}
