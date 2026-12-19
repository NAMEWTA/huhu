import { Moon, Sun } from "lucide-react";
import { useId, useLayoutEffect, useRef } from "react";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";

interface ThemeSwitchProps {
  dark: boolean;
  disabled?: boolean;
  onChange(dark: boolean): void;
  "data-testid"?: string;
}

/** Controlled by the host. A system theme change or a failed write uses the same return path. */
export function ThemeSwitch({ dark, disabled, onChange, ...props }: ThemeSwitchProps) {
  const mask = useId();
  const ring = useRef<HTMLSpanElement>(null);
  const previous = useRef(dark);
  const { reduced } = useMotionPolicy();
  useLayoutEffect(() => {
    const changed = previous.current !== dark;
    previous.current = dark;
    if (!changed || reduced || !ring.current?.animate) return;
    const eclipse = ring.current.animate(
      [
        { opacity: 0, transform: "rotate(-75deg)" },
        { opacity: 1, offset: 0.39 },
        { opacity: 1, offset: 0.61 },
        { opacity: 0, transform: "rotate(95deg)" },
      ],
      { duration: 2 * MOTION_TOKENS.settle },
    );
    return () => eclipse.cancel();
  }, [dark, reduced]);

  return (
    <button {...props} type="button" className="hu-theme-switch" aria-label="切换明暗主题" aria-pressed={dark} title={dark ? "切换到浅色" : "切换到深色"} aria-disabled={disabled} onClick={() => !disabled && onChange(!dark)}>
      <span className="hu-theme-track" aria-hidden>
        <Sun size={13} />
        <Moon size={13} />
        <span className="hu-theme-lens">
          <span ref={ring} className="hu-theme-eclipse" />
          <Sun className="hu-theme-sun" size={16} fill="currentColor" strokeWidth={2.3} />
          <svg width="16" height="16" viewBox="0 0 24 24">
            <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
              <circle cx="12" cy="12" r="10" fill="var(--on-solid)" />
              <circle className="hu-theme-shadow" cx="12" cy="12" r="10" fill="var(--shadow-ink)" />
            </mask>
            <circle cx="12" cy="12" r="10" fill="var(--glint-center)" mask={`url(#${mask})`} />
          </svg>
        </span>
      </span>
    </button>
  );
}
