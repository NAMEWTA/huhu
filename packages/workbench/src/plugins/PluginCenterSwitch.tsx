import { ChoiceSwitch, MOTION_TOKENS, useMotionPolicy } from "@huhu/ui";
import { useLayoutEffect, useRef, type ComponentProps } from "react";

export function PluginCenterSwitch(props: ComponentProps<typeof ChoiceSwitch>) {
  const holder = useRef<HTMLSpanElement>(null);
  const previous = useRef(props.checked);
  const { reduced } = useMotionPolicy();
  useLayoutEffect(() => {
    const changed = previous.current !== props.checked;
    previous.current = props.checked;
    if (!changed || reduced) return;
    const thumb = holder.current?.querySelector<HTMLElement>(".hu-switch > span");
    if (!thumb?.animate) return;
    // Individual scale composes with the shared switch's checked translation.
    const animation = thumb.animate([{ scale: "1 1" }, { scale: "1.24 1" }, { scale: "1 1" }], {
      duration: MOTION_TOKENS.peer,
      easing: MOTION_TOKENS.easeOut,
    });
    return () => animation.cancel();
  }, [props.checked, reduced]);
  return (
    <span ref={holder} className="shell-plugin-center-switch">
      <ChoiceSwitch {...props} />
    </span>
  );
}
