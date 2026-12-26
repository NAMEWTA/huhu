import { Button, SlideDrawer, useWorkbenchFeedback } from "@huhu/ui";
import { CheckCheck, ChevronRight, Trash2 } from "lucide-react";
import { useRef, useState, type RefObject } from "react";
import { t } from "../i18n/zh-CN.js";
import { useEngine, useQueryClient } from "../engine-client/react.js";
import type { OpenNotification } from "./NotificationBell.js";
import { NotificationList } from "./NotificationList.js";
import type { WorkbenchNotice } from "./notice-source.js";

type LeavingNotice = { notice: WorkbenchNotice; index: number; before: string | undefined };
export interface NotificationPanelProps {
  open: boolean;
  setOpen(open: boolean): void;
  trigger: RefObject<HTMLButtonElement | null>;
  list: { data: WorkbenchNotice[] | undefined; isError: boolean; isPending: boolean; refetch(): Promise<unknown> };
  unread: number;
  onOpenCenter?: (() => void) | undefined;
  onOpenNotification?: OpenNotification | undefined;
}
export function NotificationPanel({
  open,
  setOpen,
  trigger,
  list,
  unread,
  onOpenCenter,
  onOpenNotification,
}: NotificationPanelProps) {
  const engine = useEngine();
  const qc = useQueryClient();
  const feedback = useWorkbenchFeedback();
  const clearPending = useRef(false);
  const [clearing, setClearing] = useState(false);
  const [clearSnapshot, setClearSnapshot] = useState<WorkbenchNotice[]>();
  // Once an animation ends, keep only its ID until the list reflects the deletion.
  const [removed, setRemoved] = useState<ReadonlyMap<string, LeavingNotice | null>>(new Map());
  const [error, setError] = useState<string>();
  const hasRead = list.data?.some((notice) => notice.read);
  const refresh = () =>
    qc.invalidateQueries({
      predicate: (q) => q.queryKey[0] === engine.vaultId && q.queryKey[1] === "notifications.list",
    });
  const source = clearSnapshot ?? list.data ?? [];
  const present = new Set(source.map(({ id }) => id));
  const removals = new Map([...removed].filter(([id, snapshot]) => snapshot || present.has(id)));
  if (removals.size !== removed.size) setRemoved(removals);
  const visible = source.filter(({ id }) => !removals.has(id));
  const leaving = [...removals.values()].filter((snapshot) => snapshot !== null).sort((a, b) => a.index - b.index);
  leaving.forEach(({ notice, index, before }, offset) => {
    const position = before === undefined ? visible.length : visible.findIndex(({ id }) => id === before);
    visible.splice(position < 0 ? index + offset : position, 0, notice);
  });

  async function clearRead() {
    if (clearPending.current || leaving.length) return;
    clearPending.current = true;
    setClearing(true);
    setClearSnapshot(list.data ?? []);
    setError(undefined);
    try {
      const result = await engine.call<{ changed: number }>("notifications.clearRead", {}, { write: true });
      if (result.changed > 0) {
        setRemoved((current) => {
          const next = new Map(current);
          const retained = visible.filter((notice) => !notice.read);
          // Each slot counts only surviving rows, so one exit finishing cannot move another past its neighbour.
          let index = 0;
          for (const notice of visible) {
            if (notice.read) next.set(notice.id, { notice, index, before: retained[index]?.id });
            else index += 1;
          }
          return next;
        });
      }
      setClearSnapshot(undefined);
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      clearPending.current = false;
      setClearing(false);
      setClearSnapshot(undefined);
    }
  }

  function markRead(ids: string[] | "all") {
    setError(undefined);
    void engine
      .call("notifications.markRead", { ids }, { write: true })
      .then(refresh)
      .catch((cause: unknown) => {
        const message = cause instanceof Error ? cause.message : "无法标记通知";
        if (ids === "all") setError(message);
        else feedback(message, "error");
      });
  }

  function openNotice(notice: WorkbenchNotice) {
    if (!notice.read) markRead([notice.id]);
    if (notice.module && onOpenNotification) {
      setOpen(false);
      onOpenNotification(notice, engine.endpoint);
    }
  }

  return (
    <SlideDrawer
      open={open}
      side="top"
      title={t.notifications.title}
      {...(!list.isError && unread > 0 && { description: t.notifications.unread(unread) })}
      onClose={() => setOpen(false)}
      returnFocusRef={trigger}
      closeLabel="关闭通知"
      testId="notification-panel"
      footer={
        <div className="shell-notice-actions">
          <Button
            variant="ghost"
            layout="footer-action"
            icon={CheckCheck}
            disabled={!unread || list.isError || clearing}
            onClick={() => markRead("all")}
          >
            {t.notifications.markAll}
          </Button>
          <Button
            variant="ghost"
            layout="footer-action"
            icon={Trash2}
            disabled={!hasRead || list.isError}
            loading={clearing || leaving.length > 0}
            onClick={() => void clearRead()}
          >
            {t.notifications.clearRead}
          </Button>
          {onOpenCenter && (
            <div className="shell-notice-center-slot">
              <Button
                variant="ghost"
                layout="footer-link"
                data-testid="notice-open-health"
                data-notice-center=""
                aria-label="通知中心，打开健康中心通知"
                onClick={() => {
                  setOpen(false);
                  onOpenCenter();
                }}
              >
                通知中心 <ChevronRight size={14} aria-hidden />
              </Button>
            </div>
          )}
        </div>
      }
    >
      {error && (
        <p className="shell-notice-error" role="alert">
          {error}
        </p>
      )}
      <NotificationList
        island
        pending={list.isPending}
        retry={list.isError ? () => void list.refetch() : undefined}
        rows={visible}
        leaving={(id) => removals.has(id)}
        onOpen={openNotice}
        onExited={(id) => setRemoved((current) => new Map(current).set(id, null))}
      />
    </SlideDrawer>
  );
}
