import { useWorkbenchTimeZone } from "@huhu/workbench";
import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { GripVertical, MoreVertical } from "lucide-react";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { ActionMenu, Button, FileIcon, IconButton, type ActionMenuProps, type MenuAction } from "@huhu/ui";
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
import { useFileTableWindow } from "./file-table-window.js";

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
  menuActions,
  menuScope = "",
  current,
  disabled,
  selection,
  compact = false,
  fit = false,
}: {
  caption: string;
  entries: FileEntry[];
  onOpen: (entry: FileEntry) => void;
  menuActions?: (entry: FileEntry) => ActionMenuProps["items"];
  menuScope?: string;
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
    (menuActions ? actionWidth : 0);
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
  const selectableNames = useMemo(
    () => entries.filter(({ type }) => type === "file" || type === "dir").map(({ name }) => name),
    [entries],
  );
  const selected = useMemo(() => new Set(selection?.names), [selection?.names]);
  const selectedCount = useMemo(
    () => selectableNames.filter((name) => selected.has(name)).length,
    [selectableNames, selected],
  );
  const { key: sortKey, desc: descending } = sort;
  const sorted = useMemo(
    () =>
      [...entries].sort((left, right) => {
        const result =
          sortKey === "name" || sortKey === "mode"
            ? left[sortKey].localeCompare(right[sortKey])
            : left[sortKey] - right[sortKey];
        return (
          Number(right.type === "dir") - Number(left.type === "dir") ||
          (descending ? -result : result) ||
          left.name.localeCompare(right.name)
        );
      }),
    [entries, sortKey, descending],
  );
  const names = useMemo(() => new Map(sorted.map((entry, index) => [entry.name, index])), [sorted]);
  const virtual = useFileTableWindow(sorted.length, compact, menuScope);
  const { window: visible } = virtual;
  type MenuTarget = { entry: FileEntry; scope: string; anchor: HTMLButtonElement; open: boolean };
  const [menu, setMenu] = useState<MenuTarget>();
  const menuId = useId();
  const observed = { sorted, names, menuActions, menuScope, disabled };
  const latest = useRef(observed);
  useLayoutEffect(() => {
    latest.current = { sorted, names, menuActions, menuScope, disabled };
  }, [sorted, names, menuActions, menuScope, disabled]);
  const rowFor = (name: string) =>
    Array.from(virtual.regionRef.current?.querySelectorAll<HTMLElement>("[data-file-row-name]") ?? []).find(
      (row) => row.dataset.fileRowName === name,
    );
  const belongsTo = (target: MenuTarget, state: typeof observed) => {
    const index = state.names.get(target.entry.name);
    return (
      !state.disabled &&
      state.menuScope === target.scope &&
      index !== undefined &&
      state.sorted[index] === target.entry &&
      target.anchor.isConnected &&
      target.anchor.closest<HTMLElement>("[data-file-row-name]")?.dataset.fileRowName === target.entry.name
    );
  };
  const stillOwned = (target: MenuTarget) => belongsTo(target, latest.current);
  const openMenu = (entry: FileEntry, anchor: HTMLButtonElement) => {
    if (disabled || !menuActions) return;
    setMenu((previous) =>
      previous?.open && previous.entry === entry && previous.anchor === anchor
        ? { ...previous, open: false }
        : { entry, scope: menuScope, anchor, open: true },
    );
  };
  const owned = !!menu && belongsTo(menu, observed);
  const activeMenu = !!menu && menu.open && owned;
  useLayoutEffect(() => {
    if (menu?.open && !stillOwned(menu)) setMenu({ ...menu, open: false });
  }, [menu, menuScope, disabled, sorted, visible.start, visible.end]);
  const items = menu && owned && menuActions ? menuActions(menu.entry) : [];
  const flatten = (list: ActionMenuProps["items"]) => list.flatMap((item) => ("items" in item ? item.items : [item]));
  const protect = (item: MenuAction): MenuAction => ({
    ...item,
    run: () => {
      if (!menu || !stillOwned(menu)) return;
      const current = latest.current.menuActions?.(menu.entry);
      const live = current && flatten(current).find((action) => action.id === item.id);
      if (live && !live.disabled) live.run();
    },
  });
  const guarded = items.map((item) => ("items" in item ? { ...item, items: item.items.map(protect) } : protect(item)));
  const focus = useRef<{ entry: FileEntry; scope: string; part: "open" | "check" | "menu" } | undefined>(undefined);
  useLayoutEffect(() => {
    const pending = focus.current;
    if (!pending) return;
    const ix = names.get(pending.entry.name);
    if (menuScope !== pending.scope || ix === undefined || sorted[ix] !== pending.entry) {
      focus.current = undefined;
      return;
    }
    const row = rowFor(pending.entry.name);
    if (!row) return;
    const target =
      pending.part === "check"
        ? row.querySelector<HTMLElement>('input[type="checkbox"]:not(:disabled)')
        : pending.part === "menu"
          ? row.querySelector<HTMLElement>('button[aria-haspopup="menu"]:not(:disabled)')
          : row.querySelector<HTMLElement>('[data-testid="files-open"]:not(:disabled)');
    (target ?? row).focus({ preventScroll: true });
    focus.current = undefined;
  }, [visible.start, visible.end, sorted, names, menuScope, selection]);
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    const target = event.target as HTMLElement;
    if (target.closest("thead,[role=menu]")) return;
    const row = target.closest<HTMLElement>("[data-file-row-name]");
    const name = row?.dataset.fileRowName;
    const index = name === undefined ? -1 : (names.get(name) ?? -1);
    if ((event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) && index >= 0) {
      const button = row?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]:not(:disabled)');
      if (button) {
        event.preventDefault();
        openMenu(sorted[index]!, button);
      }
      return;
    }
    if (!virtual.enabled) return;
    let next = index;
    const page = Math.max(1, visible.end - visible.start - 12);
    if (event.key === "ArrowDown") next = index + 1;
    else if (event.key === "ArrowUp") next = index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = sorted.length - 1;
    else if (event.key === "PageDown") next = index + page;
    else if (event.key === "PageUp") next = index - page;
    else return;
    if (!sorted.length) return;
    event.preventDefault();
    next = Math.min(sorted.length - 1, Math.max(0, next));
    const entry = sorted[next]!;
    if (event.shiftKey && selection && !selection.disabled && index >= 0) {
      const add = sorted
        .slice(Math.min(index, next), Math.max(index, next) + 1)
        .filter((x) => x.type === "dir" || x.type === "file")
        .map((x) => x.name);
      selection.setAll([...new Set([...selection.names, ...add])]);
    }
    const part = target.matches('input[type="checkbox"]')
      ? "check"
      : target.matches('button[aria-haspopup="menu"]')
        ? "menu"
        : "open";
    const existing = rowFor(entry.name);
    if (existing) {
      const focusable =
        part === "check"
          ? existing.querySelector<HTMLElement>('input[type="checkbox"]:not(:disabled)')
          : part === "menu"
            ? existing.querySelector<HTMLElement>('button[aria-haspopup="menu"]:not(:disabled)')
            : existing.querySelector<HTMLElement>('[data-testid="files-open"]:not(:disabled)');
      (focusable ?? existing).focus({ preventScroll: true });
      virtual.scrollTo(next);
    } else {
      focus.current = { entry, scope: menuScope, part };
      virtual.scrollTo(next);
    }
  }
  const colspan = shown.length + (selection ? 1 : 0) + (menuActions ? 1 : 0);
  const spacer = (height: number) =>
    height > 0 ? (
      <tr aria-hidden="true" className="ssh-file-spacer">
        <td colSpan={colspan} style={{ height }} />
      </tr>
    ) : null;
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
      <div
        className="ssh-file-table"
        ref={virtual.regionRef}
        data-file-virtual={virtual.enabled || undefined}
        role="region"
        aria-labelledby={captionId}
        tabIndex={0}
        onKeyDown={keyboard}
      >
        <table style={tableStyle} aria-rowcount={virtual.enabled ? sorted.length + 1 : undefined}>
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
            {menuActions && <col style={{ inlineSize: actionWidth }} />}
          </colgroup>
          <thead ref={virtual.headerRef}>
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
              {menuActions && (
                <th scope="col" aria-label="操作">
                  {compact ? null : "操作"}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {virtual.enabled ? spacer(visible.before) : null}
            {sorted.slice(visible.start, visible.end).map((entry, index) => {
              const modified = formatVaultInstant(entry.mtime, zone);
              const selectable = entry.type === "file" || entry.type === "dir";
              return (
                <tr
                  key={menuScope + "\0" + entry.name}
                  data-row-actions=""
                  data-testid="files-row"
                  data-file-row-name={entry.name}
                  aria-rowindex={virtual.enabled ? visible.start + index + 2 : undefined}
                  tabIndex={-1}
                  data-selected={selectable && selected.has(entry.name) ? "true" : undefined}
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
                    {entry.type === "dir" || menuActions ? (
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
                  {menuActions && (
                    <td>
                      <IconButton
                        icon={MoreVertical}
                        label={"操作 " + entry.name}
                        controlSize="compact"
                        rowAction="on-interaction"
                        aria-haspopup="menu"
                        aria-expanded={activeMenu && menu?.entry === entry}
                        aria-controls={activeMenu && menu?.entry === entry ? menuId : undefined}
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
            })}
            {virtual.enabled ? spacer(visible.after) : null}
          </tbody>
        </table>
      </div>
      {menuActions ? (
        <ActionMenu
          id={menuId}
          label={menu ? "操作 " + menu.entry.name : "文件操作"}
          items={guarded}
          anchor={menu?.anchor ?? null}
          align="end"
          open={activeMenu}
          onOpenChange={(open) => setMenu((previous) => (previous ? { ...previous, open } : previous))}
          onClosed={() => setMenu((previous) => (previous && !previous.open ? undefined : previous))}
          resolveReturnFocus={() => (menu && stillOwned(menu) ? menu.anchor : virtual.regionRef.current)}
        />
      ) : null}
    </>
  );
}
