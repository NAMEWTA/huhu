import { useRef } from "react";
import { createRequestId, useEngine } from "@huhu/workbench";
import type { Space } from "../shared/space.js";
import type { WorkspaceView } from "../shared/workspace-layout.js";
import { HistoryPanel, type Preferences } from "./history/HistoryPanel.js";
import type { Context, HistoryAction, Row } from "./history/catalog.js";

export function TargetHistory({ machine, view, connected, onTerminal, ...context }: Context & Preferences & {
  machine: string;
  view?: WorkspaceView | undefined;
  connected: boolean;
  onTerminal(view: WorkspaceView, id: string, owner: Space): void;
}) {
  const engine = useEngine();
  const requests = useRef(new Map<string, string>());
  if (!connected) return <p role="status">{machine} 当前离线，请重新连接后查询历史。</p>;
  async function launch(row: Row, action: HistoryAction) {
    const { source, owner } = row;
    if (!view?.writable || "historyId" in source || source.machineId !== context.space.machineId) throw new Error("目标工作区不可写。");
    const target = owner.space.id === view.spaceId ? view :
      await engine.call<WorkspaceView>("homecli.layout.get", { spaceId: owner.space.id, spaceRevision: owner.space.revision });
    if (!target.writable || target.spaceId !== owner.space.id) throw new Error("请重新核对原工作区。");
    const key = JSON.stringify([source, action]);
    const id = requests.current.get(key) ?? `hc-terminal-${createRequestId()}`;
    requests.current.set(key, id);
    const result = await engine.call<{ terminal: { id: string }; workspace: WorkspaceView }>(
      "homecli.history.launch", { source, action, id, baseVersion: target.version }, { write: true },
    );
    if (result.workspace.spaceId !== owner.space.id) throw new Error("目标工作区不匹配。");
    requests.current.delete(key);
    onTerminal(result.workspace, result.terminal.id, owner.space);
  }
  return <HistoryPanel {...context} remote machine={machine} writable={!!view?.writable} canLaunch={!!view?.writable} targetLaunch={launch} />;
}
