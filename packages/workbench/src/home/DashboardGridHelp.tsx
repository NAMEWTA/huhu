import { useLayoutEffect } from "react";
import "./dashboard-grid-edit.css";

export function DashboardGridHelp({
  id,
  narrow,
  onReady,
}: {
  id: string;
  narrow: boolean;
  onReady(ready: true): void;
}) {
  // The import owns both the native resize handles and the keyboard controls.
  // Publish them together with their description, before the next paint.
  useLayoutEffect(() => onReady(true), [onReady]);
  return (
    <p id={id} className="hu-hint-text hu-dashboard-layout-help">
      {narrow
        ? "触屏长按手柄、鼠标拖动手柄，或用上移、下移按钮和手柄上的上下方向键调整顺序。"
        : "拖动手柄移动，拖动右下角缩放。聚焦手柄后可按方向键移动。"}
      按 Shift 加方向键调整尺寸。
    </p>
  );
}
