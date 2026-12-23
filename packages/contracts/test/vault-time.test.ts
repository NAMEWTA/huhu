import { expect, test } from "vitest";
import { formatVaultInstant, isLaterDstOverlap, isValidVaultTimeZone } from "@huhu/contracts/vault-time";

const taipei = "Asia/Taipei";
const newYork = "America/New_York";

test("夏令时回拨只标记同一壁钟时刻的较晚一次，包括半小时回拨", () => {
  expect(isLaterDstOverlap("2026-11-01T05:30:00Z", newYork)).toBe(false);
  expect(isLaterDstOverlap("2026-11-01T06:30:00Z", newYork)).toBe(true);
  expect(isLaterDstOverlap("2026-04-04T15:15:00Z", "Australia/Lord_Howe")).toBe(true);
  expect(isLaterDstOverlap("2026-11-01T01:30:00", newYork)).toBe(false);
  expect(isLaterDstOverlap("2026-11-01T06:30:00Z", null)).toBe(false);
});

test("同一时刻按库区日界与年界显示，编辑态带年份，午夜使用 00", () => {
  const now = Date.parse("2025-12-31T16:00:00Z");
  const instant = "2026-12-16T11:09:07Z";
  expect(formatVaultInstant(instant, taipei, { now })).toBe("12月16日 19:09");
  expect(formatVaultInstant(new Date(instant), taipei, { now, includeYear: true, seconds: true })).toBe(
    "2026年12月16日 19:09:07",
  );
  expect(formatVaultInstant(instant, newYork, { now })).toBe("2026年12月16日 06:09");
  expect(formatVaultInstant(now, taipei, { now })).toBe("1月1日 00:00");
  expect(formatVaultInstant("2026-01-01T00:00:00+08:00", newYork, { now })).toBe("12月31日 11:00");
  expect(formatVaultInstant(0, "UTC", { now })).toBe("1970年1月1日 00:00");
});

test("未设置、无效库区和不确定时刻有独立文案，不推测设备区或转换纯日期", () => {
  expect(formatVaultInstant(null, taipei)).toBe("未设置");
  expect(isValidVaultTimeZone("Invalid/Zone")).toBe(false);
  for (const zone of [null, undefined, "", "Invalid/Zone"]) {
    expect(formatVaultInstant("2026-12-16T11:09:00Z", zone)).toBe("时间暂不可用");
  }
  for (const value of ["2026-12-16", "2026-12-16T11:09:00", "2026-02-30T11:09:00Z", NaN, new Date(NaN)]) {
    expect(formatVaultInstant(value, taipei)).toBe("时间暂不可用");
  }
});
