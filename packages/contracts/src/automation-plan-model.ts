import { z } from "zod";
import {
  ActionDescriptorSchema,
  BuiltinPlanDefinitionSchema,
  PlanMissedPolicySchema,
  PlanOperationSchema,
  type ActionDefinition,
  type BuiltinPlanDefinition,
  type PlanDefaults,
  type PlanMissedPolicy,
  type PlanOperation,
} from "./automation-plan-definition.js";
import {
  PlanFieldPathSchema,
  PlanFieldValuesSchema,
  PlanFieldViewSchema,
  PlanParamsSchema,
  PlanScheduleSchema,
  type PlanObjectSelector,
  type PlanParams,
  type PlanSchedule,
} from "./automation-plan-fields.js";
import {
  AutomationObjectRefSchema,
  automationId,
  PlanOwnerSchema,
  PlanRefSchema,
  PlanSourceSchema,
  type AutomationObjectRef,
  type PlanRef,
} from "./automation-plan-identity.js";
import { CALLER_KINDS } from "./capability.js";
import { PluginManifestSchema } from "./plugin-manifest.js";
import { PluginDiagnosticReasonCodeSchema } from "./plugin-status.js";

const instant = z.iso.datetime();
const intent = z.enum(["enabled", "paused"]);
export const PlanManagementKindSchema = z.enum(["builtin", "user"]);
export const PlanPrincipalSchema = z.tuple([
  z.string().min(1),
  z.union([
    z.enum([...CALLER_KINDS, "web", "scheduler"]),
    z.templateLiteral(["plugin:", PluginManifestSchema.shape.id]),
  ]),
  // The authenticated subject may be a serialized MCP identity containing the physical Vault.
  z.string(),
]);
export type PlanPrincipal = z.infer<typeof PlanPrincipalSchema>;

export const PlanCreationEntrySchema = z.enum(["builtin-ensure", "centre", "source", "cli", "mcp", "http"]);
export const PlanAvailabilitySchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("ready") }),
  z.strictObject({
    state: z.literal("blocked"),
    reason: z.enum([
      "plugin-disabled",
      "read-only",
      "foreign-owner",
      "credentials-unavailable",
      "connection-unavailable",
      "domain-conflict",
      "target-unavailable",
      "needs-adjustment",
    ]),
    sourceReason: PluginDiagnosticReasonCodeSchema.optional(),
  }),
]);
export type PlanAvailability = z.infer<typeof PlanAvailabilitySchema>;

const planBase = PlanRefSchema.extend({
  source: PlanSourceSchema,
  owner: PlanOwnerSchema,
  actionId: automationId,
  target: AutomationObjectRefSchema,
  createdBy: PlanPrincipalSchema,
  intent,
  actionSnapshot: ActionDescriptorSchema,
  createdAt: instant,
  updatedAt: instant,
  retiredAt: instant.nullable(),
});
export const PlanSchema = z.discriminatedUnion("managementKind", [
  planBase.extend({
    managementKind: z.literal("builtin"),
    createdVia: z.literal("builtin-ensure"),
    definitionId: automationId,
    definitionVersion: automationId,
    scopeKey: automationId,
    definitionSnapshot: BuiltinPlanDefinitionSchema,
    overrides: PlanFieldValuesSchema,
  }),
  planBase.extend({
    managementKind: z.literal("user"),
    createdVia: PlanCreationEntrySchema.exclude(["builtin-ensure"]),
    trigger: PlanScheduleSchema,
    params: PlanParamsSchema,
  }),
]);
export type Plan = z.infer<typeof PlanSchema>;

export const AutomationOccurrenceStateSchema = z.enum([
  "waiting",
  "running",
  "completed",
  "no-change",
  "skipped",
  "missed",
  "cancelled",
  "failed",
  "unknown",
]);
const scheduledSlot = z.strictObject({ trigger: z.literal("scheduled"), slotKey: automationId, scheduledFor: instant });
const manualIntent = z.strictObject({ trigger: z.literal("manual"), intentId: z.uuidv4() });
export const OccurrenceSchema = z.strictObject({
  occurrenceId: automationId,
  plan: PlanRefSchema,
  // Captured at admission; old journal entries did not record a title.
  planTitle: z.string().optional(),
  actionVersion: automationId,
  definitionVersion: automationId.nullable(),
  createdBy: PlanPrincipalSchema,
  timing: z.discriminatedUnion("trigger", [scheduledSlot, manualIntent]),
  effectiveZone: automationId,
  actualAt: instant.nullable(),
  frozenInputRef: automationId,
  phase: z.enum(["claimed", "dispatched", "acknowledged"]),
  state: AutomationOccurrenceStateSchema,
  reason: z.string().nullable(),
  operationRef: automationId,
});
export type Occurrence = z.infer<typeof OccurrenceSchema>;

export const AutomationActionReceiptSchema = z.strictObject({
  state: z.enum(["accepted", "completed", "partial", "failed", "unknown"]),
  operationRef: automationId,
  domainRef: AutomationObjectRefSchema.nullable(),
  safeSummary: z.string(),
  // Only aggregate batch evidence belongs in the automation journal.
  batch: z
    .strictObject({
      id: z.string().regex(/^[a-f0-9]{64}$/),
      completedAt: instant.nullable(),
      operations: z.int().nonnegative(),
      modelCalls: z.int().nonnegative(),
    })
    .optional(),
});
export const EffectSchema = AutomationActionReceiptSchema.extend({
  effectId: automationId,
  occurrenceId: automationId,
});
export type Effect = z.infer<typeof EffectSchema>;
export type AutomationActionReceipt = z.infer<typeof AutomationActionReceiptSchema>;
export const AutomationExecutionReceiptSchema = AutomationActionReceiptSchema.extend({
  effects: z
    .array(AutomationActionReceiptSchema)
    .min(1)
    .max(16)
    .refine((rows) => new Set(rows.map((row) => row.operationRef)).size === rows.length)
    .optional(),
  outcome: z.enum(["no-change", "skipped", "cancelled"]).optional(),
  reason: automationId.optional(),
});
export type AutomationExecutionReceipt = z.infer<typeof AutomationExecutionReceiptSchema>;

export const AutomationInspectResultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("accepted"), effect: AutomationExecutionReceiptSchema }),
  z.strictObject({ kind: z.enum(["confirmed-not-accepted", "unknown"]), reason: z.string() }),
]);
export type AutomationInspectResult = z.infer<typeof AutomationInspectResultSchema>;

export const AutomationPreflightResultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("ready"), safeSummary: z.string() }),
  z.strictObject({ kind: z.literal("skipped"), reason: z.string() }),
]);
export const PLAN_PREVIEW_ROW_LIMIT = 20;
export const PLAN_PREVIEW_DETAIL_LIMIT = 256;
const previewRow = z.strictObject({ title: z.string().max(200) });
const previewDetails = z.strictObject({
  candidates: z.array(previewRow).max(PLAN_PREVIEW_ROW_LIMIT),
  skipped: z
    .array(previewRow.extend({ reason: automationId, detail: z.string().max(PLAN_PREVIEW_DETAIL_LIMIT).optional() }))
    .max(PLAN_PREVIEW_ROW_LIMIT),
  candidateCount: z.int().nonnegative(),
  skippedCount: z.int().nonnegative(),
});
export type PlanPreviewDetails = z.infer<typeof previewDetails>;
export type WorkbenchPreviewAccess = { canRead(path: string): boolean; includeReasonDetail: boolean };
export type ActionPreflightResult = z.infer<typeof AutomationPreflightResultSchema> & { details?: PlanPreviewDetails };
type FrozenActionInput = {
  target: z.infer<typeof AutomationObjectRefSchema>;
  params: z.infer<typeof PlanParamsSchema>;
};
type ActionContext = { signal: AbortSignal; principal: PlanPrincipal };

/** Callbacks live in the scoped registry. The action descriptor is the serializable declaration. */
export interface AutomationActionHandlers {
  preflight(
    input: FrozenActionInput,
    context: ActionContext & { workbenchPreview?: WorkbenchPreviewAccess },
  ): Promise<ActionPreflightResult>;
  execute(
    input: FrozenActionInput,
    context: ActionContext & { occurrence: Occurrence },
  ): Promise<AutomationActionReceipt>;
  inspect?(operationRef: string, context: ActionContext): Promise<AutomationInspectResult>;
}

export const AUTOMATIONS_HOST_SERVICE = "automations.host";

export interface AutomationPolicyPrincipal {
  readonly identity: Readonly<PlanPrincipal>;
  readonly vaultId: string;
  readonly vaultReadOnly: boolean;
  readonly permissions: readonly (PlanOperation | "read" | "preview" | "history" | "createUser")[];
  readonly visibleFields?: ReadonlySet<string>;
  readonly writableFields?: ReadonlySet<string>;
  readonly actingPlugin?: string;
  readonly trustedBuiltinRun?: true;
}

type ObjectVerdict = "allowed" | "invalid" | "not-owned" | "forbidden";
export type VerifyAutomationObject = (
  selector: PlanObjectSelector,
  reference: AutomationObjectRef,
  principal: AutomationPolicyPrincipal,
) => ObjectVerdict | Promise<ObjectVerdict>;

export type ScopedAutomationHandlers = Omit<AutomationActionHandlers, "execute"> & {
  execute(
    input: FrozenActionInput,
    context: ActionContext & { occurrence: Occurrence; assertAdmissible(): void },
  ): Promise<AutomationExecutionReceipt>;
};

export interface AutomationRegistration {
  registerAction(
    definition: ActionDefinition,
    handlers: ScopedAutomationHandlers & {
      verifyObject: VerifyAutomationObject;
      availability?: (input: FrozenActionInput) => PlanAvailability;
      operationRef?: (input: FrozenActionInput) => string;
      missedPolicy?: (input: FrozenActionInput) => PlanMissedPolicy;
      validatePlan?: (
        input: FrozenActionInput & {
          trigger: PlanSchedule;
          operation: "create" | "preview" | "update" | "restoreDefaults" | "resume";
        },
      ) => PlanFieldError[];
      commandRevision?: string;
    },
  ): () => void;
  registerBuiltin(definition: BuiltinPlanDefinition): () => void;
}

export interface AutomationPlanHost extends AutomationRegistration {
  ensureBuiltin(definitionId: string, object: AutomationObjectRef): Promise<PlanRef>;
  /** Validate one source's independent registrations before committing them together. Results follow input order. */
  ensureBuiltins(targets: readonly { definitionId: string; object: AutomationObjectRef }[]): Promise<PlanRef[]>;
  retireBuiltin(definitionId: string, object: AutomationObjectRef): PlanRef | null;
  runNow(input: PlanOperationInput, params?: PlanParams): z.infer<typeof PlanMutationResultSchema>;
  builtins(definitionId: string): OwnedAutomationPlan[];
  builtin(definitionId: string, object: AutomationObjectRef): OwnedAutomationPlan | null;
  userPlan(actionId: string, object: AutomationObjectRef): OwnedAutomationPlan | null;
  createUser(
    input: z.infer<typeof PlanCreateInputSchema>,
    caller: AutomationSourceCaller,
  ): Promise<z.infer<typeof PlanMutationResultSchema>>;
  updateUser(
    input: z.infer<typeof PlanUpdateInputSchema>,
    caller: AutomationSourceCaller,
    options?: AutomationSourceUpdate,
  ): Promise<z.infer<typeof PlanMutationResultSchema>>;
  configureBuiltins(
    updates: readonly BuiltinPlanChange[],
    caller: Pick<AutomationSourceCaller, "signal" | "assertCapabilityCurrent">,
  ): void;
  occurrences(actionIds: readonly string[], filter?: OwnedOccurrenceFilter): OwnedAutomationOccurrence[];
  wake(ref: PlanRef): void;
  cancelOccurrence(occurrenceId: string): boolean;
}

export type OwnedAutomationPlan = { detail: z.infer<typeof PlanDetailSchema>; configuration: PlanDefaults | null };
export type OwnedOccurrenceFilter =
  | { pairs: readonly { planId: string; occurrenceId: string }[] }
  | { planId: string; latestCompletedBatch?: boolean }
  | { occurrenceId: string }
  | { operationRef: string };
export type OwnedAutomationOccurrence = {
  occurrence: Occurrence;
  actionId: string;
  target: AutomationObjectRef;
  params: PlanParams;
  effects: Effect[];
};
/** Forward the authenticated capability context. PlanService validates its stable principal before admitting the operation. */
export type AutomationSourceCaller = {
  caller: string;
  subject?: string;
  signal: AbortSignal;
  assertCapabilityCurrent?(): void;
};
export type AutomationSourceUpdate = { confirmedFields?: readonly string[]; expectedTarget?: AutomationObjectRef };
export type BuiltinPlanChange = PlanRef & { every?: number; intent?: "enabled" | "paused" };

export const PlanFieldErrorSchema = z.strictObject({
  path: z.string(),
  reason: z.enum(["fixed", "unknown", "invalid", "out-of-range", "not-owned", "forbidden"]),
  message: z.string().min(1),
});
export type PlanFieldError = z.infer<typeof PlanFieldErrorSchema>;

export const PlanFieldPolicySchema = z.strictObject({
  editableFields: z.array(PlanFieldViewSchema),
  fixedFields: z.array(z.strictObject({ path: PlanFieldPathSchema, safeValue: z.json(), reason: z.string().min(1) })),
  fieldValues: z.record(
    PlanFieldPathSchema,
    z.strictObject({
      safeValue: z.json(),
      source: z.enum(["default", "override", "user"]),
    }),
  ),
  allowedOperations: z.array(PlanOperationSchema),
});
export type PlanFieldPolicy = z.infer<typeof PlanFieldPolicySchema>;

const planRow = PlanRefSchema.extend({
  title: z.string(),
  managementKind: PlanManagementKindSchema,
  source: PlanSourceSchema,
  owner: PlanOwnerSchema,
  actionId: automationId,
  target: AutomationObjectRefSchema,
  intent,
  availability: PlanAvailabilitySchema,
  scheduleSummary: z.string(),
  state: z.enum(["scheduled", "paused", "blocked", "finished", "retired"]),
  nextAt: instant.nullable(),
  lastOccurrence: z
    .strictObject({
      occurrenceId: automationId,
      state: AutomationOccurrenceStateSchema,
      at: instant,
    })
    .nullable(),
});
export const AutomationPlanSummarySchema = planRow;
export const PlanDetailSchema = planRow.extend({
  createdVia: PlanCreationEntrySchema,
  action: ActionDescriptorSchema,
  policy: PlanFieldPolicySchema,
});

const page = { cursor: automationId.optional(), limit: z.int().min(1).max(100) };
export const PlanListInputSchema = z.strictObject({
  includeSources: z.boolean().optional(),
  ...page,
  managementKind: PlanManagementKindSchema.optional(),
  sourcePlugin: automationId.optional(),
  sourceObject: AutomationObjectRefSchema.optional(),
  reminderTaskId: automationId.optional(),
  actionId: automationId.optional(),
  state: planRow.shape.state.optional(),
  query: z.string().max(256).optional(),
});
export const AutomationHomeSummarySchema = z.strictObject({
  enabled: z.int().nonnegative(),
  blocked: z.int().nonnegative(),
  next: AutomationPlanSummarySchema.nullable(),
});
export const PlanPagePermissionSchema = PlanRefSchema.extend({ allowedOperations: z.array(PlanOperationSchema) });
export const PlanListPageSchema = z.strictObject({
  plans: z.array(planRow),
  nextCursor: automationId.nullable(),
  permissions: z.array(PlanPagePermissionSchema),
  sources: z.array(automationId).optional(),
});
export const PlanHistoryInputSchema = z.strictObject({
  ...page,
  planId: automationId.optional(),
  actionId: automationId.optional(),
});
export const PlanHistoryPageSchema = z.strictObject({
  occurrences: z.array(OccurrenceSchema),
  nextCursor: automationId.nullable(),
  // A current-name projection of only authorized plan IDs on this page,
  // plus its explicitly requested plan (including an empty scoped history).
  planTitles: z.array(
    z.strictObject({
      planId: automationId,
      title: z.string(),
      knowledgeConsolidation: z.boolean(),
    }),
  ),
});
export const OccurrenceDetailSchema = z.strictObject({ occurrence: OccurrenceSchema, effects: z.array(EffectSchema) });

export const PlanDraftSchema = z.strictObject({
  actionId: automationId,
  target: AutomationObjectRefSchema,
  trigger: PlanScheduleSchema,
  params: PlanParamsSchema,
  intent,
});
export type PlanDraft = z.infer<typeof PlanDraftSchema>;
export const PlanPreviewSchema = z.strictObject({
  details: previewDetails.optional(),
  target: AutomationObjectRefSchema,
  safeSummary: z.string(),
  timeZone: automationId,
  next: z.array(instant).max(3),
  missed: PlanMissedPolicySchema,
  policy: PlanFieldPolicySchema,
});
const intentId = z.uuidv4();
export const PlanCreateInputSchema = PlanDraftSchema.extend({ intentId });
export const PlanOperationInputSchema = z.strictObject({
  planId: automationId,
  expectedRevision: automationId,
  intentId,
});
export type PlanOperationInput = z.infer<typeof PlanOperationInputSchema>;
export const PlanResetSchema = z.strictObject({ reset: z.literal(true) });
// Preserve every supplied key for the field policy. z.record silently skips "__proto__".
const patch = z
  .preprocess(
    (value) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
      return Object.entries(value);
    },
    z.array(z.tuple([z.string().min(1).max(256), z.json()])),
  )
  .transform((entries) => Object.fromEntries(entries));
export const PlanUpdateInputSchema = PlanOperationInputSchema.extend({
  patch,
});
export const PlanRestoreDefaultsInputSchema = PlanOperationInputSchema.extend({
  fields: z
    .array(PlanFieldPathSchema)
    .min(1)
    .refine((paths) => new Set(paths).size === paths.length)
    .optional(),
});

export const PlanMutationErrorSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.enum(["invalid", "forbidden", "not-found", "intent-conflict", "read-only", "unavailable"]),
  }),
  z.strictObject({ kind: z.literal("revision-conflict"), currentRevision: automationId }),
  z.strictObject({ kind: z.literal("field-validation"), fields: z.array(PlanFieldErrorSchema).min(1) }),
]);
export type PlanMutationError = z.infer<typeof PlanMutationErrorSchema>;
export const PlanMutationResultSchema = z.discriminatedUnion("outcome", [
  z.strictObject({ outcome: z.literal("not-accepted"), error: PlanMutationErrorSchema }),
  z.strictObject({ outcome: z.literal("completed"), plan: planRow }),
  z.strictObject({ outcome: z.literal("admitted"), occurrence: OccurrenceSchema }),
]);
