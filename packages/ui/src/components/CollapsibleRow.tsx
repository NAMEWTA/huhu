import * as React from "react";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";

interface CollapsibleRowProps extends React.HTMLAttributes<HTMLElement> {
  as?: "div" | "li";
  collapsing?: boolean;
  onCollapsed?(): void;
}

/** Collapse a row after its owner accepts a removal receipt. The owner releases it in onCollapsed. */
export function CollapsibleRow({ as: Tag = "div", collapsing = false, onCollapsed, className = "", inert, ...rest }: CollapsibleRowProps) {
  const { reduced } = useMotionPolicy();
  const rowRef = React.useRef<HTMLElement | null>(null);
  const collapsed = React.useRef(false);
  const onCollapsedRef = React.useRef(onCollapsed);
  React.useLayoutEffect(() => {
    onCollapsedRef.current = onCollapsed;
  });

  // Height eases to zero only after the owner saw the deletion receipt; the owner unmounts the row in onCollapsed.
  React.useLayoutEffect(() => {
    if (!collapsing) {
      collapsed.current = false;
      return;
    }
    const root = rowRef.current;
    const done = () => {
      if (collapsed.current) return;
      collapsed.current = true;
      onCollapsedRef.current?.();
    };
    if (!root || reduced || typeof root.animate !== "function") {
      done();
      return;
    }
    const height = root.getBoundingClientRect().height;
    const animation = root.animate(
      [
        { height: `${height}px`, opacity: 1 },
        { height: "0px", opacity: 0 },
      ],
      { duration: MOTION_TOKENS.exit, easing: MOTION_TOKENS.easeInOut, fill: "forwards" },
    );
    let live = true;
    void animation.finished.then(
      () => live && done(),
      () => undefined,
    );
    return () => {
      live = false;
      animation.cancel();
    };
  }, [collapsing, reduced]);

  return (
    <Tag
      {...rest}
      ref={(element: HTMLElement | null) => {
        rowRef.current = element;
      }}
      className={`hu-collapsible-row ${className}`.trim()}
      data-collapsing={collapsing ? "" : undefined}
      inert={inert || collapsing || undefined}
    />
  );
}
