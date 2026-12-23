export const noteTemplates = ["blank", "quick-note", "meeting", "project", "daily"] as const;
export type NoteTemplate = (typeof noteTemplates)[number];

export function noteTemplateInput(template: string) {
  return noteTemplates.some((key) => key === template) ? { template } : { templatePath: template };
}

export function noteNamePrefix(when: Date, zone?: string | null) {
  return todayInZone(when, zone ?? undefined) + " ";
}

export function todayInZone(value: Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const field = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)!.value;
  return `${field("year").padStart(4, "0")}-${field("month")}-${field("day")}`;
}
