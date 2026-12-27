import React, {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type ReactElement,
  type ReactNode,
} from "react";
import { Plus, SquareCheck } from "lucide-react";
import * as Tooltip from "@radix-ui/react-tooltip";
import * as RovingFocus from "@radix-ui/react-roving-focus";
import * as Switch from "@radix-ui/react-switch";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";
import { useCrossfadePaneActive } from "./CrossfadeSwitch.js";
import { overlayContainer, requestDialogClose } from "./host-ui.js";

const HasTooltipProvider = createContext(false);

/** One shared delay group: first hint waits; neighbouring hints appear immediately. */
export function ControlsProvider({ children }: { children: ReactNode }) {
  return (
    <HasTooltipProvider.Provider value>
      <Tooltip.Provider delayDuration={500} skipDelayDuration={300}>
        {children}
      </Tooltip.Provider>
    </HasTooltipProvider.Provider>
  );
}

export function Hint({
  label,
  children,
  side = "bottom",
  dismiss,
}: {
  label: ReactNode;
  children: ReactElement;
  side?: "top" | "right" | "bottom" | "left";
  dismiss?: "instant";
}) {
  const provided = useContext(HasTooltipProvider);
  const trigger = useRef<HTMLButtonElement>(null);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const content = (
    <Tooltip.Root
      onOpenChange={(open) => {
        if (open && trigger.current)
          setContainer(overlayContainer(trigger.current.ownerDocument.body, trigger.current));
      }}
    >
      <Tooltip.Trigger asChild ref={trigger}>
        {children}
      </Tooltip.Trigger>
      {container && (
        <Tooltip.Portal container={container}>
          <Tooltip.Content
            className="hu-tooltip"
            data-dismiss={dismiss}
            side={side}
            sideOffset={7}
            collisionPadding={10}
            onEscapeKeyDown={(event) => {
              if (
                event.defaultPrevented ||
                !(container instanceof HTMLDialogElement) ||
                !container.matches('dialog[open][data-variant="navigation"]')
              )
                return;
              if (!(event.target instanceof Element) || event.target.closest("dialog[open]") !== container) return;
              // The focused navigation item can open a hint. Route its Escape through the drawer's cancel handler.
              event.preventDefault();
              if (!event.isComposing && event.keyCode !== 229) requestDialogClose(container);
            }}
          >
            {label}
          </Tooltip.Content>
        </Tooltip.Portal>
      )}
    </Tooltip.Root>
  );
  return provided ? content : <ControlsProvider>{content}</ControlsProvider>;
}

type Icon = ElementType<{ size?: number; className?: string; "aria-hidden"?: boolean }>;
export interface SegmentedItem {
  id: string;
  label: ReactNode;
  icon?: Icon;
  disabled?: boolean;
}

/** Radix owns arrow/Home/End roving focus; Enter/Space activates the focused option. */
export function ChoiceSegmented({
  items,
  value,
  onChange,
  label = "视图选项",
  appearance,
}: {
  items: SegmentedItem[];
  value: string;
  onChange: (id: string) => void;
  label?: string;
  appearance?: "underline" | "navigation" | "stretch";
}) {
  const root = useRef<HTMLDivElement>(null);
  const paneActive = useCrossfadePaneActive();
  const [ready, setReady] = useState(false);
  const [indicator, setIndicator] = useState<{ x: number; width: number; baseWidth: number } | null>(null);
  const identity = items.map((item) => `${item.id}:${!!item.disabled}`).join("|");
  useLayoutEffect(() => {
    const element = root.current;
    if (!element || !paneActive) return;
    const update = () => {
      const active = element.querySelector<HTMLButtonElement>('[aria-selected="true"]');
      if (!active) {
        setIndicator(null);
        return;
      }
      if (element.scrollWidth > element.clientWidth) {
        const viewport = element.getBoundingClientRect();
        const bounds = active.getBoundingClientRect();
        if (bounds.left < viewport.left) element.scrollLeft += bounds.left - viewport.left;
        else if (bounds.right > viewport.right) element.scrollLeft += bounds.right - viewport.right;
      }
      const x = active.offsetLeft;
      const width = active.offsetWidth;
      if (!width) return;
      setIndicator((last) =>
        last?.x === x && last.width === width ? last : { x, width, baseWidth: last?.baseWidth ?? width },
      );
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    for (const child of element.querySelectorAll("button")) observer.observe(child);
    return () => observer.disconnect();
  }, [value, identity, paneActive, appearance]);

  const measured = indicator !== null;
  useLayoutEffect(() => {
    setReady(false);
    if (!paneActive || !measured) return;
    // Paint the measured position before enabling transitions, including when a retained pane becomes active again.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setReady(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [measured, paneActive]);

  const style: CSSProperties | undefined = indicator
    ? {
        width: indicator.baseWidth,
        transform: `translateX(${indicator.x}px) scaleX(${indicator.width / indicator.baseWidth})`,
      }
    : undefined;
  return (
    <RovingFocus.Root orientation="horizontal" loop asChild>
      <div
        ref={root}
        className={`hu-segmented ${appearance === "underline" || appearance === "navigation" ? "hu-segmented-underline" : "hu-segmented-alt"}${appearance === "navigation" ? " hu-module-local-tabs" : ""}`}
        data-segment-layout={appearance}
        role="tablist"
        aria-label={label}
        data-measured={measured ? "true" : undefined}
        data-indicator-ready={paneActive && ready ? "" : undefined}
      >
        {indicator && <span className="hu-segmented-indicator" style={style} aria-hidden="true" />}
        {items.map((item) => {
          const Icon = item.icon;
          const selected = value === item.id;
          return (
            <RovingFocus.Item key={item.id} focusable={!item.disabled} active={selected} asChild>
              <button
                type="button"
                role="tab"
                aria-selected={selected}
                className={selected ? "active" : ""}
                disabled={item.disabled}
                onClick={() => onChange(item.id)}
              >
                {Icon && <Icon className="hu-control-icon" aria-hidden />} {item.label}
              </button>
            </RovingFocus.Item>
          );
        })}
      </div>
    </RovingFocus.Root>
  );
}

function ProminentThumb({ checked }: { checked: boolean }) {
  const thumb = useRef<HTMLSpanElement>(null);
  const previous = useRef(checked);
  const { reduced } = useMotionPolicy();
  useLayoutEffect(() => {
    const changed = previous.current !== checked;
    previous.current = checked;
    if (!changed || reduced || !thumb.current?.animate) return;
    // Scale and the checked translation compose without changing the hit target.
    const animation = thumb.current.animate([{ scale: "1 1" }, { scale: "1.24 1" }, { scale: "1 1" }], {
      duration: MOTION_TOKENS.peer,
      easing: MOTION_TOKENS.easeOut,
    });
    return () => animation.cancel();
  }, [checked, reduced]);
  return <Switch.Thumb ref={thumb} />;
}

export function ChoiceSwitch({
  checked,
  onChange,
  label,
  disabled = false,
  prominent = false,
}: {
  prominent?: boolean;
  checked: boolean;
  onChange: (checked: boolean, trigger: HTMLButtonElement) => void;
  label: string;
  disabled?: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <Switch.Root
      ref={trigger}
      checked={!!checked}
      onCheckedChange={(next) => {
        if (trigger.current) onChange(next, trigger.current);
      }}
      aria-label={label}
      disabled={disabled}
      className="hu-switch"
      data-prominent={prominent || undefined}
    >
      {prominent ? <ProminentThumb checked={checked} /> : <Switch.Thumb />}
    </Switch.Root>
  );
}

export function RadioChoice({
  name,
  label,
  value,
  selected,
  onSelect,
  disabled,
  variant,
  style: _style,
  className: _className,
  ...data
}: {
  name: string;
  label: ReactNode;
  value: string;
  selected: string;
  onSelect(value: string): void;
  disabled?: boolean;
  variant?: "card" | "side-list";
  style?: never;
  className?: never;
  [attribute: `data-${string}`]: string | undefined;
}) {
  return (
    <label {...data} className="hu-radio-choice" data-choice={variant}>
      <input
        type="radio"
        disabled={disabled}
        name={name}
        value={value}
        checked={value === selected}
        onChange={() => onSelect(value)}
      />
      <span>{label}</span>
    </label>
  );
}

export function SelectionCheckbox({
  label,
  checked,
  disabled,
  onChange,
  variant,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange(checked: boolean): void;
  variant?: "native";
}) {
  if (variant === "native")
    return (
      <input
        className="hu-native-selection"
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
    );
  return (
    <label className="hu-selection-checkbox">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      {checked ? <SquareCheck size={15} aria-hidden /> : <Plus size={15} aria-hidden />}
    </label>
  );
}
