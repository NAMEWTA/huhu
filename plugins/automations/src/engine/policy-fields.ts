import {
  PlanFieldPathSchema,
  PlanIntervalUnitSchema,
  PlanCalendarFrequencySchema,
  PlanResetSchema,
  PlanScheduleSchema,
  planFieldFormats,
  type ActionDefinition,
  type PlanField,
  type PlanFieldError,
  type PlanFieldView,
  type PlanParams,
  type PlanSchedule,
} from "@huhu/contracts";
import { isDeepStrictEqual } from "node:util";
import { validatePlanCron } from "./clock.js";

type FieldValue = PlanParams[string];
type TriggerKind = PlanSchedule["kind"];
const required = { required: true, nullable: false };
const scheduleFields = {
  once: [{ ...required, path: "trigger.at", label: "执行时间", kind: "instant" }],
  interval: [
    { ...required, path: "trigger.every", label: "运行频率", kind: "number", min: 1, step: 1 },
    {
      ...required,
      path: "trigger.unit",
      label: "频率单位",
      kind: "enum",
      choices: PlanIntervalUnitSchema.options.map((value, index) => ({ value, label: ["秒", "分钟", "小时"][index]! })),
    },
  ],
  calendar: [
    {
      ...required,
      path: "trigger.frequency",
      label: "周期",
      kind: "enum",
      choices: PlanCalendarFrequencySchema.options.map((value, index) => ({
        value,
        label: ["每天", "每周", "每月"][index]!,
      })),
    },
    { ...required, path: "trigger.time", label: "本地时间", kind: "time" },
    { ...required, path: "trigger.startOn", label: "起始日期", kind: "date" },
    { ...required, required: false, path: "trigger.weekdays", label: "星期", kind: "weekdays" },
    {
      ...required,
      required: false,
      path: "trigger.dayOfMonth",
      label: "日期",
      kind: "number",
      min: 1,
      max: 31,
      step: 1,
    },
  ],
  cron: [{ ...required, path: "trigger.expression", label: "Cron 表达式", kind: "text" }],
} satisfies Record<TriggerKind, PlanField[]>;
const triggerLabels = { once: "一次", interval: "固定间隔", calendar: "日历", cron: "高级 Cron" };

export function declaredFields(action: ActionDefinition): Map<string, PlanField> {
  const kind: PlanField = {
    ...required,
    path: "trigger.kind",
    label: "触发方式",
    kind: "enum",
    choices: action.triggers.map((value) => ({ value, label: triggerLabels[value] })),
  };
  const fields = new Map(
    [kind, ...action.triggers.flatMap<PlanField>((trigger) => scheduleFields[trigger])].map((field) => [
      field.path,
      field,
    ]),
  );
  for (const field of action.fields) fields.set(field.path, field);
  return fields;
}

export function triggerPaths(kind: TriggerKind): readonly string[] {
  return ["trigger.kind", ...scheduleFields[kind].map(({ path }) => path)];
}

export function viewField(definition: PlanField): PlanFieldView {
  const { defaultValue: _defaultValue, fixedReason: _fixedReason, ...field } = definition;
  if (field.kind !== "enum" || !field.sensitive) return field;
  const { choices: _choices, ...view } = field;
  return view;
}

export function getField(root: unknown, path: string): FieldValue | undefined {
  let value = root;
  for (const key of path.split(".")) {
    if (!value || typeof value !== "object" || Array.isArray(value) || !Object.hasOwn(value, key)) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value as FieldValue | undefined;
}

/** Paths come from declared leaves after their shape has been validated. */
export function setField(root: PlanParams, path: string, value: FieldValue): void {
  const segments = path.split(".");
  const leaf = segments.pop()!;
  let record = root;
  for (const key of segments) {
    const child = Object.hasOwn(record, key) ? record[key] : undefined;
    if (!child || typeof child !== "object" || Array.isArray(child)) record[key] = {};
    record = record[key] as PlanParams;
  }
  record[leaf] = value;
}

export function fieldValueProblem(field: PlanField, value: FieldValue): PlanFieldError["reason"] | undefined {
  if (value === null) return field.nullable ? undefined : "invalid";
  if (field.kind === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) return "invalid";
    if ((field.min !== undefined && value < field.min) || (field.max !== undefined && value > field.max))
      return "out-of-range";
    if (field.step !== undefined) {
      const steps = (value - (field.min ?? 0)) / field.step;
      if (!Number.isFinite(steps) || Math.abs(steps - Math.round(steps)) > 1e-9) return "out-of-range";
    }
    return undefined;
  }
  if (field.kind === "enum")
    return field.choices.some((choice) => isDeepStrictEqual(value, choice.value)) ? undefined : "out-of-range";
  if (field.kind === "text") return typeof value === "string" ? undefined : "invalid";
  if (field.kind === "boolean") return typeof value === "boolean" ? undefined : "invalid";
  return planFieldFormats[field.kind].safeParse(value).success ? undefined : "invalid";
}

export function parameterLeaves(params: PlanParams, fields: ReadonlyMap<string, unknown>): [string, FieldValue][] {
  const result: [string, FieldValue][] = [];
  const visit = (parent: string, key: string, value: FieldValue) => {
    if (key.includes(".") || !isFieldPath(key)) {
      result.push([`${parent}[${JSON.stringify(key)}]`, value]);
      return;
    }
    const path = `${parent}.${key}`;
    if (
      fields.has(path) ||
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      ![...fields.keys()].some((declared) => declared.startsWith(`${path}.`))
    ) {
      result.push([path, value]);
      return;
    }
    const entries = Object.entries(value);
    if (entries.length === 0) result.push([path, value]);
    for (const [childKey, child] of entries) visit(path, childKey, child);
  };
  for (const [key, value] of Object.entries(params)) visit("params", key, value);
  return result;
}

export function configurationFields(
  config: { trigger: PlanSchedule; params: PlanParams },
  fields: ReadonlyMap<string, unknown>,
): PlanParams {
  const values = Object.fromEntries<FieldValue>(parameterLeaves(config.params, fields));
  for (const [key, value] of Object.entries(config.trigger)) {
    if (value !== undefined) values[`trigger.${key}`] = value;
  }
  return values;
}

export function scheduleProblem(value: unknown, action: ActionDefinition): PlanFieldError[] {
  const parsed = PlanScheduleSchema.safeParse(value);
  if (!parsed.success) {
    return parsed.error.issues.map(({ path }) =>
      fieldError(path.length ? `trigger.${path.join(".")}` : "trigger", "invalid"),
    );
  }
  if (!action.triggers.includes(parsed.data.kind)) return [fieldError("trigger.kind", "out-of-range")];
  if (parsed.data.kind === "cron") {
    try {
      validatePlanCron(parsed.data.expression);
    } catch {
      return [fieldError("trigger.expression", "invalid")];
    }
  }
  return [];
}

const messages = {
  fixed: "此字段固定，不能更改",
  unknown: "未声明此字段",
  invalid: "字段类型、格式或组合无效",
  "out-of-range": "字段值超出允许范围",
  "not-owned": "对象不属于当前 Vault",
  forbidden: "当前调用者无权访问此字段或对象",
};
export function fieldError(path: string, reason: PlanFieldError["reason"]): PlanFieldError {
  return { path, reason, message: messages[reason] };
}

export function isDeclaredActionField(action: ActionDefinition, field: PlanField): boolean {
  return field.path.startsWith("params.") || action.triggers.some((kind) => triggerPaths(kind).includes(field.path));
}

export function isFieldPath(path: string): boolean {
  return PlanFieldPathSchema.safeParse(path).success;
}

export function isReset(value: FieldValue): boolean {
  return PlanResetSchema.safeParse(value).success;
}
