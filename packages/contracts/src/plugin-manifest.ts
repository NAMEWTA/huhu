import { z } from "zod";
import { ActionDefinitionSchema } from "./automation-plan-definition.js";

const PluginId = z.string().regex(/^[a-z][a-z0-9-]*$/);
const CommandId = z.string().regex(/^[a-z][a-z0-9-]*$/);

const ExternalCommandSchema = z
  .strictObject({
    owner: PluginId,
    commandId: CommandId,
    title: z.string().min(1).max(120),
    description: z.string().min(1).max(1000),
    input: z.record(z.string(), z.unknown()),
    output: z.record(z.string(), z.unknown()),
    scope: z.enum(["read", "write"]),
    risk: z.enum(["normal", "high"]),
    retry: z.enum(["read-only", "durable-steps"]),
    dependencies: z
      .array(
        z
          .string()
          .regex(/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+$/)
          .max(128),
      )
      .max(40),
  })
  .refine(({ scope, retry }) => (scope === "read") === (retry === "read-only"), "命令范围与重试语义不一致");

export const ManifestAutomationActionSchema = z.strictObject({
  definition: ActionDefinitionSchema,
  executeCommandId: CommandId,
  preflightCommandId: CommandId.optional(),
  inspectCommandId: CommandId.optional(),
});
export type ManifestAutomationAction = z.infer<typeof ManifestAutomationActionSchema>;

export const PluginManifestSchema = z
  .object({
    id: PluginId,
    title: z.string().min(1),
    description: z.string(),
    version: z.string().regex(/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/),
    origin: z.enum(["builtin", "external"]),
    dependsOn: z.array(PluginId).default([]),
    optionalDeps: z.array(PluginId).default([]),
    permissions: z.array(z.string()).default([]),
    defaultEnabled: z.boolean().optional(),
    activation: z.enum(["vault-open", "on-demand"]).default("vault-open"),
    contributes: z
      .object({
        modules: z.array(z.string()).default([]),
        settingsPages: z.array(z.string()).default([]),
        homeWidgets: z.array(z.string()).default([]),
        commands: z.array(z.string()).default([]),
        commandDescriptors: z.array(ExternalCommandSchema).max(40).optional(),
        automationActions: z.array(ManifestAutomationActionSchema).max(40).optional(),
        capabilities: z.array(z.string()).default([]),
        fileKinds: z.array(z.string()).default([]),
      })
      .default({ modules: [], settingsPages: [], homeWidgets: [], commands: [], capabilities: [], fileKinds: [] }),
  })
  .superRefine(({ id, contributes }, context) => {
    const actions = contributes.automationActions;
    if (!actions?.length) return;
    const commands = new Map<string, z.infer<typeof ExternalCommandSchema>>();
    const duplicateCommands = new Set<string>();
    for (const command of contributes.commandDescriptors ?? []) {
      if (commands.has(command.commandId)) duplicateCommands.add(command.commandId);
      commands.set(command.commandId, command);
    }
    const actionIds = new Set<string>();
    actions.forEach((action, index) => {
      const { actionId } = action.definition;
      const base = ["contributes", "automationActions", index];
      if (!actionId.startsWith(`${id}.`) || actionId.length === id.length + 1 || actionIds.has(actionId)) {
        context.addIssue({
          code: "custom",
          path: [...base, "definition", "actionId"],
          message: "动作 ID 必须归属此插件且不得重复",
        });
      }
      actionIds.add(actionId);
      const phaseCommands = new Set<string>();
      for (const phase of ["executeCommandId", "preflightCommandId", "inspectCommandId"] as const) {
        const commandId = action[phase];
        if (!commandId) continue;
        const command = commands.get(commandId);
        const name = `extensions.${id}.${commandId}`;
        const path = [...base, phase];
        if (
          !command ||
          command.owner !== id ||
          duplicateCommands.has(commandId) ||
          phaseCommands.has(commandId) ||
          contributes.commands.includes(commandId) ||
          contributes.capabilities.includes(name)
        ) {
          context.addIssue({ code: "custom", path, message: "阶段须引用本插件声明的唯一命令" });
        } else if (phase !== "executeCommandId" && command.scope !== "read") {
          context.addIssue({ code: "custom", path, message: "预检与核对须引用只读命令" });
        } else if (command.input["type"] !== "object" || command.output["type"] !== "object") {
          context.addIssue({ code: "custom", path, message: "动作命令的输入与输出须声明对象结构" });
        }
        phaseCommands.add(commandId);
      }
    });
  });
export type PluginManifest = z.infer<typeof PluginManifestSchema>;

/** 校验依赖图：返回依赖环（若有）；用于清单加载时拒绝循环依赖。 */
export function findDependencyCycle(manifests: readonly Pick<PluginManifest, "id" | "dependsOn">[]): string[] | null {
  const deps = new Map(manifests.map((m) => [m.id, m.dependsOn]));
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const visit = (id: string): string[] | null => {
    if (state.get(id) === 2) return null;
    if (state.get(id) === 1) return [...stack.slice(stack.indexOf(id)), id];
    state.set(id, 1);
    stack.push(id);
    for (const d of deps.get(id) ?? []) {
      const c = visit(d);
      if (c) return c;
    }
    stack.pop();
    state.set(id, 2);
    return null;
  };
  for (const m of manifests) {
    const c = visit(m.id);
    if (c) return c;
  }
  return null;
}
