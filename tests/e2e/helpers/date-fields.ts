import { expect, type Locator } from "@playwright/test";

export const dateSegment = (field: Locator, part: string) => field.locator(`[data-segment="${part}"]`);
export const calendarTrigger = (field: Locator) => field.locator("[data-date-trigger]");

function dateParts(value: string) {
  const [year, month, day, hour, minute] = value.split(/[-T:]/);
  return Object.entries({ year, month, day, hour, minute }).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  );
}

async function fillSegments(field: Locator, parts: [string, string][]) {
  for (const [part, value] of parts) {
    const segment = dateSegment(field, part);
    await segment.focus();
    await segment.pressSequentially(value);
  }
  await dateSegment(field, parts[parts.length - 1]![0]).blur();
}

export function fillDate(field: Locator, value: string) {
  return fillSegments(field, dateParts(value));
}

export function fillTime(field: Locator, value: string) {
  const [hour, minute] = value.split(":");
  return fillSegments(field, [
    ["hour", hour!],
    ["minute", minute!],
  ]);
}

export async function expectDate(field: Locator, value: string) {
  for (const [part, number] of dateParts(value)) {
    await expect(dateSegment(field, part)).toHaveAttribute("aria-valuenow", String(Number(number)));
  }
}

export async function expectTime(field: Locator, value: string) {
  const [hour, minute] = value.split(":").map(Number);
  await expect(dateSegment(field, "hour")).toHaveAttribute("aria-valuenow", String(hour));
  await expect(dateSegment(field, "minute")).toHaveAttribute("aria-valuenow", String(minute));
}

export async function chooseLaterOccurrence(calendar: Locator) {
  await expect(calendar.getByRole("radio")).toHaveCount(2);
  await expect(calendar.locator("label").filter({ hasText: "较早（第一次）" })).toBeVisible();
  const later = calendar.getByRole("radio", { name: "较晚（第二次）", exact: true });
  await expect(later).not.toBeChecked();
  await calendar.locator("label").filter({ hasText: "较晚（第二次）" }).click();
  await expect(later).toBeChecked();
  await calendar.getByRole("button", { name: "完成" }).click();
  await expect(calendar).toBeHidden();
}
