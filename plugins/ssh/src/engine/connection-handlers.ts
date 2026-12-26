import { errors, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability } from "@huhu/kernel";
import { sshCapabilityDescriptors } from "./capabilities.js";
import { knownHostRouteScope } from "./known-hosts.js";
import { externalSshOwner, readBoundRoute, visibleSshRoutes } from "./public-resources.js";
import { ConnectOwned, DecidePublicProbe } from "./public-probes.js";
import type { SshRuntime } from "./index.js";

export function registerConnections({ api, publicProbes, manager, runs, hostIntents, publicJobs }: SshRuntime) {
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.connect, (context, { hostId, background, routeRevision, intentKey }) => {
      const { caller, signal } = context;
      if (!isWorkbenchCaller(caller)) {
        const input = ConnectOwned.safeParse({ hostId, routeRevision, intentKey });
        if (background || !input.success) throw errors.invalidInput("外部连接需要主机路由版本和意图键");
        return publicProbes.connect(context, input.data);
      }
      if (!background) return manager.connect(hostId, signal);
      if (caller !== "desktop") throw errors.permissionDenied("ssh.connect");
      signal.throwIfAborted();
      return manager.start(hostId);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.connectionStatuses, (context) =>
      isWorkbenchCaller(context.caller)
        ? [...manager.connectionStatuses(), ...publicProbes.workbenchConnections()]
        : publicProbes.currentStatuses(context),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.disconnect, (context, { hostId, attemptId, routeRevision, expected }) => {
      if (expected) {
        if (!isWorkbenchCaller(context.caller) || attemptId)
          throw errors.invalidInput("仅工作台普通连接可按终端范围断开");
        // No await between checking the approved scope and closing it, even with another client opening shells.
        const status = manager
          .connectionStatuses()
          .find((item) => item.hostId === hostId && !item.purpose && !("workspace" in item && item.workspace));
        const template = new Set(runs.list().flatMap(({ panes }) => panes.map(({ sessionId }) => sessionId)));
        const running = manager
          .listShells(hostId)
          .filter((shell) => shell.state === "running" && !template.has(shell.id));
        const generation = status?.connectionId ?? status?.attemptId ?? null;
        const approved = new Set(expected.ids);
        if (
          generation !== expected.connection ||
          running.length !== approved.size ||
          running.some(({ id }) => !approved.has(id))
        ) {
          throw errors.invalidInput("连接或运行中的终端已变化，请重新核对。");
        }
        for (const shell of running) manager.closeShell(shell.id);
      }
      if (isWorkbenchCaller(context.caller)) {
        if (attemptId) publicProbes.closeWorkbench(attemptId, hostId);
        else manager.disconnect(hostId);
        return { ok: true as const };
      }
      if (!attemptId || !routeRevision) throw errors.invalidInput("撤销外部连接核验需要原尝试和路由版本");
      return publicProbes.cancel(context, { hostId, attemptId, routeRevision });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.hostKeyDecide, (context, { remember, ...request }) => {
      if (!isWorkbenchCaller(context.caller)) {
        const input = DecidePublicProbe.safeParse(request);
        if (remember || !input.success) throw errors.invalidInput("外部信任决定需要原核验待答和精确指纹");
        return publicProbes.decide(context, input.data);
      }
      if (request.accept && remember !== false) api.vault.files.assertWritable();
      if (context.caller !== "desktop" && manager.isQuickAttempt(request.attemptId))
        throw errors.permissionDenied("临时 SSH 连接");
      return { applied: manager.decide(request.attemptId, request.hop, request.accept, request.promptId, remember) };
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.knownHostsList, (context) => {
      if (isWorkbenchCaller(context.caller)) return manager.knownHosts();
      const routes = visibleSshRoutes(api.vault.files, context);
      const addresses = new Set(
        [...routes.values()].map(({ host, port, route }) =>
          JSON.stringify([
            host,
            port,
            knownHostRouteScope(
              route.map(({ hostId, ...hop }) => ({ id: hostId, ...hop })),
              route.length - 1,
            ),
          ]),
        ),
      );
      return manager
        .knownHosts()
        .filter(({ host, port, routeScope }) => addresses.has(JSON.stringify([host, port, routeScope])));
    }),
  );
  api.defineCapability(
    bindCapability(
      sshCapabilityDescriptors.knownHostsForget,
      (context, { hostId, routeRevision, intentKey, ...key }) => {
        const forget = async (assertCurrent?: () => void) => {
          api.vault.files.assertWritable();
          await manager.forgetHostKey(key, assertCurrent);
          api.events.publish("entity.changed", { kind: "ssh-known-hosts", id: key.fingerprint, op: "deleted" });
          return { ok: true as const };
        };
        if (isWorkbenchCaller(context.caller)) {
          if (context.caller !== "desktop") throw errors.permissionDenied("SSH 主机信任管理");
          return forget();
        }
        if (!hostIntents || !hostId || !routeRevision || !intentKey)
          throw errors.invalidInput("外部移除指纹需要原主机、路由修订和意图键");
        return hostIntents.run(context, sshCapabilityDescriptors.knownHostsForget.name, {
          hosts: [hostId],
          intentKey,
          input: { hostId, routeRevision, ...key },
          output: sshCapabilityDescriptors.knownHostsForget.output,
          authorize: () => {
            const chain = readBoundRoute(api.vault.files, context, { hostId, routeRevision });
            const target = chain.at(-1)!;
            if (
              key.host !== target.host ||
              key.port !== target.port ||
              key.routeScope !== knownHostRouteScope(chain, chain.length - 1)
            )
              throw errors.notFound("当前获准主机的原指纹");
            return chain.map(({ id }) => id);
          },
          run: forget,
        });
      },
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.execRun, (context, input) => {
      if ("jobId" in input) {
        if (!publicJobs) throw errors.notFound("SSH 作业");
        return publicJobs.start(context, input);
      }
      if (!isWorkbenchCaller(context.caller)) throw errors.invalidInput("外部 SSH 执行需要已准备的自有作业和会话");
      const { hostId, command, timeoutSec, execId } = input;
      return manager.exec(hostId, command, {
        ...(timeoutSec && { timeoutSec }),
        ...(execId && { execId }),
        signal: context.signal,
      });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.execCancel, (context, { execId, jobId, hostId, routeRevision }) => {
      if (isWorkbenchCaller(context.caller)) {
        if (execId === undefined) throw errors.invalidInput("缺少 SSH 命令 ID");
        return { requested: manager.cancel(execId) };
      }
      if (execId !== undefined || !jobId || !hostId || !routeRevision)
        throw errors.invalidInput("取消外部 SSH 作业需要作业、主机和路由版本");
      if (!publicJobs) throw errors.notFound("SSH 作业");
      return publicJobs.cancel(context, jobId, { hostId, routeRevision });
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.auditList, async (context, { hostId, limit }) => {
      const assertCurrent = () => {
        context.signal.throwIfAborted();
        context.assertCapabilityCurrent?.();
      };
      assertCurrent();
      if (isWorkbenchCaller(context.caller)) {
        const rows = await manager.auditList(hostId, limit, context.signal);
        assertCurrent();
        return rows;
      }
      const owner = externalSshOwner(context);
      const allowedRoutes = () => {
        assertCurrent();
        const routes = visibleSshRoutes(api.vault.files, context);
        if (hostId !== undefined && !routes.has(hostId)) throw errors.permissionDenied("SSH 主机授权");
        return routes;
      };
      return manager.externalAuditList(owner, allowedRoutes(), hostId, limit, allowedRoutes, context.signal);
    }),
  );
}
