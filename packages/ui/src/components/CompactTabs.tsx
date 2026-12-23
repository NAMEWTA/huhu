import type { CSSProperties } from "react";
import { Button } from "./ui.js";

interface CompactTabsProps<T extends string> {
  label: string;
  items: readonly { id: T; label: string; testId?: string }[];
  value: T;
  onChange(id: T): void;
}

/** Equal tracks keep short tab labels stationary. Arrow keys move focus without opening a tab. */
export function CompactTabs<T extends string>({ label, items, value, onChange }: CompactTabsProps<T>) {
  const selected = items.findIndex((item) => item.id === value);
  return (
    <div
      className="hu-segmented hu-compact-tabs"
      role="tablist"
      aria-label={label}
      style={{ "--tab-index": selected, "--tab-count": items.length } as CSSProperties}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        const tabs = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
        const index = Array.from(tabs).indexOf(event.target as HTMLButtonElement);
        if (index < 0) return;
        const targets: Record<string, number> = {
          ArrowLeft: index - 1,
          ArrowRight: index + 1,
          Home: 0,
          End: tabs.length - 1,
        };
        const next = targets[event.key];
        if (next === undefined) return;
        event.preventDefault();
        tabs[(next + tabs.length) % tabs.length]?.focus();
      }}
    >
      {items.map((item, index) => (
        <Button
          key={item.id}
          variant="ghost"
          controlSize="micro"
          role="tab"
          tabIndex={index === Math.max(selected, 0) ? 0 : -1}
          aria-selected={index === selected}
          data-testid={item.testId}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </Button>
      ))}
    </div>
  );
}
