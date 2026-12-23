import { AnchoredPopover, IconButton } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { ChevronDown, X } from "lucide-react";
import { useId, useState } from "react";

interface RecordFilterPickerProps<T extends string> {
  label: string;
  options: readonly { id: T; label: string }[];
  value: readonly T[];
  onChange(ids: T[]): void;
}

export function RecordFilterPicker<T extends string>({ label, options, value, onChange }: RecordFilterPickerProps<T>) {
  const idPrefix = useId();
  const panelId = `${idPrefix}-options`;
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const title = `按${label}筛选`;
  const selected = new Set(value);
  const without = (id: T) => value.filter((entry) => entry !== id);

  return (
    <div className="ledger-filter-picker">
      <Button
        ref={setTrigger}
        icon={ChevronDown}
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        disabled={!options.length}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
      >
        {label}
        {value.length > 0 && <span className="ledger-filter-count">{value.length}</span>}
      </Button>
      <AnchoredPopover
        id={panelId}
        anchor={trigger}
        open={open}
        onOpenChange={setOpen}
        returnFocus={trigger}
        variant="filter"
        role="dialog"
        aria-label={title}
      >
        <fieldset className="ledger-filter-options">
          <legend>{label}</legend>
          {options.map((option) => {
            const id = `${idPrefix}-${option.id}`;
            return (
              <label className="ledger-filter-choice" key={option.id} htmlFor={id}>
                <input
                  id={id}
                  type="checkbox"
                  checked={selected.has(option.id)}
                  onChange={(event) =>
                    onChange(event.currentTarget.checked ? [...value, option.id] : without(option.id))
                  }
                />
                {option.label}
              </label>
            );
          })}
        </fieldset>
        <div className="ledger-filter-actions">
          <Button
            variant="ghost"
            disabled={!value.length}
            onClick={() => {
              onChange([]);
              setOpen(false);
            }}
          >
            清除
          </Button>
          <Button onClick={() => setOpen(false)}>完成</Button>
        </div>
      </AnchoredPopover>
      {options
        .filter(({ id }) => selected.has(id))
        .map((option) => (
          <span key={option.id} className="ledger-filter-chip">
            {label} {option.label}
            <IconButton
              icon={X}
              controlSize="micro"
              label={`移除${label} ${option.label}`}
              onClick={() => {
                onChange(without(option.id));
                trigger?.focus();
              }}
            />
          </span>
        ))}
    </div>
  );
}
