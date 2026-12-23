import { z } from "zod";
import { automationId } from "./automation-plan-identity.js";
import {
  PlanFieldPathSchema,
  PlanFieldSchema,
  PlanFieldViewSchema,
  PlanObjectSelectorSchema,
  PlanParamsSchema,
  PlanScheduleSchema,
  PlanTriggerKindSchema,
} from "./automation-plan-fields.js";

export const PlanOperationSchema = z.enum(["update", "pause", "resume", "runNow", "delete", "restoreDefaults"]);
export type PlanOperation = z.infer<typeof PlanOperationSchema>;

export const PlanMissedPolicySchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("skip") }),
  z.strictObject({ kind: z.literal("latest-within-grace"), graceMinutes: z.int().positive() }),
  z.strictObject({ kind: z.literal("bounded-window"), windowMinutes: z.int().positive(), limit: z.int().positive() }),
]);
export type PlanMissedPolicy = z.infer<typeof PlanMissedPolicySchema>;

export const ActionDefinitionSchema = z
  .strictObject({
    actionId: automationId,
    version: automationId,
    title: z.string().min(1),
    description: z.string(),
    triggers: z
      .array(PlanTriggerKindSchema)
      .min(1)
      .refine((kinds) => new Set(kinds).size === kinds.length),
    fields: z.array(PlanFieldSchema),
    selectors: z.array(PlanObjectSelectorSchema),
    targetSelectorId: automationId,
    missed: z.strictObject({ allowed: z.array(PlanMissedPolicySchema).min(1), default: PlanMissedPolicySchema }),
    overlap: z.enum(["skip", "coalesce"]),
    redeliver: z.enum(["idempotent", "never"]),
    externalUse: z.enum(["none", "read", "write"]),
    workbenchUse: z.enum(["desktop", "desktop-and-web"]).optional(),
    userCreation: z.boolean().optional(),
    operations: z.array(PlanOperationSchema.exclude(["restoreDefaults"])).optional(),
    runWhenPaused: z.boolean().optional(),
  })
  .superRefine((value, context) => {
    const selectors = new Set(value.selectors.map(({ selectorId }) => selectorId));
    if (selectors.size !== value.selectors.length || !selectors.has(value.targetSelectorId)) {
      context.addIssue({ code: "custom", path: ["selectors"], message: "选择器 ID 必须唯一且包含目标选择器" });
    }
    const paths = value.fields.map(({ path }) => path);
    value.fields.forEach((field, index) => {
      if (
        !/^(params|trigger)\./.test(field.path) ||
        paths.some(
          (other, otherIndex) => index !== otherIndex && (field.path === other || other.startsWith(`${field.path}.`)),
        )
      ) {
        context.addIssue({
          code: "custom",
          path: ["fields", index, "path"],
          message: "字段须声明唯一、互不重叠的参数或触发叶路径",
        });
      }
      if (field.kind === "object" && !selectors.has(field.selectorId)) {
        context.addIssue({
          code: "custom",
          path: ["fields", index, "selectorId"],
          message: "字段必须使用已声明的选择器",
        });
      }
    });
    if (!value.missed.allowed.some((option) => JSON.stringify(option) === JSON.stringify(value.missed.default))) {
      context.addIssue({ code: "custom", path: ["missed", "default"], message: "默认错过策略须包含于允许选项" });
    }
  });
export type ActionDefinition = z.infer<typeof ActionDefinitionSchema>;

export const PlanDefaultsSchema = z.strictObject({ trigger: PlanScheduleSchema, params: PlanParamsSchema });
export type PlanDefaults = z.infer<typeof PlanDefaultsSchema>;

export const BuiltinPlanDefinitionSchema = z
  .strictObject({
    definitionId: automationId,
    version: automationId,
    actionId: automationId,
    instanceScope: z.enum(["vault", "device", "object"]),
    deviceOwner: z.literal(true).optional(),
    initialIntent: z.literal("paused").optional(),
    defaults: PlanDefaultsSchema,
    fixed: z.record(PlanFieldPathSchema, z.strictObject({ value: z.json(), reason: z.string().min(1) })),
    overridable: z.array(PlanFieldPathSchema).refine((paths) => new Set(paths).size === paths.length),
    overrideChoices: z
      .record(PlanFieldPathSchema, z.array(z.strictObject({ value: z.json(), label: z.string().min(1) })).min(1))
      .optional(),
    operations: z.array(PlanOperationSchema.exclude(["delete"])),
  })
  .superRefine((value, context) => {
    if (value.deviceOwner && value.instanceScope !== "vault") {
      context.addIssue({
        code: "custom",
        path: ["deviceOwner"],
        message: "只有每 Vault 唯一的实例需要单独指定执行设备",
      });
    }
    for (const path of Object.keys(value.overrideChoices ?? {})) {
      if (!value.overridable.includes(path))
        context.addIssue({ code: "custom", path: ["overrideChoices", path], message: "选项字段须允许覆盖" });
    }
    value.overridable.forEach((path, index) => {
      if (!/^(params|trigger)\./.test(path) || Object.hasOwn(value.fixed, path)) {
        context.addIssue({ code: "custom", path: ["overridable", index], message: "仅未锁定的排期或参数字段可供覆盖" });
      }
    });
  });
export type BuiltinPlanDefinition = z.infer<typeof BuiltinPlanDefinitionSchema>;

export const ActionDescriptorSchema = z.strictObject({
  actionId: automationId,
  version: automationId,
  pluginId: automationId,
  title: z.string().min(1),
  description: z.string(),
  triggers: z.array(PlanTriggerKindSchema),
  fields: z.array(PlanFieldViewSchema),
  selectors: z.array(PlanObjectSelectorSchema),
  targetSelectorId: automationId,
  missed: z.strictObject({ allowed: z.array(PlanMissedPolicySchema), default: PlanMissedPolicySchema }),
  externalUse: ActionDefinitionSchema.shape.externalUse,
  workbenchUse: ActionDefinitionSchema.shape.workbenchUse,
  operations: ActionDefinitionSchema.shape.operations,
  userCreationAllowed: z.boolean(),
});
export type ActionDescriptor = z.infer<typeof ActionDescriptorSchema>;

export const ActionDirectorySchema = z.strictObject({ actions: z.array(ActionDescriptorSchema) });
