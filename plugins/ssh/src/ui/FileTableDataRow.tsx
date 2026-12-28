import { GripVertical, MoreVertical } from "lucide-react";
import { memo, type RefCallback } from "react";
import { Button, FileIcon, FileRowIcon, IconButton } from "@huhu/ui";
import type { FileEntry } from "../shared/files.js";
import type { FileBatchSelection } from "./FileBatch.js";
type RowProps = {
  entry: FileEntry;
  rowIndex: number | undefined;
  measureRef: RefCallback<HTMLTableRowElement> | undefined;
  selected: boolean;
  current: boolean;
  disabled: boolean | undefined;
  compact: boolean;
  selection: FileBatchSelection | undefined;
  hasMenu: boolean;
  expanded: boolean;
  menuId: string;
  showSize: boolean;
  showModified: boolean;
  showMode: boolean;
  modified: string;
  openMenu: (entry: FileEntry, anchor: HTMLButtonElement) => void;
  onOpen: (entry: FileEntry) => void;
};
const fmtSize = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

/** Viewport measurement can commit a second time before first paint. Only the newly visible or changed native rows need reconciliation. No delayed disclosure or blank placeholder. */
export const FileTableDataRow = memo(function FileTableDataRow({
  entry,
  rowIndex,
  measureRef,
  selected,
  current,
  disabled,
  compact,
  selection,
  hasMenu,
  expanded,
  menuId,
  showSize,
  showModified,
  showMode,
  modified,
  openMenu,
  onOpen,
}: RowProps) {
  const EntryIcon = rowIndex === undefined ? FileIcon : FileRowIcon;
  const selectable = entry.type === "file" || entry.type === "dir";
  const checkbox = selection && selectable && (
    <input
      type="checkbox"
      aria-label={`选择 ${entry.name}`}
      checked={selected}
      disabled={selection.disabled}
      onChange={() => selection.toggle(entry.name)}
    />
  );
  return (
    <tr
      ref={measureRef}
      data-row-actions=""
      data-testid="files-row"
      data-file-row-name={entry.name}
      data-focus-ring={rowIndex === undefined ? undefined : "inset"}
      aria-rowindex={rowIndex}
      tabIndex={-1}
      data-selected={selectable && selected ? "true" : undefined}
      onContextMenu={(event) => {
        const menu = event.currentTarget.querySelector<HTMLButtonElement>(
          'button[aria-haspopup="menu"]:not(:disabled)',
        );
        if (!menu || (event.target as HTMLElement).closest("[popover]")) return;
        event.preventDefault();
        openMenu(entry, menu);
      }}
    >
      {selection && (
        <td>
          {checkbox && selection.handle ? (
            <div className="ssh-file-selection">
              {checkbox}
              <span
                aria-hidden="true"
                className="ssh-file-drag-handle"
                data-testid="ssh-file-drag-handle"
                data-drag-enabled={selection.canDrag}
                {...selection.handle(entry.name)}
              >
                <GripVertical size={14} />
              </span>
            </div>
          ) : (
            checkbox
          )}
        </td>
      )}
      <td className="ssh-file-value">
        {entry.type === "dir" || hasMenu ? (
          <Button
            variant="ghost"
            type="button"
            layout="item"
            controlSize={compact ? "micro" : "compact"}
            disabled={disabled}
            aria-current={current ? "location" : undefined}
            onClick={() => onOpen(entry)}
            title={entry.name}
            variableWeight={rowIndex !== undefined && /^[\x20-\x7e]+$/.test(entry.name)}
            data-testid="files-open"
          >
            <EntryIcon name={entry.name} dir={entry.type === "dir"} />
            <span className="ssh-file-open-label">{entry.name}</span>
          </Button>
        ) : (
          entry.name
        )}
      </td>
      {showSize && (
        <td className="ssh-file-value" data-file-column="size">
          {entry.type === "dir" ? "—" : fmtSize(entry.size)}
        </td>
      )}
      {showModified && (
        <td className="ssh-file-value" data-file-column="mtime" title={modified}>
          {modified}
        </td>
      )}
      {showMode && <td className="ssh-file-value mono">{entry.mode}</td>}
      {hasMenu && (
        <td>
          <IconButton
            icon={MoreVertical}
            label={"操作 " + entry.name}
            controlSize="compact"
            rowAction="on-interaction"
            aria-haspopup="menu"
            aria-expanded={expanded}
            aria-controls={expanded ? menuId : undefined}
            disabled={disabled}
            onClick={(event) => openMenu(entry, event.currentTarget)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowDown") return;
              event.preventDefault();
              event.stopPropagation();
              openMenu(entry, event.currentTarget);
            }}
          />
        </td>
      )}
    </tr>
  );
});
