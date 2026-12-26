import type { LucideProps } from "lucide-react";
import { forwardRef, useLayoutEffect, useRef } from "react";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";
import { IconButton } from "./ui.js";

// A shared arc joins both outlines. Pull the daylight semicircle inwards to
// form the crescent, shrinking the rays along their original axes.
const frames = 32;
const paths: string[] = [];

function glyph(frame: number) {
  if (paths[frame]) return paths[frame];
  const t = frame / frames;
  const radius = 5 + 4 * t;
  const handle = radius * (4 / 3 - 2.05 * t);
  let path = `M0 -${radius} A${radius} ${radius} 0 0 0 0 ${radius} C${handle} ${radius} ${handle} -${radius} 0 -${radius}Z`;
  if (frame < frames) {
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const x = Math.cos(angle);
      const y = Math.sin(angle);
      const start = 8 + t;
      const end = 11 - 2 * t;
      path += `M${x * start} ${y * start}L${x * end} ${y * end}`;
    }
  }
  paths[frame] = path;
  return path;
}

const ThemeIcon = forwardRef<SVGSVGElement, LucideProps>(function ThemeIcon(props, ref) {
  return (
    <svg
      {...props}
      ref={ref}
      viewBox="-12 -12 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path transform="rotate(40)" />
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
  const button = useRef<HTMLButtonElement>(null);
  const target = dark ? frames : 0;
  const current = useRef(target);
  useLayoutEffect(() => {
    const path = button.current!.querySelector("path")!;
    const start = current.current;
    if (reduced || start === target) {
      current.current = target;
      path.setAttribute("d", glyph(target));
      return;
    }
    const started = performance.now();
    const duration = ((MOTION_TOKENS.enter + MOTION_TOKENS.move) * Math.abs(target - start)) / frames;
    let request: number;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - started) / duration));
      const next = Math.round(start + (target - start) * t * t * (3 - 2 * t));
      if (next !== current.current) {
        current.current = next;
        path.setAttribute("d", glyph(next));
      }
      if (t < 1) request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [reduced, target]);

  return (
    <IconButton
      {...props}
      ref={button}
      icon={ThemeIcon}
      label="切换明暗主题"
      title={dark ? "切换到浅色" : "切换到深色"}
      aria-pressed={dark}
      data-theme-toggle={reduced ? "still" : "animated"}
      onClick={() => onChange(!dark)}
    />
  );
}
