import path from "node:path";
import { describeEvent, EventLog, registerHealthCapabilities, type EventBus, type HealthCheck } from "@huhu/kernel";
import type { SemanticRepository, VaultIndex, VaultWatcher } from "@huhu/vault";
import { builtinEnginePlugins, type BuiltinEngineContext } from "./builtin-engine-registry.js";

export function registerBootHealth(
  context: BuiltinEngineContext,
  repo: SemanticRepository,
  index: VaultIndex,
  watcher: VaultWatcher,
  problems: () => string[],
) {
  const { registry, vault, plugins } = context;
  const checks = builtinEnginePlugins
    .flatMap(({ meta, health }) => (health ? [{ id: meta.id, ...health }] : []))
    .sort((a, b) => a.order - b.order);
  const eventLog = new EventLog(path.join(vault.stateDir, "diagnostics", "events.ndjson"));
  registerHealthCapabilities(registry, {
    plugins,
    events: eventLog,
    fileProblems: () => repo.problemList(),
    index,
    vault: { readOnly: vault.readOnly, id: vault.id },
    watcherMode: () => watcher.mode,
    watcherCatchupPending: () => watcher.recoveryCatchupPending,
    extra: async () => {
      const out: HealthCheck[] = [];
      const skillProblems = problems();
      if (skillProblems.length)
        out.push({ id: "bundled-skills", title: "自带技能", status: "warning", detail: skillProblems.join("\n") });
      for (const { id, check } of checks) {
        if (!plugins.isEnabled(id)) continue;
        const result = await check(context);
        if (result) out.push(result);
      }
      return out;
    },
  });
  return eventLog;
}

export function subscribeEventLog(
  events: EventBus,
  eventLog: EventLog,
  repo: SemanticRepository,
  lifetime: { closing: boolean },
) {
  let lastSync = "";
  return events.subscribe((e) => {
    if (e.type === "engine.closing") lifetime.closing = true;
    if (lifetime.closing && e.type === "plugin.stateChanged") return; // 关闭时的批量停用不是用户操作，不进事件日志
    if (e.type === "sync.statusChanged") {
      const st = String((e.payload as { status?: string }).status ?? "");
      if (st === lastSync) return; // 同步状态频繁重复上报：只记录变化
      lastSync = st;
    }
    const titleOf = (kind: string, id: string): string | null => {
      if (kind === "archive") return id.replace(/\/+$/, "").split("/").at(-1) ?? null; // 档案按路径标识，标题就是文件夹名
      try {
        const d = repo.read(kind as never, id).data as Record<string, unknown>;
        const t = d["title"] ?? d["name"];
        return typeof t === "string" ? t : null;
      } catch {
        return null; // 已删除或不是语义文件
      }
    };
    const r = describeEvent(e, titleOf);
    if (r) {
      try {
        eventLog.append(r);
      } catch {
        // 日志写不进去不能影响业务
      }
    }
  });
}
