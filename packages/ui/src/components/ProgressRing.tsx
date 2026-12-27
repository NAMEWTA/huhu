/** A decorative ring for progress that already has an accessible text value. */
export function ProgressRing({ value, max }: { value: number; max: number }) {
  const remaining = max > 0 ? Math.min(max, Math.max(0, max - value)) : 0;
  return (
    <svg width="84" height="84" viewBox="0 0 84 84" fill="none" strokeWidth={6} aria-hidden>
      <circle cx={42} cy={42} r={36} stroke="var(--line)" />
      <circle
        cx={42}
        cy={42}
        r={36}
        stroke="var(--accent)"
        strokeLinecap={remaining === max ? "butt" : "round"}
        pathLength={100}
        strokeDasharray={100}
        strokeDashoffset={max > 0 ? (100 * remaining) / max : 100}
        transform="rotate(-90 42 42)"
      />
    </svg>
  );
}
