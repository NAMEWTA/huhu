import { CapabilityError, type useEngine } from "@huhu/workbench";
import { leaves, type SpaceLayout, type PaneLeaf } from "../shared/workspace-layout.js";
import type { infer as SchemaOutput } from "zod";
import type { closePreview, closePreviewOutput, WorkspaceCloseResult } from "../engine/workspace-layout.js";

export type CloseSelection = SchemaOutput<typeof closePreview>["selection"];
export type ClosePreview = SchemaOutput<typeof closePreviewOutput>;

export function describeCloseResults(results: WorkspaceCloseResult["results"]) {
  const items = results
    .map(
      ({ name, address, state }) =>
        `${name} ${address} · ${state === "ended" ? "已退出" : state === "running" ? "仍在运行" : "退出待核对"}`,
    )
    .join("；");
  return results.some(({ state }) => state !== "ended") ? `${items}。请重新核实未结束的会话。` : items;
}

export type CloseRequest = SchemaOutput<typeof closePreview>;
type Engine = ReturnType<typeof useEngine>;
export function closeDestination(before: SpaceLayout, after: SpaceLayout, tab?: string, leaf?: string) {
  function nearest<T extends { id: string }>(items: T[], remaining: T[], id?: string) {
    const at = items.findIndex((item) => item.id === id);
    for (const old of [...items.slice(Math.max(0, at)), ...items.slice(0, Math.max(0, at)).reverse()]) {
      const found = remaining.find((item) => item.id === old.id);
      if (found) return found;
    }
    return remaining[0];
  }
  const owner = nearest(before.tabs, after.tabs, tab);
  if (!owner) return null;
  const old = before.tabs.find((item) => item.id === owner.id);
  const target = nearest<PaneLeaf>(
    old ? leaves(old.pane) : [],
    leaves(owner.pane),
    owner.id === tab ? leaf : undefined,
  );
  return target ? { tab: owner.id, leaf: target } : null;
}

const unsaved = new Map<string, CloseRequest>();
export function pendingClose(key: string, layout?: SpaceLayout): CloseRequest | undefined {
  let pending = unsaved.get(key);
  try {
    pending ??= JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    /* Storage may be unavailable in a private window. */
  }
  if (!pending?.selection || !pending.generations) return;
  if (!layout) return pending;
  const selection = pending.selection;
  if (selection.kind === "tabs") {
    const ids = layout.tabs.filter((tab) => selection.ids.includes(tab.id)).map((tab) => tab.id);
    if (!ids.length) return;
    return { ...pending, selection: { kind: "tabs", ids } };
  }
  if (
    selection.kind === "pane" &&
    !layout.tabs.some((tab) => tab.id === selection.tab && leaves(tab.pane).some((leaf) => leaf.id === selection.leaf))
  )
    return;
  return pending;
}

// Only persist identities. A restored intent may inspect a process but never replay a kill or a stop.
function persist(key: string, input?: CloseRequest) {
  const record = input
    ? { ...input, controls: undefined, observers: undefined, generations: input.generations ?? {} }
    : undefined;
  unsaved.delete(key);
  try {
    if (record) localStorage.setItem(key, JSON.stringify(record));
    else localStorage.removeItem(key);
  } catch {
    if (record) unsaved.set(key, record);
  }
}

export async function closeWorkspace(
  engine: Engine,
  remote: boolean,
  input: CloseRequest,
  key: string,
  inspect = false,
  expected?: string,
) {
  const prefix = remote ? "homecli.layout" : "homecli.layout.local";
  let impact = await engine.call<ClosePreview>(prefix + ".closePreview", input);
  if (expected && expected !== impact.confirmation) throw new Error("工作区已变化，请重新核对。");
  const blocked = impact.terminals.filter((row) => row.action === "blocked");
  if (!inspect && blocked.length)
    throw new Error("无法核实进程或终止权限，保留全部标签。" + blocked.map((row) => row.name).join("、"));
  // Use the inspected roots, including tabs whose terminal inventory has not loaded in this renderer.
  const generations = Object.fromEntries(
    impact.terminals.flatMap((row) => (row.sessionId && row.generation ? [[row.sessionId, row.generation]] : [])),
  );
  if (
    inspect &&
    impact.terminals.some(
      (row) => row.sessionId && row.generation && input.generations?.[row.sessionId] !== row.generation,
    )
  ) {
    persist(key);
    throw new Error("原标签的会话已变化，请重新选择要关闭的会话。");
  }
  if (!inspect) persist(key, { ...input, generations });
  const stops = impact.terminals.flatMap((row) => (row.stop ? [row.stop] : []));
  for (const stop of stops) {
    if (inspect) {
      try {
        await engine.call("tasks.dispatch.stop.read", stop);
      } catch (error) {
        if (error instanceof CapabilityError && error.code === "NOT_FOUND") {
          persist(key);
          throw new Error("原停止请求未送达服务，已清除等待状态，请重试关闭。");
        }
        throw error;
      }
    } else await engine.call("tasks.dispatch.stop", stop, { write: true, idempotencyKey: stop.stopId });
  }
  if (stops.length) {
    const updated = await engine.call<ClosePreview>(prefix + ".closePreview", input);
    // A stop may have finished while Tasks persisted its receipt. Changed plans can only be inspected.
    if (updated.confirmation !== impact.confirmation) inspect = true;
    impact = updated;
  }
  const result = await engine.call<WorkspaceCloseResult>(
    prefix + ".close",
    { ...input, confirmation: impact.confirmation, ...(inspect && { inspect: true }) },
    { write: true },
  );
  if (
    result.results.every((row) => row.state === "ended") ||
    (inspect && !stops.length && result.results.every((row) => row.state !== "unknown"))
  )
    persist(key);
  return result;
}
