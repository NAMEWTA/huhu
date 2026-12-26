import { errors, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability, type CapabilityContext } from "@huhu/kernel";
import { MonitorPanelReceipt, sshCapabilityDescriptors } from "./capabilities.js";
import { type MonitorPanelScope } from "./monitor-panels.js";
import { openContainerShell, readContainerLogs, readMonitorTool, terminateMonitorProcess } from "./monitor-tools.js";
import { visibleSshRoutes } from "./public-resources.js";
import type { SshRuntime } from "./index.js";

export function registerMonitoring({
  api,
  publicMonitors,
  monitors,
  manager,
  monitorPanels,
  monitorPlans,
  hostIntents,
  configurationRoutes,
}: SshRuntime) {
  const desktopMonitor = ({ caller }: CapabilityContext) => {
    if (isWorkbenchCaller(caller) && caller !== "desktop") throw errors.permissionDenied("SSH 监控工作台");
    return caller === "desktop";
  };
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorSessionOpen, (context, input) => {
      if ("attemptId" in input) return publicMonitors.open(context, input);
      if (!desktopMonitor(context)) throw errors.invalidInput("外部 SSH 监控需要本主体的连接和意图");
      return monitors.open(input);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorToolsRead, (context, input) => {
      if ("attemptId" in input) return publicMonitors.tool(context, input);
      if (!desktopMonitor(context)) throw errors.invalidInput("外部 SSH 查询需要本主体的连接和意图");
      return readMonitorTool(manager, input, context.signal);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorProcessTerminate, (context, input) =>
      terminateMonitorProcess(manager, input, context.signal),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorContainerLogs, (context, input) =>
      readContainerLogs(manager, input, context.signal),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorContainerShell, (context, input) =>
      openContainerShell(manager, input, context.signal),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorPanelSudo, (context, input) => {
      context.signal.throwIfAborted();
      return monitors.changeDashboardSudo(input);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorSessionGet, (context, { id }) =>
      desktopMonitor(context) ? monitors.get(id) : publicMonitors.get(context, id),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorSessionList, (context) =>
      publicMonitors.list(desktopMonitor(context) ? undefined : context),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorSessionChange, (context, input) => {
      const { id, action, intentKey } = input;
      const request =
        input.action === "interval"
          ? { id, action: input.action, interval: input.interval }
          : { id, action: input.action };
      if (desktopMonitor(context)) {
        if (action === "close" && publicMonitors.closeWorkbench(id)) return null;
        return monitors.session(request);
      }
      return publicMonitors.change(context, request, intentKey);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorPanelsList, (context) => {
      if (isWorkbenchCaller(context.caller)) return monitorPanels.list().map((panel) => monitorPlans.project(panel));
      const routes = visibleSshRoutes(api.vault.files, context);
      return monitorPanels.list().filter(({ hostIds }) => hostIds.every((id) => routes.has(id)));
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorPanelsSave, (context, { bindings, intentKey, ...input }) => {
      const save = async (scope?: MonitorPanelScope) => {
        const saved = await monitors.save(input, context.signal, scope);
        api.events.publish("entity.changed", {
          kind: "ssh-monitor-panel",
          id: saved.id,
          op: input.previous ? "updated" : "created",
        });
        return saved;
      };
      if (isWorkbenchCaller(context.caller)) return save();
      if (!hostIntents || !bindings || !intentKey) throw errors.invalidInput("外部保存面板需要主机路由版本和意图键");
      const routes = configurationRoutes(context, bindings);
      routes.authorize();
      return hostIntents.run(context, sshCapabilityDescriptors.monitorPanelsSave.name, {
        hosts: bindings.map(({ hostId }) => hostId),
        intentKey,
        input: { ...input, bindings },
        output: MonitorPanelReceipt,
        authorize: routes.authorize,
        run: async () => {
          const { id, revision } = await save((previous) => {
            if (input.previous && !previous) throw errors.notFound("监控面板");
            if (previous) publicMonitors.assertPanelInactive(previous.id);
            routes.require([...input.hostIds, ...(previous?.hostIds ?? [])]);
          });
          return { id, revision };
        },
      });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorPanelsDelete, (context, { bindings, intentKey, ...input }) => {
      const remove = async (scope?: MonitorPanelScope) => {
        const result = await monitors.delete(input, context.signal, scope);
        api.events.publish("entity.changed", { kind: "ssh-monitor-panel", id: input.id, op: "deleted" });
        return result;
      };
      if (isWorkbenchCaller(context.caller)) return remove();
      if (!hostIntents || !bindings || !intentKey) throw errors.invalidInput("外部删除面板需要主机路由版本和意图键");
      const routes = configurationRoutes(context, bindings);
      routes.authorize();
      return hostIntents.run(context, sshCapabilityDescriptors.monitorPanelsDelete.name, {
        hosts: bindings.map(({ hostId }) => hostId),
        intentKey,
        input: { ...input, bindings },
        output: sshCapabilityDescriptors.monitorPanelsDelete.output,
        authorize: routes.authorize,
        run: () =>
          remove((previous) => {
            if (!previous) throw errors.notFound("监控面板");
            publicMonitors.assertPanelInactive(previous.id);
            routes.require(previous.hostIds);
          }),
      });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorPanelsRun, (context, { id, expectedRevision }) => {
      if (isWorkbenchCaller(context.caller)) return monitors.dashboard(id);
      if (!expectedRevision) throw errors.invalidInput("读取外部监控样本需要面板修订");
      const routes = visibleSshRoutes(api.vault.files, context);
      const panel = monitorPanels.get(id);
      if (!panel || panel.hostIds.some((hostId) => !routes.has(hostId))) throw errors.notFound("监控面板");
      if (panel.revision !== expectedRevision) throw errors.versionConflict(panel.revision);
      return publicMonitors.readPanel(context, { id, expectedRevision });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorPanelsChange, (context, input) => {
      const { id, expectedRevision, intentKey, connections, runId, action } = input;
      const request =
        input.action === "retry"
          ? { id, expectedRevision, action: input.action, hostId: input.hostId }
          : { id, expectedRevision, action: input.action };
      if (desktopMonitor(context)) {
        if (!runId)
          return monitors.change({ ...request, expectedPlanRevision: input.expectedPlanRevision }, context.signal);
        if (action !== "stop") throw errors.invalidInput("工作台只能停止指定的外部监控运行");
        publicMonitors.closeWorkbenchPanel(runId);
        return null;
      }
      if (runId) throw errors.invalidInput("外部 SSH 监控操作需使用本主体的面板");
      return publicMonitors.panelChange(context, request, intentKey, connections);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.monitorPanelsExternalList, (context) =>
      publicMonitors.panelsList(desktopMonitor(context) ? undefined : context),
    ),
  );
}
