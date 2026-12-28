import { parseTime, Time } from "@internationalized/date";
import { ChevronLeft, ChevronRight, Moon, RotateCcw, RotateCw, Clock3, Sunrise, Sun, Sunset } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { DateInput, DateSegment, I18nProvider, TimeField } from "react-aria-components";
import { timeArcPaint } from "../themes/time-arc-palette.js";
import { ChoiceSwitch } from "./controls.js";
import { IconButton } from "./ui.js";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";

const dayMinutes = 24 * 60;
const lastMinute = dayMinutes - 1;
const limit = (minutes: number) => Math.min(lastMinute, Math.max(0, minutes));
const clock = (minutes: number) => new Time(Math.floor(minutes / 60), minutes % 60).toString().slice(0, 5);
const positionOf = (minute: number) => (minute === lastMinute ? 1 : minute / dayMinutes);
const fraction = (value: number) => Math.max(0, Math.min(1, value));
const snapMinute = (minute: number, snap: boolean) => limit(Math.round(minute / (snap ? 5 : 1)) * (snap ? 5 : 1));

type Preview = { source: string; minute: number; position: number };
type Gesture = Preview & { id: number; target: HTMLElement; native: boolean };

// Continuous pointer events can leave the controlled clock one frame behind.
// This snapshot belongs only to this dial. The parent still receives a value
// on release, and never subscribes to the intermediate pointer positions.
function createDialPreview() {
  let snapshot: Preview | null = null;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    publish(next: Preview | null) {
      if (
        snapshot === next ||
        (next &&
          snapshot?.source === next.source &&
          snapshot.minute === next.minute &&
          snapshot.position === next.position)
      )
        return;
      snapshot = next;
      for (const listener of listeners) listener();
    },
  };
}

function releaseCapture(gesture: Gesture | null) {
  if (gesture?.target.hasPointerCapture?.(gesture.id)) gesture.target.releasePointerCapture(gesture.id);
}

function Digit({ digit, backward }: { digit: string; backward: boolean }) {
  const previous = useRef(digit);
  const strip = useRef<HTMLSpanElement>(null);
  const { reduced } = useMotionPolicy();
  useLayoutEffect(() => {
    const node = strip.current;
    const old = previous.current;
    previous.current = digit;
    if (!node?.animate || old === digit || reduced) return;
    node.dataset.previous = old;
    const slide = node.animate([{ transform: `translateY(${backward ? "-100%" : "100%"})` }, { transform: "none" }], {
      duration: MOTION_TOKENS.enter,
      easing: "ease-out",
    });
    return () => slide.cancel();
  }, [digit, backward, reduced]);
  return (
    <span className="hu-arc-digit">
      <span ref={strip} data-backward={backward || undefined}>
        {digit}
      </span>
    </span>
  );
}

// The fixed day ruler represents equal hours, not equal distance along the arc.
const arcX = (t: number) => 20 + t * 240;
const arcY = (t: number) => 61 - 42 * Math.sin(Math.PI * t);
// A whole horizontal day with the layered 217-ray crown and 97 ruler ticks
// from B2. Build paths once; moving the point never rebuilds the geometry.
const orbitSamples = Array.from({ length: 217 }, (_, i) => {
  const t = i / 216;
  return {
    x: arcX(t).toFixed(2),
    y: arcY(t).toFixed(2),
    ray: ((i % 9 === 0 ? 10.1 : 5.5) * (0.3 + 0.7 * Math.sin(Math.PI * t))).toFixed(2),
  };
});
const arc = orbitSamples.map(({ x, y }, i) => `${i ? "L" : "M"}${x} ${y}`).join("");
const rays = orbitSamples.map(({ x, y, ray }) => `M${x} ${y}v${ray}`).join("");
const ticks = Array.from({ length: 97 }, (_, i) => `M${arcX(i / 96)} 70v-${i % 24 === 0 ? 10 : i % 4 === 0 ? 6 : 2.5}`);
const hourTicks = ticks.filter((_, i) => i % 4 === 0).join("");
const quarterTicks = ticks.filter((_, i) => i % 4 !== 0).join("");

function Horizon({ position, night }: { position: number; night: boolean }) {
  const id = useId();
  const x = arcX(position);
  const y = arcY(position);
  return (
    <svg viewBox="0 0 280 90" aria-hidden className="hu-arc-horizon">
      <defs>
        <linearGradient id={id + "-sky"}>
          <stop stopColor="var(--arc-spectrum-start)" stopOpacity=".38" />
          <stop offset=".16" stopColor="var(--arc-spectrum-orchid)" />
          <stop offset=".32" stopColor="var(--arc-spectrum-dawn)" />
          <stop offset=".5" stopColor="var(--arc-spectrum-noon)" />
          <stop offset=".65" stopColor="var(--arc-spectrum-dusk)" />
          <stop offset=".82" stopColor="var(--arc-spectrum-mist)" />
          <stop offset="1" stopColor="var(--arc-spectrum-end)" stopOpacity=".32" />
        </linearGradient>
        <radialGradient id={id + "-light"}>
          <stop stopColor="var(--arc-light)" />
          <stop offset=".18" stopColor="var(--arc-gold)" />
          <stop offset=".46" stopColor="var(--arc-phase)" stopOpacity=".48" />
          <stop offset="1" stopColor="var(--arc-phase)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={rays} stroke={`url(#${id}-sky)`} opacity=".28" strokeWidth=".5" />
      <path
        d={arc}
        className="hu-arc-bloom-line"
        fill="none"
        stroke={`url(#${id}-sky)`}
        strokeWidth="3.4"
        opacity=".55"
      />
      <path d={quarterTicks} stroke="currentColor" opacity=".32" strokeWidth=".65" />
      <path d={hourTicks} stroke="currentColor" opacity=".72" strokeWidth=".85" />
      <path d={arc} className="hu-arc-orbit" fill="none" stroke={`url(#${id}-sky)`} strokeWidth="1.3" />
      <g className="hu-arc-sun" style={{ transform: `translate(${x}px, ${y}px)` }}>
        <path d={`M0 0V${70 - y}`} stroke="var(--arc-phase)" strokeDasharray="1 2" />
        <circle cy={70 - y} r="1.6" fill="var(--arc-phase)" />
        <g className="hu-arc-flare">
          <ellipse rx="102" ry="60" fill={`url(#${id}-light)`} opacity=".48" />
          <circle r="37" fill={`url(#${id}-light)`} />
          <ellipse rx="38" ry="4" fill={`url(#${id}-light)`} opacity=".48" />
          <circle
            r="15"
            fill="none"
            stroke="var(--arc-gold)"
            opacity=".32"
            strokeDasharray=".35 1.25"
            strokeWidth="10"
          />
          <circle r="10" fill="none" stroke="var(--arc-light)" opacity=".42" strokeWidth=".6" />
        </g>
        {night ? (
          <g className="hu-arc-moon">
            <circle r="8.5" stroke="none" fill="var(--arc-dome)" fillOpacity=".62" />
            <path d="M5 5A8 8 0 0 1 -4 -7A7 7 0 1 0 5 5Z" />
            <path d="M5 -8l1.1 3.4L9 -3.5l-2.9 1.1L5 1l-1.1-3.4L1 -3.5l2.9-1.1Z" />
          </g>
        ) : (
          <circle r="6" stroke="var(--arc-gold)" fill="var(--arc-light)" />
        )}
      </g>
      {["00", "06", "12", "18", "24"].map((hour, i) => (
        <text key={hour} x={arcX(i / 4)} y="86" fill="var(--arc-soft)" textAnchor="middle">
          {hour}
        </text>
      ))}
    </svg>
  );
}

interface TimeArcProps {
  label: string;
  /** A local 24-hour clock value (HH:mm). Date and time zone belong to the calling field. */
  value: string | null;
  /** Date/zone/field identity, if the parent owns more than a local clock value. */
  interactionSource?: string | undefined;
  onChange(value: string): void;
  disabled?: boolean;
}

export function TimeArc({ label, value, interactionSource, onChange, disabled = false }: TimeArcProps) {
  const source = JSON.stringify([value, interactionSource ?? null]);
  const [snap, setSnap] = useState(true);
  const [dial] = useState(createDialPreview);
  const preview = useSyncExternalStore(dial.subscribe, dial.getSnapshot, dial.getSnapshot);
  const [adjusting, setAdjusting] = useState(false);
  const drag = useRef<Gesture | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { reduced } = useMotionPolicy();
  const livePreview = !disabled && preview?.source === source ? preview : null;
  const display = livePreview ? clock(livePreview.minute) : value;
  const time = display ? parseTime(display) : null;
  const minutes = time ? time.hour * 60 + time.minute : 9 * 60;
  const [last, setLast] = useState({ minutes, backward: false });
  if (minutes !== last.minutes) setLast({ minutes, backward: minutes < last.minutes });
  const [Icon, period, phase] =
    minutes < 360 || minutes >= 1140
      ? ([Moon, "夜间", "night"] as const)
      : minutes < 720
        ? ([Sunrise, "上午", "morning"] as const)
        : minutes < 1020
          ? ([Sun, "下午", "day"] as const)
          : ([Sunset, "傍晚", "evening"] as const);

  function markActivity() {
    clearTimeout(idle.current);
    if (reduced) {
      if (adjusting) setAdjusting(false);
      return;
    }
    if (!adjusting) setAdjusting(true);
    idle.current = setTimeout(() => setAdjusting(false), 850);
  }

  function cancelDrag(id?: number) {
    const current = drag.current;
    if (!current || (id !== undefined && current.id !== id)) return;
    drag.current = null;
    releaseCapture(current);
    dial.publish(null);
  }

  // The parent owns the actual field. A replacement/disabled value invalidates
  // a gesture rather than restoring the earlier value over the new source.
  useLayoutEffect(() => {
    const current = drag.current;
    if (!current || (!disabled && current.source === source)) return;
    drag.current = null;
    releaseCapture(current);
    dial.publish(null);
  }, [dial, disabled, source]);
  useLayoutEffect(
    () => () => {
      const current = drag.current;
      drag.current = null;
      releaseCapture(current);
      clearTimeout(idle.current);
    },
    [],
  );

  function select(next: number) {
    if (disabled || !Number.isFinite(next)) return;
    cancelDrag();
    const result = clock(limit(next));
    if (result !== value) {
      onChange(result);
      markActivity();
    }
  }

  function showPreview(current: Gesture, minute: number, position: number) {
    current.minute = minute;
    current.position = position;
    dial.publish({ source: current.source, minute, position });
    markActivity();
  }

  function point(event: PointerEvent<HTMLInputElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (width <= 0) return undefined;
    return fraction((event.clientX - left) / width);
  }

  function move(event: PointerEvent<HTMLInputElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId || current.native) return;
    if (disabled || current.source !== source) return cancelDrag(current.id);
    const position = point(event);
    if (position === undefined) return cancelDrag(current.id);
    showPreview(current, snapMinute(position * dayMinutes, snap), position);
  }

  function startDrag(event: PointerEvent<HTMLInputElement>) {
    if (disabled || drag.current || event.button !== 0 || !event.isPrimary) return;
    const native = window.matchMedia?.("(forced-colors: active)")?.matches === true;
    const target = event.currentTarget;
    if (!target.setPointerCapture) {
      event.preventDefault();
      return;
    }
    // Do not send intermediate values to DateFields. Native high-contrast
    // interaction still uses range input events.
    try {
      target.setPointerCapture(event.pointerId);
    } catch {
      event.preventDefault();
      return;
    }
    drag.current = { id: event.pointerId, target, native, source, minute: minutes, position: positionOf(minutes) };
    if (!native) {
      event.preventDefault();
      target.focus({ preventScroll: true });
      move(event);
    }
  }

  function finish(event: PointerEvent<HTMLInputElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    if (!current.native) move(event);
    if (drag.current !== current) return;
    if (disabled || current.source !== source) return cancelDrag(current.id);
    const minute = current.minute;
    cancelDrag(current.id);
    select(minute);
  }
  const shortcuts = [
    { icon: RotateCcw, title: "提前 15 分", caption: "−15 分", target: minutes - 15 },
    { icon: Clock3, title: "整点", caption: "整点", target: Math.floor(minutes / 60) * 60 },
    { icon: RotateCw, title: "推后 15 分", caption: "+15 分", target: minutes + 15 },
  ];

  return (
    <div
      className="hu-time-arc"
      style={timeArcPaint[phase]}
      data-snap={snap}
      data-empty={!time || undefined}
      data-disabled={disabled || undefined}
      data-phase={phase}
      data-dragging={!!livePreview || undefined}
      data-adjusting={!reduced && (adjusting || !!livePreview) ? "" : undefined}
    >
      <div className="hu-arc-heading">
        <Icon size={17} aria-hidden />
        <strong>{time ? period : "选择时刻"}</strong>
        <span className="hu-arc-pulse" aria-hidden>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <i key={i} />
          ))}
        </span>
        <span>{snap ? "5 分钟" : "1 分钟"}</span>
        <ChoiceSwitch
          label="按 5 分钟吸附"
          checked={snap}
          onChange={(next) => {
            cancelDrag();
            setSnap(next);
          }}
          disabled={disabled}
        />
      </div>
      <div className="hu-arc-readout">
        <I18nProvider locale="zh-CN">
          <TimeField
            aria-label={label}
            hourCycle={24}
            value={time}
            onChange={(next) => {
              if (next) select(next.hour * 60 + next.minute);
            }}
            isDisabled={disabled}
            validationBehavior="aria"
          >
            <DateInput className="hu-date-segments">
              {(part) =>
                part.type === "literal" ? (
                  <span aria-hidden>{part.text}</span>
                ) : (
                  <DateSegment className="hu-date-segment" segment={part} data-segment={part.type}>
                    {({ isFocused, isPlaceholder, text }) =>
                      isFocused || isPlaceholder
                        ? text
                        : [...(part.type === "hour" ? text.padStart(2, "0") : text)].map((digit, i) => (
                            <Digit key={i} digit={digit} backward={last.backward} />
                          ))
                    }
                  </DateSegment>
                )
              }
            </DateInput>
          </TimeField>
        </I18nProvider>
        <IconButton
          icon={ChevronLeft}
          label="提前一小时"
          disabled={disabled || minutes < 60}
          onClick={() => select(minutes - 60)}
        />
        <IconButton
          icon={ChevronRight}
          label="推后一小时"
          disabled={disabled || minutes > lastMinute - 60}
          onClick={() => select(minutes + 60)}
        />
      </div>
      <div className="hu-arc-dial">
        <Horizon position={livePreview?.position ?? positionOf(minutes)} night={phase === "night"} />
        <input
          type="range"
          dir="ltr"
          onPointerDown={startDrag}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={(event) => cancelDrag(event.pointerId)}
          onLostPointerCapture={(event) => cancelDrag(event.pointerId)}
          min={0}
          max={lastMinute}
          step={1}
          value={minutes}
          aria-label={label + "滑尺"}
          aria-valuetext={display ?? "未设置"}
          disabled={disabled}
          data-popover-focus=""
          onChange={(event) => {
            const minute = snapMinute(event.currentTarget.valueAsNumber, snap);
            if (!Number.isFinite(minute) || disabled) return;
            const current = drag.current;
            if (!current) select(minute);
            else if (current.source !== source) cancelDrag(current.id);
            else if (current.native) showPreview(current, minute, positionOf(minute));
          }}
          onKeyDown={(event) => {
            const keys: Record<string, number> = {
              ArrowLeft: minutes - 1,
              ArrowDown: minutes - 1,
              ArrowRight: minutes + 1,
              ArrowUp: minutes + 1,
              PageUp: minutes + 60,
              PageDown: minutes - 60,
              Home: 0,
              End: lastMinute,
            };
            const next = keys[event.key];
            if (next === undefined) return;
            event.preventDefault();
            select(next);
          }}
        />
      </div>
      <div className="hu-arc-shortcuts">
        {shortcuts.map(({ icon: Shortcut, title, caption, target }) => (
          <button
            type="button"
            key={title}
            aria-label={`${title} ${target < 0 || target > lastMinute ? "超出当天" : clock(target)}`}
            disabled={disabled || target < 0 || target > lastMinute}
            onClick={() => select(target)}
          >
            <Shortcut aria-hidden size={14} />
            <span>
              {caption}
              <strong>{target < 0 || target > lastMinute ? "—" : clock(target)}</strong>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
