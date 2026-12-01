import { getCoreRowModel, useReactTable, type ColumnDef, type Row } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export interface DataTableColumn<T> {
  id: string;
  header: string;
  headerContent?: ReactNode;
  cell(row: T): ReactNode;
  /** Initial width in pixels. Unspecified columns size to their contents. */
  width?: number;
  /** Compact, end-aligned columns for metadata. */
  compact?: boolean;
  className?: string;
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
  selectedKey?: string | null;
  onSelect?(row: T): void;
  selection?: DataTableSelection;
  toolbar?: ReactNode;
  rowActions?(row: T): ReactNode;
  rowTestId?: string;
  rowAttrs?(row: T): Record<`data-${string}`, string>;
  empty?: ReactNode;
  loading?: boolean;
  density?: "compact" | "standard";
  /** Virtualize once this many rows are exceeded. */
  virtualizeAfter?: number;
  height?: number;
}

export type DataTableProps<T> = DataTableOptions<T> & ({ rows: readonly T[]; groups?: never } | { groups: readonly DataTableGroup<T>[]; rows?: never });

type DisplayRow<T> = { kind: "data"; row: Row<T> } | { kind: "group" | "empty"; key: string; content: ReactNode };

const ROW_HEIGHT = { compact: 32, standard: 36 };

function SelectAll({ checked, mixed, disabled, onChange }: { checked: boolean; mixed: boolean; disabled: boolean; onChange(): void }) {
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return <input ref={ref} type="checkbox" aria-label="选择全部行" checked={checked} disabled={disabled} onChange={onChange} />;
}

export function DataTable<T>({
  label,
  scrollLabel,
  columns,
  rows,
  groups,
  rowKey,
  onOpen,
  selectedKey = null,
  onSelect,
  selection,
  toolbar,
  rowActions,
  rowTestId,
  rowAttrs,
  empty,
  loading = false,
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
        minSize: 60,
        meta: column,
      })),
    [columns],
  );
  const table = useReactTable<T>({ data, columns: defs, getCoreRowModel: getCoreRowModel(), getRowId: rowKey, columnResizeMode: "onChange", enableColumnResizing: true });
  const scroller = useRef<HTMLDivElement>(null);
  const [focusedRow, setFocusedRow] = useState<string | null>(null);
  const body = table.getRowModel().rows;
  const shownBody = useMemo<DisplayRow<T>[]>(() => {
    if (!groups) return body.map((row) => ({ kind: "data", row }));
    let offset = 0;
    return groups.flatMap<DisplayRow<T>>((group) => {
      const groupRows = body.slice(offset, offset + group.rows.length).map((row): DisplayRow<T> => ({ kind: "data", row }));
      offset += group.rows.length;
      return [{ kind: "group", key: `group:${group.id}`, content: group.label }, ...groupRows, ...(!groupRows.length && group.empty != null ? [{ kind: "empty" as const, key: `empty:${group.id}`, content: group.empty }] : [])];
    });
  }, [body, groups]);
  const virtual = !loading && shownBody.length > virtualizeAfter;
  const rowHeight = ROW_HEIGHT[density];
  const virt = useVirtualizer({ count: virtual ? shownBody.length : 0, getScrollElement: () => scroller.current, estimateSize: () => rowHeight, overscan: 12 });
  useLayoutEffect(() => {
    if (virtual) virt.measure();
  }, [rowHeight, virtual, virt]);
  const items = virtual ? virt.getVirtualItems() : [];
  const first = items[0];
  const last = items.at(-1);
  const padTop = first?.start ?? 0;
  const padBottom = last ? virt.getTotalSize() - last.end : 0;
  const shown = virtual ? items.map(({ index }) => ({ entry: shownBody[index]!, index })) : shownBody.map((entry, index) => ({ entry, index }));
  const firstVisibleRow = shown.find(({ entry }) => entry.kind === "data")?.entry;
  const focusedVisible = shown.some(({ entry }) => entry.kind === "data" && entry.row.id === focusedRow);
  const tabbable = focusedVisible ? focusedRow : firstVisibleRow?.kind === "data" ? firstVisibleRow.row.id : null;
  const selectedCount = selection ? body.filter((row) => selection.keys.has(row.id)).length : 0;
  const columnCount = columns.length + Number(!!selection) + Number(!!rowActions);
  const headers = table.getFlatHeaders();
  const minWidth = headers.reduce(
    (total, header) => {
      const column = header.column.columnDef.meta as DataTableColumn<T>;
      return total + (column.width !== undefined || table.getState().columnSizing[header.id] !== undefined ? header.getSize() : 60);
    },
    Number(!!selection) * 36 + Number(!!rowActions) * 96,
  );

  function selectRow(id: string) {
    if (!selection) return;
    const keys = new Set(selection.keys);
    if (keys.has(id)) keys.delete(id);
    else keys.add(id);
    selection.onChange(keys);
  }

  function onKey(event: KeyboardEvent<HTMLTableRowElement>, row: Row<T>, index: number) {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" && onOpen) {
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
      if (shownBody[next]?.kind !== "data") return;
      if (virtual) virt.scrollToIndex(next);
      let tries = 0;
      const focusRow = () => {
        const element = scroller.current?.querySelector<HTMLElement>(`[data-row-index="${next}"]`);
        if (element) element.focus();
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
      <div ref={scroller} className="hu-data-table-scroll" style={virtual ? { maxHeight: height } : undefined} data-virtual={virtual || undefined} role="region" aria-label={scrollLabel ?? `滚动查看${label}`} tabIndex={0}>
        <table className="hu-table hu-data-table" data-density={density} aria-label={label} aria-rowcount={virtual ? shownBody.length + 1 : undefined} aria-busy={loading || undefined} style={{ minWidth }}>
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
                const sized = table.getState().columnSizing[header.id] !== undefined || column.width !== undefined;
                return (
                  <th key={header.id} scope="col" data-compact={column.compact || undefined} style={sized ? { width: header.getSize() } : undefined}>
                    {column.headerContent ?? column.header}
                    <span
                      className="hu-col-resizer"
                      data-testid="col-resizer"
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`调整“${column.header}”列宽`}
                      onMouseDown={header.getResizeHandler()}
                      onTouchStart={header.getResizeHandler()}
                    />
                  </th>
                );
              })}
              {rowActions ? <th scope="col" className="hu-data-table-action-cell" aria-label="行操作" /> : null}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 3 }, (_, index) => (
                  <tr key={index} className="hu-data-table-state">
                    <td colSpan={columnCount}>
                      <span className="hu-data-table-skeleton" role={index === 0 ? "status" : undefined} aria-label={index === 0 ? "加载中" : undefined} aria-hidden={index !== 0 || undefined} />
                    </td>
                  </tr>
                ))
              : null}
            {!loading && !shownBody.length ? (
              <tr className="hu-data-table-state">
                <td colSpan={columnCount}>{empty ?? "暂无数据"}</td>
              </tr>
            ) : null}
            {padTop > 0 ? (
              <tr aria-hidden style={{ height: padTop }}>
                <td className="hu-data-table-spacer" colSpan={columnCount} />
              </tr>
            ) : null}
            {!loading
              ? shown.map(({ entry, index }) => {
                  const rowIndex = virtual ? index + 2 : undefined;
                  if (entry.kind !== "data")
                    return (
                      <tr key={entry.key} className={entry.kind === "group" ? "hu-data-table-group" : "hu-data-table-state"} aria-rowindex={rowIndex} ref={virtual ? virt.measureElement : undefined} data-index={virtual ? index : undefined}>
                        {entry.kind === "group" ? (
                          <th colSpan={columnCount} scope="row">
                            {entry.content}
                          </th>
                        ) : (
                          <td colSpan={columnCount}>{entry.content}</td>
                        )}
                      </tr>
                    );
                  const { row } = entry;
                  const selected = selectedKey === row.id || selection?.keys.has(row.id) === true;
                  return (
                    <tr
                      key={row.id}
                      data-row-index={index}
                      ref={virtual ? virt.measureElement : undefined}
                      data-index={virtual ? index : undefined}
                      data-testid={rowTestId}
                      {...rowAttrs?.(row.original)}
                      data-selected={selected || undefined}
                      aria-rowindex={rowIndex}
                      tabIndex={tabbable === row.id ? 0 : -1}
                      onFocus={(event) => {
                        if (event.target === event.currentTarget) setFocusedRow(row.id);
                      }}
                      onKeyDown={(event) => onKey(event, row, index)}
                      onClick={() => onSelect?.(row.original)}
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
                          <td key={cell.id} data-compact={column.compact || undefined} className={column.className}>
                            {column.cell(row.original)}
                          </td>
                        );
                      })}
                      {rowActions ? (
                        <td className="hu-data-table-action-cell" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
                          <div className="hu-data-table-actions">{rowActions(row.original)}</div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })
              : null}
            {padBottom > 0 ? (
              <tr aria-hidden style={{ height: padBottom }}>
                <td className="hu-data-table-spacer" colSpan={columnCount} />
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
