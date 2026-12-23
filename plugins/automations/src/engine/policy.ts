import {
  DOMAIN_AUTOMATION_ACTIONS,
  AutomationObjectRefSchema,
  PluginDiagnosticReasonCodeSchema,
  PlanDraftSchema,
  PlanOperationInputSchema,
  PlanOperationSchema,
  PlanRestoreDefaultsInputSchema,
  PlanScheduleSchema,
  PlanTriggerKindSchema,
  PlanUpdateInputSchema,
  type ActionDefinition,
  type ActionDescriptor,
  type BuiltinPlanDefinition,
  type Plan,
  type PlanAvailability,
  type PlanDefaults,
  type PlanDraft,
  type PlanField,
  type PlanFieldError,
  type PlanFieldPolicy,
  type PlanFieldView,
  type PlanMutationError,
  type PlanOperation,
  type PlanParams,
  type AutomationPolicyPrincipal,
  type VerifyAutomationObject,
  type PlanSchedule,
  type PluginReasonCode,
} from "@huhu/contracts";
import {
  configurationFields,
  declaredFields,
  fieldError,
  fieldValueProblem,
  getField,
  isDeclaredActionField,
  isFieldPath,
  isReset,
  parameterLeaves,
  scheduleProblem,
  setField,
  triggerPaths,
  viewField,
} from "./policy-fields.js";

type FieldValue = PlanParams[string];
type Permission = AutomationPolicyPrincipal["permissions"][number];
export type PolicyPrincipal = AutomationPolicyPrincipal;
export type VerifyPlanObject = VerifyAutomationObject;

export interface PlanPolicyInput {
  readonly plan: Plan;
  readonly action: ActionDefinition | null;
  readonly definition: BuiltinPlanDefinition | null;
  readonly principal: PolicyPrincipal;
  readonly availability: PlanAvailability;
  readonly confirmedFields?: ReadonlySet<string>;
}

type Validation<T> = { ok: true; value: T } | { ok: false; error: PlanMutationError };
type PreparedUpdate = { writeSet: PlanParams; configuration: PlanDefaults; overrides: PlanParams | null };
const accept = <T>(value: T): Validation<T> => ({ ok: true, value });
const reject = (error: PlanMutationError): Validation<never> => ({ ok: false, error });
const fieldFailure = (fields: PlanFieldError[]) => reject({ kind: "field-validation", fields });

const userOperations = PlanOperationSchema.options.filter((operation) => operation !== "restoreDefaults");
const immutableReasons: Readonly<Record<string, string>> = {
  planId: "计划身份由系统分配",
  revision: "修订由系统维护",
  managementKind: "管理类型在创建后固定",
  source: "来源由领域模块和创建入口绑定",
  actionId: "动作在创建后固定",
  target: "目标在创建后固定",
  owner: "执行归属在创建后固定",
  createdBy: "创建主体由宿主认证",
  createdVia: "创建入口由宿主记录",
  intent: "通过暂停或恢复修改启停意图",
  definitionId: "内置定义由来源模块登记",
  definitionVersion: "内置定义版本由来源模块登记",
  scopeKey: "内置实例范围由来源模块绑定",
};
const reasonFixed = "由模块定义固定";
const reasonForbidden = "当前调用者没有修改权限";
const reasonUnavailable = "当前状态不允许修改";

/** Adapts the plugin-centre diagnostic before combining it with other plan availability checks. */
export function planSourceAvailability(reason: PluginReasonCode | undefined): PlanAvailability {
  if (reason === undefined || reason === "awaiting-activation") return { state: "ready" };
  const diagnostic = PluginDiagnosticReasonCodeSchema.safeParse(reason);
  return diagnostic.success
    ? { state: "blocked", reason: "plugin-disabled", sourceReason: diagnostic.data }
    : { state: "blocked", reason: "plugin-disabled" };
}

function isVisible(principal: PolicyPrincipal, path: string): boolean {
  return principal.visibleFields?.has(path) ?? true;
}

function allowsPluginSource(principal: PolicyPrincipal, matches: (pluginId: string) => boolean): boolean {
  const caller = principal.identity[1];
  const prefix = "plugin:";
  return (
    (!caller.startsWith(prefix) || matches(caller.slice(prefix.length))) &&
    (!principal.actingPlugin || matches(principal.actingPlugin))
  );
}

export function canReadPlan(plan: Plan, principal: PolicyPrincipal, action?: ActionDefinition | null): boolean {
  const external = ["cli", "http", "mcp"].includes(principal.identity[1]);
  return (
    principal.permissions.includes("read") &&
    principal.vaultId === plan.owner.vaultId &&
    principal.identity[0] === plan.createdBy[0] &&
    allowsPluginSource(principal, (pluginId) => pluginId === plan.source.plugin) &&
    (!external || (plan.actionSnapshot.externalUse !== "none" && action?.externalUse !== "none"))
  );
}

function canRead({ plan, principal, action }: PlanPolicyInput): boolean {
  return canReadPlan(plan, principal, action);
}

function hasWriteGrant(
  action: Pick<ActionDescriptor, "actionId" | "externalUse" | "workbenchUse">,
  principal: PolicyPrincipal,
  operation: Permission,
): boolean {
  if (
    principal.vaultReadOnly ||
    !principal.permissions.includes(operation) ||
    (action.actionId === DOMAIN_AUTOMATION_ACTIONS.terminal && principal.actingPlugin)
  )
    return false;
  switch (principal.identity[1]) {
    case "desktop":
      return true;
    case "web":
      return action.workbenchUse !== "desktop";
    case "cli":
    case "mcp":
    case "http":
      return action.externalUse === "write";
    default:
      return false;
  }
}

export function canReplayPlanMutation(input: PlanPolicyInput, operation: "createUser" | PlanOperation): boolean {
  return (
    canRead(input) &&
    (allowsBuiltinRun(input, operation) ||
      (hasWriteGrant(input.plan.actionSnapshot, input.principal, operation) &&
        (!input.action || hasWriteGrant(input.action, input.principal, operation))))
  );
}

function allowsBuiltinRun({ plan, principal }: PlanPolicyInput, operation: "createUser" | PlanOperation): boolean {
  return (
    operation === "runNow" &&
    plan.managementKind === "builtin" &&
    principal.trustedBuiltinRun === true &&
    principal.identity[1] === `plugin:${plan.source.plugin}` &&
    principal.actingPlugin === plan.source.plugin &&
    principal.permissions.includes("runNow") &&
    !principal.vaultReadOnly
  );
}

function activeDefinition({ plan, definition }: PlanPolicyInput): BuiltinPlanDefinition | null {
  if (
    plan.managementKind !== "builtin" ||
    definition?.definitionId !== plan.definitionId ||
    definition.actionId !== plan.actionId ||
    definition.version !== plan.definitionVersion
  )
    return null;
  return definition;
}

function mayUseOperation(input: PlanPolicyInput, operation: PlanOperation): boolean {
  const { plan, action, principal, availability } = input;
  if (
    !canRead(input) ||
    plan.retiredAt ||
    !(allowsBuiltinRun(input, operation) || hasWriteGrant(action ?? plan.actionSnapshot, principal, operation))
  )
    return false;
  if (action && action.actionId !== plan.actionId) return false;
  const actionOperations = (action ?? plan.actionSnapshot).operations ?? userOperations;
  if (operation !== "restoreDefaults" && !actionOperations.some((item) => item === operation)) return false;
  if (availability.state === "blocked" && ["read-only", "foreign-owner"].includes(availability.reason)) return false;
  if (plan.managementKind === "user" && operation === "delete") return true;
  if (
    operation === "pause" &&
    !action &&
    plan.managementKind === "user" &&
    plan.intent === "enabled" &&
    availability.state === "blocked" &&
    availability.reason === "plugin-disabled" &&
    availability.sourceReason === "plugin-disabled"
  ) {
    return !principal.actingPlugin && ["desktop", "web"].includes(principal.identity[1]);
  }
  if (operation === "delete" || !action) return false;
  if (plan.managementKind === "builtin" && !activeDefinition(input)?.operations.includes(operation)) return false;
  if (availability.state === "blocked") {
    // A resume records the user's scheduling intent. The new terminal revision
    // stays blocked until it is approved, so there is no reason to approve the paused revision first.
    const resumeFixedTerminal = plan.actionId === DOMAIN_AUTOMATION_ACTIONS.terminal && operation === "resume";
    if (
      availability.reason !== "needs-adjustment" ||
      (!resumeFixedTerminal && !["update", "restoreDefaults", "pause"].includes(operation))
    )
      return false;
  }
  switch (operation) {
    case "pause":
      return plan.intent === "enabled";
    case "resume":
      return plan.intent === "paused";
    case "runNow":
      return plan.intent === "enabled" || action.runWhenPaused === true;
    case "restoreDefaults":
      return plan.managementKind === "builtin";
    default:
      return true;
  }
}

function viewValue(value: FieldValue | undefined, field: Pick<PlanFieldView, "sensitive"> | undefined): FieldValue {
  return field?.sensitive ? null : (value ?? null);
}

function fieldWritable(input: PlanPolicyInput, field: PlanField, operation: "update" | "restoreDefaults"): boolean {
  const { plan, principal, action } = input;
  return (
    !field.fixedReason &&
    isVisible(principal, field.path) &&
    (principal.writableFields?.has(field.path) ?? true) &&
    !(field.path === "trigger.kind" && action?.triggers.length === 1) &&
    (plan.managementKind === "user" || activeDefinition(input)?.overridable.includes(field.path) === true) &&
    mayUseOperation(input, operation)
  );
}

/** A snapshot contains the action's public metadata and comes from its authenticated registry entry. */
export function describeAction(
  action: ActionDefinition,
  pluginId: string,
  principal?: PolicyPrincipal,
): ActionDescriptor {
  const {
    actionId,
    version,
    title,
    description,
    triggers,
    selectors,
    targetSelectorId,
    missed,
    externalUse,
    workbenchUse,
    operations,
  } = action;
  return {
    actionId,
    version,
    pluginId,
    title,
    description,
    triggers,
    selectors,
    targetSelectorId,
    missed,
    externalUse,
    workbenchUse,
    operations,
    fields: [...declaredFields(action).values()]
      .filter(({ path }) => !principal || isVisible(principal, path))
      .map(viewField),
    userCreationAllowed:
      action.userCreation !== false &&
      (!principal || (principal.permissions.includes("preview") && hasWriteGrant(action, principal, "createUser"))),
  };
}

function presetFields(definition: BuiltinPlanDefinition, fields: ReadonlyMap<string, unknown>): PlanParams {
  const values = configurationFields(definition.defaults, fields);
  for (const [path, fixed] of Object.entries(definition.fixed)) {
    if (fields.has(path)) values[path] = fixed.value;
  }
  return values;
}

function planValues(input: PlanPolicyInput, fields: ReadonlyMap<string, unknown>): PlanParams {
  const { plan } = input;
  if (plan.managementKind === "user") return configurationFields(plan, fields);
  const definition = activeDefinition(input) ?? plan.definitionSnapshot;
  const values = presetFields(definition, fields);
  for (const [path, value] of Object.entries(plan.overrides)) {
    if (definition.overridable.includes(path)) values[path] = value;
  }
  return values;
}

/** Resolves the current execution configuration. A retained invalid override blocks execution. */
export function resolvePlanConfiguration(plan: Plan, action: ActionDefinition): PlanDefaults | null {
  const fields = fieldsForDefinition(action, plan.managementKind === "builtin" ? plan.definitionSnapshot : null);
  if (plan.managementKind === "user") {
    const values = configurationFields(plan, fields);
    if (
      parameterLeaves(plan.params, fields).some(([path]) => !fields.has(path)) ||
      Object.entries(values).some(
        ([path, value]) => !fields.has(path) || fieldValueProblem(fields.get(path)!, value),
      ) ||
      [...fields].some(
        ([path, field]) => path.startsWith("params.") && field.required && !Object.hasOwn(values, path),
      ) ||
      scheduleProblem(plan.trigger, action).length
    )
      return null;
    return { trigger: plan.trigger, params: plan.params };
  }
  const { definitionSnapshot, overrides } = plan;
  const values = presetFields(definitionSnapshot, fields);
  for (const [path, value] of Object.entries(overrides)) {
    const field = fields.get(path);
    if (!field || !definitionSnapshot.overridable.includes(path) || fieldValueProblem(field, value)) return null;
    values[path] = value;
  }
  const kind = PlanTriggerKindSchema.safeParse(values["trigger.kind"]);
  if (!kind.success) return null;
  const applicable = applicableTriggerPaths(kind.data, values["trigger.frequency"]);
  const trigger: PlanParams = {};
  const params: PlanParams = {};
  for (const [path, value] of Object.entries(values)) {
    if (path.startsWith("params.")) setField(params, path.slice("params.".length), value);
    else if (applicable.includes(path)) trigger[path.slice("trigger.".length)] = value;
    else if (Object.hasOwn(overrides, path)) return null;
  }
  if (scheduleProblem(trigger, action).length) return null;
  return { trigger: PlanScheduleSchema.parse(trigger), params };
}

function fieldsForDefinition(
  action: ActionDefinition,
  definition: BuiltinPlanDefinition | null,
): Map<string, PlanField> {
  const fields = declaredFields(action);
  for (const [path, choices] of Object.entries(definition?.overrideChoices ?? {})) {
    const field = fields.get(path);
    if (field) fields.set(path, { ...field, kind: "enum", choices });
  }
  return fields;
}

export function computePolicy(
  plan: Plan,
  action: ActionDefinition | null,
  definition: BuiltinPlanDefinition | null,
  principal: PolicyPrincipal,
  availability: PlanAvailability,
): PlanFieldPolicy {
  const policy: PlanFieldPolicy = { editableFields: [], fixedFields: [], fieldValues: {}, allowedOperations: [] };
  const input = { plan, action, definition, principal, availability };
  if (!canRead(input)) return policy;
  const currentAction = action?.actionId === plan.actionId ? action : null;
  const fields = currentAction
    ? fieldsForDefinition(currentAction, activeDefinition(input))
    : new Map<string, PlanField>();
  const fixedDefinitions =
    plan.managementKind === "builtin" ? (activeDefinition(input) ?? plan.definitionSnapshot).fixed : {};
  const fieldsByPath = new Map(plan.actionSnapshot.fields.map((field) => [field.path, field]));
  for (const [path, field] of fields) {
    const view = viewField(field);
    fieldsByPath.set(path, fieldsByPath.get(path)?.sensitive ? viewField({ ...field, sensitive: true }) : view);
  }
  const values = planValues(input, fieldsByPath);

  for (const [path, reason] of Object.entries(immutableReasons)) {
    if (!isVisible(principal, path) || !Object.hasOwn(plan, path)) continue;
    const value = path === "createdBy" ? null : getField(plan, path);
    policy.fixedFields.push({ path, safeValue: value ?? null, reason: fixedDefinitions[path]?.reason ?? reason });
  }

  for (const [path, view] of fieldsByPath) {
    if (!isVisible(principal, path)) continue;
    const field = fields.get(path);
    const hasOverride = plan.managementKind === "builtin" && Object.hasOwn(plan.overrides, path);
    const safeValue = viewValue(
      hasOverride && (!field || !activeDefinition(input)?.overridable.includes(path))
        ? plan.overrides[path]
        : values[path],
      view,
    );
    if (field && fieldWritable(input, field, "update")) {
      policy.editableFields.push(view);
      if (values[path] !== undefined) {
        const source =
          plan.managementKind === "user" ? "user" : Object.hasOwn(plan.overrides, path) ? "override" : "default";
        policy.fieldValues[path] = { safeValue, source };
      }
    } else if (values[path] !== undefined || path.startsWith("params.")) {
      const reason =
        fixedDefinitions[path]?.reason ??
        field?.fixedReason ??
        (principal.writableFields?.has(path) === false
          ? reasonForbidden
          : plan.managementKind === "builtin" || path === "trigger.kind"
            ? reasonFixed
            : reasonUnavailable);
      policy.fixedFields.push({ path, safeValue, reason });
    }
  }
  for (const operation of PlanOperationSchema.options) {
    if (!mayUseOperation(input, operation)) continue;
    if (operation === "update" && policy.editableFields.length === 0) continue;
    if (operation === "restoreDefaults" && !restorableFields(input, fields).length) continue;
    policy.allowedOperations.push(operation);
  }
  return policy;
}

function restorableFields(input: PlanPolicyInput, fields: ReadonlyMap<string, PlanField>): string[] {
  if (input.plan.managementKind !== "builtin") return [];
  return Object.keys(input.plan.overrides).filter((path) => canRemoveOverride(input, fields, path));
}

function canRemoveOverride(input: PlanPolicyInput, fields: ReadonlyMap<string, PlanField>, path: string): boolean {
  if (input.plan.managementKind !== "builtin" || !Object.hasOwn(input.plan.overrides, path)) return false;
  if (
    !isVisible(input.principal, path) ||
    input.principal.writableFields?.has(path) === false ||
    !mayUseOperation(input, "restoreDefaults")
  )
    return false;
  const field = fields.get(path);
  return (
    !field || !activeDefinition(input)?.overridable.includes(path) || fieldWritable(input, field, "restoreDefaults")
  );
}

function verifyWrite(input: PlanPolicyInput, request: { planId: string; expectedRevision: string }): Validation<void> {
  const { plan, principal, availability } = input;
  if (request.planId !== plan.planId || !canRead(input)) return reject({ kind: "not-found" });
  if (principal.vaultReadOnly || (availability.state === "blocked" && availability.reason === "read-only")) {
    return reject({ kind: "read-only" });
  }
  if (plan.retiredAt) return reject({ kind: "unavailable" });
  if (request.expectedRevision !== plan.revision)
    return reject({ kind: "revision-conflict", currentRevision: plan.revision });
  return accept(undefined);
}

/** A service checks successful intent replays before invoking this current-revision guard. */
export function validatePlanOperation(
  input: PlanPolicyInput,
  operation: Exclude<PlanOperation, "update" | "restoreDefaults">,
  raw: unknown,
): Validation<void> {
  const request = PlanOperationInputSchema.safeParse(raw);
  if (!request.success) return reject({ kind: "invalid" });
  const access = verifyWrite(input, request.data);
  if (!access.ok) return access;
  return computePolicy(
    input.plan,
    input.action,
    input.definition,
    input.principal,
    input.availability,
  ).allowedOperations.includes(operation)
    ? accept(undefined)
    : reject({ kind: "forbidden" });
}

async function objectProblem(
  action: ActionDefinition,
  principal: PolicyPrincipal,
  selectorId: string,
  verifyObject: VerifyPlanObject,
  value: FieldValue,
): Promise<PlanFieldError["reason"] | undefined> {
  const object = AutomationObjectRefSchema.safeParse(value);
  const selector = action.selectors.find((entry) => entry.selectorId === selectorId);
  if (!object.success || object.data.kind !== selector?.kind) return "invalid";
  const verdict = await verifyObject(selector, object.data, principal);
  return verdict === "allowed" ? undefined : verdict;
}

async function checkField(
  action: ActionDefinition,
  principal: PolicyPrincipal,
  field: PlanField,
  value: FieldValue,
  verifyObject: VerifyPlanObject,
): Promise<PlanFieldError | undefined> {
  const problem =
    fieldValueProblem(field, value) ??
    (field.kind === "object" && value !== null
      ? await objectProblem(action, principal, field.selectorId, verifyObject, value)
      : undefined);
  return problem ? fieldError(field.path, problem) : undefined;
}

function patchFieldProblem(
  input: PlanPolicyInput,
  fields: ReadonlyMap<string, PlanField>,
  path: string,
  operation: "update" | "restoreDefaults",
): PlanFieldError | undefined {
  if (!isFieldPath(path)) return fieldError(path, "unknown");
  if (!isVisible(input.principal, path)) return fieldError(path, "forbidden");
  const field = fields.get(path);
  const root = path.split(".")[0]!;
  if (Object.hasOwn(immutableReasons, root) && Object.hasOwn(input.plan, root)) return fieldError(path, "fixed");
  if (!field) return fieldError(path, "unknown");
  if (
    field.fixedReason &&
    operation === "update" &&
    input.plan.managementKind === "user" &&
    input.confirmedFields?.has(path)
  ) {
    return mayUseOperation(input, operation) && input.principal.writableFields?.has(path) !== false
      ? undefined
      : fieldError(path, "forbidden");
  }
  if (
    field.fixedReason ||
    (path === "trigger.kind" && input.action?.triggers.length === 1) ||
    (input.plan.managementKind === "builtin" && !activeDefinition(input)?.overridable.includes(path))
  ) {
    return fieldError(path, "fixed");
  }
  if (!fieldWritable(input, field, operation)) return fieldError(path, "forbidden");
  return undefined;
}

function daysPath(frequency: FieldValue | undefined): string | undefined {
  if (frequency === "weekly") return "trigger.weekdays";
  if (frequency === "monthly") return "trigger.dayOfMonth";
  return undefined;
}

function applicableTriggerPaths(kind: PlanSchedule["kind"], frequency: FieldValue | undefined): readonly string[] {
  return triggerPaths(kind).filter(
    (path) => !["trigger.weekdays", "trigger.dayOfMonth"].includes(path) || path === daysPath(frequency),
  );
}

function assembleConfiguration(
  action: ActionDefinition,
  input: PlanPolicyInput,
  fields: ReadonlyMap<string, PlanField>,
  previous: PlanParams,
  values: PlanParams,
  writeSet: PlanParams,
  operation: "update" | "restoreDefaults",
): Validation<PlanDefaults> {
  const kind = PlanTriggerKindSchema.safeParse(values["trigger.kind"]);
  if (!kind.success) return fieldFailure([fieldError("trigger.kind", "invalid")]);
  const currentKind = PlanTriggerKindSchema.safeParse(previous["trigger.kind"]);
  const frequency = values["trigger.frequency"];
  const applicablePaths = applicableTriggerPaths(kind.data, frequency);
  const trigger: PlanParams = {};
  const params: PlanParams = {};
  const problems: PlanFieldError[] = [];
  for (const [path, value] of Object.entries(values)) {
    if (path.startsWith("params.") && fields.has(path)) setField(params, path.slice("params.".length), value);
    if (applicablePaths.includes(path)) trigger[path.slice("trigger.".length)] = value;
  }
  for (const [path, value] of Object.entries(writeSet)) {
    if (path.startsWith("trigger.") && !isReset(value) && !applicablePaths.includes(path))
      problems.push(fieldError(path, "invalid"));
  }
  const previousPaths = currentKind.success
    ? applicableTriggerPaths(currentKind.data, previous["trigger.frequency"])
    : [];
  for (const path of previousPaths) {
    if (applicablePaths.includes(path) || !fields.has(path) || !Object.hasOwn(previous, path)) continue;
    const problem = patchFieldProblem(input, fields, path, operation);
    if (problem) problems.push(problem);
  }
  problems.push(...scheduleProblem(trigger, action));
  if (problems.length) return fieldFailure(problems);
  return accept({ trigger: PlanScheduleSchema.parse(trigger), params });
}

async function prepareUpdate(
  input: PlanPolicyInput,
  patch: PlanParams,
  operation: "update" | "restoreDefaults",
  verifyObject: VerifyPlanObject,
): Promise<Validation<PreparedUpdate>> {
  const action = input.action;
  if (!action || action.actionId !== input.plan.actionId) return reject({ kind: "unavailable" });
  if (!mayUseOperation(input, operation)) return reject({ kind: "forbidden" });
  const fields = fieldsForDefinition(action, activeDefinition(input));
  const paths = Object.keys(patch);
  if (!paths.length) return reject({ kind: "invalid" });

  const definition = activeDefinition(input);
  const defaults = definition ? presetFields(definition, fields) : {};
  const oldValues = planValues(input, fields);
  const nextValues = { ...oldValues };
  const overrides = input.plan.managementKind === "builtin" ? { ...input.plan.overrides } : null;
  const errors: PlanFieldError[] = [];
  for (const [path, submitted] of Object.entries(patch)) {
    if (paths.some((other) => other.startsWith(`${path}.`) || path.startsWith(`${other}.`))) {
      errors.push(fieldError(path, "invalid"));
      continue;
    }
    const reset = isReset(submitted);
    if (reset && overrides && canRemoveOverride(input, fields, path) && !definition?.overridable.includes(path)) {
      delete overrides[path];
      continue;
    }
    const problem = patchFieldProblem(input, fields, path, operation);
    if (problem) {
      errors.push(problem);
      continue;
    }
    const value = reset ? defaults[path] : submitted;
    if ((reset && !overrides) || (value === undefined && path.startsWith("params.") && fields.get(path)!.required)) {
      errors.push(fieldError(path, "invalid"));
      continue;
    }
    if (reset && !fieldWritable(input, fields.get(path)!, "restoreDefaults")) {
      errors.push(fieldError(path, "forbidden"));
      continue;
    }
    if (value !== undefined) {
      const invalidValue = await checkField(action, input.principal, fields.get(path)!, value, verifyObject);
      if (invalidValue) {
        errors.push(invalidValue);
        continue;
      }
      nextValues[path] = value;
    } else {
      delete nextValues[path];
    }
    if (overrides) {
      if (reset) delete overrides[path];
      else overrides[path] = submitted;
    }
  }
  if (errors.length) return fieldFailure(errors);
  const configuration = assembleConfiguration(action, input, fields, oldValues, nextValues, patch, operation);
  if (!configuration.ok) return configuration;
  return accept({ writeSet: patch, configuration: configuration.value, overrides });
}

export async function validatePlanUpdate(
  input: PlanPolicyInput,
  raw: unknown,
  verifyObject: VerifyPlanObject,
): Promise<Validation<PreparedUpdate>> {
  const request = PlanUpdateInputSchema.safeParse(raw);
  if (!request.success) return reject({ kind: "invalid" });
  const access = verifyWrite(input, request.data);
  if (!access.ok) return access;
  return prepareUpdate(input, request.data.patch, "update", verifyObject);
}

export async function validatePlanRestoreDefaults(
  input: PlanPolicyInput,
  raw: unknown,
  verifyObject: VerifyPlanObject,
): Promise<Validation<PreparedUpdate>> {
  const request = PlanRestoreDefaultsInputSchema.safeParse(raw);
  if (!request.success) return reject({ kind: "invalid" });
  const access = verifyWrite(input, request.data);
  if (!access.ok) return access;
  const fields =
    request.data.fields ?? restorableFields(input, input.action ? declaredFields(input.action) : new Map());
  return prepareUpdate(
    input,
    Object.fromEntries(fields.map((path) => [path, { reset: true }])),
    "restoreDefaults",
    verifyObject,
  );
}

export async function validatePlanDraft(
  action: ActionDefinition,
  principal: PolicyPrincipal,
  availability: PlanAvailability,
  operation: "preview" | "createUser",
  raw: unknown,
  verifyObject: VerifyPlanObject,
): Promise<Validation<PlanDraft>> {
  const request = PlanDraftSchema.safeParse(raw);
  if (!request.success || request.data.actionId !== action.actionId) return reject({ kind: "invalid" });
  if (operation === "createUser" && principal.vaultReadOnly) return reject({ kind: "read-only" });
  if (
    !principal.permissions.includes(operation) ||
    action.userCreation === false ||
    !allowsPluginSource(principal, (pluginId) => action.actionId.startsWith(`${pluginId}.`)) ||
    (operation === "createUser" && !hasWriteGrant(action, principal, operation)) ||
    (operation === "preview" &&
      ["cli", "http", "mcp"].includes(principal.identity[1]) &&
      action.externalUse === "none") ||
    (principal.identity[1] === "web" && action.workbenchUse === "desktop")
  )
    return reject({ kind: "forbidden" });
  if (availability.state !== "ready") return reject({ kind: "unavailable" });
  const { trigger, params, target } = request.data;
  const fields = declaredFields(action);
  const problems = scheduleProblem(trigger, action);
  const targetProblem = await objectProblem(action, principal, action.targetSelectorId, verifyObject, target);
  if (targetProblem) problems.push(fieldError("target", targetProblem));
  const values = configurationFields({ trigger, params }, fields);
  for (const [path] of parameterLeaves(params, fields)) {
    if (!fields.has(path)) problems.push(fieldError(path, "unknown"));
  }
  const effectiveParams: PlanParams = {};
  for (const [path, field] of fields) {
    const value = Object.hasOwn(values, path) ? values[path] : field.defaultValue;
    if (path.startsWith("params.") && value !== undefined) {
      if (
        Object.hasOwn(values, path) &&
        (!isVisible(principal, path) || principal.writableFields?.has(path) === false)
      ) {
        problems.push(fieldError(path, "forbidden"));
        continue;
      }
      if (Object.hasOwn(values, path) && field.fixedReason && !field.inputOnCreate) {
        problems.push(fieldError(path, "fixed"));
        continue;
      }
      setField(effectiveParams, path.slice("params.".length), value);
    }
    if (value === undefined) {
      if (path.startsWith("params.") && field.required) problems.push(fieldError(path, "invalid"));
      continue;
    }
    const problem = await checkField(action, principal, field, value, verifyObject);
    if (problem) problems.push(problem);
  }
  return problems.length ? fieldFailure(problems) : accept({ ...request.data, params: effectiveParams });
}

export function actionRegistrationProblems(action: ActionDefinition, pluginId: string): PlanFieldError[] {
  const problems: PlanFieldError[] = [];
  if (!action.actionId.startsWith(`${pluginId}.`) || action.actionId.length === pluginId.length + 1) {
    problems.push(fieldError("actionId", "not-owned"));
  }
  for (const field of action.fields) {
    if (!isDeclaredActionField(action, field)) problems.push(fieldError(field.path, "unknown"));
    if (field.kind === "enum" && field.choices.some(({ value }) => isReset(value)))
      problems.push(fieldError(field.path, "invalid"));
    if (field.defaultValue !== undefined) {
      const problem = fieldValueProblem(field, field.defaultValue);
      if (problem) problems.push(fieldError(field.path, problem));
    }
  }
  return problems;
}

export function builtinRegistrationProblems(
  definition: BuiltinPlanDefinition,
  action: ActionDefinition,
  pluginId: string,
): PlanFieldError[] {
  const problems = scheduleProblem(definition.defaults.trigger, action);
  if (!definition.definitionId.startsWith(`${pluginId}.`) || definition.definitionId.length === pluginId.length + 1) {
    problems.push(fieldError("definitionId", "not-owned"));
  }
  if (definition.actionId !== action.actionId) problems.push(fieldError("actionId", "invalid"));
  const base = declaredFields(action);
  for (const [path, choices] of Object.entries(definition.overrideChoices ?? {})) {
    const field = base.get(path);
    if (
      !field ||
      field.kind === "object" ||
      choices.some(({ value }) => isReset(value) || fieldValueProblem(field, value))
    )
      problems.push(fieldError(path, "invalid"));
  }
  const fields = fieldsForDefinition(action, definition);
  const values = presetFields(definition, fields);
  for (const path of Object.keys(values)) {
    const field = fields.get(path);
    if (!field) {
      problems.push(fieldError(path, "unknown"));
      continue;
    }
    const problem = fieldValueProblem(field, values[path]!);
    if (problem) problems.push(fieldError(path, problem));
  }
  for (const [path, field] of fields) {
    if (path.startsWith("params.") && field.required && !Object.hasOwn(values, path))
      problems.push(fieldError(path, "invalid"));
  }
  for (const path of definition.overridable) {
    const field = fields.get(path);
    if (!field) problems.push(fieldError(path, "unknown"));
    else if (field.fixedReason) problems.push(fieldError(path, "fixed"));
  }
  for (const path of Object.keys(definition.fixed)) {
    if (!fields.has(path) && !Object.hasOwn(immutableReasons, path)) problems.push(fieldError(path, "unknown"));
  }
  const effectiveTrigger = Object.fromEntries(
    Object.entries(values)
      .filter(([path]) => path.startsWith("trigger."))
      .map(([path, value]) => [path.slice("trigger.".length), value]),
  );
  problems.push(...scheduleProblem(effectiveTrigger, action));
  return problems;
}
