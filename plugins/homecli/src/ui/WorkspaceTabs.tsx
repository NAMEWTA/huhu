import { Button, Dialog, DialogPresence, Field } from "@huhu/ui";
import { useRef, useState, type PointerEvent } from "react";
import { moveTab, type SpaceLayout } from "../shared/workspace-layout.js";

// The workspace contract contains only tab identity and the pane tree. Custom labels are view state.
export function useWorkspaceTabs(
  scope: string,
  layout: SpaceLayout | undefined,
  editable: boolean,
  save: (layout: SpaceLayout) => void,
) {
  const [names, setNames] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<{ key: string; name: string; scope: string }>();
  const drag = useRef<{
    pointer: number;
    source: string;
    x: number;
    y: number;
    layout: SpaceLayout;
    scope: string;
  } | null>(null);
  const key = (id: string) => JSON.stringify([scope, id]);
  function move(source: string, destination?: string) {
    if (!layout || !editable || !destination || source === destination) return;
    const next = moveTab(layout, source, destination);
    if (next !== layout) save(next);
  }
  return {
    name: (id: string) => names[key(id)] || undefined,
    actions: (id: string) => {
      const tabs = layout?.tabs ?? [];
      const index = tabs.findIndex((tab) => tab.id === id);
      return [
        { label: "重命名标签", run: () => setEditing({ key: key(id), name: names[key(id)] ?? "", scope }) },
        { label: "左移标签", disabled: !editable || index <= 0, run: () => move(id, tabs[index - 1]?.id) },
        {
          label: "右移标签",
          disabled: !editable || index < 0 || index >= tabs.length - 1,
          run: () => move(id, tabs[index + 1]?.id),
        },
      ];
    },
    gestures: {
      onPointerDown(event: PointerEvent<HTMLDivElement>) {
        if ((event.target as Element).closest("[data-close-tab]")) return;
        const source = (event.target as Element).closest<HTMLElement>("[data-strip-tab]")?.dataset.stripTab;
        if (!source || !editable || !layout || !event.isPrimary || event.button !== 0) return;
        drag.current = { pointer: event.pointerId, source, x: event.clientX, y: event.clientY, layout, scope };
      },
      onPointerMove(event: PointerEvent<HTMLDivElement>) {
        const start = drag.current;
        if (!start || event.pointerId !== start.pointer || !event.buttons) return;
        if (Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 6)
          event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerUp(event: PointerEvent<HTMLDivElement>) {
        const start = drag.current;
        drag.current = null;
        if (
          !start ||
          start.layout !== layout ||
          start.scope !== scope ||
          start.pointer !== event.pointerId ||
          !event.currentTarget.hasPointerCapture?.(event.pointerId)
        )
          return;
        const end = event.currentTarget.ownerDocument
          .elementFromPoint(event.clientX, event.clientY)
          ?.closest<HTMLElement>("[data-strip-tab]");
        if (end && event.currentTarget.contains(end)) move(start.source, end.dataset.stripTab);
      },
      onPointerCancel() {
        drag.current = null;
      },
      onLostPointerCapture() {
        drag.current = null;
      },
    },
    dialog: (
      <DialogPresence>
        {(presentation) =>
          editing && editing.scope === scope ? (
            <Dialog
              {...presentation}
              title="重命名标签"
              description="清空名称后，标签跟随焦点分栏。"
              onClose={() => setEditing(undefined)}
              actions={
                <Button
                  variant="primary"
                  onClick={() => {
                    setNames((prior) => ({ ...prior, [editing.key]: editing.name.trim() }));
                    setEditing(undefined);
                  }}
                >
                  保存
                </Button>
              }
            >
              <Field label="标签名称">
                <input
                  className="hu-input"
                  aria-label="标签名称"
                  value={editing.name}
                  maxLength={120}
                  onChange={(event) => setEditing({ ...editing, name: event.currentTarget.value })}
                />
              </Field>
            </Dialog>
          ) : null
        }
      </DialogPresence>
    ),
  };
}
