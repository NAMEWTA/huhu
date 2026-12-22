import type { ReactNode } from "react";
import type { ClipboardWriter } from "./clipboard.js";
import { CopyFeedbackButton } from "./feedback.js";

export interface KeyValueItem {
  label: string;
  value: string | number;
  truncate?: boolean;
  copyable?: boolean;
  action?: ReactNode;
}

export interface KeyValueGridProps {
  items: readonly KeyValueItem[];
  writeText?: ClipboardWriter;
}

export function KeyValueGrid({ items, writeText }: KeyValueGridProps) {
  return (
    <dl className="hu-key-value-grid">
      {items.map(({ label, value, truncate, copyable, action }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <span
              data-truncate={truncate || undefined}
              tabIndex={truncate && !copyable && !action ? 0 : undefined}
              title={truncate ? String(value) : undefined}
            >
              {value}
            </span>
            {copyable && <CopyFeedbackButton label={`复制${label}`} value={String(value)} writeText={writeText} />}
            {action}
          </dd>
        </div>
      ))}
    </dl>
  );
}
