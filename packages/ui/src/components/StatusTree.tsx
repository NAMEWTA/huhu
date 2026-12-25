import "../styles/status-tree-entry.css";
import { Circle, CircleCheck, CircleX, Info, LoaderCircle } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { controlMotion } from "./control-motion.js";
import { useMotionPolicy } from "./motion.js";

const icons = { unchecked: Circle, running: LoaderCircle, ok: CircleCheck, warning: Info, error: CircleX, info: Info };

interface StatusBranchProps {
  result: keyof typeof icons;
  title: string;
  detail: string;
  action?: ReactNode;
  recovery?: ReactNode;
  waitingLabel: string;
  index: number;
  [attribute: `data-${string}`]: string;
}

/** A stable list keeps the label and actions in place while individual results arrive. */
export function StatusTree({ busy, complete, children }: { busy: boolean; complete: boolean; children: ReactNode }) {
  const { reduced } = useMotionPolicy();
  return (
    <div className="hu-status-tree" data-reduced={reduced || undefined}>
      <ol aria-busy={busy} data-complete={complete || undefined}>
        {children}
      </ol>
    </div>
  );
}

export function StatusBranch({
  result,
  title,
  detail,
  action,
  recovery,
  waitingLabel,
  index,
  ...attributes
}: StatusBranchProps) {
  const Icon = icons[result];
  return (
    <li
      {...attributes}
      className="hu-status-branch"
      data-result={result}
      style={{ "--branch-index": index } as CSSProperties}
    >
      <Icon size={15} aria-hidden />
      <strong>{title}</strong>
      <span className="hu-status-detail">{detail}</span>
      {action}
      {recovery && <div className="hu-status-recovery">{recovery}</div>}
      <div
        className={`hu-status-wait ${controlMotion.reveal}`}
        data-visible={result === "running" || undefined}
        aria-hidden="true"
      >
        <div>
          <span>{waitingLabel}</span>
        </div>
      </div>
    </li>
  );
}
