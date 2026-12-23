import {
  ActionDefinitionSchema,
  ActionDescriptorSchema,
  BuiltinPlanDefinitionSchema,
  PlanFieldPolicySchema,
  PlanPrincipalSchema,
  PlanSchema,
  stablePrincipal,
  type ActionDefinition,
  type Plan,
} from "@huhu/contracts";
import { describe, expect, test, vi } from "vitest";
import {
  actionRegistrationProblems,
  builtinRegistrationProblems,
  computePolicy,
  describeAction,
  planSourceAvailability,
  validatePlanDraft,
  validatePlanOperation,
  validatePlanRestoreDefaults,
  validatePlanUpdate,
  type PlanPolicyInput,
  type PolicyPrincipal,
  type VerifyPlanObject,
} from "../src/engine/policy.js";

const at = "2026-12-06T03:15:00.000Z";
const owner = { scope: "device", vaultId: "vault", machineId: "machine" } as const;
const principal: PolicyPrincipal = {
  identity: ["vault-instance", "desktop", "desktop"],
  vaultId: owner.vaultId,
  vaultReadOnly: false,
  permissions: [
    "read",
    "history",
    "preview",
    "createUser",
    "update",
    "pause",
    "resume",
    "runNow",
    "delete",
    "restoreDefaults",
  ],
};
const ready = { state: "ready" } as const;
const task = { kind: "task", id: "task-a" };
const selector = { selectorId: "tasks.task", kind: "task", label: "任务" };
const commonAction = {
  version: "1",
  title: "测试动作",
  description: "从登记内容生成表单",
  selectors: [selector],
  targetSelectorId: selector.selectorId,
  missed: { allowed: [{ kind: "skip" }], default: { kind: "skip" } },
  overlap: "skip",
  redeliver: "never",
  externalUse: "write",
};
const field = { required: true, nullable: false };
const scan = ActionDefinitionSchema.parse({
  ...commonAction,
  actionId: "tasks.dispatch.scan",
  triggers: ["interval"],
  fields: [
    {
      ...field,
      path: "trigger.every",
      label: "频率",
      kind: "enum",
      choices: [
        { value: 15, label: "15 分钟" },
        { value: 30, label: "30 分钟" },
        { value: 60, label: "60 分钟" },
      ],
    },
    { ...field, path: "params.scan.instruction", label: "扫描条件", kind: "text", sensitive: true },
    { ...field, path: "params.scan.limit", label: "上限", kind: "number", min: 2, max: 10, step: 2 },
    { ...field, path: "params.scan.filter", label: "筛选任务", kind: "object", selectorId: selector.selectorId },
  ],
});
const definition = BuiltinPlanDefinitionSchema.parse({
  definitionId: "tasks.default-scan",
  version: "1",
  actionId: scan.actionId,
  instanceScope: "device",
  defaults: {
    trigger: { kind: "interval", every: 15, unit: "minutes" },
    params: { scan: { instruction: "sensitive-instruction-value", limit: 2, filter: task } },
  },
  fixed: {
    "trigger.unit": { value: "minutes", reason: "扫描使用分钟" },
    "params.scan.instruction": { value: "sensitive-instruction-value", reason: "Tasks 提供扫描条件" },
    owner: { value: owner, reason: "仅指定设备处理任务" },
  },
  overridable: ["trigger.every", "params.scan.limit", "params.scan.filter"],
  operations: ["update", "pause", "resume", "restoreDefaults", "runNow"],
});
const reminder = ActionDefinitionSchema.parse({
  ...commonAction,
  actionId: "tasks.todo.remind",
  triggers: ["once"],
  fields: [],
});
const planBase = {
  planId: "p",
  revision: "r1",
  source: { plugin: "tasks", object: task },
  owner,
  target: task,
  intent: "enabled",
  createdBy: principal.identity,
  createdAt: at,
  updatedAt: at,
  retiredAt: null,
};
const builtin = PlanSchema.parse({
  ...planBase,
  managementKind: "builtin",
  actionId: scan.actionId,
  createdVia: "builtin-ensure",
  definitionId: definition.definitionId,
  definitionVersion: definition.version,
  definitionSnapshot: definition,
  actionSnapshot: describeAction(scan, "tasks"),
  scopeKey: "scope",
  overrides: { "trigger.every": 30 },
});
const user = PlanSchema.parse({
  ...planBase,
  managementKind: "user",
  actionId: reminder.actionId,
  createdVia: "source",
  actionSnapshot: describeAction(reminder, "tasks"),
  trigger: { kind: "once", at },
  params: {},
});
const scanInput: PlanPolicyInput = { plan: builtin, action: scan, definition, principal, availability: ready };
const reminderInput: PlanPolicyInput = {
  plan: user,
  action: reminder,
  definition: null,
  principal,
  availability: ready,
};
const request = { planId: "p", expectedRevision: "r1", intentId: "7707a84e-dc27-4888-a49d-fdb42f110892" };
const verifyObject: VerifyPlanObject = (_selector, reference) => {
  if (reference.id === "another-vault") return "not-owned";
  if (reference.id === "protected-task") return "forbidden";
  return "allowed";
};
const policy = ({ plan, action, definition, principal, availability }: PlanPolicyInput) =>
  PlanFieldPolicySchema.parse(computePolicy(plan, action, definition, principal, availability));

test("相同的 Tasks 来源分别输出内置扫描和用户提醒的字段与操作", () => {
  expect(builtin.source).toEqual(user.source);
  const builtinPolicy = policy(scanInput);
  expect(builtinPolicy.allowedOperations).toEqual(["update", "pause", "runNow", "restoreDefaults"]);
  expect(
    builtinPolicy.editableFields.find(({ path }) => path === "trigger.every")?.choices?.map(({ value }) => value),
  ).toEqual([15, 30, 60]);
  expect(builtinPolicy.fieldValues["trigger.every"]).toEqual({ safeValue: 30, source: "override" });
  expect(builtinPolicy.fixedFields).toContainEqual({ path: "owner", safeValue: owner, reason: "仅指定设备处理任务" });
  expect(builtinPolicy.fixedFields).toContainEqual({
    path: "params.scan.instruction",
    safeValue: null,
    reason: "Tasks 提供扫描条件",
  });
  expect(JSON.stringify(builtinPolicy)).not.toContain("sensitive-instruction-value");
  expect(policy(reminderInput).editableFields.map(({ path }) => path)).toEqual(["trigger.at"]);
  expect(policy(reminderInput).fixedFields.find(({ path }) => path === "target")?.reason).toBeTruthy();
  expect(policy(reminderInput).allowedOperations).toEqual(["update", "pause", "runNow", "delete"]);
});

test("混合补丁逐字段报错，合法频率也不会产生写集", async () => {
  const result = await validatePlanUpdate(
    scanInput,
    {
      ...request,
      patch: {
        "trigger.every": 60,
        "owner.vaultId": "other",
        "params.scan.unlisted": true,
        "params.scan.filter": { ...task, id: "another-vault" },
      },
    },
    verifyObject,
  );
  expect(result).toMatchObject({
    ok: false,
    error: {
      kind: "field-validation",
      fields: [
        { path: "owner.vaultId", reason: "fixed" },
        { path: "params.scan.unlisted", reason: "unknown" },
        { path: "params.scan.filter", reason: "not-owned" },
      ],
    },
  });
  expect(result).not.toHaveProperty("value");
  expect(policy(scanInput).fieldValues["trigger.every"]?.safeValue).toBe(30);
});

test.each([
  [
    { "params.scan": {}, "params.scan.limit": 4 },
    [
      ["params.scan", "invalid"],
      ["params.scan.limit", "invalid"],
    ],
  ],
  [
    { "trigger.every": 20, "params.scan.limit": 5 },
    [
      ["trigger.every", "out-of-range"],
      ["params.scan.limit", "out-of-range"],
    ],
  ],
  [
    { "trigger.every": null, "params.scan.limit": "4" },
    [
      ["trigger.every", "invalid"],
      ["params.scan.limit", "invalid"],
    ],
  ],
  [{ "params.scan.filter": { ...task, id: "protected-task" } }, [["params.scan.filter", "forbidden"]]],
  [{ "params.scan.filter": { ...task, vaultId: "foreign" } }, [["params.scan.filter", "invalid"]]],
] satisfies Array<[Record<string, unknown>, string[][]]>)(
  "拒绝重叠路径、类型、可空性、范围、步长或无权对象 %#",
  async (patch, expected) => {
    const result = await validatePlanUpdate(scanInput, { ...request, patch }, verifyObject);
    expect(
      !result.ok &&
        result.error.kind === "field-validation" &&
        result.error.fields.map(({ path, reason }) => [path, reason]),
    ).toEqual(expected);
  },
);

test("没有字段权限时只返回安全原因，也不会调用对象选择器", async () => {
  const restricted = { ...scanInput, principal: { ...principal, visibleFields: new Set(["trigger.every"]) } };
  const resolve = vi.fn(verifyObject);
  const result = await validatePlanUpdate(
    restricted,
    { ...request, patch: { "trigger.every": 60, "params.scan.filter": task } },
    resolve,
  );
  expect(result).toMatchObject({ ok: false, error: { fields: [{ path: "params.scan.filter", reason: "forbidden" }] } });
  expect(resolve).not.toHaveBeenCalled();
  expect(policy(restricted).fixedFields).toEqual([]);
});

test("解析器保留每个补丁键，未知危险键使整包无写集", async () => {
  const patch: unknown = JSON.parse('{"trigger.every":60,"__proto__":{"unexpected":true}}');
  const result = await validatePlanUpdate(scanInput, { ...request, patch }, verifyObject);
  expect(result).toMatchObject({
    ok: false,
    error: { fields: [{ path: "__proto__", reason: "unknown" }] },
  });
  expect(result).not.toHaveProperty("value");
});

test("暂停、恢复、运行、删除及过期修订走相同的许可判定", () => {
  expect(validatePlanOperation(scanInput, "pause", request).ok).toBe(true);
  expect(validatePlanOperation(scanInput, "resume", request)).toMatchObject({
    ok: false,
    error: { kind: "forbidden" },
  });
  expect(validatePlanOperation(scanInput, "delete", request)).toMatchObject({
    ok: false,
    error: { kind: "forbidden" },
  });
  expect(validatePlanOperation(reminderInput, "delete", request).ok).toBe(true);
  expect(validatePlanOperation(reminderInput, "runNow", { ...request, expectedRevision: "old" })).toEqual({
    ok: false,
    error: { kind: "revision-conflict", currentRevision: "r1" },
  });
  const paused = { ...scanInput, plan: { ...builtin, intent: "paused" } satisfies Plan };
  expect(policy(paused).allowedOperations).toEqual(["update", "resume", "restoreDefaults"]);
  expect(policy({ ...paused, action: { ...scan, runWhenPaused: true } }).allowedOperations).toContain("runNow");
});

test("执行入口、Vault、主体授权和插件可用性分别限制操作", () => {
  expect(
    policy({
      ...scanInput,
      principal: { ...principal, identity: ["vault-instance", "cli", "cli"] },
      action: { ...scan, externalUse: "none" },
    }).allowedOperations,
  ).toEqual([]);
  expect(
    policy({
      ...scanInput,
      principal: { ...principal, identity: ["vault-instance", "web", "web-key"] },
      action: { ...scan, workbenchUse: "desktop" },
    }).allowedOperations,
  ).toEqual([]);
  expect(
    policy({ ...scanInput, principal: { ...principal, permissions: ["read", "history"] } }).allowedOperations,
  ).toEqual([]);
  expect(policy({ ...scanInput, principal: { ...principal, vaultReadOnly: true } }).allowedOperations).toEqual([]);
  expect(
    policy({ ...scanInput, principal: { ...principal, identity: ["other-instance", "desktop", "desktop"] } })
      .fixedFields,
  ).toEqual([]);
  expect(policy({ ...scanInput, principal: { ...principal, actingPlugin: "another-plugin" } }).fixedFields).toEqual([]);

  const blocked = { state: "blocked", reason: "plugin-disabled", sourceReason: "dependency-disabled" } as const;
  const unavailable = policy({ ...scanInput, action: null, definition: null, availability: blocked });
  expect(unavailable.allowedOperations).toEqual([]);
  expect(unavailable.fixedFields).toContainEqual({
    path: "params.scan.filter",
    safeValue: task,
    reason: "由模块定义固定",
  });
  expect(unavailable.fixedFields).toContainEqual({
    path: "params.scan.instruction",
    safeValue: null,
    reason: "Tasks 提供扫描条件",
  });
  expect(policy({ ...reminderInput, action: null, availability: blocked }).allowedOperations).toEqual(["delete"]);
  expect(
    validatePlanOperation({ ...reminderInput, principal: { ...principal, vaultReadOnly: true } }, "delete", request),
  ).toMatchObject({ ok: false, error: { kind: "read-only" } });
});

test("插件只读取和预览自己来源的计划，调用主体不授予别的插件身份", async () => {
  const forCaller = (caller: `plugin:${string}`, subject: string): PolicyPrincipal => ({
    ...principal,
    identity: PlanPrincipalSchema.parse(["vault-instance", ...stablePrincipal(caller, subject)]),
  });
  const tasks = forCaller("plugin:tasks", "task-dispatch");
  const mail = forCaller("plugin:mail", "tasks");
  expect(PlanSchema.parse({ ...user, createdBy: tasks.identity }).createdBy).toEqual([
    "vault-instance",
    "plugin:tasks",
    "task-dispatch",
  ]);
  const draft = {
    actionId: reminder.actionId,
    target: task,
    trigger: { kind: "once", at },
    intent: "enabled",
    params: {},
  };
  const own = policy({ ...reminderInput, principal: tasks });
  expect(own.fixedFields).toContainEqual(expect.objectContaining({ path: "source", safeValue: user.source }));
  expect(own.allowedOperations).toEqual([]);
  expect(policy({ ...reminderInput, principal: mail }).fixedFields).toEqual([]);
  expect(await validatePlanDraft(reminder, tasks, ready, "preview", draft, verifyObject)).toMatchObject({ ok: true });
  expect(await validatePlanDraft(reminder, mail, ready, "preview", draft, verifyObject)).toMatchObject({
    ok: false,
    error: { kind: "forbidden" },
  });
  expect(await validatePlanDraft(reminder, tasks, ready, "createUser", draft, verifyObject)).toMatchObject({
    ok: false,
    error: { kind: "forbidden" },
  });
});

test("内部 scheduler 主体可保存和读取，仍受用户立即运行入口的权限限制", () => {
  const scheduled = PlanSchema.parse({ ...user, createdBy: ["vault-instance", "scheduler", "automations"] });
  expect(scheduled.createdBy).toEqual(["vault-instance", "scheduler", "automations"]);
  const scheduler = { ...principal, identity: scheduled.createdBy };
  const input = { ...reminderInput, principal: scheduler, plan: scheduled };
  expect(policy(input).fixedFields).toContainEqual(expect.objectContaining({ path: "source" }));
  expect(validatePlanOperation(input, "runNow", request)).toMatchObject({ ok: false, error: { kind: "forbidden" } });
});

test("按需激活不显示未运行告警，未确认清理仅给通用来源受阻", () => {
  expect(planSourceAvailability("dependency-disabled")).toEqual({
    state: "blocked",
    reason: "plugin-disabled",
    sourceReason: "dependency-disabled",
  });
  expect(planSourceAvailability("awaiting-activation")).toEqual({ state: "ready" });
  expect(planSourceAvailability("cleanup-unconfirmed")).toEqual({ state: "blocked", reason: "plugin-disabled" });
});

test("恢复仅清理获准的内置覆盖，采用当前默认值并保留暂停意图", async () => {
  const current = {
    ...definition,
    version: "2",
    defaults: { ...definition.defaults, trigger: { kind: "interval", every: 60, unit: "minutes" } as const },
  };
  if (builtin.managementKind !== "builtin") throw new Error("测试需要内置计划");
  const paused = { ...builtin, intent: "paused", definitionVersion: current.version } as const;
  const input = { ...scanInput, plan: paused, definition: current };
  const result = await validatePlanRestoreDefaults(input, request, verifyObject);
  expect(result).toMatchObject({
    ok: true,
    value: { writeSet: { "trigger.every": { reset: true } }, configuration: { trigger: { every: 60 } }, overrides: {} },
  });
  expect(paused.intent).toBe("paused");
  expect(paused.overrides).toEqual({ "trigger.every": 30 });
  expect(
    await validatePlanRestoreDefaults(input, { ...request, fields: ["trigger.unit"] }, verifyObject),
  ).toMatchObject({ ok: false, error: { fields: [{ path: "trigger.unit", reason: "fixed" }] } });
  expect(
    await validatePlanUpdate(reminderInput, { ...request, patch: { "trigger.at": { reset: true } } }, verifyObject),
  ).toMatchObject({ ok: false, error: { fields: [{ path: "trigger.at", reason: "invalid" }] } });
  expect(await validatePlanRestoreDefaults(reminderInput, request, verifyObject)).toMatchObject({
    ok: false,
    error: { kind: "forbidden" },
  });
});

describe("通用注册与用户草稿", () => {
  const action: ActionDefinition = ActionDefinitionSchema.parse({
    ...commonAction,
    actionId: "fixture.sample.run",
    triggers: ["once", "calendar", "cron"],
    fields: [
      { ...field, path: "params.profile.name", label: "名称", kind: "text" },
      {
        ...field,
        path: "params.profile.mode",
        label: "模式",
        kind: "enum",
        defaultValue: "brief",
        choices: [
          { value: "brief", label: "简短" },
          { value: "full", label: "详细" },
        ],
      },
      {
        ...field,
        path: "params.profile.related",
        label: "关联对象",
        kind: "object",
        selectorId: selector.selectorId,
        nullable: true,
      },
    ],
  });
  const draft = {
    actionId: action.actionId,
    target: task,
    trigger: { kind: "once", at },
    intent: "paused",
    params: { profile: { name: "示例", related: null } },
  };
  test("新增第三种动作只靠声明便能展示目录和校验预览、创建", async () => {
    expect(actionRegistrationProblems(action, "fixture")).toEqual([]);
    expect(actionRegistrationProblems(action, "tasks")).toMatchObject([{ path: "actionId", reason: "not-owned" }]);
    expect(builtinRegistrationProblems(definition, scan, "tasks")).toEqual([]);
    const descriptor = ActionDescriptorSchema.parse(describeAction(action, "fixture", principal));
    expect(descriptor.fields.filter(({ path }) => path.startsWith("params.")).map(({ kind }) => kind)).toEqual([
      "text",
      "enum",
      "object",
    ]);
    expect(descriptor.userCreationAllowed).toBe(true);
    const resolve = vi.fn(verifyObject);
    expect(await validatePlanDraft(action, principal, ready, "preview", draft, resolve)).toMatchObject({
      ok: true,
      value: { params: { profile: { name: "示例", mode: "brief", related: null } } },
    });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(await validatePlanDraft(action, principal, ready, "createUser", { ...draft, owner }, resolve)).toMatchObject(
      { ok: false, error: { kind: "invalid" } },
    );
    expect(
      await validatePlanDraft(
        action,
        principal,
        ready,
        "createUser",
        { ...draft, params: { "profile.name": "示例", profile: { related: task } } },
        resolve,
      ),
    ).toMatchObject({
      ok: false,
      error: {
        fields: expect.arrayContaining([
          { path: 'params["profile.name"]', reason: "unknown", message: expect.any(String) },
        ]),
      },
    });
  });

  test("允许原子切换触发方式，且在 cron 语法错时不给写集", async () => {
    const plan = PlanSchema.parse({
      ...planBase,
      managementKind: "user",
      createdVia: "centre",
      actionId: action.actionId,
      actionSnapshot: describeAction(action, "fixture"),
      trigger: draft.trigger,
      params: { profile: { ...draft.params.profile, mode: "brief" } },
    });
    const input = { ...reminderInput, plan, action };
    expect(
      await validatePlanUpdate(
        input,
        {
          ...request,
          patch: {
            "trigger.kind": "calendar",
            "trigger.frequency": "weekly",
            "trigger.startOn": "2026-12-07",
            "trigger.time": "09:00",
            "trigger.weekdays": [1, 3],
          },
        },
        verifyObject,
      ),
    ).toMatchObject({
      ok: true,
      value: {
        configuration: {
          trigger: {
            kind: "calendar",
            frequency: "weekly",
            startOn: "2026-12-07",
            time: "09:00",
            weekdays: [1, 3],
          },
        },
      },
    });
    expect(
      await validatePlanUpdate(
        input,
        { ...request, patch: { "trigger.kind": "cron", "trigger.expression": "99 8 * * *" } },
        verifyObject,
      ),
    ).toMatchObject({
      ok: false,
      error: { fields: [{ path: "trigger.expression", reason: "invalid" }] },
    });
  });
});

test("AW6 disabling a known source only grants pause on its enabled user plan to an authorized workbench", () => {
  const offline: PlanPolicyInput = {
    ...reminderInput,
    action: null,
    availability: { state: "blocked", reason: "plugin-disabled", sourceReason: "plugin-disabled" },
  };
  const operations = (change: Partial<PlanPolicyInput> = {}) => policy({ ...offline, ...change }).allowedOperations;
  expect(operations()).toEqual(["pause", "delete"]);
  const web: PolicyPrincipal = { ...principal, identity: ["vault-instance", "web", "key"] };
  expect(operations({ principal: web })).toContain("pause");
  expect(
    operations({
      principal: web,
      plan: { ...user, actionSnapshot: { ...user.actionSnapshot, workbenchUse: "desktop" } },
    }),
  ).not.toContain("pause");
  for (const reason of ["foreign-owner", "read-only", "connection-unavailable", "plugin-disabled"] as const) {
    expect(operations({ availability: { state: "blocked", reason } })).not.toContain("pause");
  }
  for (const entry of ["cli", "http", "mcp"] as const)
    expect(operations({ principal: { ...principal, identity: ["vault-instance", entry, "key"] } })).not.toContain(
      "pause",
    );
  expect(operations({ principal: { ...principal, actingPlugin: "tasks" } })).not.toContain("pause");
  expect(operations({ principal: { ...principal, vaultReadOnly: true } })).not.toContain("pause");
  expect(operations({ plan: builtin, definition: null })).not.toContain("pause");
  expect(operations({ plan: { ...user, intent: "paused" } })).toEqual(["delete"]);
});
