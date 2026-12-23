import { Button, SlideDrawer, useWorkbenchFeedback } from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import { Bell, CheckCheck, ChevronRight, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { t } from "../i18n/zh-CN.js";
import type { EngineEndpoint } from "../engine-client/client.js";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";

import { NotificationList, type WorkbenchNotice } from "./NotificationList.js";

type LeavingNotice = { notice: WorkbenchNotice; index: number; before: string | undefined };
export type OpenNotification = (
  notice: Pick<WorkbenchNotice, "id" | "module" | "occurrence">,
  endpoint: Pick<EngineEndpoint, "vaultId" | "baseUrl">,
) => void;

/** 顶栏通知入口。只在用户主动查看时展开，不预览通知正文。 */
export function NotificationBell({
  onOpenCenter,
  onOpenNotification,
}: {
  onOpenCenter?: () => void;
  onOpenNotification?: OpenNotification;
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const feedback = useWorkbenchFeedback();
  const [open, setOpen] = useState(false);
  const clearPending = useRef(false);
  const [clearing, setClearing] = useState(false);
  const [clearSnapshot, setClearSnapshot] = useState<WorkbenchNotice[]>();
  // Once an animation ends, keep only its ID until the list reflects the deletion.
  const [removed, setRemoved] = useState<ReadonlyMap<string, LeavingNotice | null>>(new Map());
  const [error, setError] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useCapability<WorkbenchNotice[]>("notifications.list", {});
  const unread = (list.data ?? []).filter((n) => !n.read).length;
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
    <>
      <ContentButton
        ref={trigger}
        data-notification-trigger={list.isError ? "error" : unread ? "unread" : "idle"}
        data-testid="bell"
        aria-label={
          list.isError ? "通知，读取失败" : list.isPending ? "正在读取通知" : `通知，${t.notifications.unread(unread)}`
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Bell size={16} aria-hidden />
        {list.isError ? (
          <span aria-hidden>!</span>
        ) : unread > 0 ? (
          <span data-testid="unread-count" aria-hidden>
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </ContentButton>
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
              icon={CheckCheck}
              disabled={!unread || list.isError || clearing}
              onClick={() => markRead("all")}
            >
              {t.notifications.markAll}
            </Button>
            <Button
              variant="ghost"
              icon={Trash2}
              disabled={!hasRead || list.isError}
              loading={clearing || leaving.length > 0}
              onClick={() => void clearRead()}
            >
              {t.notifications.clearRead}
            </Button>
            {onOpenCenter && (
              <Button
                variant="ghost"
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
    </>
  );
}
