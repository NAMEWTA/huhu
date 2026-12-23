import {
  parseAbsolute,
  parseDate,
  parseDateTime,
  toCalendarDateTime,
  toZoned,
  type CalendarDate,
  type CalendarDateTime,
  type ZonedDateTime,
} from "@internationalized/date";
import type { HostDateField } from "./host-ui.js";

export type HostDateTime = Exclude<HostDateField, { kind: "date" }>;
export type Occurrence = "earlier" | "later";

type WallTime =
  | { kind: "unique"; instant: ZonedDateTime }
  | { kind: "overlap"; earlier: ZonedDateTime; later: ZonedDateTime }
  | { kind: "gap" };

export function resolveWallTime(wall: CalendarDateTime, zone: string): WallTime {
  const earlier = toZoned(wall, zone, "earlier");
  const later = toZoned(wall, zone, "later");
  if (earlier.compare(later) === 0) return { kind: "unique", instant: earlier };
  if (toCalendarDateTime(earlier).compare(wall) !== 0) return { kind: "gap" };
  return { kind: "overlap", earlier, later };
}

export function readHostDate(value: string | null): CalendarDate | null {
  return value ? parseDate(value) : null;
}

export function readHostDateTime(field: HostDateTime, zone: string) {
  if (field.value === null) return { wall: null, occurrence: undefined };
  if (field.kind === "local-date-time") {
    return { wall: parseDateTime(field.value.local), occurrence: field.value.disambiguation };
  }
  const instant = parseAbsolute(field.value, zone);
  const wall = toCalendarDateTime(instant);
  const resolved = resolveWallTime(wall, zone);
  const occurrence =
    resolved.kind === "overlap" ? (instant.offset === resolved.earlier.offset ? "earlier" : "later") : undefined;
  return { wall, occurrence } as const;
}

/** An unresolved clock edit stays in the picker until it can be committed. */
export function writeHostDateTime(
  field: HostDateTime,
  wall: CalendarDateTime | null,
  zone: string,
  occurrence?: Occurrence,
): HostDateTime | undefined {
  if (!wall) return { ...field, value: null };
  const previous = readHostDateTime(field, zone);
  if (previous.wall?.compare(wall) === 0 && previous.occurrence === occurrence) return field;
  const resolved = resolveWallTime(wall, zone);
  const instant =
    resolved.kind === "unique"
      ? resolved.instant
      : resolved.kind === "overlap" && occurrence
        ? resolved[occurrence]
        : null;
  if (!instant) return undefined;
  if (field.kind === "local-date-time") {
    const local =
      previous.wall?.compare(wall) === 0 && field.value
        ? field.value.local
        : (wall.toString() as `${string}T${string}`);
    return { ...field, value: { local, ...(occurrence && { disambiguation: occurrence }) } };
  }
  return { ...field, value: instant.toAbsoluteString() };
}
