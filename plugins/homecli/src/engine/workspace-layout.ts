import { isDeepStrictEqual } from "node:util";
import { errors, HuhuError, isWorkbenchCaller } from "@huhu/contracts";
import { HerdrError, type HerdrClient } from "@huhu/herdr-client";
import {
  bindCapability,
  defineCapabilityDescriptor,
  durableExternal,
  ExposureStore,
  toolSelection,
  type HuhuApi,
} from "@huhu/kernel";
import { hostname } from "node:os";
import { publicAgentTool } from "./tool-access.js";
import { z } from "zod";
import {
  leaves,
  placeSession,
  removePane,
  sessionPlacement,
  SpaceLayoutSchema,
  WorkspaceEditSchema,
  WorkspaceViewSchema,
  type PaneLeaf,
  type SpaceLayout,
  type WorkspaceLaunchView,
  type WorkspaceTarget,
  type WorkspaceView,
} from "../shared/workspace-layout.js";
import { sessionGeneration, type LaunchInput, type OnSessionCreated, type SessionsService } from "./sessions.js";
import { launchHash, processBinding, type Terminal } from "./launch-binding.js";
import type { SpaceStore } from "./spaces.js";
import { readWorkspaceDocument } from "./workspace-package.js";

const saved = z.strictObject({ version: z.int().positive() });
const selection = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("pane"), tab: z.string().min(1).max(128), leaf: z.string().min(1).max(128) }),
  z.strictObject({ kind: z.literal("tabs"), ids: z.array(z.string().min(1).max(128)).min(1).max(64) }),
  z.strictObject({ kind: z.literal("session"), id: z.string().min(1).max(128) }),
  z.strictObject({ kind: z.literal("space") }),
]);
const basis = WorkspaceEditSchema.pick({ spaceId: true, baseVersion: true });
export const closePreview = basis.extend({
  selection,
  controls: z.record(z.string(), z.string().uuid()).optional(),
  generations: z.record(z.string(), z.string().min(1)).optional(),
  observers: z.array(z.string().min(1).max(128)).max(64).optional(),
  spaceRevision: z.int().positive().optional(),
});
export const closeInput = closePreview.extend({ confirmation: z.string().min(1), inspect: z.boolean().optional() });
const taskStop = z.strictObject({ taskId: z.string(), dispatchId: z.string(), runId: z.string(), stopId: z.string() });
export type TaskStop = z.infer<typeof taskStop>;
const closeEffect = z.strictObject({
  sessionId: z.string().optional(),
  address: z.string(),
  name: z.string(),
  state: z.enum(["running", "ended", "unknown"]),
  action: z.enum(["terminate", "blocked", "closed", "stop-task"]),
  stop: taskStop.optional(),
  ownership: z.enum(["manual", "task", "observer"]),
  parent: z.string().optional(),
  generation: z.string().optional(),
});
export const closePreviewOutput = z.strictObject({
  confirmation: z.string(),
  machine: z.string(),
  tabs: z.int().nonnegative(),
  terminals: z.array(closeEffect),
  closesTab: z.boolean(),
  closesSpace: z.boolean(),
});
const closeResult = closeEffect.pick({ address: true, name: true, state: true });
export const workspaceCloseOutput = WorkspaceViewSchema.extend({ results: z.array(closeResult) });
export type WorkspaceCloseResult = z.infer<typeof workspaceCloseOutput>;
export const placementInput = basis.extend({
  sessionId: z.string().min(1).max(128),
  controlId: z.string().uuid().optional(),
  generation: z.string().min(1).optional(),
  placementId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
});
export type CloseEffect = z.infer<typeof closeEffect>;

/** Only remove the exact leaves inspected before effects. A concurrent edit may
 * have reused the tab, moved a pane or started another session in the same slot. */
export function verifiedLayout(
  layout: SpaceLayout,
  selected: PaneLeaf[],
  addresses: Map<string, string>,
  results: WorkspaceCloseResult["results"],
) {
  const ended = new Set(results.filter((row) => row.state === "ended").map((row) => row.address));
  let next = layout;
  for (const leaf of selected) {
    if (leaf.sessionId && !ended.has(addresses.get(leaf.sessionId) ?? "")) continue;
    const owner = next.tabs.find((tab) =>
      leaves(tab.pane).some((row) => row.id === leaf.id && row.sessionId === leaf.sessionId),
    );
    if (owner) next = closeSelection(next, { kind: "pane", tab: owner.id, leaf: leaf.id })!.layout;
  }
  return next;
}

export function checkClose(input: z.infer<typeof closeInput>, plan: z.infer<typeof closePreviewOutput>) {
  if (input.confirmation !== plan.confirmation)
    throw new HuhuError("VERSION_CONFLICT", "进程或控制权已变化，请重新核对。");
  const blocked = plan.terminals.filter((row) => row.action === "blocked");
  if (!input.inspect && blocked.length)
    throw errors.permissionDenied("无法核实进程或终止权限，保留全部标签。" + blocked.map((row) => row.name).join("、"));
}

export async function closeResults(
  client: HerdrClient | undefined,
  effects: CloseEffect[],
  originals: ReadonlyMap<string, Terminal>,
  onExit?: (terminal: Terminal) => void,
): Promise<WorkspaceCloseResult["results"]> {
  const results: WorkspaceCloseResult["results"] = [];
  const deadline = AbortSignal.timeout(5000);
  for (const { address, name, action } of effects) {
    if (action === "closed") {
      results.push({ address, name, state: "ended" });
      continue;
    }
    if (action === "blocked") {
      results.push({ address, name, state: "unknown" });
      continue;
    }
    const original = originals.get(address);
    const row = await client?.call<Terminal>("terminal.get", { terminal: address }, deadline).catch(() => undefined);
    // A finished record can omit its live PID. Creation time still identifies the record at this address.
    const same =
      row &&
      original &&
      row.address === address &&
      row.created_ms === original.created_ms &&
      (row.pid === original.pid || (row.state === "finished" && row.pid == null));
    if (same && row.state === "finished") onExit?.(row);
    results.push({
      address,
      name,
      state: same ? (row.state === "finished" ? "ended" : row.state === "live" ? "running" : "unknown") : "unknown",
    });
  }
  return results;
}

export function closeSelection(
  layout: SpaceLayout,
  target: z.infer<typeof selection>,
): { layout: SpaceLayout; leaves: PaneLeaf[] } | null {
  if (target.kind === "space") return { layout: { tabs: [] }, leaves: layout.tabs.flatMap(({ pane }) => leaves(pane)) };
  if (target.kind === "session") {
    const placement = sessionPlacement(layout, target.id);
    return placement ? closeSelection(layout, { kind: "pane", ...placement }) : { layout, leaves: [] };
  }
  if (target.kind === "tabs") {
    const ids = new Set(target.ids);
    const removed = layout.tabs.filter(({ id }) => ids.has(id));
    if (removed.length !== ids.size) return null;
    return {
      layout: { tabs: layout.tabs.filter(({ id }) => !ids.has(id)) },
      leaves: removed.flatMap(({ pane }) => leaves(pane)),
    };
  }
  const owner = layout.tabs.find(({ id }) => id === target.tab);
  const leaf = owner && leaves(owner.pane).find(({ id }) => id === target.leaf);
  if (!leaf) return null;
  return {
    leaves: [leaf],
    layout: {
      tabs: layout.tabs.flatMap((tab) => {
        if (tab.id !== target.tab) return [tab];
        const pane = removePane(tab.pane, target.leaf);
        return pane ? [{ ...tab, pane }] : [];
      }),
    },
  };
}

/** Parent addresses returned by a remote Core can be local to that Core. */
export function scopedParent(terminal: Terminal) {
  if (!terminal.parent) return undefined;
  const machine = terminal.address.split("/").slice(0, -1).join("/");
  return machine && !terminal.parent.includes("/") ? `${machine}/${terminal.parent}` : terminal.parent;
}

export function childImpact(child: Terminal) {
  return [
    processBinding(child),
    scopedParent(child),
    child.labels?.["huhu.hc-terminal"],
    child.labels?.["huhu.session"],
    child.labels?.["huhu.vault"],
  ];
}

export function affectedChildren(root: string, terminals: ReadonlyMap<string, Terminal>) {
  const seen = new Set([root]);
  const parents = new Map<string, Terminal[]>();
  for (const terminal of terminals.values()) {
    const parent = scopedParent(terminal);
    if (!parent || terminal.state !== "live" || terminal.die_with_parent !== true) continue;
    const children = parents.get(parent) ?? [];
    children.push(terminal);
    parents.set(parent, children);
  }
  const result: Terminal[] = [];
  for (const address of seen) {
    for (const child of parents.get(address) ?? []) {
      if (seen.has(child.address)) continue;
      seen.add(child.address);
      result.push(child);
    }
  }
  return result.sort((a, b) => a.address.localeCompare(b.address));
}

interface WorkspaceDeps {
  documentName: string;
  core(): Promise<HerdrClient>;
  /** start=false：外部只读调用，不得为读取而启动 Core。 */
  readCore?(start: boolean): Promise<HerdrClient | null>;
  readRestored?(): Record<string, SpaceLayout> | undefined;
  spaces: SpaceStore;
  sessions: SessionsService;
  taskStop?(id: string, generation: string): TaskStop | undefined;
  readOnly: boolean;
  signal: AbortSignal;
}

const taskDirectory = (spaceId: string) => /^space-task[a-f0-9]{32}$/.test(spaceId);
function checkLayoutAccess(spaceId: string, caller: string) {
  if (taskDirectory(spaceId) && caller !== "desktop") throw errors.permissionDenied("临时会话只在原机器的桌面可用");
}

export class WorkspaceLayoutService {
  private tail = Promise.resolve();

  constructor(private readonly deps: WorkspaceDeps) {}

  // A released task binding may still have a live terminal. Its persisted session is
  // authority only for projection and close, never for resolving a new launch directory.
  private checkLayoutSpace(spaceId: string) {
    if (!taskDirectory(spaceId)) return this.deps.spaces.get(spaceId);
    if (!this.deps.sessions.list(spaceId).some((session) => session.controlled && session.launchReceipt))
      throw errors.notFound("临时会话已不可用");
  }

  private async current(spaceId: string, connected?: HerdrClient) {
    this.checkLayoutSpace(spaceId);
    const client = connected ?? (await this.deps.core());
    const accepted = await readWorkspaceDocument(client, this.deps.documentName);
    const restored = accepted.version === 0 ? this.deps.readRestored?.() : undefined;
    const document = restored ? { ...accepted, value: { ...accepted.value, spaces: restored } } : accepted;
    const layout = document.value.spaces[spaceId];
    const view: WorkspaceView = {
      spaceId,
      version: document.value.revisions?.[spaceId] ?? (layout ? document.version : 0),
      layout: layout ?? { tabs: [] },
      writable: !this.deps.readOnly,
    };
    return { client, document, view };
  }

  async read(spaceId: string, start = true): Promise<WorkspaceView> {
    if (!this.deps.readCore) return (await this.current(spaceId)).view;
    this.checkLayoutSpace(spaceId);
    const client = await this.deps.readCore(start);
    if (client) return (await this.current(spaceId, client)).view;
    return {
      spaceId,
      version: 0,
      layout: this.deps.readRestored?.()?.[spaceId] ?? { tabs: [] },
      writable: !this.deps.readOnly,
    };
  }

  private operate<T>(signal: AbortSignal, action: (active: AbortSignal) => Promise<T>): Promise<T> {
    if (this.deps.readOnly) return Promise.reject(errors.permissionDenied("工作区布局为只读"));
    const active = AbortSignal.any([signal, this.deps.signal]);
    const operation = this.tail.then(() => {
      active.throwIfAborted();
      return action(active);
    });
    this.tail = operation.then(
      () => undefined,
      () => undefined,
    );
    return operation;
  }

  private checkVersion(view: WorkspaceView, baseVersion: number) {
    if (view.version !== baseVersion) throw errors.versionConflict(String(view.version));
  }

  private async save(
    current: Awaited<ReturnType<WorkspaceLayoutService["current"]>>,
    layout: SpaceLayout,
    active: AbortSignal,
  ): Promise<WorkspaceView> {
    const { client, document, view } = current;
    const { spaceId } = view;
    this.checkLayoutSpace(spaceId);
    const version = view.version + 1;
    const revisions =
      document.value.revisions ??
      Object.fromEntries(Object.keys(document.value.spaces).map((id) => [id, document.version]));
    const content = {
      ...document.value,
      revisions: { ...revisions, [spaceId]: version },
      spaces: { ...document.value.spaces, [spaceId]: layout },
    };
    if (Buffer.byteLength(JSON.stringify(content)) > 1024 * 1024) throw errors.invalidInput("工作区布局超过 1 MiB");
    active.throwIfAborted();
    try {
      saved.parse(
        await client.call("doc.set", { name: this.deps.documentName, version: document.version, value: content }),
      );
    } catch (error) {
      const actual = await this.current(spaceId).catch(() => null);
      if (actual?.document.version === document.version + 1 && isDeepStrictEqual(actual.document.value, content))
        return actual.view;
      if (
        actual &&
        (actual.document.version !== document.version || (error instanceof HerdrError && error.kind === "conflict"))
      )
        throw errors.versionConflict(String(actual.view.version));
      throw new HuhuError("HERDR_UNAVAILABLE", "无法核对布局保存结果，请重新读取工作区");
    }
    return { ...view, version, layout };
  }

  projectControlled(spaceId: string, sessionId: string, requestId: string, signal: AbortSignal): Promise<void> {
    return this.operate(signal, async (active) => {
      for (let attempt = 0; ; attempt++) {
        const current = await this.current(spaceId);
        const session = this.deps.sessions.recordedLaunch(requestId);
        if (
          !session?.controlled ||
          session.id !== sessionId ||
          session.spaceId !== spaceId ||
          !session.launchReceipt?.attempt?.binding ||
          session.state !== "running"
        )
          return;
        if (sessionPlacement(current.view.layout, sessionId)) return;
        const next = placeSession(current.view.layout, { kind: "tab" }, sessionId, requestId);
        if (!next) throw errors.versionConflict(String(current.view.version));
        try {
          await this.save(current, SpaceLayoutSchema.parse(next.layout), active);
          return;
        } catch (error) {
          if (attempt >= 2 || !(error instanceof HuhuError) || error.code !== "VERSION_CONFLICT") throw error;
        }
      }
    });
  }

  update(
    spaceId: string,
    baseVersion: number,
    layout: SpaceLayout,
    signal: AbortSignal,
    spaceRevision?: number,
  ): Promise<WorkspaceView> {
    return this.operate(signal, async (active) => {
      if (spaceRevision !== undefined) this.deps.spaces.validateForLaunch(spaceId, spaceRevision);
      const current = await this.current(spaceId);
      this.checkVersion(current.view, baseVersion);
      const known = new Set(this.deps.sessions.list(spaceId).map(({ id }) => id));
      for (const tab of current.view.layout.tabs)
        for (const leaf of leaves(tab.pane)) if (leaf.sessionId) known.add(leaf.sessionId);
      for (const tab of layout.tabs) {
        for (const { sessionId } of leaves(tab.pane))
          if (sessionId && !known.has(sessionId)) throw errors.invalidInput("只能绑定当前工作区的会话");
      }
      if (spaceRevision !== undefined) this.deps.spaces.validateForLaunch(spaceId, spaceRevision);
      return this.save(current, layout, active);
    });
  }

  launch(
    input: LaunchInput,
    target: WorkspaceTarget,
    baseVersion: number,
    signal: AbortSignal,
    onCreated?: OnSessionCreated,
  ): Promise<WorkspaceLaunchView> {
    return this.operate(signal, async (active) => {
      const { spaceId, requestId } = input;
      const recorded = this.deps.sessions.hasWorkspaceLaunchAttempt(spaceId, requestId);
      if (!recorded) this.deps.spaces.validateForLaunch(spaceId, input.spaceRevision);
      const current = await this.current(spaceId);
      const pending = placeSession(current.view.layout, target, `pending-${requestId}`, requestId);
      if (!recorded) {
        this.checkVersion(current.view, baseVersion);
        if (!pending || !SpaceLayoutSchema.safeParse(pending.layout).success)
          throw errors.invalidInput("目标分栏已关闭、已占用或超出布局限制");
      }
      // 已经提交过的请求走会话对账，即使其他窗口关闭了当时的分栏。
      const session = await this.deps.sessions.launch(
        { ...input, workspaceIntent: launchHash({ baseVersion, target }) },
        active,
        onCreated,
      );
      const receipt = session.launchReceipt;
      const binding = receipt?.attempt;
      const processGeneration = sessionGeneration(session);
      if (!binding || !receipt.checkoutRoot || !session.terminalId || !processGeneration)
        throw new HuhuError("RUN_UNKNOWN", "启动结果待核对", { details: { requestId, sessionId: session.id } });
      const result = {
        sessionId: session.id,
        receipt: {
          machineId: receipt.machineId,
          coreId: binding.core.id,
          address: session.terminalId,
          processGeneration,
          spaceId: session.spaceId,
          checkoutRoot: receipt.checkoutRoot,
        },
      };
      const attached = sessionPlacement(current.view.layout, session.id);
      if (attached) return { ...result, workspace: current.view, placement: attached };
      if (session.state === "running" && current.view.version === baseVersion && pending) {
        const next = placeSession(current.view.layout, target, session.id, requestId);
        if (next && SpaceLayoutSchema.safeParse(next.layout).success) {
          try {
            const workspace = await this.save(current, next.layout, active);
            return { ...result, workspace, placement: { tab: next.tab, leaf: next.leaf } };
          } catch {
            const latest = await this.read(spaceId).catch(() => current.view);
            return { ...result, workspace: latest, placement: sessionPlacement(latest.layout, session.id) };
          }
        }
      }
      return { ...result, workspace: current.view, placement: null };
    });
  }

  private async resolveClose(
    input: z.infer<typeof closePreview>,
    current: Awaited<ReturnType<WorkspaceLayoutService["current"]>>,
  ) {
    this.checkVersion(current.view, input.baseVersion);
    const selected = closeSelection(current.view.layout, input.selection);
    if (!selected) throw errors.versionConflict(String(current.view.version));
    const live = await this.deps.sessions.workspaceTerminalFacts(input.spaceId);
    const ids = new Set(selected.leaves.flatMap(({ sessionId }) => (sessionId ? [sessionId] : [])));
    if (input.selection.kind === "session") ids.add(input.selection.id);
    const protectedAddresses = new Set(
      selected.layout.tabs
        .flatMap(({ pane }) => leaves(pane))
        .flatMap(({ sessionId }) => {
          const address = sessionId && live.roots.get(sessionId)?.record.terminalId;
          return address ? [address] : [];
        }),
    );
    const effects = new Map<string, CloseEffect>();
    const addresses = new Map<string, string>();
    const targets = new Map<string, { sessionId: string; children: Terminal[] }>();
    const descendants = new Map<string, Terminal[]>();
    for (const sessionId of ids) {
      const root = live.roots.get(sessionId);
      const address = root?.record.terminalId ?? sessionId;
      addresses.set(sessionId, address);
      if (input.generations?.[sessionId] && input.generations[sessionId] !== root?.generation)
        throw errors.versionConflict("会话进程代次已变化");
      const state =
        root?.terminal?.state === "live"
          ? "running"
          : root?.terminal?.state === "finished" || root?.record.state === "exited" || root?.record.state === "failed"
            ? "ended"
            : "unknown";
      const owner = this.deps.sessions.workspaceControl(sessionId, input.controls?.[sessionId]);
      const ownership = owner === "manual" && input.observers?.includes(sessionId) ? "observer" : owner;
      const children = state === "running" ? affectedChildren(address, live.terminals) : [];
      descendants.set(address, children);
      const blocked = children.some(
        (child) =>
          !processBinding(child) ||
          protectedAddresses.has(child.address) ||
          this.deps.sessions.workspaceChildControlled(child.address, input.controls) ||
          (child.labels?.["huhu.vault"] && child.labels["huhu.vault"] !== root?.terminal?.labels?.["huhu.vault"]),
      );
      const stop =
        ownership === "task" && root?.generation && !blocked && state === "running"
          ? this.deps.taskStop?.(sessionId, root.generation)
          : undefined;
      const action =
        state === "ended"
          ? "closed"
          : stop
            ? "stop-task"
            : state === "running" && ownership === "manual" && !blocked && root?.generation
              ? "terminate"
              : "blocked";
      if (action === "terminate") targets.set(address, { sessionId, children });
      effects.set(address, {
        sessionId,
        address,
        name: root?.record.name ?? address,
        state,
        action,
        ownership,
        ...(stop && { stop }),
        ...(root?.generation && { generation: root.generation }),
      });
    }
    const cascaded = new Set<string>();
    for (const [parent, children] of descendants) {
      for (const terminal of children) {
        const terminate = targets.has(parent) || effects.get(parent)?.action === "stop-task";
        if (terminate) cascaded.add(terminal.address);
        const previous = effects.get(terminal.address);
        if (previous) {
          previous.parent = scopedParent(terminal) ?? parent;
        } else {
          effects.set(terminal.address, {
            address: terminal.address,
            name: terminal.name || terminal.address,
            state: "running",
            action: terminate ? "terminate" : "blocked",
            ownership: terminate ? "manual" : "observer",
            parent: scopedParent(terminal) ?? parent,
            generation: launchHash(processBinding(terminal)),
          });
        }
      }
    }
    const terminals = [...effects.values()].sort((a, b) => a.address.localeCompare(b.address));
    const preview = {
      confirmation: launchHash({
        spaceId: input.spaceId,
        version: current.view.version,
        selection: input.selection,
        terminals,
      }),
      machine: hostname(),
      tabs: current.view.layout.tabs.length - selected.layout.tabs.length,
      terminals,
      closesTab: selected.layout.tabs.length !== current.view.layout.tabs.length,
      closesSpace: selected.layout.tabs.length === 0,
    };
    return {
      preview,
      selected: selected.leaves,
      addresses,
      targets: [...targets].filter(([address]) => !cascaded.has(address)),
      client: live.client,
      terminals: live.terminals,
    };
  }

  async previewClose(input: z.infer<typeof closePreview>, start: boolean) {
    if (input.spaceRevision !== undefined && !taskDirectory(input.spaceId))
      this.deps.spaces.validateForLaunch(input.spaceId, input.spaceRevision);
    const connected = start ? undefined : await this.deps.readCore?.(false);
    if (!start && !connected) throw errors.notFound("工作区尚未连接");
    const current = await this.current(input.spaceId, connected ?? undefined);
    this.checkVersion(current.view, input.baseVersion);
    return (await this.resolveClose(input, current)).preview;
  }

  close(
    input: z.infer<typeof closeInput>,
    signal: AbortSignal,
    authorizeTermination?: () => void,
  ): Promise<WorkspaceCloseResult> {
    return this.operate(signal, async (active) => {
      if (input.spaceRevision !== undefined && !taskDirectory(input.spaceId))
        this.deps.spaces.validateForLaunch(input.spaceId, input.spaceRevision);
      const current = await this.current(input.spaceId);
      this.checkVersion(current.view, input.baseVersion);
      const plan = await this.resolveClose(input, current);
      authorizeTermination?.();
      checkClose(input, plan.preview);
      if (authorizeTermination && plan.preview.terminals.some((row) => row.stop))
        throw errors.permissionDenied("任务只能从工作台停止");
      if (!input.inspect) {
        for (const [address, { sessionId, children }] of plan.targets) {
          try {
            active.throwIfAborted();
            authorizeTermination?.();
            const terminal = await plan.client!.call<Terminal>("terminal.get", { terminal: address }, active);
            const live = await this.deps.sessions.workspaceTerminalFacts(input.spaceId);
            const bound = live.roots.get(sessionId);
            const expected = plan.preview.terminals.find((entry) => entry.address === address);
            const currentChildren = affectedChildren(address, live.terminals);
            if (
              !bound?.terminal ||
              bound.generation !== expected?.generation ||
              terminal.state !== "live" ||
              !isDeepStrictEqual(processBinding(terminal), processBinding(bound.terminal)) ||
              !isDeepStrictEqual(currentChildren.map(childImpact), children.map(childImpact)) ||
              currentChildren.some((child) =>
                this.deps.sessions.workspaceChildControlled(child.address, input.controls),
              ) ||
              this.deps.sessions.workspaceControl(sessionId, input.controls?.[sessionId]) !== "manual"
            )
              throw new Error("terminal changed");
            const result = await plan.client!.call<Terminal>("terminal.kill", { terminal: address }, active);
            if (result.state === "live") throw new Error("terminal still live");
          } catch {
            break;
          }
        }
      }
      const results = await closeResults(plan.client, plan.preview.terminals, plan.terminals, (terminal) => {
        const id = [...plan.addresses].find(([, address]) => address === terminal.address)?.[0];
        const generation = plan.preview.terminals.find((item) => item.address === terminal.address)?.generation;
        if (id && generation) this.deps.sessions.recordWorkspaceExit(id, generation, terminal);
      });
      let latest = current;
      for (let attempt = 0; ; attempt++) {
        const next = verifiedLayout(latest.view.layout, plan.selected, plan.addresses, results);
        if (next === latest.view.layout) return { ...latest.view, results };
        try {
          return { ...(await this.save(latest, next, active)), results };
        } catch (error) {
          if (!(error instanceof HuhuError && error.code === "VERSION_CONFLICT") || attempt >= 2) throw error;
          latest = await this.current(input.spaceId);
        }
      }
    });
  }

  place(input: z.infer<typeof placementInput>, signal: AbortSignal): Promise<WorkspaceView> {
    return this.operate(signal, async (active) => {
      const current = await this.current(input.spaceId);
      const live = await this.deps.sessions.workspaceTerminalFacts(input.spaceId);
      const root = live.roots.get(input.sessionId);
      const owner = this.deps.sessions.workspaceControl(input.sessionId, input.controlId);
      if (
        !root?.terminal ||
        root.terminal.state !== "live" ||
        !live.client ||
        owner === "observer" ||
        (input.generation && input.generation !== root.generation)
      ) {
        throw errors.permissionDenied("原终端的控制权或进程无法核实");
      }
      const existing = sessionPlacement(current.view.layout, input.sessionId);
      if (existing) return current.view;
      this.checkVersion(current.view, input.baseVersion);
      const layout = placeSession(current.view.layout, { kind: "tab" }, input.sessionId, input.placementId)?.layout;
      if (!layout || !SpaceLayoutSchema.safeParse(layout).success)
        throw errors.versionConflict(String(current.view.version));
      const saved = await this.save(current, layout, active);
      if (owner === "task") return saved;
      try {
        const terminal = await live.client.call<Terminal>("terminal.get", { terminal: root.terminal.address }, active);
        if (
          !isDeepStrictEqual(processBinding(terminal), processBinding(root.terminal)) ||
          this.deps.sessions.workspaceControl(input.sessionId, input.controlId) !== "manual"
        )
          throw new Error("terminal changed");
        await live.client.call("terminal.keep", { terminal: root.terminal.address, keep: true }, active);
      } catch {
        throw new HuhuError("RUN_UNKNOWN", "布局已保存，终端保留状态尚未核实，请从 Agents 查看。");
      }
      return saved;
    });
  }
}

export const agentWorkspaceLayoutDescriptors = {
  workspaceGet: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.layout.local.get",
    scope: "read",
    risk: "normal",
    title: "读取工作区布局",
    description: "查看选定 Space 的布局。",
    input: WorkspaceEditSchema.pick({ spaceId: true }),
    output: WorkspaceViewSchema,
  }),
  workspaceSave: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.layout.local.save",
    scope: "write",
    risk: "normal",
    title: "保存工作区布局",
    description: "按版本保存选定 Space 的布局。",
    ...durableExternal,
    input: WorkspaceEditSchema.extend({ spaceRevision: z.int().positive().optional() }),
    output: WorkspaceViewSchema,
  }),
  workspaceClosePreview: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.layout.local.closePreview",
    scope: "read",
    risk: "normal",
    title: "预览关闭终端影响",
    description: "根据布局版本和实时终端控制权列出受影响的终端。",
    input: closePreview,
    output: closePreviewOutput,
  }),
  workspacePlace: defineCapabilityDescriptor({
    plugin: "homecli",
    name: "homecli.layout.local.place",
    scope: "write",
    risk: "normal",
    exposable: false,
    defaultExposed: false,
    title: "打开会话标签",
    description: "调整原终端的分栏放置和保留状态。",
    input: placementInput,
    output: WorkspaceViewSchema,
  }),
  workspaceClose: defineCapabilityDescriptor({
    ...publicAgentTool,
    name: "homecli.layout.local.close",
    scope: "execute",
    risk: "high",
    title: "关闭工作区分栏",
    description: "核实进程已结束后移除对应分栏，未核实的分栏保留。",
    ...durableExternal,
    input: closeInput,
    output: workspaceCloseOutput,
  }),
};

export function registerWorkspaceLayout(api: HuhuApi, deps: WorkspaceDeps) {
  const service = new WorkspaceLayoutService(deps);
  const exposure = new ExposureStore(api.vault.files);
  api.defineCapability(
    bindCapability(agentWorkspaceLayoutDescriptors.workspaceGet, ({ caller }, { spaceId }) => {
      checkLayoutAccess(spaceId, caller);
      return service.read(spaceId, isWorkbenchCaller(caller));
    }),
  );
  api.defineCapability(
    bindCapability(
      agentWorkspaceLayoutDescriptors.workspaceSave,
      ({ caller, signal }, { spaceId, baseVersion, layout, spaceRevision }) => {
        if (taskDirectory(spaceId)) throw errors.permissionDenied("任务临时会话不能更改工作区布局");
        if (!isWorkbenchCaller(caller) && spaceRevision === undefined) throw errors.invalidInput("请选择原 Space 版本");
        return service.update(spaceId, baseVersion, layout, signal, spaceRevision);
      },
    ),
  );
  api.defineCapability(
    bindCapability(agentWorkspaceLayoutDescriptors.workspaceClosePreview, ({ caller }, input) => {
      checkLayoutAccess(input.spaceId, caller);
      if (!isWorkbenchCaller(caller) && input.spaceRevision === undefined)
        throw errors.invalidInput("请选择原 Space 版本");
      return service.previewClose(input, isWorkbenchCaller(caller));
    }),
  );
  api.defineCapability(
    bindCapability(agentWorkspaceLayoutDescriptors.workspacePlace, ({ caller, signal }, input) => {
      checkLayoutAccess(input.spaceId, caller);
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("打开会话标签");
      return service.place(input, signal);
    }),
  );
  api.defineCapability(
    bindCapability(agentWorkspaceLayoutDescriptors.workspaceClose, ({ caller, delegatedBy, signal }, input) => {
      checkLayoutAccess(input.spaceId, caller);
      if (isWorkbenchCaller(caller) && !delegatedBy) return service.close(input, signal);
      if (input.spaceRevision === undefined) throw errors.invalidInput("请选择原 Space 版本");
      const authorizeTermination = () => {
        if (delegatedBy) throw errors.permissionDenied("扩展命令终止工作区进程");
        if (toolSelection(exposure.snapshot(), "homecli.sessions.kill") !== true)
          throw errors.capabilityNotExposed("homecli.sessions.kill");
      };
      authorizeTermination();
      return service.close(input, signal, authorizeTermination);
    }),
  );
  return service;
}
