import { Hint, moveSelectionMarker, useMotionPolicy } from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import type { ModuleContribution } from "../contributions.js";
import type { UiState } from "../state/ui-store.js";
import { Pin, PinOff } from "lucide-react";

const noBadge = () => null;

function ModuleButton({
  module,
  current,
  currentRef,
  overlay,
  onSelect,
}: {
  module: ModuleContribution;
  current: boolean;
  currentRef?: RefObject<HTMLButtonElement | null>;
  overlay: boolean;
  onSelect(): void;
}) {
  // 钩子随模块独立挂载，插件启停不会改变外壳的钩子顺序。
  const useBadge = module.badge ?? noBadge;
  const count = useBadge();
  const badge = count && count > 0 ? (module.id === "mail" ? `${count} 封未读` : `${count} 项待处理`) : "";
  const trigger = (
    <ContentButton
      ref={current ? currentRef : undefined}
      variant="navigation"
      data-shell-rail-item=""
      data-testid={`rail-module-${module.id}`}
      data-module-id={module.id}
      aria-label={module.title}
      aria-description={badge || undefined}
      aria-current={current ? "page" : undefined}
      onClick={onSelect}
    >
      <span className="shell-nav-icon" aria-hidden>
        {module.icon}
        {badge && <span className="shell-rail-dot" />}
      </span>
      <span className="shell-nav-label" aria-hidden>
        {module.title}
      </span>
      {badge && <small aria-hidden>{badge}</small>}
    </ContentButton>
  );
  return overlay ? (
    trigger
  ) : (
    <Hint
      label={<span data-rail-tip="">{badge ? `${module.title} · ${badge}` : module.title}</span>}
      side="right"
      dismiss="instant"
    >
      {trigger}
    </Hint>
  );
}

export function ModuleRail({
  main,
  system,
  active,
  openModule,
  id,
  expanded,
  overlay,
  currentRef,
  children,
  pinned,
  onPin,
  navigation,
}: {
  main: ModuleContribution[];
  system: ModuleContribution[];
  active: string | null;
  openModule(...args: Parameters<UiState["openModule"]>): void;
  id: string;
  expanded: boolean;
  overlay: boolean;
  currentRef: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
  pinned: boolean;
  onPin(): void;
  navigation: RefObject<HTMLButtonElement | null>;
}) {
  const rail = useRef<HTMLElement>(null);
  const { reduced } = useMotionPolicy();
  const previous = useRef<{ group: HTMLElement; button: HTMLElement; mark: HTMLElement } | null>(null);
  const motion = useRef<Animation | null>(null);
  const order = [...main, ...system].map(({ id }) => id).join("|");

  useLayoutEffect(() => {
    const node = rail.current!;
    return () => {
      motion.current?.cancel();
      if (node.contains(node.ownerDocument.activeElement)) navigation.current?.focus({ preventScroll: true });
    };
  }, [navigation]);

  useLayoutEffect(() => {
    const button = rail.current?.querySelector<HTMLElement>('[aria-current="page"]');
    const group = button?.parentElement;
    const mark = group?.querySelector<HTMLElement>(".shell-rail-mark");
    if (!button || !group || !mark) {
      motion.current?.cancel();
      previous.current = null;
      return;
    }
    // 在布局结束、绘制前一起读取坐标。切换大模块时不在点击处理里强制排版。
    const reveal = () => {
      const from = previous.current;
      const moved = from !== null && from.button !== button;
      const y = moved ? from.mark.getBoundingClientRect().top : undefined;
      const top = button.offsetTop;
      const height = button.offsetHeight;
      const scroll = group.scrollTop;
      const viewport = group.clientHeight;
      const next = top < scroll ? top : Math.max(scroll, top + height - viewport);
      const delta = y === undefined ? 0 : y - button.getBoundingClientRect().top + next - scroll;
      previous.current = { group, button, mark };
      if (next !== scroll) group.scrollTop = next;
      if (mark.style.top !== `${top}px`) mark.style.top = `${top}px`;
      if (mark.style.height !== `${height}px`) mark.style.height = `${height}px`;
      if (!moved || reduced || !height || typeof mark.animate !== "function") return;
      motion.current?.cancel();
      const near = from?.group === group && Math.abs(delta) <= height * 4;
      motion.current = moveSelectionMarker(mark, delta, near);
    };
    if (reduced) motion.current?.cancel();
    if (typeof ResizeObserver === "undefined") {
      reveal();
      return;
    }
    const observer = new ResizeObserver(reveal);
    observer.observe(group);
    observer.observe(button);
    // The previous label may still be folding above us after a rapid switch.
    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.propertyName === "grid-template-rows") reveal();
    };
    group.addEventListener("transitionend", onTransitionEnd);
    return () => {
      observer.disconnect();
      group.removeEventListener("transitionend", onTransitionEnd);
    };
  }, [active, order, reduced]);

  function group(items: ModuleContribution[], className: string, actions?: ReactNode) {
    return (
      <div className={className}>
        <span className="shell-rail-mark" aria-hidden />
        {actions}
        {items.map((module) => (
          <ModuleButton
            key={module.id}
            module={module}
            current={module.id === active}
            currentRef={currentRef}
            overlay={overlay}
            onSelect={() => void openModule(module.id)}
          />
        ))}
      </div>
    );
  }

  return (
    <nav
      id={id}
      ref={rail}
      className="rail"
      aria-label={overlay ? "工作台导航" : "功能图标栏"}
      data-region="rail"
      data-expanded={expanded || undefined}
      data-overlay={overlay || undefined}
    >
      <div className="shell-rail-track">
        {!overlay && expanded && (
          <ContentButton
            variant="navigation"
            data-shell-rail-item=""
            aria-label={pinned ? "取消固定侧栏" : "固定侧栏"}
            onClick={onPin}
          >
            <span className="shell-nav-icon" aria-hidden>
              {pinned ? <PinOff /> : <Pin />}
            </span>
            <span className="shell-nav-label">{pinned ? "取消固定侧栏" : "固定侧栏"}</span>
          </ContentButton>
        )}
        {group(main, "hu-rail-scroll")}
        {group(system, "hu-rail-bottom", expanded && children)}
      </div>
    </nav>
  );
}
