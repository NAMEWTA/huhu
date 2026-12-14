import { ChevronRight, type LucideIcon } from "lucide-react";
import { useRef } from "react";
import { ContentButton } from "./ContentButton.js";
import { useValueChangeMotion } from "./value-change-motion.js";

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
  useValueChangeMotion(node, value);
  return (
    <strong ref={node}>
      {value}
      <small>{unit}</small>
    </strong>
  );
}
