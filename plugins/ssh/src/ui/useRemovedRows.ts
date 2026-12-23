import { useState } from "react";

interface Removal<T> {
  row: T;
  index: number;
  collapsed: boolean;
}

/** Hold a deleted row in its original slot until the exit ends and the list reflects the receipt. */
export function useRemovedRows<T>(rows: readonly T[], keyOf: (row: T) => string) {
  const [removals, setRemovals] = useState<Removal<T>[]>([]);
  const remaining = removals.filter(
    ({ row, collapsed }) => !collapsed || rows.some((item) => keyOf(item) === keyOf(row)),
  );
  if (remaining.length !== removals.length) setRemovals(remaining);

  const ids = new Set(remaining.map(({ row }) => keyOf(row)));
  const visible = rows.filter((row) => !ids.has(keyOf(row)));
  for (const { row, index, collapsed } of remaining) {
    if (!collapsed) visible.splice(index, 0, row);
  }
  return {
    rows: visible,
    remove(row: T) {
      const id = keyOf(row);
      const index = visible.findIndex((item) => keyOf(item) === id);
      setRemovals((current) => [
        ...current.filter((item) => keyOf(item.row) !== id),
        { row, index: Math.max(0, index), collapsed: false },
      ]);
    },
    isCollapsing: (row: T) => remaining.some((item) => !item.collapsed && keyOf(item.row) === keyOf(row)),
    finish(row: T) {
      setRemovals((current) =>
        current.map((item) => (keyOf(item.row) === keyOf(row) ? { ...item, collapsed: true } : item)),
      );
    },
  };
}
