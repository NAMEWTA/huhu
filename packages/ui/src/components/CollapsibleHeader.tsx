import { ArrowLeft } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode, type Ref } from "react";
import { useMotionPolicy } from "./motion.js";
import { IconButton } from "./ui.js";

export interface CollapsibleHeaderProps {
  /** 顶部大图封面（通常是一张 <img>）。滚动时被逐步收起。 */
  cover: ReactNode;
  /** 标题栏里的标题。吸顶时字号收紧。 */
  title: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
  /** 返回按钮的无障碍名称，如「返回图片目录」。 */
  backLabel: string;
  onBack(): void;
  /** 标题栏右侧的操作（如「查看原图」）。 */
  actions?: ReactNode;
  /** 正文。 */
  children: ReactNode;
  /** 这块独立滚动区域的无障碍名称。 */
  ariaLabel: string;
  scrollerRef?: Ref<HTMLDivElement>;
  className?: string;
}

/** 原生滚动驱动动画（含 animation-range）可用时由 CSS 直接驱动，否则由脚本写入 --hu-fold。 */
export function supportsScrollTimeline(): boolean {
  return typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("(animation-timeline: scroll()) and (animation-range: 0% 100%)");
}

/**
 * 折叠头图：封面 + 吸顶紧凑标题栏（始终带返回按钮）+ 独立滚动的正文。
 * 上滑正文时封面随滚动进度（0..1，写在 --hu-fold 上）从底部收起，标题栏吸顶、字号收紧；下拉恢复。
 * 滚动区域自己可聚焦，所以键盘滚动同样生效。减少动效时封面随内容自然滚走，只保留吸顶标题栏与返回按钮。
 */
export function CollapsibleHeader({ cover, title, titleRef, backLabel, onBack, actions, children, ariaLabel, scrollerRef, className = "" }: CollapsibleHeaderProps) {
  const { reduced } = useMotionPolicy();
  const root = useRef<HTMLDivElement | null>(null);
  const coverBox = useRef<HTMLDivElement>(null);
  const native = supportsScrollTimeline();
  const headingId = useId();

  useEffect(() => {
    const scroller = root.current;
    if (!scroller || reduced || native) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const height = coverBox.current?.offsetHeight ?? 0;
      const fold = height > 0 ? Math.min(1, Math.max(0, scroller.scrollTop / height)) : 0;
      scroller.style.setProperty("--hu-fold", String(fold));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    scroller.addEventListener("scroll", schedule, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", schedule);
      if (frame) cancelAnimationFrame(frame);
      scroller.style.removeProperty("--hu-fold");
    };
  }, [reduced, native]);

  return (
    <div
      ref={(element) => {
        root.current = element;
        if (typeof scrollerRef === "function") scrollerRef(element);
        else if (scrollerRef) scrollerRef.current = element;
      }}
      className={`hu-collapsible-header ${className}`.trim()}
      role="region"
      aria-label={ariaLabel}
      tabIndex={0}
      data-reduced={reduced || undefined}
      data-native={native && !reduced ? "" : undefined}
    >
      <div ref={coverBox} className="hu-collapsible-header-cover">
        {cover}
      </div>
      <header className="hu-collapsible-header-bar">
        <IconButton icon={ArrowLeft} label={backLabel} data-collapsible-back="" onClick={onBack} />
        <h1 ref={titleRef} id={headingId} tabIndex={-1} className="hu-collapsible-header-title">
          {title}
        </h1>
        {actions ? <div className="hu-collapsible-header-actions">{actions}</div> : null}
      </header>
      <div className="hu-collapsible-header-body" aria-labelledby={headingId}>
        {children}
      </div>
    </div>
  );
}
