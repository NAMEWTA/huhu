import { Button, Dialog, IconButton, ShortcutKbd, useMotionPolicy } from "@huhu/ui";
import { BookOpen, Circle, CircleDot, FolderOpen, NotebookPen, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";

interface TourPage {
  icon: LucideIcon;
  title: string;
  body: ReactNode;
}

const PAGES: readonly TourPage[] = [
  {
    icon: FolderOpen,
    title: "从一个资料库开始",
    body: "一个文件夹承载笔记、附件和工作台设置。工作台可以在桌面打开，也可以通过邀请在浏览器使用。",
  },
  {
    icon: NotebookPen,
    title: "用速记收集想法",
    body: (
      <>
        按 <ShortcutKbd keys="Mod+Shift+N" /> 打开速记收集模板，保存后可在知识库继续编辑。
      </>
    ),
  },
  {
    icon: BookOpen,
    title: "从记录回到资料",
    body: "在知识库继续阅读。需要找回一张照片或一条记录时，打开顶部搜索即可。",
  },
];
const LAST = PAGES.length - 1;
/** Without `scrollend` the landing is read this long after the last scroll event. */
const SETTLE_FALLBACK_MS = 100;

export interface WorkbenchTourDialogProps {
  open: boolean;
  /** Skip, finish, Esc or the close button. Every page can leave. */
  onClose(): void;
  onClosed?(): void;
  /** Where focus goes when the tour closes; defaults to the element focused when it opened. */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * The three-page first-use tour: a native scroll-snap pager inside the shared centred Dialog. Two numbers are kept
 * apart on purpose: `candidate` follows the scroll position and only drives the dots, while `settled` is the page the
 * pager has landed on and drives the semantics (`aria-current`, the live announcement, the buttons, inert pages).
 * Nothing moves unless the user turns a page.
 *
 * A third number, `pending`, is the page a button, dot or key asked for while the smooth scroll towards it is still
 * running. It only exists to keep the dots on the user's decision during that scroll, so it is dropped the moment the
 * user takes the pager over (pointer, touch, wheel, or a scroll that turns away from the goal), when the landing is
 * reported, when the tour closes, and when reduced motion switches on mid-flight.
 */
export function WorkbenchTourDialog({ open, onClose, onClosed, returnFocusRef }: WorkbenchTourDialogProps) {
  const { reduced } = useMotionPolicy();
  const pagerRef = useRef<HTMLDivElement>(null);
  const [settled, setSettled] = useState(0);
  const [candidate, setCandidate] = useState(0);
  // The polite announcement stays empty until the user has turned a page, so opening the dialog is not interrupted.
  const [announce, setAnnounce] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  // Every opening starts on the first page (the pager itself remounts with the dialog).
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSettled(0);
      setCandidate(0);
      setAnnounce(false);
    }
  }
  const settledRef = useRef(settled);
  const candidateRef = useRef(candidate);
  /** The page a button, dot or key asked for while the scroll towards it is still running. */
  const pending = useRef<number | null>(null);
  const settleTimer = useRef<number | null>(null);
  /** Scroll offset at the previous scroll event, to tell a scroll towards the goal from one turning away. */
  const lastLeft = useRef(0);
  useEffect(() => {
    settledRef.current = settled;
    candidateRef.current = candidate;
  });
  const clearSettleTimer = () => {
    if (settleTimer.current === null) return;
    window.clearTimeout(settleTimer.current);
    settleTimer.current = null;
  };
  // Closing (and unmounting) drops the command state and the no-scrollend fallback, so the next opening starts clean
  // and a late timer can never announce a landing on the new pager.
  useEffect(() => {
    if (!open) return;
    return () => {
      pending.current = null;
      clearSettleTimer();
    };
  }, [open]);
  const liveId = useId();

  const indexAt = () => {
    const pager = pagerRef.current;
    if (!pager) return settledRef.current;
    return Math.min(LAST, Math.max(0, Math.round(pager.scrollLeft / Math.max(1, pager.clientWidth))));
  };
  const settle = (index: number, moved = true) => {
    pending.current = null;
    setCandidate(index);
    setSettled(index);
    if (moved) setAnnounce(true);
  };
  const seek = (target: number) => {
    const pager = pagerRef.current;
    if (!pager) return;
    const index = Math.min(LAST, Math.max(0, target));
    const left = pager.clientWidth * index;
    const aligned = Math.abs(pager.scrollLeft - left) < 1;
    lastLeft.current = pager.scrollLeft;
    pager.scrollTo({ left, behavior: reduced ? "instant" : "smooth" });
    // Reduced motion or an already aligned pager has no scroll to wait for (and fires no scrollend).
    if (reduced || aligned) settle(index, index !== settledRef.current);
    else {
      // The dots change when the user decides, and ignore the position while the scroll is under way.
      pending.current = index;
      setCandidate(index);
    }
  };

  // Reduced motion switched on while a smooth scroll is under way: stop it where it is by jumping to the page it was
  // heading for, and make that page the semantic one at once.
  useEffect(() => {
    const target = pending.current;
    const pager = pagerRef.current;
    if (!reduced || target === null || !pager) return;
    pending.current = null;
    pager.scrollTo({ left: pager.clientWidth * target, behavior: "instant" });
    clearSettleTimer();
    settle(target, target !== settledRef.current);
  }, [reduced]);

  // Keep the current page when the width changes: the pixel offset would otherwise land between pages.
  useEffect(() => {
    const pager = pagerRef.current;
    if (!open || !pager || typeof ResizeObserver === "undefined") return;
    let width = pager.clientWidth;
    const observer = new ResizeObserver(() => {
      if (pager.clientWidth === width || pager.clientWidth === 0) return;
      width = pager.clientWidth;
      pager.scrollTo({ left: width * settledRef.current, behavior: "instant" });
    });
    observer.observe(pager);
    return () => observer.disconnect();
  }, [open]);

  /** The user grabs the pager while a button's scroll is under way: the dots go back to following the real position. */
  const takeOver = () => {
    if (pending.current === null) return;
    pending.current = null;
    setCandidate(indexAt());
  };
  const onScroll = () => {
    const pager = pagerRef.current;
    if (pager && pending.current !== null) {
      const goal = pager.clientWidth * pending.current;
      // A smooth scroll only ever approaches its goal; moving away means the user took over (e.g. dragged back).
      if (Math.abs(pager.scrollLeft - goal) > Math.abs(lastLeft.current - goal) + 1) pending.current = null;
    }
    if (pager) lastLeft.current = pager.scrollLeft;
    if (pending.current === null) {
      const index = indexAt();
      if (index !== candidateRef.current) setCandidate(index);
    }
    // Browsers without `scrollend` settle shortly after the scrolling stops.
    if (pagerRef.current && !("onscrollend" in pagerRef.current)) {
      clearSettleTimer();
      settleTimer.current = window.setTimeout(() => {
        settleTimer.current = null;
        if (pagerRef.current?.isConnected) settle(indexAt());
      }, SETTLE_FALLBACK_MS);
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    )
      return;
    const target =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? LAST
          : event.key === "ArrowLeft"
            ? candidateRef.current - 1
            : event.key === "ArrowRight"
              ? candidateRef.current + 1
              : null;
    if (target === null) return;
    event.preventDefault();
    seek(target);
  };

  const page = PAGES[settled]!;
  return (
    <Dialog
      open={open}
      compact
      layout="steps"
      title="工作台导览"
      testId="workbench-tour"
      dismissOnBackdrop
      initialFocusRef={pagerRef}
      {...(returnFocusRef && { returnFocusRef })}
      onClose={onClose}
      onKeyDown={onKeyDown}
      {...(onClosed && { onClosed })}
      actions={
        <>
          <div className="shell-tour-dots">
            {PAGES.map(({ title }, index) => (
              <span className="shell-tour-dot" key={title} aria-current={index === settled ? "step" : undefined}>
                <IconButton
                  icon={index === candidate ? CircleDot : Circle}
                  controlSize="micro"
                  variant="step"
                  label={`转到第${index + 1}页`}
                  aria-current={index === settled ? "step" : undefined}
                  data-active={index === candidate || undefined}
                  onClick={() => seek(index)}
                />
              </span>
            ))}
          </div>
          <Button variant="ghost" data-testid="tour-skip" onClick={onClose}>
            跳过
          </Button>
          <Button data-testid="tour-prev" disabled={settled === 0} onClick={() => seek(candidate - 1)}>
            上一页
          </Button>
          <Button
            variant="primary"
            data-testid="tour-next"
            onClick={() => (settled === LAST ? onClose() : seek(candidate + 1))}
          >
            {settled === LAST ? "完成" : "下一页"}
          </Button>
        </>
      }
    >
      <div className="shell-tour">
        <div
          ref={pagerRef}
          className="shell-tour-pager"
          tabIndex={0}
          role="group"
          aria-label="导览页面"
          aria-describedby={liveId}
          data-testid="tour-pager"
          onScroll={onScroll}
          onPointerDown={takeOver}
          onTouchStart={takeOver}
          onWheel={takeOver}
          onScrollEnd={() => settle(indexAt())}
        >
          {PAGES.map(({ icon: Icon, title, body }, index) => (
            <div
              key={title}
              className="shell-tour-page"
              role="group"
              aria-roledescription="页面"
              aria-label={`${index + 1} / ${PAGES.length}`}
              inert={index !== settled}
            >
              <div className="shell-tour-visual">
                <Icon aria-hidden />
              </div>
              <h3>{title}</h3>
              <p>{body}</p>
            </div>
          ))}
        </div>
        <p id={liveId} className="shell-tour-live" aria-live="polite">
          {announce ? `第 ${settled + 1} 页，共 ${PAGES.length} 页：${page.title}` : ""}
        </p>
      </div>
    </Dialog>
  );
}
