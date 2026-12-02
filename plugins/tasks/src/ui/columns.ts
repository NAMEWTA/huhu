import { useCallback, useLayoutEffect, useState, type RefObject } from "react";

export type Column = "sidebar" | "detail";
/** 左栏 200–400（标准 272），右侧详情栏 320–600（标准 400），中栏至少保留 320。 */
export const COLUMN_WIDTHS = {
  sidebar: { min: 200, standard: 272, max: 400 },
  detail: { min: 320, standard: 400, max: 600 },
} as const;
export const MIDDLE_MIN = 320;
/** 容器宽度 ≥ 980 为三栏，680–979 为左树加列表/详情切换，更窄为单栏。以 Tasks 自己的容器宽度为准，不看视口。 */
export const WIDE_MIN = 980;
export const MID_MIN = 680;
/** 中等宽度下左树固定宽度，不可拖动。 */
export const MID_SIDEBAR = 220;
/** 键盘每次调整的像素数。 */
export const KEY_STEP = 16;

export type Tier = "wide" | "mid" | "narrow";
export const tierOf = (width: number): Tier => (width >= WIDE_MIN ? "wide" : width >= MID_MIN ? "mid" : "narrow");

export interface ColumnWidths {
  sidebar: number;
  detail: number;
}

export interface ResolvedColumns {
  sidebar: number;
  detail: number;
  sidebarMax: number;
  detailMax: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)));

/**
 * 三栏宽度：先照用户选择，再按容器剩余空间收窄，右栏先让位，中栏始终不小于 320。
 * 某一栏收起或没有详情时不占位，另一栏恢复到用户选择的宽度。
 */
export function resolveColumns({ width, sidebarHidden, hasDetail, chosen }: { width: number; sidebarHidden: boolean; hasDetail: boolean; chosen: ColumnWidths }): ResolvedColumns {
  const { sidebar: side, detail: pane } = COLUMN_WIDTHS;
  const room = width - MIDDLE_MIN;
  const sidebarMax = Math.max(side.min, Math.min(side.max, room - (hasDetail ? pane.min : 0)));
  const sidebar = sidebarHidden ? 0 : clamp(chosen.sidebar, side.min, sidebarMax);
  const detailMax = Math.max(pane.min, Math.min(pane.max, room - sidebar));
  const detail = hasDetail ? clamp(chosen.detail, pane.min, detailMax) : 0;
  return { sidebar, detail, sidebarMax, detailMax };
}

/** 分隔线的键盘调整：方向键每次 16px，Home 还原标准宽度，End 到上限。左栏向右拉变宽，详情栏向左拉变宽。 */
export function stepColumn(column: Column, current: number, key: string, max: number): number | null {
  const { min, standard } = COLUMN_WIDTHS[column];
  if (key === "Home") return standard;
  if (key === "End") return max;
  const grow = column === "sidebar" ? "ArrowRight" : "ArrowLeft";
  const shrink = column === "sidebar" ? "ArrowLeft" : "ArrowRight";
  if (key === grow) return clamp(current + KEY_STEP, min, max);
  if (key === shrink) return clamp(current - KEY_STEP, min, max);
  return null;
}

/** 栏宽按设备保存（不分 Vault）。 */
export const COLUMN_STORAGE_KEY = "huhu.tasks.columns";

export function readColumnWidths(storage: Pick<Storage, "getItem"> | undefined = safeStorage()): ColumnWidths {
  const standard = { sidebar: COLUMN_WIDTHS.sidebar.standard, detail: COLUMN_WIDTHS.detail.standard };
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(COLUMN_STORAGE_KEY) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return standard;
    const read = (column: Column) => {
      const value = (parsed as Record<string, unknown>)[column];
      const { min, max, standard: fallback } = COLUMN_WIDTHS[column];
      return typeof value === "number" && Number.isFinite(value) ? clamp(value, min, max) : fallback;
    };
    return { sidebar: read("sidebar"), detail: read("detail") };
  } catch {
    return standard;
  }
}

export function writeColumnWidths(widths: ColumnWidths, storage: Pick<Storage, "setItem"> | undefined = safeStorage()): void {
  try {
    storage?.setItem(COLUMN_STORAGE_KEY, JSON.stringify(widths));
  } catch {
    /* 仅界面偏好，存储不可用时本次会话内有效。 */
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** 用户选择的栏宽：拖动或键盘调整后保存，双击还原为标准宽度。 */
export function useColumnWidths() {
  const [chosen, setChosen] = useState<ColumnWidths>(() => readColumnWidths());
  const choose = useCallback((column: Column, value: number) => {
    setChosen((current) => {
      const next = { ...current, [column]: value };
      writeColumnWidths(next);
      return next;
    });
  }, []);
  return { chosen, choose };
}

/** 容器自己的宽度（ResizeObserver）。读不到时（首帧、无布局环境）沿用 fallback，避免把 0 当成窄屏。 */
export function useElementWidth(ref: RefObject<HTMLElement | null>, fallback: number): number {
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const read = (value: number) => {
      if (value > 0) setWidth(value);
    };
    read(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) read(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
