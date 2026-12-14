import { ChevronRight, type LucideIcon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { ContentButton } from "./ContentButton.js";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";

interface MetricButtonProps {
  icon: LucideIcon;
  label: string;
  value: number;
  unit: string;
  onClick(): void;
  "data-testid"?: string;
}

/** A linked statistic. Only a change to its number, never initial display, cues motion. */
export function MetricButton({ icon: Icon, label, value, unit, onClick, "data-testid": testId }: MetricButtonProps) {
  return (
    <div className="hu-metric-cell">
      <ContentButton variant="property" data-testid={testId} onClick={onClick}>
        <Icon size={19} aria-hidden />
        <span className="hu-metric-value">
          <span>{label}</span>
          <MetricValue value={value} unit={unit} />
        </span>
        <ChevronRight size={14} aria-hidden />
      </ContentButton>
    </div>
  );
}

function MetricValue({ value, unit }: { value: number; unit: string }) {
  const node = useRef<HTMLElement>(null);
  const previous = useRef(value);
  const { reduced } = useMotionPolicy();
  useLayoutEffect(() => {
    const changed = previous.current !== value;
    previous.current = value;
    if (!changed || reduced || !node.current?.animate) return;
    const animation = node.current.animate(
      [
        { transform: "translateY(6px)", opacity: 0.5 },
        { transform: "none", opacity: 1 },
      ],
      {
        duration: MOTION_TOKENS.enter,
        easing: MOTION_TOKENS.easeOut,
      },
    );
    return () => animation.cancel();
  }, [value, reduced]);
  return (
    <strong ref={node}>
      {value}
      <small>{unit}</small>
    </strong>
  );
}
