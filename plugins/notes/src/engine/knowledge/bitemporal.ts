import { errors } from "@huhu/contracts";

type ValidInterval = { validFrom: string | null; validTo: string | null };
type KnownInterval = { recordedAt: string; supersededAt?: string | null | undefined };

/** Interval comparisons are on instants, including inputs with different UTC offsets. */
export function validAt(value: ValidInterval, instant: string): boolean {
  const at = Date.parse(instant);
  return (
    (value.validFrom === null || Date.parse(value.validFrom) <= at) &&
    (value.validTo === null || at < Date.parse(value.validTo))
  );
}

export function knownAt(value: KnownInterval, instant: string): boolean {
  const at = Date.parse(instant);
  return Date.parse(value.recordedAt) <= at && (!value.supersededAt || at < Date.parse(value.supersededAt));
}

export function utcInterval(value: ValidInterval): ValidInterval {
  const validFrom = value.validFrom === null ? null : new Date(value.validFrom).toISOString();
  const validTo = value.validTo === null ? null : new Date(value.validTo).toISOString();
  if (validFrom && validTo && validFrom >= validTo) throw errors.invalidInput("生效时间必须早于失效时间");
  return { validFrom, validTo };
}
