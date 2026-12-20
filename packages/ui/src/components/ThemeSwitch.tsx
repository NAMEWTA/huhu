import type { LucideProps } from "lucide-react";
import { forwardRef, useId, useLayoutEffect, useRef } from "react";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";
import { IconButton } from "./ui.js";

const ThemeIcon = forwardRef<SVGSVGElement, LucideProps>(function ThemeIcon(props, ref) {
  const mask = useId();
  return (
    <svg {...props} ref={ref} viewBox="0 0 24 24" fill="currentColor">
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <rect width="24" height="24" fill="var(--on-solid)" />
        <circle className="hu-theme-cutout" cx="12" cy="12" r="8.5" fill="var(--shadow-ink)" />
      </mask>
      <circle className="hu-theme-disc" cx="12" cy="12" r="9.5" mask={`url(#${mask})`} />
      <path className="hu-theme-rays" d="M12 1.75v2.5 M12 19.75v2.5 M1.75 12h2.5 M19.75 12h2.5 M4.75 4.75l1.8 1.8 M17.45 17.45l1.8 1.8 M4.75 19.25l1.8-1.8 M17.45 6.55l1.8-1.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
});

interface ThemeSwitchProps {
  dark: boolean;
  onChange(dark: boolean): void;
  "data-testid"?: string;
}

export function ThemeSwitch({ dark, onChange, ...props }: ThemeSwitchProps) {
  const { reduced } = useMotionPolicy();
  const turns = useRef(0);
  const pulse = useRef<Animation | undefined>(undefined);
  useLayoutEffect(() => () => pulse.current?.cancel(), [reduced]);

  return (
    <IconButton
      {...props}
      icon={ThemeIcon}
      label="切换明暗主题"
      title={dark ? "切换到浅色" : "切换到深色"}
      aria-pressed={dark}
      data-theme-toggle={reduced ? "still" : "animated"}
      onClick={(event) => {
        onChange(!dark);
        const icon = event.currentTarget.querySelector("svg");
        if (!reduced && icon) {
          // 角度只增加。连按时 CSS 从当前角度继续顺时针转，不会回跳到起点。
          icon.style.rotate = `${++turns.current}turn`;
          pulse.current?.cancel();
          pulse.current = icon.animate([{ scale: 1, easing: "ease-out" }, { scale: 0.85, offset: 0.19, easing: "ease-in-out" }, { scale: 1.04, offset: 0.76, easing: "ease-out" }, { scale: 1 }], {
            duration: MOTION_TOKENS.enter + MOTION_TOKENS.move,
          });
        }
      }}
    />
  );
}
