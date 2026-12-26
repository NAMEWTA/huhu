import { useCallback, useState, type CSSProperties, type RefObject } from "react";
import {
  MID_SIDEBAR,
  observeWidth,
  resolveColumns,
  tierOf,
  useColumnWidths,
  useElementWidth,
  type ColumnWidths,
} from "./columns.js";

type Dimensions = { width: number; trackWidth: number; chosen: ColumnWidths };

/** Measure the actual task workspace and separator. Both stay in the list's document. */
export function useTaskWorkspaceMeasure(
  workspace: RefObject<HTMLDivElement | null>,
  activePage: () => Element | null | undefined,
) {
  // 布局：以 Tasks 自己的容器宽度为准
  const width = useElementWidth(workspace, 1280);
  const { chosen, choose } = useColumnWidths();
  // 两条分隔轨沿用相同核心尺寸。量外层实际占宽，细指针下叠在栏边的把手不占布局空间。
  const [trackWidth, setTrackWidth] = useState(0);
  const observeTrack = useCallback(
    (track: HTMLDivElement | null) => {
      if (!track) return;
      const stop = observeWidth(track, setTrackWidth);
      return () => {
        stop?.();
        // 跨过三栏断点时，正在调宽的键盘焦点随可见页面移动。
        const doc = track.ownerDocument;
        if (!track.contains(doc.activeElement)) return;
        queueMicrotask(() => {
          if (track.isConnected || doc.activeElement !== doc.body) return;
          const detail = workspace.current?.querySelector<HTMLElement>(
            ".tasks-detail-pane:not([inert]) [data-detail-focus]",
          );
          (detail ?? activePage()?.querySelector<HTMLElement>('[data-testid="task-nav-toggle"]'))?.focus({
            preventScroll: true,
          });
        });
      };
    },
    [activePage, workspace],
  );
  return { dimensions: { width, trackWidth, chosen }, choose, observeTrack };
}

export function taskWorkspaceFrame(
  { width, trackWidth, chosen }: Dimensions,
  { sidebarHidden, navOpen, hasDetail }: { sidebarHidden: boolean; navOpen: boolean; hasDetail: boolean },
) {
  const tier = tierOf(width);
  const columns = resolveColumns({ width, trackWidth, sidebarHidden, hasDetail, chosen });
  const detailWidth = resolveColumns({ width, trackWidth, sidebarHidden, hasDetail: true, chosen }).detail;
  const narrow = tier === "narrow";
  const showSidebar = narrow ? navOpen : !sidebarHidden;
  const sidebarWidth = tier === "wide" ? columns.sidebar : MID_SIDEBAR;
  // The detail's presence changes flex layout. Keep its inherited width token stable when opening a row.
  const style = {
    "--tasks-sidebar-width": `${sidebarWidth}px`,
    "--tasks-detail-width": `${detailWidth}px`,
  } as CSSProperties;
  return { tier, columns, narrow, showSidebar, style };
}
