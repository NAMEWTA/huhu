import {
  ActionDefinitionSchema,
  AutomationObjectRefSchema,
  BuiltinPlanDefinitionSchema,
  errors,
  type ActionDefinition,
  type AutomationActionHandlers,
  type AutomationActionReceipt,
  type AutomationObjectRef,
  type BuiltinPlanDefinition,
  type PlanRef,
  type PlanMutationResultSchema,
  type PlanOperationInput,
} from "@huhu/contracts";
import type { HuhuApi, ScopedServiceBinding } from "@huhu/kernel";
import type { z } from "zod";
import { actionRegistrationProblems, builtinRegistrationProblems, type VerifyPlanObject } from "./policy.js";

export const AUTOMATIONS_HOST_SERVICE = "automations.host";

export interface AutomationRegistration {
  registerAction(definition: ActionDefinition, handlers: ActionRegistrationHandlers): () => void;
  registerBuiltin(definition: BuiltinPlanDefinition): () => void;
}

interface BuiltinPlanLifecycle {
  ensureBuiltin(definitionId: string, object: AutomationObjectRef): Promise<PlanRef>;
  retireBuiltin(definitionId: string, object: AutomationObjectRef): PlanRef | null;
  runNow(input: PlanOperationInput): z.infer<typeof PlanMutationResultSchema>;
}

export type AutomationPlanHost = AutomationRegistration & BuiltinPlanLifecycle;

export type RegisteredAutomationHandlers = Omit<AutomationActionHandlers, "execute"> & {
  execute(...args: Parameters<AutomationActionHandlers["execute"]>): Promise<AutomationActionReceipt & { outcome?: "no-change" }>;
};
type ActionRegistrationHandlers = RegisteredAutomationHandlers & {
  verifyObject: VerifyPlanObject;
  /** Supplied by the trusted external host from the installed command bindings. */
  commandRevision?: string;
};

export interface RegisteredAutomationAction {
  readonly definition: ActionDefinition;
  readonly pluginId: string;
  readonly origin: ScopedServiceBinding["consumer"]["origin"];
  readonly commandRevision: string | null;
  readonly signal: AbortSignal;
  readonly handlers: RegisteredAutomationHandlers;
  readonly verifyObject: VerifyPlanObject;
  assertCurrent(): void;
}

interface ActionEntry extends RegisteredAutomationAction {
  readonly binding: ScopedServiceBinding;
}

interface BuiltinEntry {
  definition: BuiltinPlanDefinition;
  action: ActionEntry;
}

/** Holds only live callbacks for the Automations provider in this Vault. */
export class ActionRegistry {
  private readonly actions = new Map<string, ActionEntry>();
  private readonly builtins = new Map<string, BuiltinEntry>();

  constructor(private readonly vaultId: string) {}

  provide(api: HuhuApi, lifecycle?: (binding: ScopedServiceBinding) => BuiltinPlanLifecycle): () => void | Promise<void> {
    return api.provideScoped<AutomationRegistration>(AUTOMATIONS_HOST_SERVICE, (binding) => {
      this.assertRegistration(binding);
      return {
        registerAction: (definition, handlers) => this.registerAction(binding, definition, handlers),
        registerBuiltin: (definition) => this.registerBuiltin(binding, definition),
        ...lifecycle?.(binding),
      };
    });
  }

  getAction(id: string): RegisteredAutomationAction | undefined {
    const entry = this.actions.get(id);
    if (!entry || !this.isCurrent(entry)) return undefined;
    const { definition, pluginId, origin, commandRevision, signal, handlers, verifyObject, assertCurrent } = entry;
    return { definition: structuredClone(definition), pluginId, origin, commandRevision, signal, handlers: { ...handlers }, verifyObject, assertCurrent };
  }

  listActions(): RegisteredAutomationAction[] {
    return [...this.actions.keys()].flatMap((id) => this.getAction(id) ?? []);
  }

  getBuiltin(id: string): BuiltinPlanDefinition | undefined {
    const entry = this.builtins.get(id);
    return entry && this.isCurrent(entry.action) ? structuredClone(entry.definition) : undefined;
  }

  listBuiltinVersions(): Array<readonly [string, string]> {
    return [...this.builtins.values()].filter(({ action }) => this.isCurrent(action)).map(({ definition }) => [definition.definitionId, definition.version]);
  }

  builtinFor(binding: ScopedServiceBinding, id: string) {
    this.assertRegistration(binding);
    const entry = this.builtins.get(id);
    if (binding.consumer.origin !== "builtin" || entry?.action.binding.consumer !== binding.consumer || entry.action.binding.provider !== binding.provider) {
      throw errors.permissionDenied(id);
    }
    const assertCurrent = () => {
      this.assertRegistration(binding);
      if (this.builtins.get(id) !== entry) throw errors.permissionDenied(id);
      entry.action.assertCurrent();
    };
    assertCurrent();
    return { definition: structuredClone(entry.definition), action: this.getAction(entry.definition.actionId)!, assertCurrent };
  }

  private isCurrent(entry: ActionEntry): boolean {
    try {
      entry.assertCurrent();
      return true;
    } catch {
      return false;
    }
  }

  private assertRegistration(binding: ScopedServiceBinding): void {
    binding.assertActive();
    const { consumer, provider } = binding;
    if (consumer.vaultId !== this.vaultId || provider.vaultId !== this.vaultId || provider.pluginId !== "automations" || (consumer.origin === "external" && !consumer.grants.includes("automations.register"))) {
      throw errors.permissionDenied(AUTOMATIONS_HOST_SERVICE);
    }
  }

  private registerAction(binding: ScopedServiceBinding, raw: ActionDefinition, callbacks: ActionRegistrationHandlers): () => void {
    this.assertRegistration(binding);
    const parsed = ActionDefinitionSchema.safeParse(raw);
    if (!parsed.success) throw errors.invalidInput("动作声明无效", parsed.error.issues);
    const definition = parsed.data;
    const pluginId = binding.consumer.pluginId;
    const problems = actionRegistrationProblems(definition, pluginId);
    if (problems.length) throw errors.invalidInput("动作登记校验失败", problems);
    if (this.actions.has(definition.actionId)) throw errors.nameConflict(definition.actionId);
    if (typeof callbacks.preflight !== "function" || typeof callbacks.execute !== "function" || typeof callbacks.verifyObject !== "function" || (callbacks.inspect !== undefined && typeof callbacks.inspect !== "function")) {
      throw errors.invalidInput("动作处理函数不完整");
    }

    const lifetime = new AbortController();
    const signal = AbortSignal.any([binding.signal, lifetime.signal]);
    const assertCurrent = () => {
      signal.throwIfAborted();
      this.assertRegistration(binding);
    };
    const target = definition.selectors.find(({ selectorId }) => selectorId === definition.targetSelectorId)!;
    const assertTarget = (reference: unknown) => {
      const parsed = AutomationObjectRefSchema.safeParse(reference);
      if (!parsed.success || parsed.data.kind !== target.kind) throw errors.invalidInput("动作目标与已登记选择器不匹配");
    };
    const run = async <T>(callerSignal: AbortSignal, invoke: (signal: AbortSignal) => Promise<T>): Promise<T> => {
      assertCurrent();
      const active = AbortSignal.any([signal, callerSignal]);
      active.throwIfAborted();
      const result = await invoke(active);
      active.throwIfAborted();
      assertCurrent();
      return result;
    };
    const { preflight, execute, inspect, verifyObject } = callbacks;
    const entry: ActionEntry = {
      definition,
      pluginId,
      origin: binding.consumer.origin,
      commandRevision: callbacks.commandRevision || null,
      signal,
      binding,
      assertCurrent,
      handlers: {
        preflight: (input, context) =>
          run(context.signal, (active) => {
            assertTarget(input.target);
            return preflight(structuredClone(input), { principal: [...context.principal], signal: active });
          }),
        execute: (input, context) =>
          run(context.signal, (active) => {
            assertTarget(input.target);
            return execute(structuredClone(input), { principal: [...context.principal], occurrence: structuredClone(context.occurrence), signal: active });
          }),
        ...(inspect && { inspect: (operationRef, context) => run(context.signal, (active) => inspect(operationRef, { principal: [...context.principal], signal: active })) }),
      },
      verifyObject: async (selector, reference, principal) => {
        assertCurrent();
        if (principal.vaultId !== this.vaultId) return "not-owned";
        const declared = definition.selectors.find(({ selectorId }) => selectorId === selector.selectorId);
        const parsed = AutomationObjectRefSchema.safeParse(reference);
        if (!declared || !parsed.success || parsed.data.kind !== declared.kind) return "invalid";
        const result = await verifyObject(structuredClone(declared), parsed.data, structuredClone(principal));
        assertCurrent();
        return result;
      },
    };
    const remove = () => {
      if (this.actions.get(definition.actionId) !== entry) return;
      this.actions.delete(definition.actionId);
      for (const [id, builtin] of this.builtins) if (builtin.action === entry) this.builtins.delete(id);
      lifetime.abort();
    };
    binding.onDispose(remove);
    this.actions.set(definition.actionId, entry);
    return remove;
  }

  private registerBuiltin(binding: ScopedServiceBinding, raw: BuiltinPlanDefinition): () => void {
    this.assertRegistration(binding);
    if (binding.consumer.origin !== "builtin") throw errors.permissionDenied("登记内置计划定义");
    const parsed = BuiltinPlanDefinitionSchema.safeParse(raw);
    if (!parsed.success) throw errors.invalidInput("内置计划定义无效", parsed.error.issues);
    const definition = parsed.data;
    const action = this.actions.get(definition.actionId);
    if (!action || action.binding.consumer !== binding.consumer || action.binding.provider !== binding.provider || !this.isCurrent(action)) {
      throw errors.permissionDenied(definition.actionId);
    }
    const problems = builtinRegistrationProblems(definition, action.definition, binding.consumer.pluginId);
    if (problems.length) throw errors.invalidInput("内置计划定义校验失败", problems);
    if (this.builtins.has(definition.definitionId)) throw errors.nameConflict(definition.definitionId);
    const entry = { definition, action };
    const remove = () => {
      if (this.builtins.get(definition.definitionId) === entry) this.builtins.delete(definition.definitionId);
    };
    binding.onDispose(remove);
    this.builtins.set(definition.definitionId, entry);
    return remove;
  }
}
