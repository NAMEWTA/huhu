import { z } from "zod";
import { AutomationObjectRefSchema, automationId } from "./automation-plan-identity.js";
import { LedgerBusinessDate } from "./ledger.js";

export const PlanTriggerKindSchema = z.enum(["once", "interval", "calendar", "cron"]);
export const PlanIntervalUnitSchema = z.enum(["seconds", "minutes", "hours"]);
export const PlanCalendarFrequencySchema = z.enum(["daily", "weekly", "monthly"]);

const localTime = z.iso.time({ precision: -1 });
const weekdays = z
  .array(z.int().min(0).max(6))
  .min(1)
  .max(7)
  .refine((days) => new Set(days).size === days.length);
const monthDay = z.int().min(1).max(31);

export const PlanScheduleSchema = z
  .discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("once"), at: z.iso.datetime() }),
    z.strictObject({ kind: z.literal("interval"), every: z.int().positive(), unit: PlanIntervalUnitSchema }),
    z.strictObject({
      kind: z.literal("calendar"),
      frequency: PlanCalendarFrequencySchema,
      time: localTime,
      startOn: LedgerBusinessDate,
      weekdays: weekdays.optional(),
      dayOfMonth: monthDay.optional(),
    }),
    z.strictObject({ kind: z.literal("cron"), expression: z.string().trim().min(1).max(256) }),
  ])
  .superRefine((value, context) => {
    if (value.kind !== "calendar") return;
    if ((value.frequency === "weekly") !== (value.weekdays !== undefined)) {
      context.addIssue({ code: "custom", path: ["weekdays"], message: "只有每周排期需要指定星期" });
    }
    if ((value.frequency === "monthly") !== (value.dayOfMonth !== undefined)) {
      context.addIssue({ code: "custom", path: ["dayOfMonth"], message: "只有每月排期需要指定日期" });
    }
  });
export type PlanSchedule = z.infer<typeof PlanScheduleSchema>;

export const PlanFieldPathSchema = z
  .string()
  .max(256)
  .regex(/^[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z][A-Za-z0-9_-]*)*$/)
  .refine((path) => !path.split(".").some((segment) => segment === "constructor" || segment === "prototype"));
export const PlanFieldValuesSchema = z.record(PlanFieldPathSchema, z.json());
export const PlanParamsSchema = z.record(z.string(), z.json());
export type PlanParams = z.infer<typeof PlanParamsSchema>;

const field = z.strictObject({
  path: PlanFieldPathSchema,
  label: z.string().min(1),
  description: z.string().optional(),
  required: z.boolean(),
  nullable: z.boolean(),
  sensitive: z.boolean().optional(),
  defaultValue: z.json().optional(),
  fixedReason: z.string().min(1).optional(),
  inputOnCreate: z.literal(true).optional(),
});
const choice = z.strictObject({ value: z.json(), label: z.string().min(1) });
const enumField = field.extend({ kind: z.literal("enum"), choices: z.array(choice).min(1) });
const numberField = field.extend({
  kind: z.literal("number"),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().positive().optional(),
});

export const PlanFieldSchema = z
  .discriminatedUnion("kind", [
    field.extend({ kind: z.enum(["text", "boolean", "instant", "time", "date", "weekdays"]) }),
    numberField,
    enumField,
    field.extend({ kind: z.literal("object"), selectorId: automationId }),
  ])
  .superRefine((value, context) => {
    if (value.kind === "number" && value.min !== undefined && value.max !== undefined && value.min > value.max) {
      context.addIssue({ code: "custom", path: ["max"], message: "最大值不能小于最小值" });
    }
  });
export type PlanField = z.infer<typeof PlanFieldSchema>;

/** Form metadata is safe to return even when the field's current value is sensitive. */
export const PlanFieldViewSchema = z
  .strictObject({
    ...field.omit({ defaultValue: true, fixedReason: true }).shape,
    kind: z.enum(["text", "boolean", "instant", "time", "date", "weekdays", "number", "enum", "object"]),
    min: z.number().optional(),
    max: z.number().optional(),
    step: z.number().positive().optional(),
    choices: z.array(choice).optional(),
    selectorId: automationId.optional(),
  })
  .refine((value) => !value.sensitive || value.choices === undefined);
export type PlanFieldView = z.infer<typeof PlanFieldViewSchema>;

export const PlanObjectSelectorSchema = z.strictObject({
  selectorId: automationId,
  kind: automationId,
  label: z.string().min(1),
  description: z.string().optional(),
});
export type PlanObjectSelector = z.infer<typeof PlanObjectSelectorSchema>;

export const planFieldFormats = {
  instant: z.iso.datetime(),
  time: localTime,
  date: LedgerBusinessDate,
  weekdays,
  object: AutomationObjectRefSchema,
};
