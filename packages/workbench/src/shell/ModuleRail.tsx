import { Hint, MOTION_TOKENS, useMotionPolicy, type MenuAction } from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import { useLayoutEffect, useRef, type RefObject } from "react";
import type { ModuleContribution } from "../contributions.js";
import type { UiState } from "../state/ui-store.js";
import { AppMenuButton } from "./AppMenuButton.js";

const noBadge = () => null;

export function ModuleButton({
  module,
  current,
  currentRef,
  drawer = false,
  onSelect,
}: {
  module: ModuleContribution;
  current: boolean;
  currentRef?: RefObject<HTMLButtonElement | null>;
  drawer?: boolean;
  onSelect(button: HTMLButtonElement): void;
}) {
  // 钩子随模块独立挂载，插件启停不会改变外壳的钩子顺序。
  const useBadge = module.badge ?? noBadge;
  const count = useBadge();
  const badge = count && count > 0 ? (module.id === "mail" ? `${count} 封未读` : `${count} 项待处理`) : "";
  const trigger = (
    <ContentButton
      ref={current ? currentRef : undefined}
      variant="navigation"
      data-press={drawer || undefined}
      data-shell-rail-item={drawer ? undefined : ""}
      data-testid={drawer ? `drawer-module-${module.id}` : undefined}
      data-module-id={module.id}
      aria-label={module.title}
      aria-description={badge || undefined}
      aria-current={current ? "page" : undefined}
      onClick={(event) => onSelect(event.currentTarget)}
    >
      <span className="shell-nav-icon" aria-hidden>
        {module.icon}
        {!drawer && badge && <span className="shell-rail-dot" />}
      </span>
      {drawer && <span className="shell-nav-label">{module.title}</span>}
      {drawer && badge && <small>{badge}</small>}
    </ContentButton>
  );
  return drawer ? (
    trigger
  ) : (
    <Hint label={<span data-rail-tip="">{badge ? `${module.title} · ${badge}` : module.title}</span>} side="right" dismiss="instant">
      {trigger}
    </Hint>
  );
}

export function ModuleRail({
  main,
  system,
  active,
  openModule,
  menuItems,
  navigation,
}: {
  main: ModuleContribution[];
  system: ModuleContribution[];
  active: string | null;
  openModule: UiState["openModule"];
  menuItems: readonly MenuAction[];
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
      if (!moved || reduced || !height || typeof mark.animate !== "function") return;
      motion.current?.cancel();
      const near = from?.group === group && Math.abs(delta) <= height * 4;
      const offset = near ? delta : Math.sign(delta) * 6;
      motion.current = mark.animate(
        [
          { transform: `translateY(${offset}px)`, opacity: near ? 1 : 0.35 },
          { transform: "none", opacity: 1 },
        ],
        {
          duration: near ? MOTION_TOKENS.move : MOTION_TOKENS.enter,
          easing: MOTION_TOKENS.easeOut,
        },
      );
    };
    if (reduced) motion.current?.cancel();
    if (typeof ResizeObserver === "undefined") {
      reveal();
      return;
    }
    const observer = new ResizeObserver(reveal);
    observer.observe(group);
    observer.observe(button);
    return () => observer.disconnect();
  }, [active, order, reduced]);

  function group(items: ModuleContribution[], className: string) {
    return (
      <div className={className}>
        <span className="shell-rail-mark" aria-hidden />
        {items.map((module) => (
          <ModuleButton
            key={module.id}
            module={module}
            current={module.id === active}
            onSelect={(button) => {
              const box = button.getBoundingClientRect();
              void openModule(module.id, { origin: { x: box.left + box.width / 2, y: box.top + box.height / 2 } });
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <nav ref={rail} className="rail" aria-label="功能图标栏" data-region="rail">
      <AppMenuButton rail items={menuItems} />
      {group(main, "hu-rail-scroll")}
      {group(system, "hu-rail-bottom")}
    </nav>
  );
}
