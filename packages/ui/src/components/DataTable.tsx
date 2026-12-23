import { getCoreRowModel, useReactTable, type ColumnDef, type Row } from "@tanstack/react-table";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import {
  Fragment,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export interface DataTableColumn<T> {
  id: string;
  header: string;
  headerContent?: ReactNode;
  cell(row: T): ReactNode;
  /** Initial width in pixels. Unspecified columns size to their contents. */
  width?: number;
  /** Compact, end-aligned columns for metadata. */
  compact?: boolean;
  format?: "mono" | "amount" | "nowrap";
}

export interface DataTableGroup<T> {
  id: string;
  label: ReactNode;
  rows: readonly T[];
  empty?: ReactNode;
}

export interface DataTableSelection {
  keys: ReadonlySet<string>;
  onChange(keys: ReadonlySet<string>): void;
  /** Replaces the table toolbar while rows are selected. */
  actions?: ReactNode;
}

interface DataTableOptions<T> {
  label: string;
  scrollLabel?: string;
  columns: readonly DataTableColumn<T>[];
  rowKey(row: T): string;
  onOpen?(row: T): void;
  /** Single click or keyboard activation of a non-interactive part of a row. */
  onActivate?(row: T): void;
  selectedKey?: string | null;
  onSelect?(row: T): void;
  selection?: DataTableSelection;
  toolbar?: ReactNode;
  rowActions?(row: T): ReactNode;
  /** Width reserved for the actions column, including cell padding. */
  rowActionsWidth?: number;
  rowTestId?: string;
  rowAttrs?(row: T): Record<`data-${string}`, string>;
  empty?: ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  density?: "compact" | "standard";
  /** Virtualize once this many rows are exceeded. */
  virtualizeAfter?: number;
  height?: number;
}

export type DataTableProps<T> = DataTableOptions<T> &
  ({ rows: readonly T[]; groups?: never } | { groups: readonly DataTableGroup<T>[]; rows?: never });

type DisplayRow<T> = { kind: "data"; row: Row<T> } | { kind: "group" | "empty"; key: string; content: ReactNode };

const HEADER_HEIGHT = 40;

function displayKey<T>(entry: DisplayRow<T>) {
  return entry.kind === "data" ? `row:${entry.row.id}` : entry.key;
}

function SelectAll({
  checked,
  mixed,
  disabled,
  onChange,
}: {
  checked: boolean;
  mixed: boolean;
  disabled: boolean;
  onChange(): void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label="选择全部行"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
    />
  );
}

export function DataTable<T>({
  label,
  scrollLabel,
  columns,
  rows,
  groups,
  rowKey,
  onOpen,
  onActivate,
  selectedKey = null,
  onSelect,
  selection,
  toolbar,
  rowActions,
  rowActionsWidth,
  rowTestId,
  rowAttrs,
  empty,
  loading = false,
  loadingLabel = "正在读取记录…",
  density = "standard",
  virtualizeAfter = 200,
  height = 480,
}: DataTableProps<T>) {
  const data = useMemo<T[]>(() => (groups ? groups.flatMap((group) => group.rows) : [...(rows ?? [])]), [groups, rows]);
  const defs = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: column.header,
        size: column.width ?? 160,
        minSize: Math.min(60, column.width ?? 60),
        meta: column,
      })),
    [columns],
  );
  const table = useReactTable<T>({
    data,
    columns: defs,
    getCoreRowModel: getCoreRowModel(),
    getRowId: rowKey,
    columnResizeMode: "onChange",
    enableColumnResizing: true,
  });
  const scroller = useRef<HTMLDivElement>(null);
  const tableElement = useRef<HTMLTableElement>(null);
  const focusRequest = useRef(0);
  const [focusedRow, setFocusedRow] = useState<string | null>(null);
  const [rowHeight, setRowHeight] = useState(36);
  const body = table.getRowModel().rows;
  const shownBody = useMemo<DisplayRow<T>[]>(() => {
    if (!groups) return body.map((row) => ({ kind: "data", row }));
    let offset = 0;
    return groups.flatMap<DisplayRow<T>>((group) => {
      const groupRows = body
        .slice(offset, offset + group.rows.length)
        .map((row): DisplayRow<T> => ({ kind: "data", row }));
      offset += group.rows.length;
      return [
        { kind: "group", key: `group:${group.id}`, content: group.label },
        ...groupRows,
        ...(!groupRows.length && group.empty != null
          ? [{ kind: "empty" as const, key: `empty:${group.id}`, content: group.empty }]
          : []),
      ];
    });
  }, [body, groups]);
  const virtual = !loading && shownBody.length > virtualizeAfter;
  const focusedIndex = useMemo(
    () =>
      focusedRow === null ? -1 : shownBody.findIndex((entry) => entry.kind === "data" && entry.row.id === focusedRow),
    [focusedRow, shownBody],
  );
  const itemKeys = useMemo(() => shownBody.map(displayKey), [shownBody]);
  const itemKey = useCallback((index: number) => itemKeys[index]!, [itemKeys]);
  const visibleIndexes = useCallback(
    (range: Parameters<typeof defaultRangeExtractor>[0]) => {
      const indexes = defaultRangeExtractor(range);
      // A focused row also owns its controls and a dialog's return target.
      if (focusedIndex < 0 || indexes.includes(focusedIndex)) return indexes;
      return [...indexes, focusedIndex].sort((a, b) => a - b);
    },
    [focusedIndex],
  );
  const virt = useVirtualizer({
    count: virtual ? shownBody.length : 0,
    getScrollElement: () => scroller.current,
    getItemKey: itemKey,
    estimateSize: () => rowHeight,
    paddingStart: HEADER_HEIGHT,
    scrollPaddingStart: HEADER_HEIGHT,
    // Keep adjacent rows available to keyboard users. The focused row is
    // retained separately, even when a dialog restores focus after scrolling.
    overscan: 2,
    rangeExtractor: visibleIndexes,
  });
  useLayoutEffect(() => {
    const element = tableElement.current;
    if (!virtual || !element) return;
    const readDensity = () => {
      const size = Number.parseFloat(getComputedStyle(element).getPropertyValue("--table-row-height"));
      if (size > 0) setRowHeight(size);
    };
    readDensity();
    const observer = new MutationObserver(readDensity);
    observer.observe(element.ownerDocument.documentElement, { attributes: true, attributeFilter: ["data-density"] });
    const touch = element.ownerDocument.defaultView?.matchMedia?.("(pointer: coarse)");
    touch?.addEventListener("change", readDensity);
    return () => {
      touch?.removeEventListener("change", readDensity);
      observer.disconnect();
    };
  }, [density, virtual]);
  useLayoutEffect(() => {
    if (virtual) virt.measure();
  }, [rowHeight, virtual, virt]);
  const items = virtual ? virt.getVirtualItems() : [];
  const last = items.at(-1);
  const padBottom = virtual ? virt.getTotalSize() - (last?.end ?? HEADER_HEIGHT) : 0;
  const shown = virtual
    ? items.map(({ index, start }, position) => ({
        entry: shownBody[index]!,
        index,
        gap: start - (items[position - 1]?.end ?? HEADER_HEIGHT),
      }))
    : shownBody.map((entry, index) => ({ entry, index, gap: 0 }));
  const firstVisibleRow = shown.find(({ entry }) => entry.kind === "data")?.entry;
  const focusedVisible = shown.some(({ entry }) => entry.kind === "data" && entry.row.id === focusedRow);
  const tabbable = focusedVisible ? focusedRow : firstVisibleRow?.kind === "data" ? firstVisibleRow.row.id : null;
  const selectedCount = selection ? body.filter((row) => selection.keys.has(row.id)).length : 0;
  const columnCount = columns.length + Number(!!selection) + Number(!!rowActions);
  const headers = table.getFlatHeaders();
  const minWidth = headers.reduce(
    (total, header) => {
      const column = header.column.columnDef.meta as DataTableColumn<T>;
      return (
        total +
        (column.width !== undefined || table.getState().columnSizing[header.id] !== undefined ? header.getSize() : 60)
      );
    },
    Number(!!selection) * 36 + (rowActions ? (rowActionsWidth ?? 96) : 0),
  );
  const resized = Object.keys(table.getState().columnSizing).length > 0;
  const fixedActions = Boolean(rowActions && rowActionsWidth !== undefined);

  function measuredWidths() {
    return Object.fromEntries(
      Array.from(tableElement.current?.querySelectorAll<HTMLTableCellElement>("th[data-column]") ?? [], (cell) => [
        cell.dataset.column!,
        cell.getBoundingClientRect().width,
      ]),
    );
  }

  function spacer(size: number) {
    return size > 0 ? (
      <tr aria-hidden style={{ height: size }}>
        <td className="hu-data-table-spacer" colSpan={columnCount} />
      </tr>
    ) : null;
  }

  function selectRow(id: string) {
    if (!selection) return;
    const keys = new Set(selection.keys);
    if (keys.has(id)) keys.delete(id);
    else keys.add(id);
    selection.onChange(keys);
  }

  function onKey(event: KeyboardEvent<HTMLTableRowElement>, row: Row<T>, index: number) {
    if (event.target !== event.currentTarget) return;
    if (onActivate && (event.key === "Enter" || (event.key === " " && !selection))) {
      event.preventDefault();
      onActivate(row.original);
    } else if (event.key === "Enter" && onOpen) {
      event.preventDefault();
      onOpen(row.original);
    } else if (event.key === " " && (selection || onSelect)) {
      event.preventDefault();
      if (selection) selectRow(row.id);
      else onSelect?.(row.original);
    } else if (["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const step = event.key === "ArrowUp" || event.key === "End" ? -1 : 1;
      let next = event.key === "Home" ? 0 : event.key === "End" ? shownBody.length - 1 : index + step;
      while (shownBody[next] && shownBody[next]?.kind !== "data") next += step;
      const target = shownBody[next];
      if (target?.kind !== "data") return;
      if (virtual) virt.scrollToIndex(next);
      const request = ++focusRequest.current;
      let tries = 0;
      const focusRow = () => {
        if (request !== focusRequest.current || !scroller.current) return;
        const element = scroller.current.querySelector<HTMLElement>(`[data-row-index="${next}"]`);
        if (element?.dataset.rowKey === target.row.id) element.focus();
        else if (tries++ < 5) requestAnimationFrame(focusRow);
      };
      requestAnimationFrame(focusRow);
    }
  }

  return (
    <div className="hu-data-table-root">
      {selectedCount && selection?.actions ? (
        <div className="hu-data-table-bulk">
          <span role="status">已选择 {selectedCount} 项</span>
          {selection.actions}
        </div>
      ) : (
        toolbar
      )}
      <div className="hu-data-table-frame">
        <div
          ref={scroller}
          className="hu-data-table-scroll"
          style={virtual || fixedActions ? { maxHeight: height } : undefined}
          data-virtual={virtual || undefined}
          role="region"
          aria-label={scrollLabel ?? `滚动查看${label}`}
          aria-description="按 F2 进入列宽调整。上下切换列，左右调整宽度，Esc 返回表格。"
          aria-keyshortcuts="F2"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget || event.key !== "F2") return;
            const resize = tableElement.current?.querySelector<HTMLButtonElement>(".hu-col-resizer");
            if (!resize) return;
            event.preventDefault();
            resize.focus();
          }}
        >
          <table
            ref={tableElement}
            className="hu-table hu-data-table"
            data-density={density}
            data-fixed-actions={fixedActions || undefined}
            aria-label={label}
            aria-rowcount={virtual ? shownBody.length + 1 : undefined}
            aria-busy={loading || undefined}
            style={
              resized
                ? { minWidth, width: minWidth, tableLayout: "fixed" }
                : { minWidth, ...(fixedActions && { tableLayout: "fixed" }) }
            }
          >
            <colgroup>
              {selection ? <col style={{ width: 36 }} /> : null}
              {headers.map((header, index) => {
                const column = header.column.columnDef.meta as DataTableColumn<T>;
                const width = table.getState().columnSizing[header.id] ?? column.width;
                // The first data column absorbs free space so the explicit actions width stays fixed.
                const flexible = fixedActions && !resized && index === 0;
                return (
                  <col
                    key={header.id}
                    style={width !== undefined && !flexible ? { width: header.getSize() } : undefined}
                  />
                );
              })}
              {rowActions ? <col style={{ width: rowActionsWidth ?? 96 }} /> : null}
            </colgroup>
            <thead>
              <tr>
                {selection ? (
                  <th scope="col" className="hu-data-table-check">
                    <SelectAll
                      checked={body.length > 0 && selectedCount === body.length}
                      mixed={selectedCount > 0 && selectedCount < body.length}
                      disabled={loading || !body.length}
                      onChange={() => {
                        const keys = new Set(selection.keys);
                        for (const row of body) {
                          if (selectedCount === body.length) keys.delete(row.id);
                          else keys.add(row.id);
                        }
                        selection.onChange(keys);
                      }}
                    />
                  </th>
                ) : null}
                {headers.map((header) => {
                  const column = header.column.columnDef.meta as DataTableColumn<T>;
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-label={column.header}
                      data-column={header.id}
                      data-compact={column.compact || undefined}
                    >
                      {column.headerContent ?? column.header}
                      <button
                        type="button"
                        tabIndex={-1}
                        className="hu-col-resizer"
                        data-testid="col-resizer"
                        aria-label={`调整“${column.header}”列宽`}
                        title="拖动或用左右方向键调整列宽"
                        onPointerDown={() => {
                          if (!resized) table.setColumnSizing(measuredWidths());
                        }}
                        onMouseDown={header.getResizeHandler()}
                        onTouchStart={header.getResizeHandler()}
                        onKeyDown={(event) => {
                          if (event.key === "Escape") {
                            event.preventDefault();
                            event.stopPropagation();
                            scroller.current?.focus({ preventScroll: true });
                            return;
                          }
                          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                            event.preventDefault();
                            const handles = Array.from(
                              tableElement.current?.querySelectorAll<HTMLButtonElement>(".hu-col-resizer") ?? [],
                            );
                            handles[
                              handles.indexOf(event.currentTarget) + (event.key === "ArrowDown" ? 1 : -1)
                            ]?.focus();
                            return;
                          }
                          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                          event.preventDefault();
                          const widths = measuredWidths();
                          const direction = event.key === "ArrowRight" ? 1 : -1;
                          widths[header.id] = Math.max(
                            header.column.columnDef.minSize ?? 60,
                            (widths[header.id] || header.getSize()) + direction * 8,
                          );
                          table.setColumnSizing(widths);
                        }}
                      />
                    </th>
                  );
                })}
                {rowActions ? (
                  <th scope="col" className="hu-data-table-action-cell">
                    操作
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {!loading
                ? shown.map(({ entry, index, gap }) => {
                    const rowIndex = virtual ? index + 2 : undefined;
                    const final = index === shownBody.length - 1;
                    if (entry.kind !== "data")
                      return (
                        <Fragment key={entry.key}>
                          {spacer(gap)}
                          <tr
                            className={entry.kind === "group" ? "hu-data-table-group" : "hu-data-table-state"}
                            aria-rowindex={rowIndex}
                            ref={virtual ? virt.measureElement : undefined}
                            data-index={virtual ? index : undefined}
                            data-last={final || undefined}
                          >
                            {entry.kind === "group" ? (
                              <th colSpan={columnCount} scope="row">
                                {entry.content}
                              </th>
                            ) : (
                              <td colSpan={columnCount}>{entry.content}</td>
                            )}
                          </tr>
                        </Fragment>
                      );
                    const { row } = entry;
                    const selected = selectedKey === row.id || selection?.keys.has(row.id) === true;
                    return (
                      <Fragment key={displayKey(entry)}>
                        {spacer(gap)}
                        <tr
                          data-row-index={index}
                          ref={virtual ? virt.measureElement : undefined}
                          data-index={virtual ? index : undefined}
                          data-testid={rowTestId}
                          {...rowAttrs?.(row.original)}
                          data-row-key={row.id}
                          data-selected={selected || undefined}
                          data-last={final || undefined}
                          aria-rowindex={rowIndex}
                          tabIndex={tabbable === row.id ? 0 : -1}
                          onFocus={(event) => {
                            if (virtual || event.target === event.currentTarget) setFocusedRow(row.id);
                          }}
                          onKeyDown={(event) => onKey(event, row, index)}
                          onClick={(event) => {
                            if (!onActivate) return onSelect?.(row.original);
                            if (
                              event.defaultPrevented ||
                              event.detail > 1 ||
                              (event.target instanceof Element &&
                                event.target.closest(
                                  "button,a,input,select,textarea,summary,[role=button],.hu-data-table-check",
                                ))
                            )
                              return;
                            const text = window.getSelection();
                            if (text && !text.isCollapsed && text.containsNode(event.currentTarget, true)) return;
                            event.currentTarget.focus({ preventScroll: true });
                            onActivate(row.original);
                          }}
                          onDoubleClick={() => onOpen?.(row.original)}
                        >
                          {selection ? (
                            <td className="hu-data-table-check">
                              <input
                                type="checkbox"
                                aria-label={`选择第 ${row.index + 1} 行`}
                                checked={selection.keys.has(row.id)}
                                onChange={() => selectRow(row.id)}
                                onClick={(event) => event.stopPropagation()}
                                onDoubleClick={(event) => event.stopPropagation()}
                              />
                            </td>
                          ) : null}
                          {row.getVisibleCells().map((cell) => {
                            const column = cell.column.columnDef.meta as DataTableColumn<T>;
                            return (
                              <td
                                key={cell.id}
                                data-compact={column.compact || undefined}
                                data-cell-format={column.format}
                              >
                                {column.cell(row.original)}
                              </td>
                            );
                          })}
                          {rowActions ? (
                            <td
                              className="hu-data-table-action-cell"
                              onClick={(event) => event.stopPropagation()}
                              onDoubleClick={(event) => event.stopPropagation()}
                            >
                              <div className="hu-data-table-actions">{rowActions(row.original)}</div>
                            </td>
                          ) : null}
                        </tr>
                      </Fragment>
                    );
                  })
                : null}
              {spacer(padBottom)}
            </tbody>
          </table>
        </div>
        {loading ? (
          <p className="hu-data-table-message" role="status">
            {loadingLabel}
          </p>
        ) : !shownBody.length ? (
          <div className="hu-data-table-message">{empty ?? "暂无数据"}</div>
        ) : null}
      </div>
    </div>
  );
}
