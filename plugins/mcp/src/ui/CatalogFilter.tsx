import { Button, Dialog } from "@huhu/ui";
import { ChevronDown, Filter as FilterIcon } from "lucide-react";
import { useRef, useState } from "react";

type Choice = { id: string; label: string };

export function Filter({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Choice[];
  value: readonly string[];
  onChange(value: string[]): void;
}) {
  const [draft, setDraft] = useState<string[] | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => setDraft(null);
  return (
    <>
      <Button ref={trigger} icon={FilterIcon} disabled={!options.length} onClick={() => setDraft([...value])}>
        {label}
        <ChevronDown size={13} aria-hidden />
      </Button>
      <Dialog
        open={draft !== null}
        title={`按${label}筛选`}
        dismissOnBackdrop
        onClose={close}
        returnFocusRef={trigger}
        actions={
          <>
            <Button onClick={close}>取消</Button>
            <Button
              variant="primary"
              onClick={() => {
                if (draft) onChange(draft);
                close();
              }}
            >
              应用
            </Button>
          </>
        }
      >
        <fieldset className="hu-tool-filter-options">
          <legend>{label}</legend>
          {options.map(({ id, label }) => (
            <label className="hu-tool-filter-choice" key={id}>
              <input
                type="checkbox"
                checked={draft?.includes(id) ?? false}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setDraft(
                    (current) => current && (checked ? [...current, id] : current.filter((entry) => entry !== id)),
                  );
                }}
              />
              {label}
            </label>
          ))}
        </fieldset>
      </Dialog>
    </>
  );
}
