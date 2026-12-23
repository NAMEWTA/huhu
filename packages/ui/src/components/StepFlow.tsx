import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";

export interface StepFlowStep {
  id: string;
  label: string;
}

export interface StepFlowProps {
  /** 任意步数。顺序即流程顺序。 */
  steps: readonly StepFlowStep[];
  /** 当前步的索引。由调用方持有：校验、请求与草稿都归调用方，原语只负责呈现与焦点。 */
  activeStep: number;
  /** 每一步的内容。所有步骤都会挂载，离开的步骤保留其中的输入，只是惰性且不可见。 */
  renderStep(step: StepFlowStep, index: number): ReactNode;
  /** 切换到某一步后接收焦点的控件。省略时依次取 [data-step-focus]、该步第一个可聚焦控件、该步容器本身。 */
  focusTarget?(index: number, panel: HTMLElement): HTMLElement | null | undefined;
  /** 步骤列表的无障碍名称。 */
  ariaLabel?: string;
  /** Show the current step above the progress bars while retaining all step labels for assistive technology. */
  compact?: boolean;
}

const FOCUSABLE =
  'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), a[href]';

/**
 * N 步流程的分步条与横向换页。头部的步骤条和各步容器在同一个弹窗正文里，固定的标题与底部操作区由 Dialog 提供，
 * 所以切换时只有步骤内容横向移动。前进时新步骤从右侧移入，后退时从左侧移入，只动画 transform 与 opacity。
 * 离开的步骤立即惰性且对读屏隐藏，并立刻脱离文档流（只在移出动画中继续绘制），所以容器高度过渡到当前一步，
 * 长的上一步不会撑高新一步，也不会把正文留在滚动很远的位置。系统或工作台减少动效时直接到终态。
 */
export function StepFlow({
  steps,
  activeStep,
  renderStep,
  focusTarget,
  ariaLabel = "步骤",
  compact = false,
}: StepFlowProps) {
  const { reduced } = useMotionPolicy();
  const baseId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const viewport = useRef<HTMLDivElement>(null);
  const sizing = useRef<Animation | null>(null);
  const previous = useRef(activeStep);
  const current = Math.min(Math.max(activeStep, 0), steps.length - 1);

  useLayoutEffect(() => {
    if (previous.current === current) return;
    const oldPanel = panels.current[previous.current];
    previous.current = current;
    const panel = panels.current[current];
    if (!panel) return;
    const region = viewport.current;
    if (region && !reduced && oldPanel && typeof region.animate === "function") {
      const from =
        sizing.current?.playState === "running" ? region.getBoundingClientRect().height : oldPanel.offsetHeight;
      sizing.current?.cancel();
      const to = panel.offsetHeight;
      sizing.current =
        from > 0 && to > 0 && from !== to
          ? region.animate([{ blockSize: `${from}px` }, { blockSize: `${to}px` }], {
              duration: MOTION_TOKENS.enter,
              easing: MOTION_TOKENS.easeOut,
            })
          : null;
    }
    const target =
      focusTarget?.(current, panel) ??
      panel.querySelector<HTMLElement>("[data-step-focus]:not(:disabled)") ??
      panel.querySelector<HTMLElement>(FOCUSABLE) ??
      panel;
    // 焦点先落下但不让浏览器自行滚动，再显式把「步骤条 + 新一步的顶部」放到可视区顶端，最后确保焦点控件可见：
    // 长的上一步把弹窗正文滚到很下面时，新一步的开头和焦点都不会留在视口之外。
    target.focus({ preventScroll: true });
    rootRef.current?.scrollIntoView?.({ block: "start", inline: "nearest" });
    target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [current, focusTarget, reduced]);

  useLayoutEffect(() => {
    if (reduced) sizing.current?.cancel();
  }, [reduced]);
  useLayoutEffect(() => () => sizing.current?.cancel(), []);

  return (
    <div ref={rootRef} className="hu-step-flow" data-reduced={reduced || undefined}>
      <ol className="hu-step-flow-steps" data-compact={compact || undefined} aria-label={ariaLabel}>
        {steps.map((step, index) => (
          <li
            key={step.id}
            className="hu-step-flow-step"
            data-state={index < current ? "done" : index === current ? "current" : "todo"}
            aria-current={index === current ? "step" : undefined}
          >
            <span className="hu-step-flow-bar" aria-hidden="true" />
            <span
              className={compact && index !== current ? "hu-step-flow-live" : "hu-step-flow-label"}
            >{`${index + 1}/${steps.length} ${step.label}`}</span>
          </li>
        ))}
      </ol>
      <p className="hu-step-flow-live" aria-live="polite" aria-atomic="true">
        {`第 ${current + 1} 步，共 ${steps.length} 步：${steps[current]?.label ?? ""}`}
      </p>
      <div ref={viewport} className="hu-step-flow-viewport">
        {steps.map((step, index) => {
          const position = index < current ? "before" : index > current ? "after" : "active";
          return (
            <div
              key={step.id}
              ref={(element) => {
                panels.current[index] = element;
              }}
              id={`${baseId}-${step.id}`}
              className="hu-step-flow-panel"
              role="group"
              aria-label={`${index + 1}/${steps.length} ${step.label}`}
              tabIndex={-1}
              data-position={position}
              data-step={step.id}
              aria-hidden={position === "active" ? undefined : true}
              inert={position !== "active"}
            >
              {renderStep(step, index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
