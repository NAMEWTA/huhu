import { ActionMenu, Button, controlMotion, IconButton } from "@huhu/ui";
import { Mail, MoreHorizontal, RefreshCw, type LucideProps } from "lucide-react";
import { forwardRef, useId, useRef, useState } from "react";

export type MailAccountAction = "repair" | "rename" | "remove";
export type MailAccountStatus = { text: string; warning?: boolean };
const accountActions: { kind: MailAccountAction; label: string }[] = [
  { kind: "repair", label: "修复认证" },
  { kind: "rename", label: "更改名称" },
  { kind: "remove", label: "删除邮箱" },
];

const RefreshSpinner = forwardRef<SVGSVGElement, LucideProps>(function RefreshSpinner(
  { className = "", ...props },
  ref,
) {
  return <RefreshCw ref={ref} {...props} className={`hu-spin ${className}`.trim()} />;
});

export function MailAccountRow({
  accountId,
  title,
  selected,
  unread,
  status,
  busy,
  spinning,
  onSelect,
  onRefresh,
  onManage,
}: {
  accountId?: string;
  title: string;
  selected: boolean;
  unread: number | undefined;
  status?: MailAccountStatus;
  busy: boolean;
  spinning: boolean;
  onSelect(): void;
  onRefresh?: () => void;
  onManage?(kind: MailAccountAction, trigger: HTMLButtonElement): void;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const unreadId = useId();
  const descriptionId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [point, setPoint] = useState<{ x: number; y: number }>();
  const canOpen = !!(onRefresh || onManage);
  function showMenu(target: EventTarget, position?: { x: number; y: number }) {
    setAnchor((target instanceof Element && target.closest("button")) || trigger.current);
    setPoint(position);
    setOpen(true);
  }
  const menuLabel = `${title}的操作`;
  return (
    <>
      <div
        className={`hu-mail-account-row ${controlMotion.highlight}`}
        data-selected={selected}
        data-refreshing={busy}
        data-has-refresh={onRefresh || busy ? true : undefined}
        data-testid="mail-account-row"
        onContextMenu={(event) => {
          if (!canOpen) return;
          event.preventDefault();
          showMenu(event.target, { x: event.clientX, y: event.clientY });
        }}
        onKeyDown={(event) => {
          if (!canOpen || (event.key !== "ContextMenu" && (event.key !== "F10" || !event.shiftKey))) return;
          event.preventDefault();
          showMenu(event.target);
        }}
      >
        <Button
          layout="item"
          variant="ghost"
          aria-pressed={selected}
          aria-label={title}
          aria-describedby={status ? `${unreadId} ${descriptionId}` : unreadId}
          {...(accountId ? { "data-mail-account": accountId } : { "data-mail-all-accounts": "" })}
          onClick={onSelect}
        >
          {accountId && <Mail size={15} aria-hidden />}
          <span>{title}</span>
        </Button>
        <span id={unreadId} hidden>
          {unread === undefined ? "未读数未知" : `${unread} 封未读`}
        </span>
        {status && (
          <span id={descriptionId} className="hu-mail-account-description" data-warning={status.warning || undefined}>
            {status.text}
          </span>
        )}
        <div className="hu-mail-account-controls">
          <span className="hu-mail-account-unread" aria-hidden="true">
            {unread ?? "—"}
          </span>
          {(onRefresh || busy) && (
            <span className={`hu-mail-account-refresh ${controlMotion.opacity}`}>
              <IconButton
                icon={busy && spinning ? RefreshSpinner : RefreshCw}
                label={`刷新 ${title}`}
                aria-busy={busy || undefined}
                aria-disabled={busy || !onRefresh}
                tabIndex={onRefresh ? undefined : -1}
                onClick={() => {
                  if (!busy) onRefresh?.();
                }}
              />
            </span>
          )}
        </div>
        {canOpen && (
          <span className="hu-mail-account-menu-trigger">
            <IconButton
              ref={trigger}
              icon={MoreHorizontal}
              label={menuLabel}
              aria-haspopup="menu"
              aria-expanded={open}
              aria-controls={open ? menuId : undefined}
              onClick={(event) => (open ? setOpen(false) : showMenu(event.currentTarget))}
              onKeyDown={(event) => {
                if (event.key !== "ArrowDown") return;
                event.preventDefault();
                showMenu(event.currentTarget);
              }}
            />
          </span>
        )}
      </div>
      <ActionMenu
        id={menuId}
        anchor={anchor}
        label={menuLabel}
        align="end"
        {...(point && { point })}
        open={open && canOpen}
        onOpenChange={setOpen}
        items={[
          { id: "refresh", label: "刷新", disabled: !onRefresh || busy, run: () => onRefresh?.() },
          ...(onManage
            ? accountActions.map(({ kind, label }) => ({
                id: kind,
                label,
                ...(kind === "remove" && { tone: "danger" as const }),
                run: () => {
                  if (anchor) onManage(kind, anchor);
                },
              }))
            : []),
        ]}
      />
    </>
  );
}
