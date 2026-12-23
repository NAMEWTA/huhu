import { parseTime, Time } from "@internationalized/date";
import { ChevronLeft, ChevronRight, Moon, RotateCcw, RotateCw, Clock3, Sunrise, Sun, Sunset } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { DateInput, DateSegment, I18nProvider, TimeField } from "react-aria-components";
import { ChoiceSwitch } from "./controls.js";
import { IconButton } from "./ui.js";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";

const lastMinute = 24 * 60 - 1;
const span = 4 * 60;
const limit = (minutes: number) => Math.min(lastMinute, Math.max(0, minutes));
const clock = (minutes: number) => new Time(Math.floor(minutes / 60), minutes % 60).toString().slice(0, 5);
const startOfScale = (minutes: number) => Math.max(0, Math.min(20, Math.floor(minutes / 60) - 2)) * 60;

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

// Four hours fill the ruler. Both the graduations and the sun use the same parabola.
const height = (x: number) => 19 + 42 * ((x - 140) / 120) ** 2;
const graduations = Array.from({ length: 97 }, (_, i) => {
  const x = 20 + i * 2.5;
  const size = i % 24 === 0 ? 9 : i % 6 === 0 ? 5 : 2.5;
  return `M${x} 70v-${size}M${x} ${height(x).toFixed(2)}v${size + 2}`;
}).join("");
const arc = "M8 69.82 Q140 -31.82 272 69.82";

function Horizon({ position, start }: { position: number; start: number }) {
  const id = useId();
  const x = 20 + 240 * position;
  const y = height(x);
  return (
    <svg viewBox="0 0 280 90" aria-hidden className="hu-arc-horizon">
      <defs>
        <linearGradient id={id + "-sky"}>
          <stop stopColor="var(--tag-2)" stopOpacity="0" />
          <stop offset=".22" stopColor="var(--tag-2)" />
          <stop offset=".46" stopColor="var(--arc-gold)" />
          <stop offset=".62" stopColor="var(--arc-pink)" />
          <stop offset=".85" stopColor="var(--tag-4)" />
          <stop offset="1" stopColor="var(--tag-4)" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={id + "-light"}>
          <stop stopColor="var(--glint-center)" />
          <stop offset=".18" stopColor="var(--arc-gold)" />
          <stop offset=".46" stopColor="var(--tag-1)" stopOpacity=".48" />
          <stop offset="1" stopColor="var(--tag-2)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={graduations} stroke="currentColor" opacity=".28" strokeWidth=".6" />
      <path d={arc} className="hu-arc-orbit" fill="none" stroke={`url(#${id}-sky)`} strokeWidth="1.3" />
      <g className="hu-arc-sun" style={{ transform: `translate(${x}px, ${y}px)` }}>
        <path d={`M0 0V${70 - y}`} stroke="var(--tag-1)" strokeDasharray="1 2" />
        <circle cy={70 - y} r="1.6" fill="var(--tag-1)" />
        <g className="hu-arc-flare">
          <ellipse rx="102" ry="60" fill={`url(#${id}-light)`} opacity=".48" />
          <circle r="37" fill={`url(#${id}-light)`} />
          <ellipse rx="56" ry="6" fill={`url(#${id}-light)`} />
          <circle
            r="15"
            fill="none"
            stroke="var(--arc-gold)"
            opacity=".32"
            strokeDasharray=".35 1.25"
            strokeWidth="10"
          />
          <circle r="10" fill="none" stroke="var(--glint-center)" opacity=".42" strokeWidth=".6" />
        </g>
        <circle r="6" stroke="var(--arc-gold)" fill="var(--glint-center)" />
      </g>
      {[0, 1, 2, 3, 4].map((i) => (
        <text key={i} x={20 + i * 60} y="86" fill="var(--muted)" textAnchor="middle">
          {start === 1200 && i === 4 ? "23:59" : clock(start + i * 60).slice(0, 2)}
        </text>
      ))}
    </svg>
  );
}

interface TimeArcProps {
  label: string;
  /** A local 24-hour clock value (HH:mm). Date and time zone belong to the calling field. */
  value: string | null;
  onChange(value: string): void;
  disabled?: boolean;
}

export function TimeArc({ label, value, onChange, disabled = false }: TimeArcProps) {
  const time = value ? parseTime(value) : null;
  const minutes = time ? time.hour * 60 + time.minute : 9 * 60;
  const [start, setStart] = useState(() => startOfScale(minutes));
  const [snap, setSnap] = useState(true);
  const end = limit(start + span);
  // Never move the scale out from under a drag. Reframe only after leaving it.
  if (minutes < start || minutes > end) setStart(startOfScale(minutes));
  const [last, setLast] = useState({ minutes, backward: false });
  if (minutes !== last.minutes) setLast({ minutes, backward: minutes < last.minutes });
  const [Icon, period] =
    minutes < 360 || minutes >= 1140
      ? ([Moon, "夜间"] as const)
      : minutes < 720
        ? ([Sunrise, "上午"] as const)
        : minutes < 1020
          ? ([Sun, "下午"] as const)
          : ([Sunset, "傍晚"] as const);
  const select = (next: number) => {
    const result = clock(limit(next));
    if (result !== value) onChange(result);
  };
  const shortcuts = [
    { icon: RotateCcw, title: "提前 15 分", caption: "−15 分", target: minutes - 15 },
    { icon: Clock3, title: "整点", caption: "整点", target: Math.floor(minutes / 60) * 60 },
    { icon: RotateCw, title: "推后 15 分", caption: "+15 分", target: minutes + 15 },
  ];

  return (
    <div className="hu-time-arc" data-snap={snap} data-empty={!time || undefined} data-disabled={disabled || undefined}>
      <div className="hu-arc-heading">
        <Icon size={17} aria-hidden />
        <strong>{time ? period : "选择时刻"}</strong>
        <span className="hu-arc-pulse" aria-hidden>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <i key={i} />
          ))}
        </span>
        <span>{snap ? "5 分钟" : "1 分钟"}</span>
        <ChoiceSwitch label="按 5 分钟吸附" checked={snap} onChange={setSnap} disabled={disabled} />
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
                        : [...text].map((digit, i) => <Digit key={i} digit={digit} backward={last.backward} />)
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
        <Horizon position={(minutes - start) / (end - start)} start={start} />
        <input
          type="range"
          min={start}
          max={end}
          value={minutes}
          aria-label={`${label}滑尺`}
          aria-valuetext={value ?? "未设置"}
          disabled={disabled}
          data-popover-focus=""
          onClick={() => {
            if (!time) select(minutes);
          }}
          onChange={(event) => {
            const next = event.currentTarget.valueAsNumber;
            select(snap ? Math.round(next / 5) * 5 : next);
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
