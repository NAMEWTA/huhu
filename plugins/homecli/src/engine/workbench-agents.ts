import { errors } from "@huhu/contracts";
import type { HerdrClient, HerdrCore } from "@huhu/herdr-client";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { machineTerminalId } from "../shared/machines.js";
import { WorkbenchAgentSchema, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { agentById } from "../shared/catalog.js";
import { leaves, WorkspaceTargetSchema, WorkspaceViewSchema } from "../shared/workspace-layout.js";
import type { HcMachines } from "./hc-machines.js";
import { hasLaunchLabels, launchHash, launchLabels, processBinding, sameProcess, type Terminal } from "./launch-binding.js";
import type { SessionsService } from "./sessions.js";
import type { SpaceStore } from "./spaces.js";
import { selectTargetMachine } from "./target-machine.js";
import { scopedParent, type WorkspaceLayoutService } from "./workspace-layout.js";
import { isWithin } from "./history/scanner.js";
import { targetPath } from "./target-machine.js";
import type { TargetWorkspaces } from "./target-workspaces.js";

const scope = z.strictObject({ spaceId: z.string().min(1).max(128), spaceRevision: z.int().positive() });
const liveSelection = z.strictObject({ agentId: z.string().regex(/^[a-f0-9]{64}$/u) });
const selected = z.union([scope.extend(liveSelection.shape), liveSelection]);
const base = { plugin: "homecli", exposable: false, defaultExposed: false, scope: "read", risk: "normal" } as const;
export const workbenchAgentDescriptors = {
  tree: defineCapabilityDescriptor({ ...base, name: "homecli.sessions.agents", title: "工作区 Agent 树", description: "核对所选工作区的 Agent 和子终端。", input: scope, output: z.array(WorkbenchAgentSchema) }),
  live: defineCapabilityDescriptor({
    ...base,
    desktopOnly: true,
    name: "homecli.sessions.live",
    title: "运行中的 Agent",
    description: "读取当前 Core 与已连接机器上的实时 Agent。",
    input: z.strictObject({}),
    output: z.array(WorkbenchAgentSchema),
  }),
  keep: defineCapabilityDescriptor({
    ...base,
    desktopOnly: true,
    scope: "execute",
    name: "homecli.sessions.keepObserved",
    title: "将实时 Agent 保留到分栏",
    description: "以观察视图保留同机运行中的终端。",
    input: scope.extend({ agentId: liveSelection.shape.agentId, baseVersion: z.int().nonnegative(), target: WorkspaceTargetSchema }),
    output: WorkspaceViewSchema,
  }),
  peek: defineCapabilityDescriptor({ ...base, name: "homecli.sessions.peek", title: "预览当前终端", description: "核对进程代次后读取只读屏幕。", input: selected, output: z.object({ text: z.string() }) }),
  mark: defineCapabilityDescriptor({
    ...base,
    scope: "execute",
    desktopOnly: true,
    name: "homecli.sessions.agentMark",
    title: "固定 Agent 或标为已读",
    description: "为所选终端保存固定和当前状态的阅读标记。",
    input: z.union([scope.extend(liveSelection.shape).extend({ action: z.enum(["pin", "unpin", "read"]) }), liveSelection.extend({ action: z.enum(["pin", "unpin", "read"]) })]),
    output: z.object({}),
  }),
};

type Facts = Terminal & { title?: string; status?: { state?: string; app?: string | null; kind?: string | null }; status_ms?: number | null; turn?: number };
type Row = { agent: WorkbenchAgent; proof?: { terminal: Facts; change: string } };
type AgentRoot = { sessionId: string | null; provider: string; title: string; state: string; waiting?: boolean; terminal: Facts | undefined; location?: Pick<WorkbenchAgent, "machine" | "machineId" | "spaceId" | "observed"> };
type AgentFacts = { client: HerdrClient | undefined; rows: Row[] };

const sameHost = (a: string, b: string) => (a.includes("/") ? a.split("/")[0] : null) === (b.includes("/") ? b.split("/")[0] : null);
const cleanTitle = (value: string) =>
  value
    .replace(/^(?:\[ [!.] \] |[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "")
    .trim()
    .slice(0, 200);

function status(terminal: Facts | undefined, state: string, waiting = false): WorkbenchAgent["activity"] {
  if (terminal?.state === "finished" || state === "exited" || state === "failed") return "ended";
  if (!terminal || terminal.state !== "live") return "unknown";
  if (waiting || terminal.status?.state === "blocked") return "action";
  if (terminal.status?.state === "idle" || terminal.status?.state === "done") return "waiting";
  return "running";
}

function project(identity: [string, string], roots: AgentRoot[], terminals: Map<string, Facts>, readLabel: string): Row[] {
  const anchored = new Map(roots.flatMap((root) => (root.terminal ? [[root.terminal.address, root] as const] : [])));
  const byParent = new Map<string, Facts[]>();
  for (const terminal of terminals.values()) {
    const parent = scopedParent(terminal);
    if (terminal.state !== "live" || !parent || !sameHost(parent, terminal.address) || !processBinding(terminal)) continue;
    const siblings = byParent.get(parent) ?? [];
    siblings.push(terminal);
    byParent.set(parent, siblings);
  }
  const rows: Row[] = [];
  const seen = new Set<string>();
  function row(root: AgentRoot, parentId: string | null, depth: number) {
    if (rows.length >= 200 || root.terminal?.state !== "live" || seen.has(root.terminal.address)) return;
    const terminal = root.terminal;
    const binding = terminal && processBinding(terminal);
    const id = launchHash([identity, root.sessionId, binding || null]);
    const activity = status(terminal, root.state, root.waiting);
    const change = launchHash([id, activity, terminal?.status_ms, terminal?.turn, terminal?.finished_ms]);
    const agent: WorkbenchAgent = {
      id,
      sessionId: root.sessionId,
      parentId,
      address: terminal?.address ?? null,
      provider: root.provider,
      title: cleanTitle(terminal?.title || root.title) || root.title,
      activity,
      pinned: Boolean(terminal?.labels?.["herdr.pinned"]),
      unread: (activity === "action" || activity === "waiting") && terminal.labels?.[readLabel] !== change,
      ...root.location,
      ...(terminal.cwd && { cwd: terminal.cwd }),
      ...(terminal.created_ms && { createdAt: terminal.created_ms }),
    };
    rows.push({ agent, ...(terminal && binding && { proof: { terminal, change } }) });
    if (!terminal || depth >= 12) return;
    seen.add(terminal.address);
    for (const child of byParent.get(terminal.address) ?? []) {
      if ((child.created_ms ?? 0) < (terminal.created_ms ?? 0)) continue;
      row(
        anchored.get(child.address) ?? {
          sessionId: null,
          provider: child.status?.app ?? root.provider,
          title: child.name || child.address,
          state: child.state ?? "",
          terminal: child,
          ...(root.location && { location: { ...root.location, observed: false } }),
        },
        id,
        depth + 1,
      );
    }
  }
  for (const root of roots) {
    const parent = root.terminal && scopedParent(root.terminal);
    if (parent && anchored.has(parent)) continue;
    row(root, null, 0);
  }
  // A malformed cycle cannot hide a managed root or cause infinite recursion.
  for (const root of roots) if (root.terminal && !seen.has(root.terminal.address)) row(root, null, 0);
  return rows;
}

export function registerWorkbenchAgents(api: HuhuApi, sessions: SessionsService, spaces: SpaceStore, core: HerdrCore, machines: HcMachines, targets: TargetWorkspaces, localLayout?: WorkspaceLayoutService) {
  const readLabel = `huhu.seen.${launchHash([api.vault.vaultId, spaces.machineId]).slice(0, 24)}`;
  async function facts(input: z.infer<typeof scope>, signal: AbortSignal): Promise<AgentFacts> {
    const local = spaces.list().find(({ id }) => id === input.spaceId);
    if (local) {
      if (local.revision !== input.spaceRevision) throw errors.versionConflict(String(local.revision));
      const { rows, client } = await localFacts(input.spaceId);
      return { client, rows };
    }
    const remote = spaces.remote(input.spaceId, input.spaceRevision);
    const layout = await targets.layout(input, signal);
    const ids = new Set(
      layout.layout.tabs.flatMap(({ pane }) =>
        leaves(pane)
          .map(({ sessionId }) => sessionId)
          .filter((id): id is string => !!id),
      ),
    );
    const target = await selectTargetMachine(core, remote.machineId, signal).catch(() => null);
    signal.throwIfAborted();
    if (!target || target.coreId !== remote.coreId) {
      return {
        client: undefined,
        rows: project(
          [remote.machineId, remote.id],
          [...ids].map((sessionId) => ({ sessionId, provider: "shell", title: "原终端", state: "unknown", terminal: undefined })),
          new Map(),
          readLabel,
        ),
      };
    }
    const { client, machine } = target;
    for (const item of await targets.parked(input, signal)) ids.add(item.id);
    const reply = await client.call<{ terminals: Facts[] }>("terminal.list", { all: true }, signal);
    const terminals = new Map(reply.terminals.filter(({ address }) => address.startsWith(`${machine.name}/`)).map((terminal) => [terminal.address, terminal]));
    const roots = [];
    for (const [index, sessionId] of [...ids].slice(0, 48).entries()) {
      signal.throwIfAborted();
      const verified = machineTerminalId.safeParse(sessionId).success ? await machines.terminal(sessionId, signal).catch(() => null) : null;
      const raw = verified && verified.identity.machineId === remote.machineId && verified.identity.coreId === remote.coreId ? terminals.get(verified.view.address) : undefined;
      let terminal: Facts | undefined;
      if (raw && verified) {
        try {
          verified.verifyTerminal(raw);
          terminal = raw;
        } catch {
          /* An address can have been reused. */
        }
      }
      roots.push({ sessionId, provider: terminal?.status?.app ?? "shell", title: verified?.view.label ?? `原终端 ${index + 1}`, state: terminal?.state ?? "unknown", terminal });
    }
    return { client, rows: project([remote.machineId, remote.id], roots, terminals, readLabel) };
  }

  async function localFacts(spaceId: string) {
    const { client, terminals, roots } = await sessions.workspaceTerminalFacts(spaceId);
    const views = [...roots.values()].map(({ record, terminal }) => ({
      sessionId: record.id,
      provider: record.provider,
      title: record.name,
      state: record.state,
      waiting: record.waiting?.active ?? false,
      terminal,
    }));
    return { client, rows: project([spaces.machineId, spaceId], views, terminals, readLabel) };
  }

  function providerOf(terminal: Facts) {
    const app = terminal.status?.app?.toLowerCase();
    if (app === "antigravity") return "agy";
    if (app && app !== "shell" && app !== "unknown") return app;
    const program = (value: string | undefined) =>
      value
        ?.split(/[/\\]/u)
        .at(-1)
        ?.replace(/\.(exe|cmd|bat|js|mjs)$/iu, "")
        .toLowerCase();
    const runner = program(terminal.argv?.[0]);
    const id = runner === "node" || runner === "nodejs" ? program(terminal.argv?.[1]) : runner;
    return id && agentById(id)?.id;
  }

  async function liveFacts(signal: AbortSignal): Promise<AgentFacts> {
    const listing = await machines.list(false, signal, false);
    const client = core.connected;
    if (!client || !listing.core) return { client: undefined, rows: [] };
    const coreId = listing.core.id;
    const { terminals } = await client.call<{ terminals: Facts[] }>("terminal.list", {}, signal);
    const live = new Map(terminals.filter((terminal) => terminal.state === "live" && processBinding(terminal)).map((terminal) => [terminal.address, terminal]));
    const machineByName = new Map(listing.machines.map((row) => [row.name, row]));
    const local = spaces.list();
    const remote = spaces.listRemote().filter(({ binding }) => binding?.status === "bound");
    const managed = new Map(
      sessions
        .list()
        .filter(({ terminalId }) => terminalId)
        .map((row) => [row.terminalId, row] as const),
    );
    const roots: AgentRoot[] = [];
    for (const terminal of live.values()) {
      signal.throwIfAborted();
      const binding = processBinding(terminal)!;
      const machine = binding.address.includes("/") ? machineByName.get(binding.address.split("/")[0]!) : null;
      if (binding.address.includes("/") && !machine) continue;
      const machineId = machine?.id ?? null;
      const record = machine ? undefined : managed.get(binding.address);
      const attempt = record?.launchReceipt?.attempt;
      const current = record && attempt?.binding && attempt.core.id === coreId && sameProcess(attempt.binding, binding) && hasLaunchLabels(terminal, launchLabels(api.vault.vaultId, record)) ? record : undefined;
      const agent = current && current.provider !== "shell" ? current.provider : providerOf(terminal);
      if (!agent) continue;
      const observerId = machines.savedObserver(coreId, machineId, binding);
      const labelled = terminal.labels?.["huhu.vault"] === api.vault.vaultId ? machineTerminalId.safeParse(terminal.labels["huhu.hc-terminal"]) : null;
      const id = current?.id ?? (labelled?.success ? labelled.data : observerId);
      const cwd = terminal.cwd;
      const candidates = machine
        ? remote.filter((space) => {
            if (!cwd || space.machineId !== machine.id) return false;
            const details = spaces.remote(space.id, space.revision);
            const paths = targetPath(details.os);
            if (!paths.isAbsolute(cwd)) return false;
            const relative = paths.relative(space.root, cwd);
            return !paths.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${paths.sep}`);
          })
        : local.filter((space) => cwd && space.root && isWithin(space.root, cwd));
      const spaceId = current?.spaceId ?? candidates.sort((a, b) => b.root.length - a.root.length)[0]?.id ?? null;
      roots.push({
        sessionId: id,
        provider: agent,
        title: current?.name ?? terminal.name ?? terminal.address,
        state: "live",
        waiting: current?.waiting?.active ?? false,
        terminal,
        location: { machine: machine?.name ?? null, machineId, spaceId, observed: Boolean(observerId) },
      });
    }
    return { client, rows: project([coreId, "live"], roots, live, readLabel) };
  }

  async function checked(input: z.infer<typeof selected>, signal: AbortSignal) {
    const { rows, client } = await ("spaceId" in input ? facts(input, signal) : liveFacts(signal));
    const row = rows.find(({ agent }) => agent.id === input.agentId);
    const proof = row?.proof;
    if (!client || !proof) throw errors.notFound("原终端已断开或进程代次已改变");
    const preview = processBinding(proof.terminal);
    const actual = await client.call<Facts>("terminal.get", { terminal: proof.terminal.address }, signal);
    const current = processBinding(actual);
    if (actual.state !== "live" || !current || !preview || !sameProcess(current, preview)) throw errors.versionConflict("原终端已变化");
    return { client, address: current.address, change: proof.change, binding: current, agent: row!.agent };
  }

  api.defineCapability(bindCapability(workbenchAgentDescriptors.live, async ({ signal }) => (await liveFacts(signal)).rows.map(({ agent }) => agent)));
  api.defineCapability(
    bindCapability(workbenchAgentDescriptors.keep, async ({ signal }, input) => {
      api.vault.files.assertWritable();
      const { binding, agent } = await checked({ agentId: input.agentId }, signal);
      const local = spaces.list().find(({ id }) => id === input.spaceId);
      if (local) {
        if (!localLayout || agent.machineId !== null) throw errors.invalidInput("请选择同一台机器上的 Space");
        spaces.validateForLaunch(input.spaceId, input.spaceRevision);
        const saved = await machines.observeTerminal(null, binding, agent.title, signal);
        return localLayout.observe(input.spaceId, input.spaceRevision, input.baseVersion, saved.id, input.target, signal);
      }
      const remote = spaces.remote(input.spaceId, input.spaceRevision);
      if (agent.machineId !== remote.machineId) throw errors.invalidInput("请选择同一台机器上的 Space");
      const saved = await machines.observeTerminal(remote.machineId, binding, agent.title, signal);
      return targets.attachTerminal(input, saved.id, input.target, signal);
    }),
  );
  api.defineCapability(bindCapability(workbenchAgentDescriptors.tree, async ({ signal }, input) => (await facts(input, signal)).rows.map(({ agent }) => agent)));
  api.defineCapability(
    bindCapability(workbenchAgentDescriptors.peek, async ({ caller, signal }, input) => {
      if (!("spaceId" in input) && caller !== "desktop") throw errors.permissionDenied("只有桌面端可读取全局 Agent");
      const { client, address } = await checked(input, signal);
      const { text } = await client.call<{ text: string }>("terminal.read", { terminal: address, lines: 0 }, signal);
      await checked(input, signal);
      return { text: text.slice(-32_000) };
    }),
  );
  api.defineCapability(
    bindCapability(workbenchAgentDescriptors.mark, async ({ signal }, { action, ...input }) => {
      api.vault.files.assertWritable();
      const { client, address, change } = await checked(input, signal);
      await client.call(
        "terminal.label",
        {
          terminal: address,
          labels: action === "read" ? { [readLabel]: change } : { "herdr.pinned": action === "pin" ? "true" : "" },
        },
        signal,
      );
      return {};
    }),
  );
}
