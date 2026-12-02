import { Button, IconButton, invokerOverlayContainer, Popover } from "@huhu/ui";
import { ChevronDown, X } from "lucide-react";
import { useId, useRef, useState } from "react";

interface RecordFilterPickerProps<T extends string> {
  label: string;
  options: readonly { id: T; label: string }[];
  value: readonly T[];
  onChange(ids: T[]): void;
}

export function RecordFilterPicker<T extends string>({ label, options, value, onChange }: RecordFilterPickerProps<T>) {
  const idPrefix = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const container = open && trigger.current ? invokerOverlayContainer(trigger.current) : null;
  const title = `按${label}筛选`;
  const selected = new Set(value);
  const without = (id: T) => value.filter((entry) => entry !== id);

  return (
    <div className="ledger-filter-picker">
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <Button ref={trigger} icon={ChevronDown} aria-label={title} disabled={!options.length}>
            {label}
            {value.length > 0 && <span className="ledger-filter-count">{value.length}</span>}
          </Button>
        </Popover.Trigger>
        {container && (
          <Popover.Portal container={container}>
            <Popover.Content className="ledger-filter-popover" align="start" sideOffset={4} collisionPadding={12} aria-label={title}>
              <fieldset>
                <legend>{label}</legend>
                {options.map((option) => {
                  const id = `${idPrefix}-${option.id}`;
                  return (
                    <label className="ledger-filter-choice" key={option.id} htmlFor={id}>
                      <input id={id} type="checkbox" checked={selected.has(option.id)} onChange={(event) => onChange(event.currentTarget.checked ? [...value, option.id] : without(option.id))} />
                      {option.label}
                    </label>
                  );
                })}
              </fieldset>
              <div className="ledger-filter-actions">
                <Popover.Close asChild>
                  <Button variant="ghost" disabled={!value.length} onClick={() => onChange([])}>
                    清除
                  </Button>
                </Popover.Close>
                <Popover.Close asChild>
                  <Button>完成</Button>
                </Popover.Close>
              </div>
            </Popover.Content>
          </Popover.Portal>
        )}
      </Popover.Root>
      {options
        .filter(({ id }) => selected.has(id))
        .map((option) => (
          <span key={option.id} className="ledger-filter-chip">
            {label} {option.label}
            <IconButton
              icon={X}
              size={12}
              label={`移除${label} ${option.label}`}
              onClick={() => {
                onChange(without(option.id));
                trigger.current?.focus();
              }}
            />
          </span>
        ))}
    </div>
  );
}
