import { randomUUID } from "node:crypto";
import {
  ActionDirectorySchema,
  PlanDetailSchema,
  PlanMutationResultSchema,
  type ActionDefinition,
  type BuiltinPlanDefinition,
} from "@huhu/contracts";
import { expect, test } from "vitest";
import {
  admitted,
  builtinAction,
  directory,
  everyMinute,
  first,
  open,
  request,
  second,
} from "./plan-runtime-fixture.js";

test("registration supplies the directory, typed fields, locked policy and per-object execution history", async () => {
  const field = { required: false, nullable: false };
  const action: ActionDefinition = {
    ...builtinAction,
    fields: [
      { ...field, kind: "text", path: "params.message", label: "Message" },
      {
        ...field,
        kind: "enum",
        path: "params.mode",
        label: "Mode",
        choices: [
          { value: "brief", label: "Brief" },
          { value: "full", label: "Full" },
        ],
      },
      {
        ...field,
        kind: "object",
        path: "params.related",
        label: "Related object",
        selectorId: builtinAction.targetSelectorId,
      },
    ],
  };
  const builtin: BuiltinPlanDefinition = {
    actionId: action.actionId,
    definitionId: "fixture.per-object",
    version: "1",
    instanceScope: "object",
    defaults: { trigger: everyMinute, params: { mode: "brief", message: "Hello", related: second } },
    fixed: { "params.mode": { value: "brief", reason: "The source controls this format" } },
    overridable: ["params.message", "params.related"],
    operations: ["update", "runNow"],
  };
  const env = await open(directory(), { action, builtin });
  const directoryView = ActionDirectorySchema.parse(await env.call("actions", {}));
  expect(directoryView.actions).toContainEqual(
    expect.objectContaining({
      actionId: action.actionId,
      pluginId: "fixture",
      fields: expect.arrayContaining(action.fields.map((field) => expect.objectContaining(field))),
    }),
  );
  const one = await env.scoped.ensureBuiltin(builtin.definitionId, first);
  const two = await env.scoped.ensureBuiltin(builtin.definitionId, second);
  expect(two.planId).not.toBe(one.planId);
  expect(await env.scoped.ensureBuiltin(builtin.definitionId, first)).toEqual(one);
  const read = () => env.call("read", { planId: one.planId }).then((data) => PlanDetailSchema.parse(data));
  const original = await read();
  expect(original.policy.fixedFields).toContainEqual({
    path: "params.mode",
    reason: "The source controls this format",
    safeValue: "brief",
  });
  const mixed = PlanMutationResultSchema.parse(
    await env.call("update", { ...request(one), patch: { "params.message": "Changed", "params.mode": "full" } }),
  );
  expect(mixed).toMatchObject({ outcome: "not-accepted" });
  expect(await read()).toEqual(original);
  const draft = { ...env.draft(everyMinute), params: { message: "Hello", mode: "full", related: second } };
  expect(await env.call("preview", draft)).toMatchObject({ target: first, safeSummary: "Ready" });
  const user = PlanMutationResultSchema.parse(await env.call("createUser", { ...draft, intentId: randomUUID() }));
  if (user.outcome !== "completed") throw new Error(JSON.stringify(user));
  const occurrence = admitted(await env.run(request(user.plan)));
  await env.tick();
  expect(env.callbacks.execute).toHaveBeenCalledTimes(1);
  expect(env.callbacks.execute.mock.calls[0]?.[0]).toMatchObject({ target: first, params: draft.params });
  expect(await env.detail(occurrence.occurrenceId)).toMatchObject({
    occurrence: { plan: { planId: user.plan.planId }, state: "completed" },
    effects: [{ operationRef: occurrence.operationRef }],
  });
  expect(await env.history(two.planId)).toEqual([]);
});
