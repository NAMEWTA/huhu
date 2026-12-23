import type { LucideProps } from "lucide-react";
import { forwardRef, useLayoutEffect, useRef } from "react";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";
import { IconButton } from "./ui.js";

// Pair pixels by angle so that a reversal retraces the same arc. A single SVG path
// keeps the hit box and currentColor intact, including in forced colors.
type Pixel = [number, number];
const sun: Pixel[] = [];
const moon: Pixel[] = [
  [4, -4],
  [2, -2],
];
for (let y = -6; y <= 6; y++) {
  for (let x = -6; x <= 6; x++) {
    const a = Math.abs(x);
    const b = Math.abs(y);
    if (Math.hypot(x, y) < 2.65 || (a === b && a >= 3 && a <= 4) || (a * b === 0 && a + b >= 4 && a + b <= 5))
      sun.push([x, y]);
    if (Math.hypot(x + 0.5, y) < 5.25 && Math.hypot(x - 2, y + 2) > 4.6) moon.push([x, y]);
  }
}
for (const points of [sun, moon]) points.sort(([x, y], [u, v]) => Math.atan2(y, x) - Math.atan2(v, u));
const count = Math.max(sun.length, moon.length);
const frames = 24;
const paths: string[] = [];

function glyph(frame: number) {
  if (paths[frame]) return paths[frame];
  const t = frame / frames;
  const spread = Math.sin(Math.PI * t);
  const side = 1 - 0.25 * spread;
  let path = "";
  for (let i = 0; i < count; i++) {
    const [x, y] = sun[Math.floor((i * sun.length) / count)]!;
    const [u, v] = moon[Math.floor((i * moon.length) / count)]!;
    const phase = 2.4 * i + 3.2 * t;
    const radius = spread * (1.5 + ((i * 37) % 11) * 0.25);
    const left = x + (u - x) * t + radius * Math.cos(phase) - side / 2;
    const top = y + (v - y) * t + radius * Math.sin(phase) - side / 2;
    path += `M${left.toFixed(2)} ${top.toFixed(2)}h${side.toFixed(2)}v${side.toFixed(2)}h-${side.toFixed(2)}Z`;
  }
  paths[frame] = path;
  return path;
}

const ThemeIcon = forwardRef<SVGSVGElement, LucideProps>(function ThemeIcon(props, ref) {
  return (
    <svg {...props} ref={ref} viewBox="-6.5 -6.5 13 13" fill="currentColor" stroke="none">
      <path />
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
