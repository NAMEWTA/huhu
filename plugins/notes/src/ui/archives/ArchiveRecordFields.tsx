import type { ArchiveDetailDto, ArchiveFieldDef } from "@huhu/contracts";
import { Button } from "@huhu/ui";
import { Pencil } from "lucide-react";
import { a } from "./i18n.js";

type RecordFieldsProps = {
  record: Pick<ArchiveDetailDto, "fields" | "invalidFields" | "undefinedFields">;
  definitions: readonly Pick<ArchiveFieldDef, "name">[];
  editable: boolean;
  onEdit(): void;
};

export function ArchiveRecordFields({ record: d, definitions: defs, editable, onEdit }: RecordFieldsProps) {
  return (
    <>
      <h3>
        {a.fields}
        {(defs.length > 0 || d.undefinedFields.length > 0) && (
          <Button
            variant="ghost"
            controlSize="compact"
            icon={Pencil}
            disabled={!editable}
            data-testid="archive-record-fields"
            onClick={onEdit}
          >
            {a.editFields}
          </Button>
        )}
      </h3>
      {!defs.length && <p className="small muted">{a.noFields}</p>}
      <dl className="notes-archive-fields" data-testid="archive-fields">
        {defs.map(({ name }) => {
          const value = String(d.fields[name] ?? "");
          const issue = d.invalidFields.find((f) => f.name === name);
          return (
            <div key={name}>
              <dt>{name}</dt>
              <dd aria-label={name}>{value || "—"}</dd>
              {issue && <small className="hu-field-error">{issue.reason}</small>}
            </div>
          );
        })}
      </dl>
      {!!d.undefinedFields.length && (
        <div data-testid="archive-undefined">
          <strong>{a.undefinedFields}</strong> · {d.undefinedFields.join("、")}
          <p className="small muted">{a.undefinedHint}</p>
        </div>
      )}
    </>
  );
}
