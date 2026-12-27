import { DASHBOARD_COLUMNS, type HomeWidgetDefinition } from "@huhu/contracts";
import { Button } from "@huhu/ui";
import { Copy, Minus, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { Placement } from "./dashboard-layout.js";
import "./dashboard-card-actions.css";

export function DashboardCardActions({
  placement,
  definition,
  narrow,
  editable,
  onResize,
  onCopy,
  onRemove,
}: {
  placement: Placement;
  definition: HomeWidgetDefinition | undefined;
  narrow: boolean;
  editable: boolean;
  onResize(size: Pick<Placement, "w" | "h">): void;
  onCopy: (() => void) | undefined;
  onRemove(): void;
}) {
  return (
    <>
      <fieldset className="hu-dashboard-card-settings-group">
        <legend>卡片尺寸</legend>
        <div className="hu-dashboard-card-settings-body">
          <p className="hu-hint-text">
            当前尺寸：
            <output data-testid="home-dashboard-card-size">
              {placement.w} × {placement.h}
            </output>
            {narrow ? "（窄屏仍以单列显示）" : ""}
          </p>
          {definition ? (
            <div className="hu-dashboard-card-settings-row">
              <Button
                icon={Minus}
                disabled={!editable || placement.w <= definition.minSize.w}
                onClick={() => onResize({ w: placement.w - 1, h: placement.h })}
              >
                缩小宽度
              </Button>
              <Button
                icon={Plus}
                disabled={!editable || placement.w >= Math.min(definition.maxSize.w, DASHBOARD_COLUMNS)}
                onClick={() => onResize({ w: placement.w + 1, h: placement.h })}
              >
                增大宽度
              </Button>
              <Button icon={RotateCcw} disabled={!editable} onClick={() => onResize(definition.defaultSize)}>
                恢复推荐尺寸
              </Button>
            </div>
          ) : null}
        </div>
      </fieldset>
      <fieldset className="hu-dashboard-card-settings-group" data-testid="home-dashboard-card-common">
        <legend>常用操作</legend>
        {onCopy ? (
          <div className="hu-dashboard-card-settings-row">
            <Button icon={Copy} disabled={!editable} onClick={onCopy}>
              复制卡片
            </Button>
          </div>
        ) : (
          <p className="hu-hint-text">此卡片当前不可复制。</p>
        )}
      </fieldset>
      <fieldset
        className="hu-dashboard-card-settings-group hu-dashboard-card-settings-danger"
        data-testid="home-dashboard-card-danger"
      >
        <legend>移除实例</legend>
        <div className="hu-dashboard-card-settings-body">
          <p className="hu-hint-text">只移除这张卡片，不删除原来的业务对象；取消编辑可恢复整板。</p>
          <div className="hu-dashboard-card-settings-row">
            <Button icon={Trash2} variant="danger" disabled={!editable} onClick={onRemove}>
              移除卡片
            </Button>
          </div>
        </div>
      </fieldset>
    </>
  );
}
