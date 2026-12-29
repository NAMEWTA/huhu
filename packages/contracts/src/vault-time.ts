import { z } from "zod";

const absolute = z.iso.datetime({ offset: true });
const formatters = new Map<string, Intl.DateTimeFormat>();

export function isAbsoluteInstant(value: string) {
  return absolute.safeParse(value).success;
}

function vaultFormatter(zone: string | null | undefined) {
  if (!zone) return null;
  const cached = formatters.get(zone);
  if (cached) return cached;
  try {
    const formatter = new Intl.DateTimeFormat("zh-CN", {
      timeZone: zone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(zone, formatter);
    return formatter;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

export function isValidVaultTimeZone(zone: string | null | undefined): zone is string {
  return vaultFormatter(zone) !== null;
}

export interface VaultInstantOptions {
  /** 编辑、授权边界始终带年份。 */
  includeYear?: boolean;
  seconds?: boolean;
  /** 列表可共用同一个对照时刻（毫秒）。 */
  now?: number;
}

type VaultInstantValue = string | number | Date | null | undefined;

function formatVaultInstantWithReferenceYear(
  value: VaultInstantValue,
  zone: string | null | undefined,
  includeYear: boolean | undefined,
  seconds: boolean | undefined,
  referenceYear: (formatter: Intl.DateTimeFormat) => string | undefined,
): string {
  if (value == null || value === "") return "未设置";
  const formatter = vaultFormatter(zone);
  if (!formatter || (typeof value === "string" && !isAbsoluteInstant(value))) return "时间暂不可用";
  const instant = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(instant.getTime())) return "时间暂不可用";
  const parts = formatter.formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)!.value;
  const year = part("year");
  const showYear = includeYear || year !== referenceYear(formatter);
  return `${showYear ? year + "年" : ""}${part("month")}月${part("day")}日 ${part("hour")}:${part("minute")}${seconds ? ":" + part("second") : ""}`;
}

/** 只接收绝对时刻，避免把纯日期或无时区的壁钟时间当成设备本地时间。 */
export function formatVaultInstant(
  value: VaultInstantValue,
  zone: string | null | undefined,
  { includeYear, seconds, now = Date.now() }: VaultInstantOptions = {},
): string {
  return formatVaultInstantWithReferenceYear(
    value,
    zone,
    includeYear,
    seconds,
    (formatter) => formatter.formatToParts(now).find((item) => item.type === "year")?.value,
  );
}

/** 列表的一次渲染共享参考时刻；每行仍独立校验和格式化，下一次渲染应创建新实例。 */
export function createVaultInstantFormatter(
  zone: string | null | undefined,
  { includeYear, seconds, now = Date.now() }: VaultInstantOptions = {},
): (value: VaultInstantValue) => string {
  let reference: { year: string | undefined } | undefined;
  return (value) =>
    formatVaultInstantWithReferenceYear(value, zone, includeYear, seconds, (formatter) => {
      reference ??= { year: formatter.formatToParts(now).find((item) => item.type === "year")?.value };
      return reference.year;
    });
}

export function createWallClock(zone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    calendar: "gregory",
    numberingSystem: "latn",
    era: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
    hourCycle: "h23",
  });
  // The iso8601 formatter can omit the era even when requested. Compare the
  // Gregorian era with a known instant, independent of the runtime's spelling.
  const commonEra = formatter.formatToParts(0).find((part) => part.type === "era")?.value;
  return (milliseconds: number) => {
    const parts = Object.fromEntries(formatter.formatToParts(milliseconds).map(({ type, value }) => [type, value]));
    // Intl uses years of the era, whereas ISO uses year zero and signed expanded years.
    const year = Number(parts["year"]);
    const isoYear = parts["era"] === commonEra ? year : 1 - year;
    const prefix =
      isoYear < 0 || isoYear > 9999
        ? (isoYear < 0 ? "-" : "+") + String(Math.abs(isoYear)).padStart(6, "0")
        : String(isoYear).padStart(4, "0");
    return `${prefix}-${parts["month"]}-${parts["day"]}T${parts["hour"]}:${parts["minute"]}:${parts["second"]}.${parts["fractionalSecond"]}`;
  };
}

/** Interpret an ISO wall time encoded on the UTC calendar, in earliest-first order. */
export function matchingClockTimes(reading: number, clock: (point: number) => string) {
  const day = 86_400_000;
  const target = new Date(reading).toISOString().slice(0, -1);
  const offsets = new Set(
    [reading - day, reading, reading + day].map((point) => Date.parse(`${clock(point)}Z`) - point),
  );
  return [...offsets]
    .map((offset) => reading - offset)
    .filter((point) => clock(point) === target)
    .sort((a, b) => a - b);
}

/** 重复提醒按第一次出现排期。用同一日历时刻的全部候选判定是否会丢失选择。 */
export function isLaterDstOverlap(value: string | null | undefined, zone: string | null | undefined): boolean {
  if (!value || !isAbsoluteInstant(value) || !isValidVaultTimeZone(zone)) return false;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return false;
  const clock = createWallClock(zone);
  const reading = Date.parse(`${clock(ms)}Z`);
  if (!Number.isFinite(reading)) return false;
  return matchingClockTimes(reading, clock).indexOf(ms) > 0;
}
