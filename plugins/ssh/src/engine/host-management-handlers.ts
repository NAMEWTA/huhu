import { errors, HuhuError, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability } from "@huhu/kernel";
import { sshCapabilityDescriptors } from "./capabilities.js";
import { PublicHostMutation } from "./auth-profile.js";
import { HostDirectory } from "./directory.js";
import { PublicDirectoryMutation } from "./directory-schema.js";
import { registerHostImport } from "./import/capability.js";
import {
  assertSshManagement,
  authorizedResourceRoute,
  boundSshRoutes,
  externalSshOwner,
  PublicHostView,
  readBoundRoute,
  readPortableHosts,
} from "./public-resources.js";
import { HostRouteEditResult, type EditHostRoutes } from "./route-edits.js";
import type { SshRuntime } from "./index.js";

export function registerHostManagement({
  api,
  hosts,
  directory,
  hostIntents,
  credentialHost,
  visibleHosts,
  preview,
  verifyPreview,
  requireWebSession,
  boundHost,
  assertHostUnused,
  monitorPanels,
  manager,
}: SshRuntime) {
  registerHostImport(api, hosts, directory, hostIntents, credentialHost, (kind, id) =>
    api.events.publish("entity.changed", { kind, id, op: "updated" }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.hostsOrganize, async (context, request) => {
      const update = async (scope?: Parameters<HostDirectory["organize"]>[1]) => {
        const view = await directory.organize(request, scope);
        api.events.publish("entity.changed", { kind: "ssh-host-directory", id: "directory", op: "updated" });
        return view;
      };
      if (isWorkbenchCaller(context.caller)) return update();
      const { bindings, intentKey, operation } = request;
      if (!hostIntents || !intentKey || !bindings) throw errors.invalidInput("外部目录操作需要主机路由版本和意图键");
      if (!("hostIds" in operation)) throw errors.permissionDenied("SSH 全库目录操作");
      const targets = new Set(operation.hostIds);
      const boundIds = new Set(bindings.map(({ hostId }) => hostId));
      if (
        boundIds.size !== bindings.length ||
        boundIds.size !== targets.size ||
        [...targets].some((id) => !boundIds.has(id))
      )
        throw errors.invalidInput("需要为每个主机提供原路由版本");
      return hostIntents.run(context, sshCapabilityDescriptors.hostsOrganize.name, {
        hosts: operation.hostIds,
        intentKey,
        input: { expectedVersion: request.expectedVersion, operation, bindings },
        output: PublicDirectoryMutation,
        authorize: () =>
          bindings.flatMap((binding) => readBoundRoute(api.vault.files, context, binding).map(({ id }) => id)),
        run: async (assertCurrent) => {
          const { version } = await update({
            visible: () => new Set(visibleHosts(context).map(({ id }) => id)),
            assertCurrent,
          });
          return { version };
        },
      });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.hostsList, async (context) => {
      if (!isWorkbenchCaller(context.caller))
        return visibleHosts(context).map(({ id, name, host, port, user, tags, revision }) =>
          PublicHostView.parse({ id, name, host, port, user, tags, revision }),
        );
      return (await hosts.list()).map((host) => {
        if (!("configId" in host)) return host;
        const { configId: _internal, ...view } = host;
        return view;
      });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.routesPreview, ({ caller }, input) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("SSH 路由预览");
      return preview(input);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.routesEdit, (context, input) => {
      const { caller, signal } = context;
      const apply = async (edit: EditHostRoutes, assertCurrent?: () => void) => {
        const result = await hosts.editRoutes(edit, signal, assertCurrent);
        for (const id of result.updated) api.events.publish("entity.changed", { kind: "ssh-host", id, op: "updated" });
        return result;
      };
      if (isWorkbenchCaller(caller)) return apply(input, () => verifyPreview(input));
      if (!hostIntents || !("intentKey" in input)) throw errors.invalidInput("外部 SSH 路由编辑需要原路由绑定与意图键");
      const { targets, change, bindings, intentKey } = input;
      const ids = targets.map(({ hostId }) => hostId);
      const authorize = () => {
        const routes = boundSshRoutes(api.vault.files, context, bindings);
        const required = new Set(ids);
        if ((change.action === "associate" || change.action === "setJump") && change.jumpHostId)
          required.add(change.jumpHostId);
        for (const { hostId, expectedRevision } of targets) {
          const current = routes.get(hostId);
          if (!current) throw errors.invalidInput("每个目标都需要原路由绑定");
          if (current.revision !== expectedRevision) throw errors.versionConflict(current.revision);
        }
        if (change.action === "setEnabled" && change.enabled) {
          for (const { jumpHostIds } of readPortableHosts(api.vault.files, required)) {
            if (jumpHostIds[0]) required.add(jumpHostIds[0]);
          }
        }
        if (routes.size !== required.size || [...required].some((id) => !routes.has(id)))
          throw errors.invalidInput("提供每个目标及将启用的直接跳板的路由绑定");
        return [...routes.values()].flatMap(({ route }) => route.map(({ hostId }) => hostId));
      };
      return hostIntents.run(context, sshCapabilityDescriptors.routesEdit.name, {
        hosts: ids,
        requiresManagement: change.action === "setJump",
        intentKey,
        input: { targets, change, bindings },
        output: HostRouteEditResult,
        authorize,
        run: (assertCurrent) => apply({ targets, change }, assertCurrent),
      });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.hostsCredentialStatus, (context) => {
      if (!isWorkbenchCaller(context.caller) || context.delegatedBy) throw errors.permissionDenied("SSH 凭据管理");
      if (context.caller.startsWith("web:")) requireWebSession(context);
      return hosts.credentialStatus();
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.hostsUnlock, async (context, { vaultPassphrase }) => {
      if (!isWorkbenchCaller(context.caller) || context.delegatedBy) throw errors.permissionDenied("SSH 凭据管理");
      const session = context.caller.startsWith("web:") ? requireWebSession(context) : undefined;
      await hosts.unlock(vaultPassphrase, session ? AbortSignal.any([context.signal, session.signal]) : context.signal);
      api.events.publish("entity.changed", { kind: "ssh-host", id: "credentials", op: "updated" });
      return { unlocked: true as const };
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.hostsConfigure, async (context, request) => {
      let signal = context.signal;
      if (request.vaultPassphrase !== undefined) {
        if (!isWorkbenchCaller(context.caller) || context.delegatedBy) throw errors.permissionDenied("SSH 凭据管理");
        if (context.caller.startsWith("web:"))
          signal = AbortSignal.any([context.signal, requireWebSession(context).signal]);
      }
      const { intentKey, routeRevision, jumpRouteRevision, routePreviewRevision, ...input } = request;
      const save = async (assertCurrent?: () => void, verify?: () => void) => {
        const saved = await hosts.configure(input, signal, assertCurrent, verify);
        api.events.publish("entity.changed", {
          kind: "ssh-host",
          id: saved.hostId,
          op: input.hostId ? "updated" : "created",
        });
        return saved;
      };
      if (input.viaShell !== undefined && context.caller !== "desktop")
        throw errors.permissionDenied("SSH ViaShell 设置");
      if (context.caller.startsWith("web:")) {
        if (input.outboundProxy !== undefined) throw errors.permissionDenied("SSH 出站代理选择");
        if (input.credentials.some(({ purpose, action }) => purpose === "identityFile" && action === "replace"))
          throw errors.permissionDenied("SSH 本机身份文件");
      }
      if (isWorkbenchCaller(context.caller)) {
        const hostId = input.hostId;
        const current = hostId && readPortableHosts(api.vault.files, new Set([hostId]))[0];
        if (
          current &&
          input.expectedRevision &&
          (current.jumpHostIds[0] !== input.jumpHostIds[0] ||
            (input.routeDisabled !== undefined && Boolean(current.routeDisabled) !== input.routeDisabled))
        ) {
          const edit: EditHostRoutes = {
            targets: [{ hostId: current.id, expectedRevision: input.expectedRevision }],
            change: {
              action: "setJump",
              jumpHostId: input.jumpHostIds[0] ?? null,
              ...(input.routeDisabled !== undefined && { enabled: !input.routeDisabled }),
            },
            ...(routePreviewRevision && { previewRevision: routePreviewRevision }),
          };
          return save(undefined, () => verifyPreview(edit));
        }
        return save();
      }
      const { hostId, expectedRevision } = input;
      if (!hostIntents || !intentKey) throw errors.invalidInput("外部配置 SSH 主机需要意图键");
      if (hostId ? !routeRevision || !expectedRevision : expectedRevision !== null || routeRevision !== undefined)
        throw errors.invalidInput("外部编辑需要原主机及其路由版本，新建的预期版本为 null");
      externalSshOwner(context);
      if (input.credentials.some(({ purpose, action }) => purpose === "identityFile" && action === "replace"))
        throw errors.permissionDenied("SSH 本机身份文件");
      const current = hostId ? authorizedResourceRoute(api.vault.files, context, hostId).chain.at(-1) : undefined;
      const jumpHostId = input.jumpHostIds[0];
      const changesManagedFields = (target: NonNullable<typeof current>) =>
        input.host.trim().toLowerCase() !== target.host.toLowerCase() ||
        input.port !== target.port ||
        input.user.trim() !== target.user ||
        input.authKind !== target.auth.kind ||
        jumpHostId !== target.jumpHostIds[0] ||
        (input.routeDisabled !== undefined && input.routeDisabled !== Boolean(target.routeDisabled));
      const requiresManagement = !current || changesManagedFields(current);
      if (requiresManagement) assertSshManagement(context);
      const authorize = () => {
        const original =
          hostId !== undefined && routeRevision !== undefined && expectedRevision !== null
            ? boundHost(context, { hostId, routeRevision, expectedRevision })
            : undefined;
        if (!original || changesManagedFields(original.target)) assertSshManagement(context);
        if (
          !jumpHostId ||
          (jumpHostId === original?.target.jumpHostIds[0] &&
            (input.routeDisabled !== false || !original.target.routeDisabled))
        )
          return original?.ids ?? [];
        if (!jumpRouteRevision) throw errors.invalidInput("新启用的 SSH 跳板需要路由版本");
        return [
          ...(original?.ids ?? []),
          ...readBoundRoute(api.vault.files, context, { hostId: jumpHostId, routeRevision: jumpRouteRevision }).map(
            ({ id }) => id,
          ),
        ];
      };
      const credentials = await hosts.sealCredentialPatches(input.credentials);
      return hostIntents.run(context, sshCapabilityDescriptors.hostsConfigure.name, {
        hosts: hostId ? [hostId] : [],
        requiresManagement,
        intentKey,
        input: { ...input, routeRevision, jumpRouteRevision, credentials },
        output: PublicHostMutation,
        authorize,
        run: save,
      });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.hostsCopy, async (context, request) => {
      const save = async (assertCurrent?: () => void) => {
        const saved = await hosts.copy(request, context.signal, assertCurrent);
        api.events.publish("entity.changed", { kind: "ssh-host", id: saved.hostId, op: "created" });
        return saved;
      };
      if (isWorkbenchCaller(context.caller)) return save();
      const { hostId, intentKey, routeRevision, expectedRevision } = request;
      if (!hostIntents || !intentKey || !routeRevision) throw errors.invalidInput("外部复制需要主机路由版本和意图键");
      return hostIntents.run(context, sshCapabilityDescriptors.hostsCopy.name, {
        hosts: [hostId],
        intentKey,
        input: request,
        output: PublicHostMutation,
        authorize: () => boundHost(context, { hostId, routeRevision, expectedRevision }).ids,
        run: save,
      });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.hostsRemove, async (context, input) => {
      const { hostId } = input;
      const workbench = isWorkbenchCaller(context.caller);
      const checkUnused = () => {
        if (workbench) return assertHostUnused(hostId);
        try {
          assertHostUnused(hostId);
        } catch (error) {
          if (!(error instanceof HuhuError) || error.code !== "INVALID_INPUT") throw error;
          throw errors.invalidInput("SSH 主机仍被引用");
        }
        if (
          monitorPanels.list().some(({ hostIds }) => hostIds.includes(hostId)) ||
          manager.hasWorkbenchConnection(hostId)
        )
          throw errors.invalidInput("SSH 主机仍被引用或使用");
      };
      const remove = async (assertCurrent?: () => void) => {
        await hosts.remove(input, context.signal, checkUnused, assertCurrent);
        if (workbench || !manager.hasWorkbenchConnection(hostId)) manager.forgetConnection(hostId);
        api.events.publish("entity.changed", { kind: "ssh-host", id: hostId, op: "deleted" });
        return { ok: true as const };
      };
      if (workbench) return remove();
      const { intentKey, routeRevision, expectedRevision } = input;
      if (!hostIntents || !intentKey || !routeRevision) throw errors.invalidInput("外部移除需要主机路由版本和意图键");
      return hostIntents.run(context, sshCapabilityDescriptors.hostsRemove.name, {
        hosts: [hostId],
        removesHost: true,
        intentKey,
        input,
        output: sshCapabilityDescriptors.hostsRemove.output,
        authorize: () => boundHost(context, { hostId, routeRevision, expectedRevision }).ids,
        run: remove,
      });
    }),
  );
}
