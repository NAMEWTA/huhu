import { fieldValueProblem, type ArchiveDetailDto, type ArchiveFieldDef } from "@huhu/contracts";
import { Button, Dialog, Field } from "@huhu/ui";
import { useId, useState } from "react";
import { a } from "./i18n.js";

export interface ValuePatch {
  fields: Record<string, string>;
  removeKeys: string[];
}

interface Props {
  record: ArchiveDetailDto;
  defs: ArchiveFieldDef[];
  disabled: boolean;
  error: string | null;
  onClose(): void;
  onSave(baseline: ArchiveDetailDto, patch: ValuePatch): Promise<boolean>;
}

/** Freeze the values shown when the user began editing, even if the detail query refreshes. */
export function ArchiveValuesDialog({ record, defs, disabled, error, onClose, onSave }: Props) {
  const [baseline] = useState(record);
  const [initialDefs] = useState(defs);
  const [busy, setBusy] = useState(false);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(defs.map(({ name }) => [name, String(record.fields[name] ?? "")])),
  );
  const [removeKeys, setRemoveKeys] = useState<string[]>([]);
  const id = useId();
  const fields = Object.fromEntries(
    Object.entries(values).filter(([key, value]) => value !== String(baseline.fields[key] ?? "")),
  );
  const invalid = initialDefs.some(
    (def) => Object.hasOwn(fields, def.name) && fieldValueProblem(def, values[def.name]),
  );
  const schemaChanged =
    initialDefs.length !== defs.length ||
    initialDefs.some((def, i) => def.name !== defs[i]?.name || def.type !== defs[i]?.type);
  const blocked = disabled || schemaChanged || invalid || (!Object.keys(fields).length && !removeKeys.length);
  const save = async () => {
    if (busy || blocked) return;
    setBusy(true);
    try {
      if (await onSave(baseline, { fields, removeKeys })) onClose();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      title={a.editFields}
      description={baseline.name}
      error={schemaChanged ? "档案类型已更改，请重新打开字段编辑。" : error}
      busy={busy}
      onClose={onClose}
      testId="archive-values-dialog"
      actions={
        <>
          <Button disabled={busy} onClick={onClose}>
            {a.cancel}
          </Button>
          <Button
            type="submit"
            form={id}
            variant="primary"
            loading={busy}
            disabled={blocked}
            data-testid="archive-values-save"
          >
            {a.save}
          </Button>
        </>
      }
    >
      <form
        className="hu-form-body"
        id={id}
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {initialDefs.map((def, index) => {
          const problem = fieldValueProblem(def, values[def.name]);
          return (
            <Field key={def.name} label={def.name} error={problem}>
              <input
                aria-label={def.name}
                data-testid="archive-field"
                autoFocus={index === 0}
                readOnly={busy || disabled}
                aria-invalid={problem ? true : undefined}
                inputMode={def.type === "number" ? "decimal" : def.type === "url" ? "url" : "text"}
                placeholder={def.type === "date" ? "YYYY-MM-DD" : def.type === "url" ? "https://" : ""}
                value={values[def.name]}
                onChange={(event) => setValues({ ...values, [def.name]: event.target.value })}
              />
            </Field>
          );
        })}
        {baseline.undefinedFields.length > 0 && (
          <fieldset disabled={busy || disabled}>
            <legend>{a.undefinedFields}</legend>
            {baseline.undefinedFields.map((key) => (
              <label key={key} className="row">
                <input
                  type="checkbox"
                  checked={removeKeys.includes(key)}
                  onChange={(e) =>
                    setRemoveKeys(e.target.checked ? [...removeKeys, key] : removeKeys.filter((k) => k !== key))
                  }
                />
                {a.removeKey(key)}
              </label>
            ))}
          </fieldset>
        )}
      </form>
    </Dialog>
  );
}
