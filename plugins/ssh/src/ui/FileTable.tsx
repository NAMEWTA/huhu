import { useWorkbenchTimeZone } from "@huhu/workbench";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { GripVertical } from "lucide-react";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button, FileIcon } from "@huhu/ui";
import type { FileEntry } from "../shared/files.js";
import type { FileBatchSelection } from "./FileBatch.js";
import {
  fileColumnDefaults,
  fileColumnLimits,
  saveDevicePreferences,
  saveFileColumnWidth,
  useDevicePreferences,
  type FileColumn,
} from "./device-preferences.js";
import { FileColumnResize } from "./FileColumnResize.js";
import { t } from "./i18n.js";

const fmtSize = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
const columns = [
  { key: "name", label: t.files.name },
  { key: "size", label: t.files.size },
  { key: "mtime", label: t.files.modified },
  { key: "mode", label: t.files.mode },
] as const;
const utilityWidths = { selection: 72, actions: 42 };
/** 抽屉紧凑版：名称列占剩余宽度，只保留大小与修改时间，列宽不可调。 */
const compactWidths: Record<FileColumn, number> = { name: 0, size: 64, mtime: 104, mode: 0 };
/** 并排双栏：名称列占剩余宽度，不显示权限列，默认不出现横向滚动；用户拖动过的列宽仍然生效。 */
const fitWidths: Record<FileColumn, number> = { ...fileColumnDefaults, size: 72, mtime: 128 };

export function FileTable({
  caption,
  entries,
  onOpen,
  actions,
  current,
  disabled,
  selection,
  compact = false,
  fit = false,
}: {
  caption: string;
  entries: FileEntry[];
  onOpen: (entry: FileEntry) => void;
  actions?: (entry: FileEntry) => ReactNode;
  current?: string | null;
  disabled?: boolean;
  selection?: FileBatchSelection | undefined;
  compact?: boolean;
  fit?: boolean;
}) {
  const { zone } = useWorkbenchTimeZone();
  const captionId = useId();
  const { fileSort, hiddenFileColumns, fileColumnWidths } = useDevicePreferences();
  const shown = columns.filter(
    ({ key }) => key === "name" || (!hiddenFileColumns.includes(key) && !((compact || fit) && key === "mode")),
  );
  const [override, setSort] = useState<{ key: FileColumn; desc: boolean }>();
  const [preview, setPreview] = useState<{ key: FileColumn; width: number }>();
  const [error, setError] = useState("");
  const widthFor = (key: FileColumn) =>
    compact
      ? compactWidths[key]
      : ((preview?.key === key ? preview.width : undefined) ??
        fileColumnWidths[key] ??
        (fit ? fitWidths[key] : fileColumnDefaults[key]));
  /** 并排双栏里没有被拖动过的名称列不设宽度，由表格分配剩余空间。 */
  const flexible = (key: FileColumn) =>
    key === "name" && (compact || (fit && preview?.key !== "name" && fileColumnWidths.name === undefined));
  const selectionWidth = selection?.handle && !compact ? utilityWidths.selection : 34;
  const actionWidth = utilityWidths.actions;
  const tableWidth =
    shown.reduce((total, { key }) => total + widthFor(key), 0) +
    (selection ? selectionWidth : 0) +
    (actions ? actionWidth : 0);
  // 其余列调宽后，弹性名称列仍需容纳排序和调宽两个独立操作。
  const fitMinimum = flexible("name") ? tableWidth - widthFor("name") + fileColumnLimits.min : tableWidth;
  const tableStyle = compact
    ? undefined
    : fit
      ? ({ inlineSize: "100%", "--ssh-file-fit-min": `${fitMinimum}px` } as CSSProperties)
      : { inlineSize: tableWidth };
  function persist(update: () => void) {
    try {
      update();
      setError("");
    } catch {
      setError("无法保存文件表列宽。");
    }
  }
  const sort = override ?? { key: fileSort === "modified" ? "mtime" : fileSort, desc: fileSort !== "name" };
  const selectableNames = entries.filter(({ type }) => type === "file" || type === "dir").map(({ name }) => name);
  const selected = new Set(selection?.names);
  const selectedCount = selectableNames.filter((name) => selected.has(name)).length;
  const sorted = [...entries].sort((left, right) => {
    const { key, desc } = sort;
    const result = key === "name" || key === "mode" ? left[key].localeCompare(right[key]) : left[key] - right[key];
    return (
      Number(right.type === "dir") - Number(left.type === "dir") ||
      (desc ? -result : result) ||
      left.name.localeCompare(right.name)
    );
  });
  return (
    <>
      {!compact && Object.keys(fileColumnWidths).length > 0 && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => persist(() => saveDevicePreferences({ fileColumnWidths: {} }))}
        >
          恢复默认列宽
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="ssh-file-table" role="region" aria-labelledby={captionId} tabIndex={0}>
        <table style={tableStyle}>
          <caption id={captionId} className="ssh-visually-hidden">
            {caption}
          </caption>
          <colgroup>
            {selection && <col style={{ inlineSize: selectionWidth }} />}
            {shown.map(({ key }) => (
              <col
                key={key}
                data-file-column={key}
                {...(flexible(key) ? {} : { style: { inlineSize: widthFor(key) } })}
              />
            ))}
            {actions && <col style={{ inlineSize: actionWidth }} />}
          </colgroup>
          <thead>
            <tr>
              {selection && (
                <th scope="col" aria-label="选择" className="ssh-file-select-header">
                  <input
                    type="checkbox"
                    aria-label="选择全部可见文件"
                    title="全选"
                    checked={selectableNames.length > 0 && selectedCount === selectableNames.length}
                    ref={(element) => {
                      if (element) element.indeterminate = selectedCount > 0 && selectedCount < selectableNames.length;
                    }}
                    disabled={selection.disabled || selectableNames.length === 0}
                    onChange={(event) => selection.setAll(event.target.checked ? selectableNames : [])}
                  />
                </th>
              )}
              {shown.map(({ key, label }) => (
                <th
                  className="ssh-file-value-header"
                  key={key}
                  data-file-column={key}
                  scope="col"
                  aria-label={label}
                  aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : undefined}
                >
                  <span className="ssh-file-heading">
                    <Button
                      type="button"
                      variant="ghost"
                      data-control-hit-box={!compact || undefined}
                      controlSize={compact ? "compact" : "standard"}
                      onClick={() => setSort({ key, desc: sort.key === key && !sort.desc })}
                    >
                      {label} {sort.key === key && <span aria-hidden="true">{sort.desc ? "↓" : "↑"}</span>}
                    </Button>
                    {!compact && (
                      <FileColumnResize
                        label={label}
                        width={widthFor(key)}
                        preview={(width) => setPreview(width === undefined ? undefined : { key, width })}
                        save={(width) => persist(() => saveFileColumnWidth(key, width))}
                      />
                    )}
                  </span>
                </th>
              ))}
              {actions && (
                <th scope="col" aria-label="操作">
                  {compact ? null : "操作"}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {sorted.map((entry) => {
              const modified = formatVaultInstant(entry.mtime, zone);
              const selectable = entry.type === "file" || entry.type === "dir";
              return (
                <tr
                  key={entry.name}
                  data-row-actions=""
                  data-testid="files-row"
                  data-selected={selectable && selected.has(entry.name) ? "true" : undefined}
                  onContextMenu={(event) => {
                    const menu = event.currentTarget.querySelector<HTMLButtonElement>(
                      'button[aria-haspopup="menu"]:not(:disabled)',
                    );
                    if (!menu || (event.target as HTMLElement).closest("[popover]")) return;
                    event.preventDefault();
                    menu.click();
                  }}
                >
                  {selection && (
                    <td>
                      {selectable && (
                        <div className="ssh-file-selection">
                          <input
                            type="checkbox"
                            aria-label={`选择 ${entry.name}`}
                            checked={selected.has(entry.name)}
                            disabled={selection.disabled}
                            onChange={() => selection.toggle(entry.name)}
                          />
                          {selection.handle && (
                            <span
                              aria-hidden="true"
                              className="ssh-file-drag-handle"
                              data-testid="ssh-file-drag-handle"
                              data-drag-enabled={selection.canDrag}
                              {...selection.handle(entry.name)}
                            >
                              <GripVertical size={14} />
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                  )}
                  <td className="ssh-file-value">
                    {entry.type === "dir" || actions ? (
                      <Button
                        variant="ghost"
                        type="button"
                        layout="item"
                        controlSize={compact ? "micro" : "compact"}
                        disabled={disabled}
                        aria-current={current === entry.name ? "location" : undefined}
                        onClick={() => onOpen(entry)}
                        title={entry.name}
                        data-testid="files-open"
                      >
                        <FileIcon name={entry.name} dir={entry.type === "dir"} />
                        <span>{entry.name}</span>
                      </Button>
                    ) : (
                      entry.name
                    )}
                  </td>
                  {!hiddenFileColumns.includes("size") && (
                    <td className="ssh-file-value" data-file-column="size">
                      {entry.type === "dir" ? "—" : fmtSize(entry.size)}
                    </td>
                  )}
                  {!hiddenFileColumns.includes("mtime") && (
                    <td className="ssh-file-value" data-file-column="mtime" title={modified}>
                      {modified}
                    </td>
                  )}
                  {!hiddenFileColumns.includes("mode") && !compact && !fit && (
                    <td className="ssh-file-value">
                      <code>{entry.mode}</code>
                    </td>
                  )}
                  {actions && <td>{actions(entry)}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
