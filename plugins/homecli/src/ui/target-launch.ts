import { CapabilityError, type EngineClient } from "@huhu/workbench";
import type { MachineTerminalView, TargetPaneTerminal } from "../shared/machines.js";
import { sessionPlacement, type ManagedLaunchReceipt, type WorkspaceView } from "../shared/workspace-layout.js";
import type { LaunchDestination, LaunchOptions, LaunchScope } from "./LaunchMenu.js";

export type TargetLaunchRecovery = LaunchScope &
  LaunchDestination & {
    baseVersion: number;
    id: string;
    provider: string;
    name?: string;
    template?: string;
    options: LaunchOptions;
    receipt?: ManagedLaunchReceipt;
  };

type LaunchResult = {
  terminal: MachineTerminalView;
  receipt: ManagedLaunchReceipt;
  workspace: WorkspaceView;
  live: boolean;
};
export type TerminalInventory = { ready: boolean; terminals: TargetPaneTerminal[] };

export function confirmedRecovery(item: TargetLaunchRecovery, view: WorkspaceView, pane?: TargetPaneTerminal) {
  return (
    !!item.receipt &&
    item.spaceId === view.spaceId &&
    pane?.generation === item.receipt.processGeneration &&
    (pane.connection === "ended" ||
      (pane.connection === "live" && pane.keep === true && !!sessionPlacement(view.layout, item.id)))
  );
}

export async function readOriginalTerminal(engine: EngineClient, recovery: TargetLaunchRecovery, signal?: AbortSignal) {
  const { id, receipt, spaceId } = recovery;
  const terminal = await engine.call<MachineTerminalView>("homecli.machines.terminal", { id }, signal && { signal });
  if (terminal.id !== id || (receipt && (terminal.machineId !== receipt.machineId || receipt.spaceId !== spaceId)))
    throw new Error("原终端与工作区的绑定已变化。");
  return terminal;
}

async function readLaunch(
  engine: EngineClient,
  recovery: TargetLaunchRecovery,
  onRecovery: (item: TargetLaunchRecovery, keep: boolean) => void,
) {
  const { receipt, ...request } = recovery;
  if (receipt) {
    // 有启动回执后只查原进程。机器改名会改变地址前缀，进程绑定由 Engine 核实。
    const { spaceId, spaceRevision } = request;
    const terminal = await readOriginalTerminal(engine, recovery);
    if (terminal.exitCode !== undefined) return null;
    const scope = { spaceId, spaceRevision };
    const workspace = await engine.call<WorkspaceView>("homecli.layout.get", scope);
    return { terminal, receipt, workspace, live: true };
  }
  onRecovery(request, true);
  try {
    return await engine.call<LaunchResult>("homecli.workspaces.launch", request, { write: true });
  } catch (error) {
    if (
      error instanceof CapabilityError &&
      error.details?.["outcome"] !== "unknown" &&
      error.code !== "RUN_UNKNOWN" &&
      error.code !== "INTERNAL"
    )
      onRecovery(request, false);
    throw error;
  }
}

export async function resolveTargetLaunch(
  engine: EngineClient,
  recovery: TargetLaunchRecovery,
  onRecovery: (item: TargetLaunchRecovery, keep: boolean) => void,
  onView: (workspace: WorkspaceView) => Promise<WorkspaceView>,
  place: (id: string, generation: string, baseVersion: number, placementId: string) => Promise<WorkspaceView>,
) {
  const { id } = recovery;
  const result = await readLaunch(engine, recovery, onRecovery);
  if (!result) return null;
  const { workspace, receipt } = result;
  if (!result.live || (!recovery.receipt && sessionPlacement(workspace.layout, id))) return result;

  if (!recovery.receipt) onRecovery({ ...recovery, receipt }, true);
  const current = await onView(workspace);
  const existing = sessionPlacement(current.layout, id);
  if (existing) {
    const { spaceId, spaceRevision } = recovery;
    const inventory = await engine.call<TerminalInventory>("homecli.layout.terminals", { spaceId, spaceRevision });
    const pane = inventory.terminals.find((row) => row.id === id);
    if (!inventory.ready || !pane || pane.generation !== receipt.processGeneration)
      throw new Error("无法核实原终端的进程代次。");
    if (pane.connection === "ended") return null;
    if (pane.connection !== "live") throw new Error("原终端连接待核对。");
    if (pane.keep === true) return { ...result, workspace: current };
    if (existing.leaf !== `pane-${id}`) throw new Error("原终端的落位已变化，保留状态待核对。");
  }
  if (!workspace.writable || !current.writable) throw new Error("目标工作区尚不可写，请重连后核对原终端。");
  // 与原启动使用同一标签、分栏标识。只有布局的比较版本来自本次回读。
  const placed = await place(id, receipt.processGeneration, current.version, id);
  if (sessionPlacement(placed.layout, id)?.leaf !== `pane-${id}`) throw new Error("原终端的落位和保留状态待核对。");
  return { ...result, workspace: placed };
}
