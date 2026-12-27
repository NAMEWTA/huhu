import { Button } from "@huhu/ui";
import { memo } from "react";
import { FileColumnResize } from "./FileColumnResize.js";
import { saveFileColumnWidth, type FileColumn } from "./device-preferences.js";

type Sort = { key: FileColumn; desc: boolean };
type WidthPreview = { key: FileColumn; width: number };

// Geometry-only updates (including the synchronous first real-row measurement
// and later scroll windows) must not re-render stable column controls. The
// owner takes current primitive column values and the actual stable setters,
// not a custom comparator or an ignored callback prop.
export const FileTableColumnHeader = memo(function FileTableColumnHeader({
  column,
  label,
  virtual,
  direction,
  compact,
  width,
  sort,
  preview,
  persist,
}: {
  column: FileColumn;
  label: string;
  virtual: boolean;
  direction: "ascending" | "descending" | undefined;
  compact: boolean;
  width: number;
  sort(value: Sort): void;
  preview(value: WidthPreview | undefined): void;
  persist(update: () => void): void;
}) {
  return (
    <th
      className="ssh-file-value-header"
      data-file-column={column}
      scope="col"
      aria-label={label}
      aria-sort={direction}
    >
      <span className="ssh-file-heading">
        <Button
          type="button"
          variant="ghost"
          variableWeight={virtual}
          data-control-hit-box={!compact || undefined}
          controlSize={compact ? "compact" : "standard"}
          onClick={() => sort({ key: column, desc: direction === "ascending" })}
        >
          {label} {direction && <span aria-hidden="true">{direction === "descending" ? "↓" : "↑"}</span>}
        </Button>
        {!compact && (
          <FileColumnResize
            label={label}
            width={width}
            preview={(value) => preview(value === undefined ? undefined : { key: column, width: value })}
            save={(value) => persist(() => saveFileColumnWidth(column, value))}
          />
        )}
      </span>
    </th>
  );
});
