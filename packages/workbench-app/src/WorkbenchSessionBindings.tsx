import { EVENT_PAYLOADS, hasPluginContributions, type PluginStatus } from "@huhu/contracts";
import { appearanceController } from "@huhu/ui";
import { TaskQuickDraftConnection } from "@huhu/plugin-tasks/ui-runtime";
import {
  bindOpenRequestSource,
  discardPendingOpenRequests,
  discardPendingAutomationSource,
  queryKey,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
} from "@huhu/workbench";
import { useCallback, useInsertionEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { BuiltinUiRegistry } from "./builtin-ui-registry.js";

/** 按插件启用状态过滤 rail / 标签 / 命令（启停无需刷新页面）。 */
export function PluginFilter({
  ready,
  registry,
  resetList,
  onVaultName,
}: {
  ready: boolean;
  registry: BuiltinUiRegistry;
  resetList: RefObject<(() => void) | null>;
  onVaultName(name: string): void;
}) {
  const engine = useEngine();
  const { vaultId, endpoint } = engine;
  const qc = useQueryClient();
  // Scope exists for the mounted provider lifetime, before child layout/passive effects.
  useInsertionEffect(() => {
    const release = bindOpenRequestSource(engine, (target) => registry.canDeliverIntent(target));
    return () => {
      discardPendingAutomationSource(engine);
      release();
    };
  }, [engine, registry]);
  const intentRead = useRef<{ fence: number; controller: AbortController } | null>(null);
  const stopIntentRead = useCallback(() => {
    intentRead.current?.controller.abort();
    intentRead.current = null;
  }, []);
  useLayoutEffect(() => stopIntentRead, [engine, registry, stopIntentRead]);
  useEngineEvents((event) => {
    if (event.vaultId !== vaultId) return;
    if (event.type === "plugin.stateChanged") {
      const change = EVENT_PAYLOADS["plugin.stateChanged"].safeParse(event.payload);
      if (change.success) {
        stopIntentRead();
        const affected = registry.observePluginIntentState(change.data.id, change.data.state);
        for (const target of affected) {
          discardPendingOpenRequests(engine, target);
          discardPendingAutomationSource(engine, target);
        }
      }
    } else if (event.type === "knowledge.policyChanged" || event.type === "engine.closing") {
      stopIntentRead();
      if (event.type === "engine.closing") registry.closeIntentSource();
      else registry.discardPendingIntents();
      discardPendingOpenRequests(engine);
      discardPendingAutomationSource(engine);
    }
  });
  const vault = useCapability<{ name: string; readOnly: boolean }>("vault.info", { view: "metadata" });
  useLayoutEffect(() => onVaultName(vault.data?.name ?? "HUHU"), [onVaultName, vault.data?.name]);
  const plugins = useCapability<PluginStatus[]>("plugins.list");
  // The normal list drives visible contributions; it may still be the read
  // that began before a disable event. If it reports a blocked plugin active,
  // independently read after observing that response before releasing the fence.
  useLayoutEffect(() => {
    if (
      !plugins.isSuccess ||
      !plugins.data.some((plugin) => plugin.runtimeState === "active" && registry.isIntentBlocked(plugin.id))
    )
      return;
    const fence = registry.intentListFence();
    if (intentRead.current?.fence === fence) return;
    stopIntentRead();
    const controller = new AbortController();
    const observation = { fence, controller };
    intentRead.current = observation;
    void engine
      .call<PluginStatus[]>("plugins.list", {}, { signal: controller.signal })
      .then((fresh) => {
        if (controller.signal.aborted || intentRead.current !== observation) return;
        registry.confirmFreshIntentList(
          fence,
          new Set(fresh.filter((plugin) => plugin.runtimeState === "active").map(({ id }) => id)),
        );
      })
      .catch(() => undefined)
      .finally(() => {
        if (intentRead.current === observation) intentRead.current = null;
      });
  }, [engine, plugins.data, plugins.dataUpdatedAt, plugins.isSuccess, registry, stopIntentRead]);
  const [listGeneration, setListGeneration] = useState(0);
  useLayoutEffect(() => {
    resetList.current = () => {
      stopIntentRead();
      registry.setEnabledPlugins("pending");
      // Cancel a pre-disconnect request so its response cannot republish the previous list.
      void qc.resetQueries({ queryKey: queryKey(vaultId, "plugins.list"), exact: true });
      // A fast reconnect may batch pending and success into a single render.
      setListGeneration((generation) => generation + 1);
    };
    return () => {
      resetList.current = null;
      registry.setEnabledPlugins("pending");
    };
  }, [qc, registry, resetList, stopIntentRead, vaultId]);
  useLayoutEffect(() => {
    registry.setEnabledPlugins(
      plugins.data?.filter(hasPluginContributions).map(({ id }) => id) ?? "pending",
      new Map(plugins.data?.flatMap((plugin) => (plugin.reasonCode ? [[plugin.id, plugin.reasonCode] as const] : []))),
    );
  }, [plugins.data, registry]);
  const canWriteDrafts =
    ready &&
    endpoint.host.kind === "desktop" &&
    vault.isSuccess &&
    vault.data.readOnly === false &&
    plugins.isSuccess &&
    plugins.data.some((plugin) => plugin.id === "tasks" && plugin.runtimeState === "active");
  return canWriteDrafts ? <TaskQuickDraftConnection key={listGeneration} /> : null;
}

export function VaultAppearance() {
  const { endpoint } = useEngine();
  const { data } = useCapability<{ appearance: Record<string, unknown> }>("settings.get");
  const appearance = appearanceController();
  const initial = useRef(appearance.get());
  useLayoutEffect(() => appearance.bindVault(endpoint), [appearance, endpoint]);
  useLayoutEffect(() => {
    if (data?.appearance && appearance.get() === initial.current) {
      appearance.setForVault(endpoint, data.appearance);
      initial.current = appearance.get();
    }
  }, [appearance, endpoint, data]);
  return null;
}
