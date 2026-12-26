import { errors, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability, type CapabilityContext } from "@huhu/kernel";
import { ForwardRuleReceipt, sshCapabilityDescriptors, WorkspaceTemplateReceipt } from "./capabilities.js";
import type { WorkspaceTemplate } from "../shared/workspace.js";
import { SaveForward } from "../shared/forwarding.js";
import { changesForwardEndpoint, type ForwardRuleScope } from "./forward-rules.js";
import { assertSshManagement, boundSshRoutes, visibleSshRoutes } from "./public-resources.js";
import type { SshRuntime } from "./index.js";

export function registerWorkspaceRoutes({
  api,
  forwardRules,
  configurationRoutes,
  publicForwarding,
  forwarding,
  hostIntents,
  templates,
  runs,
  publicWorkspaces,
  requireWebSession,
}: SshRuntime) {
  const visibleForwardRules = (context: CapabilityContext) => {
    const routes = visibleSshRoutes(api.vault.files, context);
    return forwardRules.list().flatMap((rule) => {
      const route = routes.get(rule.hostId);
      return route?.targetIdentity === rule.boundTarget ? [{ rule, route }] : [];
    });
  };
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.forwardRulesList, (context) =>
      isWorkbenchCaller(context.caller) ? forwardRules.list() : visibleForwardRules(context).map(({ rule }) => rule),
    ),
  );
  const forwardRuleScope = (context: CapabilityContext, bindings: Parameters<typeof boundSshRoutes>[2]) => {
    const routes = configurationRoutes(context, bindings);
    const scope: ForwardRuleScope = ({ id, hostId, boundTarget }) => {
      if (routes.require([hostId]).get(hostId)?.targetIdentity !== boundTarget)
        throw errors.notFound("当前授权内的 SSH 转发规则");
      publicForwarding.assertInactive(id);
    };
    return { scope, authorize: routes.authorize };
  };
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.forwardRulesSave, (context, { bindings, intentKey, ...request }) => {
      const parsed = SaveForward.safeParse(request);
      if (!parsed.success) throw errors.invalidInput("SSH 转发规则配置无效");
      const input = parsed.data;
      const save = async (scope?: ForwardRuleScope, assertCurrent?: () => void) => {
        const result = await forwarding.save(input, context.signal, scope, assertCurrent);
        api.events.publish("entity.changed", {
          kind: "ssh-forward",
          id: result.id,
          op: input.previous ? "updated" : "created",
        });
        return result;
      };
      if (isWorkbenchCaller(context.caller)) return save();
      if (!hostIntents || !bindings || !intentKey) throw errors.invalidInput("外部保存需要主机路由版本和意图键");
      const routes = configurationRoutes(context, bindings);
      const authorize = () => {
        const current = input.previous && forwardRules.require(input.previous);
        if (!current || changesForwardEndpoint(current, input)) assertSshManagement(context);
        const bound = routes.require(current ? [current.hostId, input.hostId] : [input.hostId]);
        if (current && bound.get(current.hostId)?.targetIdentity !== current.boundTarget && !input.rebind)
          throw errors.notFound("当前授权内的原 SSH 转发规则");
        if (current) publicForwarding.assertInactive(current.id);
        return [...bound.values()].flatMap(({ route }) => route.map(({ hostId }) => hostId));
      };
      const current = input.previous && forwardRules.list().find(({ id }) => id === input.previous?.id);
      return hostIntents.run(context, sshCapabilityDescriptors.forwardRulesSave.name, {
        hosts: bindings.map(({ hostId }) => hostId),
        requiresManagement: !current || changesForwardEndpoint(current, input),
        intentKey,
        input: { ...input, bindings },
        output: ForwardRuleReceipt,
        authorize,
        run: async (assertCurrent) => {
          const { id, revision } = await save(() => authorize(), assertCurrent);
          return { id, revision };
        },
      });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.forwardRulesDelete, (context, { bindings, intentKey, ...input }) => {
      const remove = async (scope?: ForwardRuleScope) => {
        const result = await forwarding.delete(input, context.signal, scope);
        api.events.publish("entity.changed", { kind: "ssh-forward", id: input.id, op: "deleted" });
        return result;
      };
      if (isWorkbenchCaller(context.caller)) return remove();
      if (!hostIntents || !bindings || !intentKey) throw errors.invalidInput("外部删除规则需要主机路由版本和意图键");
      const { scope, authorize } = forwardRuleScope(context, bindings);
      authorize();
      return hostIntents.run(context, sshCapabilityDescriptors.forwardRulesDelete.name, {
        hosts: bindings.map(({ hostId }) => hostId),
        intentKey,
        input: { ...input, bindings },
        output: sshCapabilityDescriptors.forwardRulesDelete.output,
        authorize,
        run: () => remove(scope),
      });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.forwardRunsList, (context) =>
      isWorkbenchCaller(context.caller)
        ? [...forwarding.list(), ...publicForwarding.workbenchList()]
        : publicForwarding.list(context),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.forwardRunsStart, (context, input) => {
      if (isWorkbenchCaller(context.caller)) return forwarding.start(input, context.signal);
      if (!("attemptId" in input)) throw errors.invalidInput("外部 SSH 转发需要本主体连接和意图");
      return publicForwarding.start(context, input);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.forwardRunsResume, (context, input) => {
      if (isWorkbenchCaller(context.caller)) return forwarding.start(input, context.signal, true);
      if (!("attemptId" in input)) throw errors.invalidInput("恢复外部 SSH 转发需要原运行、新连接和意图");
      return publicForwarding.start(context, input, true);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.forwardRunsStop, (context, input) => {
      if (isWorkbenchCaller(context.caller))
        return "runId" in input ? publicForwarding.stopWorkbench(input.runId) : forwarding.stop(input, context.signal);
      if (!("intentKey" in input)) throw errors.invalidInput("停止外部 SSH 转发需要原运行、规则修订和意图");
      return publicForwarding.stop(context, input);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.workspaceTemplatesList, (context) => {
      if (isWorkbenchCaller(context.caller)) return templates.list();
      const routes = visibleSshRoutes(api.vault.files, context);
      return templates
        .list()
        .filter(({ panes }) => panes.every(({ hostId, target }) => routes.get(hostId)?.targetIdentity === target))
        .map((template) => ({ ...template, panes: template.panes.map(({ hostId, target }) => ({ hostId, target })) }));
    }),
  );
  const templateWriteScope = (
    context: CapabilityContext,
    bindings: Parameters<typeof boundSshRoutes>[2],
    hostIds: readonly string[],
    editing: boolean,
  ) => {
    const configuration = configurationRoutes(context, bindings);
    return {
      authorize: configuration.authorize,
      scope: (previous: WorkspaceTemplate | undefined) => {
        if (editing && !previous) throw errors.notFound("SSH 工作区模板");
        const original = previous?.panes ?? [];
        const routes = configuration.require([...hostIds, ...original.map(({ hostId }) => hostId)]);
        if (original.some(({ hostId, target }) => routes.get(hostId)?.targetIdentity !== target))
          throw errors.notFound("当前授权内的 SSH 工作区模板绑定");
        return new Map([...routes].map(([id, route]) => [id, route.targetIdentity]));
      },
    };
  };
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.workspaceTemplatesSave, (context, { bindings, intentKey, ...input }) => {
      if (isWorkbenchCaller(context.caller)) return templates.save(input, context.signal);
      if (!hostIntents || !bindings || !intentKey) throw errors.invalidInput("外部保存模板需要主机路由版本和意图键");
      if (input.panes.some(({ loginCommand }) => loginCommand !== undefined) || input.rebindHostIds?.length)
        throw errors.permissionDenied("SSH 模板登录命令与端点重绑");
      const hostIds = input.panes.map(({ hostId }) => hostId);
      const { authorize, scope } = templateWriteScope(context, bindings, hostIds, input.previous !== undefined);
      authorize();
      return hostIntents.run(context, sshCapabilityDescriptors.workspaceTemplatesSave.name, {
        hosts: bindings.map(({ hostId }) => hostId),
        intentKey,
        input: { ...input, bindings },
        output: WorkspaceTemplateReceipt,
        authorize,
        run: async () => {
          const { id, revision } = await templates.save(input, context.signal, undefined, scope);
          return { id, revision };
        },
      });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.workspaceTemplatesDelete, (context, { bindings, intentKey, ...input }) => {
      if (isWorkbenchCaller(context.caller)) return templates.delete(input, context.signal);
      if (!hostIntents || !bindings || !intentKey) throw errors.invalidInput("外部删除模板需要主机路由版本和意图键");
      const { authorize, scope } = templateWriteScope(context, bindings, [], true);
      authorize();
      return hostIntents.run(context, sshCapabilityDescriptors.workspaceTemplatesDelete.name, {
        hosts: bindings.map(({ hostId }) => hostId),
        intentKey,
        input: { ...input, bindings },
        output: sshCapabilityDescriptors.workspaceTemplatesDelete.output,
        authorize,
        run: () => templates.delete(input, context.signal, scope),
      });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.workspaceRunsList, (context) =>
      isWorkbenchCaller(context.caller) ? [...runs.list(), ...publicWorkspaces.list()] : publicWorkspaces.list(context),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.workspaceRunsStart, (context, input) => {
      if ("connections" in input) return publicWorkspaces.start(context, input);
      if (!isWorkbenchCaller(context.caller)) throw errors.invalidInput("外部工作区需要本主体的原连接和意图");
      return runs.start(input, context.signal, context.caller === "desktop" ? undefined : requireWebSession(context));
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.workspaceRunsReconnect, (context, input) => {
      if ("connections" in input) return publicWorkspaces.reconnect(context, input);
      if (!isWorkbenchCaller(context.caller)) throw errors.invalidInput("外部工作区重连需要运行代次、本主体连接和意图");
      return runs.reconnect(
        input.id,
        context.signal,
        context.caller === "desktop" ? undefined : requireWebSession(context),
      );
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.workspaceRunsClose, async (context, input) => {
      if (isWorkbenchCaller(context.caller)) {
        if (publicWorkspaces.closeWorkbench(input.id)) return { ok: true as const };
        return runs.close(input.id, context.signal);
      }
      if (!("generation" in input)) throw errors.invalidInput("关闭外部 SSH 工作区需要原运行代次和意图");
      await publicWorkspaces.close(context, input);
      return { ok: true as const };
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.workspaceRunsSaveTemplate, (context, input) => {
      if ("generation" in input) return publicWorkspaces.saveTemplate(context, input);
      if (!isWorkbenchCaller(context.caller)) throw errors.invalidInput("保存外部 SSH 工作区需要原运行代次和意图");
      return runs.saveTemplate(input.id, input.name, context.signal);
    }),
  );
}
