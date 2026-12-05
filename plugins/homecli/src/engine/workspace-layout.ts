import { isDeepStrictEqual } from "node:util";
import { errors, HuhuError, isWorkbenchCaller } from "@huhu/contracts";
import { HerdrError, type HerdrClient } from "@huhu/herdr-client";
import { bindCapability, defineCapabilityDescriptor, durableExternal, ExposureStore, toolSelection, type HuhuApi } from "@huhu/kernel";
import path from "node:path";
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
  WorkspaceTargetSchema,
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
  observers: z.array(z.string().min(1).max(128)).max(64).optional(),
  spaceRevision: z.int().positive().optional(),
});
export const closeInput = closePreview.extend({ confirmation: z.string().min(1).optional(), terminate: z.boolean() });
const closeEffect = z.strictObject({
  address: z.string(),
  name: z.string(),
  state: z.enum(["running", "ended", "unknown"]),
  action: z.enum(["terminate", "hide", "closed"]),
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
  position: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("park"), tab: z.string(), leaf: z.string() }),
    z.strictObject({ kind: z.literal("keep"), target: WorkspaceTargetSchema, placementId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) }),
  ]),
});
export type CloseEffect = z.infer<typeof closeEffect>;

export function previewHideAll(view: WorkspaceView, machine: string, spaceRevision?: number): z.infer<typeof closePreviewOutput> {
  return {
    confirmation: launchHash({ spaceId: view.spaceId, version: view.version, spaceRevision, action: "hide-all" }),
    machine,
    tabs: view.layout.tabs.length,
    terminals: [],
    closesTab: view.layout.tabs.length > 0,
    closesSpace: true,
  };
}

export async function closeResults(client: HerdrClient | undefined, effects: CloseEffect[], originals: ReadonlyMap<string, Terminal>): Promise<WorkspaceCloseResult["results"]> {
  const results: WorkspaceCloseResult["results"] = [];
  const deadline = AbortSignal.timeout(5000);
  for (const { address, name } of effects.filter(({ action }) => action === "terminate")) {
    const original = originals.get(address);
    const row = await client?.call<Terminal>("terminal.get", { terminal: address }, deadline).catch(() => undefined);
    // A finished record can omit its live PID. Creation time still identifies the record at this address.
    const same = row && original && row.address === address && row.created_ms === original.created_ms && (row.pid === original.pid || (row.state === "finished" && row.pid == null));
    results.push({ address, name, state: same ? (row.state === "finished" ? "ended" : row.state === "live" ? "running" : "unknown") : "unknown" });
  }
  return results;
}

export function closeSelection(layout: SpaceLayout, target: z.infer<typeof selection>): { layout: SpaceLayout; leaves: PaneLeaf[] } | null {
  if (target.kind === "space") return { layout: { tabs: [] }, leaves: layout.tabs.flatMap(({ pane }) => leaves(pane)) };
  if (target.kind === "session") {
    const placement = sessionPlacement(layout, target.id);
    return placement ? closeSelection(layout, { kind: "pane", ...placement }) : { layout, leaves: [] };
  }
  if (target.kind === "tabs") {
    const ids = new Set(target.ids);
    const removed = layout.tabs.filter(({ id }) => ids.has(id));
    if (removed.length !== ids.size) return null;
    return { layout: { tabs: layout.tabs.filter(({ id }) => !ids.has(id)) }, leaves: removed.flatMap(({ pane }) => leaves(pane)) };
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
  return [processBinding(child), scopedParent(child), child.labels?.["huhu.hc-terminal"], child.labels?.["huhu.session"], child.labels?.["huhu.vault"]];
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
  readOnly: boolean;
  signal: AbortSignal;
}

export class WorkspaceLayoutService {
  private tail = Promise.resolve();

  constructor(private readonly deps: WorkspaceDeps) {}

  private async current(spaceId: string, connected?: HerdrClient) {
    this.deps.spaces.get(spaceId);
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
    this.deps.spaces.get(spaceId);
    const client = await this.deps.readCore(start);
    if (client) return (await this.current(spaceId, client)).view;
    return { spaceId, version: 0, layout: this.deps.readRestored?.()?.[spaceId] ?? { tabs: [] }, writable: !this.deps.readOnly };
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

  private async save(current: Awaited<ReturnType<WorkspaceLayoutService["current"]>>, layout: SpaceLayout, active: AbortSignal): Promise<WorkspaceView> {
    const { client, document, view } = current;
    const { spaceId } = view;
    this.deps.spaces.get(spaceId);
    const version = view.version + 1;
    const revisions = document.value.revisions ?? Object.fromEntries(Object.keys(document.value.spaces).map((id) => [id, document.version]));
    const content = { ...document.value, revisions: { ...revisions, [spaceId]: version }, spaces: { ...document.value.spaces, [spaceId]: layout } };
    if (Buffer.byteLength(JSON.stringify(content)) > 1024 * 1024) throw errors.invalidInput("工作区布局超过 1 MiB");
    active.throwIfAborted();
    try {
      saved.parse(await client.call("doc.set", { name: this.deps.documentName, version: document.version, value: content }));
    } catch (error) {
      const actual = await this.current(spaceId).catch(() => null);
      if (actual?.document.version === document.version + 1 && isDeepStrictEqual(actual.document.value, content)) return actual.view;
      if (actual && (actual.document.version !== document.version || (error instanceof HerdrError && error.kind === "conflict"))) throw errors.versionConflict(String(actual.view.version));
      throw new HuhuError("HERDR_UNAVAILABLE", "无法核对布局保存结果，请重新读取工作区");
    }
    return { ...view, version, layout };
  }

  update(spaceId: string, baseVersion: number, layout: SpaceLayout, signal: AbortSignal, spaceRevision?: number): Promise<WorkspaceView> {
    return this.operate(signal, async (active) => {
      if (spaceRevision !== undefined) this.deps.spaces.validateForLaunch(spaceId, spaceRevision);
      const current = await this.current(spaceId);
      this.checkVersion(current.view, baseVersion);
      const known = new Set(this.deps.sessions.list(spaceId).map(({ id }) => id));
      for (const tab of current.view.layout.tabs) for (const leaf of leaves(tab.pane)) if (leaf.sessionId) known.add(leaf.sessionId);
      for (const tab of layout.tabs) {
        for (const { sessionId } of leaves(tab.pane)) if (sessionId && !known.has(sessionId)) throw errors.invalidInput("只能绑定当前工作区的会话");
      }
      if (spaceRevision !== undefined) this.deps.spaces.validateForLaunch(spaceId, spaceRevision);
      return this.save(current, layout, active);
    });
  }

  launch(input: LaunchInput, target: WorkspaceTarget, baseVersion: number, signal: AbortSignal, onCreated?: OnSessionCreated): Promise<WorkspaceLaunchView> {
    return this.operate(signal, async (active) => {
      const { spaceId, requestId } = input;
      const recorded = this.deps.sessions.hasWorkspaceLaunchAttempt(spaceId, requestId);
      if (!recorded) this.deps.spaces.validateForLaunch(spaceId, input.spaceRevision);
      const current = await this.current(spaceId);
      const pending = placeSession(current.view.layout, target, `pending-${requestId}`, requestId);
      if (!recorded) {
        this.checkVersion(current.view, baseVersion);
        if (!pending || !SpaceLayoutSchema.safeParse(pending.layout).success) throw errors.invalidInput("目标分栏已关闭、已占用或超出布局限制");
      }
      // 已经提交过的请求走会话对账，即使其他窗口关闭了当时的分栏。
      const session = await this.deps.sessions.launch({ ...input, workspaceIntent: launchHash({ baseVersion, target }) }, active, undefined, onCreated);
      const receipt = session.launchReceipt;
      const binding = receipt?.attempt;
      const processGeneration = sessionGeneration(session);
      if (!binding || !receipt.checkoutRoot || !session.terminalId || !processGeneration) throw new HuhuError("RUN_UNKNOWN", "启动结果待核对", { details: { requestId, sessionId: session.id } });
      const result = { sessionId: session.id, receipt: { machineId: receipt.machineId, coreId: binding.core.id, address: session.terminalId, processGeneration, spaceId: session.spaceId, checkoutRoot: receipt.checkoutRoot } };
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

  private async resolveClose(input: z.infer<typeof closePreview>, current: Awaited<ReturnType<WorkspaceLayoutService["current"]>>) {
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
    const targets = new Map<string, { sessionId: string; children: Terminal[] }>();
    const descendants = new Map<string, Terminal[]>();
    for (const sessionId of ids) {
      const root = live.roots.get(sessionId);
      const address = root?.record.terminalId ?? sessionId;
      const state = root?.terminal?.state === "live" ? "running" : root?.terminal?.state === "finished" || root?.record.state === "exited" || root?.record.state === "failed" ? "ended" : "unknown";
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
      const action = state === "ended" ? "closed" : state === "running" && ownership === "manual" && !blocked && root?.generation ? "terminate" : "hide";
      if (action === "terminate") targets.set(address, { sessionId, children });
      effects.set(address, { address, name: root?.record.name ?? address, state, action, ownership, ...(root?.generation && { generation: root.generation }) });
    }
    const cascaded = new Set<string>();
    for (const [parent, children] of descendants) {
      for (const terminal of children) {
        const terminate = targets.has(parent);
        if (terminate) cascaded.add(terminal.address);
        const previous = effects.get(terminal.address);
        if (previous) {
          previous.parent = scopedParent(terminal) ?? parent;
          if (terminate) previous.action = "terminate";
        } else {
          effects.set(terminal.address, {
            address: terminal.address,
            name: terminal.name || terminal.address,
            state: "running",
            action: terminate ? "terminate" : "hide",
            ownership: terminate ? "manual" : "observer",
            parent: scopedParent(terminal) ?? parent,
            generation: launchHash(processBinding(terminal)),
          });
        }
      }
    }
    const terminals = [...effects.values()].sort((a, b) => a.address.localeCompare(b.address));
    const preview = {
      confirmation: launchHash({ spaceId: input.spaceId, version: current.view.version, selection: input.selection, terminals }),
      machine: hostname(),
      tabs: current.view.layout.tabs.length - selected.layout.tabs.length,
      terminals,
      closesTab: selected.layout.tabs.length !== current.view.layout.tabs.length,
      closesSpace: selected.layout.tabs.length === 0,
    };
    return { preview, layout: selected.layout, targets: [...targets].filter(([address]) => !cascaded.has(address)), client: live.client, terminals: live.terminals };
  }

  async previewClose(input: z.infer<typeof closePreview>, start: boolean) {
    if (input.spaceRevision !== undefined) this.deps.spaces.validateForLaunch(input.spaceId, input.spaceRevision);
    if (input.selection.kind === "space") {
      const view = await this.read(input.spaceId, start);
      this.checkVersion(view, input.baseVersion);
      return previewHideAll(view, hostname(), input.spaceRevision);
    }
    const connected = start ? undefined : await this.deps.readCore?.(false);
    if (!start && !connected) throw errors.notFound("工作区尚未连接");
    const current = await this.current(input.spaceId, connected ?? undefined);
    this.checkVersion(current.view, input.baseVersion);
    return (await this.resolveClose(input, current)).preview;
  }

  close(input: z.infer<typeof closeInput>, signal: AbortSignal, authorizeTermination?: () => void): Promise<WorkspaceCloseResult> {
    return this.operate(signal, async (active) => {
      if (input.spaceRevision !== undefined) this.deps.spaces.validateForLaunch(input.spaceId, input.spaceRevision);
      const current = await this.current(input.spaceId);
      this.checkVersion(current.view, input.baseVersion);
      if (input.selection.kind === "space") {
        if (input.terminate || input.confirmation !== previewHideAll(current.view, hostname(), input.spaceRevision).confirmation) throw errors.versionConflict(String(current.view.version));
      }
      if (!input.terminate) {
        const selected = closeSelection(current.view.layout, input.selection);
        if (!selected) throw errors.versionConflict(String(current.view.version));
        return { ...(await this.save(current, selected.layout, active)), results: [] };
      }
      const plan = await this.resolveClose(input, current);
      authorizeTermination?.();
      if (input.confirmation !== plan.preview.confirmation) throw new HuhuError("VERSION_CONFLICT", "终止影响已变化，请重新预览后确认。");
      const view = await this.save(current, plan.layout, active);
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
            currentChildren.some((child) => this.deps.sessions.workspaceChildControlled(child.address, input.controls)) ||
            this.deps.sessions.workspaceControl(sessionId, input.controls?.[sessionId]) !== "manual"
          )
            throw new Error("terminal changed");
          const result = await plan.client!.call<Terminal>("terminal.kill", { terminal: address }, active);
          if (result.state === "live") throw new Error("terminal still live");
        } catch {
          break;
        }
      }
      return { ...view, results: await closeResults(plan.client, plan.preview.terminals, plan.terminals) };
    });
  }

  place(input: z.infer<typeof placementInput>, signal: AbortSignal): Promise<WorkspaceView> {
    return this.operate(signal, async (active) => {
      const current = await this.current(input.spaceId);
      this.checkVersion(current.view, input.baseVersion);
      const live = await this.deps.sessions.workspaceTerminalFacts(input.spaceId);
      const root = live.roots.get(input.sessionId);
      const position = input.position;
      if (!root?.terminal || root.terminal.state !== "live" || !live.client || this.deps.sessions.workspaceControl(input.sessionId, input.controlId) !== "manual") {
        throw errors.permissionDenied("原终端的控制权或进程无法核实");
      }
      const existing = sessionPlacement(current.view.layout, input.sessionId);
      const keep = position.kind === "keep";
      const layout =
        position.kind === "keep"
          ? !existing && placeSession(current.view.layout, position.target, input.sessionId, position.placementId)?.layout
          : existing?.tab === position.tab && existing.leaf === position.leaf
            ? closeSelection(current.view.layout, { kind: "pane", tab: position.tab, leaf: position.leaf })?.layout
            : null;
      if (!layout || !SpaceLayoutSchema.safeParse(layout).success) throw errors.versionConflict(String(current.view.version));
      const saved = await this.save(current, layout, active);
      try {
        const terminal = await live.client.call<Terminal>("terminal.get", { terminal: root.terminal.address }, active);
        if (!isDeepStrictEqual(processBinding(terminal), processBinding(root.terminal)) || this.deps.sessions.workspaceControl(input.sessionId, input.controlId) !== "manual") throw new Error("terminal changed");
        await live.client.call("terminal.keep", { terminal: root.terminal.address, keep }, active);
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
    title: "收起或放回终端",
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
    description: "按版本关闭分栏、标签或工作区，可确认结束受影响的原进程。",
    ...durableExternal,
    input: closeInput,
    output: workspaceCloseOutput,
  }),
};

export function registerWorkspaceLayout(api: HuhuApi, deps: WorkspaceDeps) {
  const service = new WorkspaceLayoutService(deps);
  const exposure = new ExposureStore(api.vault.files, path.join(api.vault.stateDir, "plugins.json"));
  api.defineCapability(bindCapability(agentWorkspaceLayoutDescriptors.workspaceGet, ({ caller }, { spaceId }) => service.read(spaceId, isWorkbenchCaller(caller))));
  api.defineCapability(
    bindCapability(agentWorkspaceLayoutDescriptors.workspaceSave, ({ caller, signal }, { spaceId, baseVersion, layout, spaceRevision }) => {
      if (!isWorkbenchCaller(caller) && spaceRevision === undefined) throw errors.invalidInput("请选择原 Space 版本");
      return service.update(spaceId, baseVersion, layout, signal, spaceRevision);
    }),
  );
  api.defineCapability(
    bindCapability(agentWorkspaceLayoutDescriptors.workspaceClosePreview, ({ caller }, input) => {
      if (!isWorkbenchCaller(caller) && input.spaceRevision === undefined) throw errors.invalidInput("请选择原 Space 版本");
      return service.previewClose(input, isWorkbenchCaller(caller));
    }),
  );
  api.defineCapability(
    bindCapability(agentWorkspaceLayoutDescriptors.workspacePlace, ({ caller, signal }, input) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("收起或放回终端");
      return service.place(input, signal);
    }),
  );
  api.defineCapability(
    bindCapability(agentWorkspaceLayoutDescriptors.workspaceClose, ({ caller, delegatedBy, signal }, input) => {
      if (isWorkbenchCaller(caller) && !delegatedBy) return service.close(input, signal);
      if (input.spaceRevision === undefined) throw errors.invalidInput("请选择原 Space 版本");
      const authorizeTermination = () => {
        if (delegatedBy) throw errors.permissionDenied("扩展命令终止工作区进程");
        if (toolSelection(exposure.snapshot(), "homecli.sessions.kill") !== true) throw errors.capabilityNotExposed("homecli.sessions.kill");
      };
      if (input.terminate) authorizeTermination();
      return service.close(input, signal, authorizeTermination);
    }),
  );
  return service;
}
