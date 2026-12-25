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

/** 检测给定绝对时刻是否落入资料库时区夏令时回拨重叠时段的「较晚一次」。 */
export function isLaterDstOverlap(value: string | null | undefined, zone: string | null | undefined): boolean {
  if (!value || !isAbsoluteInstant(value)) return false;
  const formatter = vaultFormatter(zone);
  if (!formatter) return false;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return false;
  const wallClock = (timestamp: number) => {
    const parts = formatter.formatToParts(timestamp);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)!.value;
    return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`;
  };
  const target = wallClock(ms);
  return wallClock(ms - 3_600_000) === target || wallClock(ms - 1_800_000) === target;
}
