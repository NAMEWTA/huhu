import { errors } from "@huhu/contracts";
import { HerdrError, type HerdrCore } from "@huhu/herdr-client";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { machineTerminalId } from "../shared/machines.js";
import { LiveTerminalsSchema, WorkbenchAgentSchema, type DerivedSpace, type LiveTerminals, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { agentById } from "../shared/catalog.js";
import { leaves, sessionPlacement, type WorkspaceView } from "../shared/workspace-layout.js";
import type { HcMachines } from "./hc-machines.js";
import { hasLaunchLabels, launchHash, launchLabels, processBinding, sameProcess, type Terminal } from "./launch-binding.js";
import type { SessionsService } from "./sessions.js";
import type { SpaceStore } from "./spaces.js";
import { scopedParent, type WorkspaceLayoutService } from "./workspace-layout.js";
import { selectTargetMachine, targetPath, targetPlatform, type TargetPlatform } from "./target-machine.js";
import { SpaceSchema, spaceCanLaunch } from "../shared/space.js";
import { containsTerminalDirectory, directoryKey, terminalDirectory } from "./workbench-spaces.js";
import type { TargetWorkspaces } from "./target-workspaces.js";

const scope = z.strictObject({ spaceId: z.string().min(1).max(128), spaceRevision: z.int().positive() });
const liveSelection = z.strictObject({ agentId: z.string().regex(/^[a-f0-9]{64}$/u) });
const base = { plugin: "homecli", exposable: false, defaultExposed: false, scope: "read", risk: "normal" } as const;
export const workbenchAgentDescriptors = {
  tree: defineCapabilityDescriptor({ ...base, name: "homecli.sessions.agents", title: "工作区 Agent 树", description: "核对所选工作区的 Agent 和子终端。", input: scope, output: z.array(WorkbenchAgentSchema) }),
  live: defineCapabilityDescriptor({
    ...base,
    desktopOnly: true,
    name: "homecli.sessions.live",
    title: "运行中的终端",
    description: "读取当前 Core 与已连接机器上的活跃终端和所属 Space。",
    input: z.strictObject({}),
    output: LiveTerminalsSchema,
  }),
  attach: defineCapabilityDescriptor({
    ...base,
    desktopOnly: true,
    name: "homecli.sessions.attach",
    title: "附着原终端",
    description: "核对当前 Core、机器和进程代次，取得当前 Vault 的终端连接 ID。",
    input: liveSelection,
    output: z.strictObject({ sessionId: z.string() }),
  }),
  save: defineCapabilityDescriptor({
    ...base,
    desktopOnly: true,
    scope: "execute",
    name: "homecli.workspaces.saveDiscovered",
    title: "保存为常用 Space",
    description: "在当前 Vault 保存已发现的终端目录。",
    input: liveSelection.extend({ id: z.string(), name: z.string().trim().min(1), directory: z.string().min(1).optional() }),
    output: SpaceSchema,
  }),
};

type Facts = Terminal & { title?: string; status?: { state?: string; app?: string | null } };
type Row = { agent: WorkbenchAgent; terminal: Facts };
type AgentRoot = {
  sessionId: string | null;
  provider: string;
  title: string;
  state: string;
  waiting?: boolean;
  terminal: Facts | undefined;
  location?: Pick<WorkbenchAgent, "machine" | "machineId" | "spaceId" | "offline">;
};
type DerivedBinding = { space: DerivedSpace; coreId: string };
const maxOpenedSpaces = 32;

/** 带 huhu.vault 标签的终端只属于该 Vault；没有标签的是外部终端，仍可被当前 Vault 发现。 */
export function ownsTerminal(terminal: Pick<Terminal, "labels">, vaultId: string): boolean {
  const owner = terminal.labels?.["huhu.vault"];
  return owner === undefined || owner === vaultId;
}

function agentKey(identity: [string, string], machineId: string | null, binding: NonNullable<ReturnType<typeof processBinding>>) {
  return launchHash([identity, machineId, binding.address.split("/").at(-1), binding.pid, binding.createdMs]);
}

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

function project(identity: [string, string], roots: AgentRoot[], terminals: Map<string, Facts>): Row[] {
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
    if (root.terminal?.state !== "live" || seen.has(root.terminal.address)) return;
    const terminal = root.terminal;
    const binding = processBinding(terminal);
    if (!binding) return;
    const id = agentKey(identity, root.location?.machineId ?? null, binding);
    const activity = status(terminal, root.state, root.waiting);
    const agent: WorkbenchAgent = {
      id,
      sessionId: root.sessionId,
      parentId,
      address: terminal?.address ?? null,
      provider: root.provider,
      title: cleanTitle(terminal?.title || root.title) || root.title,
      activity,
      ...root.location,
      ...(terminal.cwd && { cwd: terminal.cwd }),
    };
    seen.add(terminal.address);
    rows.push({ agent, terminal });
    if (depth >= 12) return;
    for (const child of byParent.get(terminal.address) ?? []) {
      if ((child.created_ms ?? 0) < (terminal.created_ms ?? 0)) continue;
      row(
        anchored.get(child.address) ?? {
          sessionId: null,
          provider: child.status?.app ?? root.provider,
          title: child.name || child.address,
          state: child.state ?? "",
          terminal: child,
          ...(root.location && { location: root.location }),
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
  const openedSpaces = new Map<string, DerivedBinding>();
  const confirmedDirectories = new Map<string, string>();
  /** 已保存的派生 Space 回执（agentId + 派生 id → 持久 Space id 及提交参数），原参数重试据此幂等返回。 */
  const savedReceipts = new Map<string, { spaceId: string; name: string; directory: string | null }>();
  let currentSpaces = new Map<string, DerivedBinding>();
  let previous: { coreId: string; rows: Row[] } | undefined;

  async function facts(input: z.infer<typeof scope>, signal: AbortSignal): Promise<Row[]> {
    const local = spaces.list().find(({ id }) => id === input.spaceId);
    if (local) {
      if (local.revision !== input.spaceRevision) throw errors.versionConflict(String(local.revision));
      const { terminals, roots } = await sessions.workspaceTerminalFacts(input.spaceId);
      const views = [...roots.values()].map(({ record, terminal }) => ({
        sessionId: record.id,
        provider: record.provider,
        title: record.name,
        state: record.state,
        waiting: record.waiting?.active ?? false,
        terminal,
      }));
      return project([spaces.machineId, input.spaceId], views, terminals);
    }
    const remote = spaces.remote(input.spaceId, input.spaceRevision);
    const layout = await targets.layout(input, signal);
    const target = await selectTargetMachine(core, remote.machineId, signal).catch(() => null);
    signal.throwIfAborted();
    if (!target || target.coreId !== remote.coreId) return [];
    const ids = new Set(
      layout.layout.tabs.flatMap(({ pane }) =>
        leaves(pane)
          .map(({ sessionId }) => sessionId)
          .filter((id): id is string => !!id),
      ),
    );
    for (const item of await targets.parked(input, signal)) ids.add(item.id);
    const { client, machine } = target;
    const reply = await client.call<{ terminals: Facts[] }>("terminal.list", {}, signal);
    const terminals = new Map(reply.terminals.filter(({ address }) => address.startsWith(`${machine.name}/`)).map((terminal) => [terminal.address, terminal]));
    const roots = [];
    for (const sessionId of ids) {
      const raw = [...terminals.values()].find((terminal) => terminal.labels?.["huhu.hc-terminal"] === sessionId);
      if (raw && machines.matchingLaunch(sessionId, remote.coreId, remote.machineId, raw)) {
        roots.push({ sessionId, provider: providerOf(raw) ?? "shell", title: raw.name ?? raw.address, state: raw.state ?? "unknown", terminal: raw });
      }
    }
    return project([remote.machineId, remote.id], roots, terminals);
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

  async function liveFacts(signal: AbortSignal): Promise<{ snapshot: LiveTerminals; rows: Row[] }> {
    const listing = await machines.list(false, signal, false);
    const client = core.connected;
    if (!client || !listing.core) {
      const rows = (previous?.rows ?? []).map(({ agent, terminal }) => ({ terminal, agent: { ...agent, offline: true } }));
      return { rows, snapshot: { coreId: null, agents: rows.map(({ agent }) => agent), spaces: [...currentSpaces.values()].map(({ space }) => space) } };
    }
    const coreId = listing.core.id;
    const { terminals } = await client.call<{ terminals: Facts[] }>("terminal.list", {}, signal);
    // 同一 Core 可同时运行其他 Vault 的受控终端：记录已明确拒绝的进程，构造 Agent 树、派生 Space 及缺失复核时均直接排除。
    const rejected = new Set(terminals.filter((terminal) => terminal.state === "live" && !ownsTerminal(terminal, api.vault.vaultId)).map((terminal) => terminal.address));
    const live = new Map(terminals.filter((terminal) => terminal.state === "live" && processBinding(terminal) && ownsTerminal(terminal, api.vault.vaultId)).map((terminal) => [terminal.address, terminal]));
    const machineByName = new Map(listing.machines.map((row) => [row.name, row]));
    const machineById = new Map(listing.machines.map((row) => [row.id, row]));
    const localOs = targetPlatform.parse(listing.local.os);
    const local = spaces.list().filter(spaceCanLaunch);
    const remote = spaces
      .listRemote()
      .filter(spaceCanLaunch)
      .map(({ id, revision }) => spaces.remote(id, revision))
      .filter((space) => space.coreId === coreId);
    const managed = new Map(
      sessions
        .list()
        .filter(({ terminalId }) => terminalId)
        .map((row) => [row.terminalId, row]),
    );
    const platforms = new Map<string, TargetPlatform>();
    await Promise.all(
      listing.machines.map(async (machine) => {
        const known = targetPlatform.safeParse(machine.os);
        const os = known.success ? known.data : remote.find(({ machineId }) => machineId === machine.id)?.os;
        if (os) platforms.set(machine.id, os);
        else if (machine.state === "connected" && [...live.keys()].some((address) => address.startsWith(`${machine.name}/`))) {
          const platform = await machines.inspect(machine, signal).catch(() => null);
          if (platform) platforms.set(machine.id, platform.os);
        }
      }),
    );
    signal.throwIfAborted();

    const layouts = new Map<string, Promise<WorkspaceView | undefined>>();
    const derived = new Map<string, DerivedBinding>();
    const roots: AgentRoot[] = [];
    for (const terminal of live.values()) {
      const binding = processBinding(terminal)!;
      const machine = binding.address.includes("/") ? machineByName.get(binding.address.split("/")[0]!) : null;
      if (binding.address.includes("/") && machine?.state !== "connected") continue;
      const machineId = machine?.id ?? null;
      const record = machine ? undefined : managed.get(binding.address);
      const attempt = record?.launchReceipt?.attempt;
      const current = record && attempt?.binding && attempt.core.id === coreId && sameProcess(attempt.binding, binding) && hasLaunchLabels(terminal, launchLabels(api.vault.vaultId, record)) ? record : undefined;
      const labelled = machineTerminalId.safeParse(terminal.labels?.["huhu.hc-terminal"]);
      const launch = labelled.success ? machines.matchingLaunch(labelled.data, coreId, machineId, terminal) : undefined;
      const sessionId = current?.id ?? launch?.id ?? null;
      const os = machineId === null ? localOs : platforms.get(machineId);
      const cwd = os ? terminalDirectory(os, terminal.cwd) : null;
      const saved = machine ? remote.filter((space) => space.machineId === machine.id) : local;
      const candidates =
        os && cwd
          ? saved
              .flatMap((space) => {
                const root = terminalDirectory(os, space.root);
                return root && containsTerminalDirectory(os, root, cwd) ? [{ space, length: root.length }] : [];
              })
              .sort((a, b) => b.length - a.length || a.space.id.localeCompare(b.space.id))
          : [];
      const chosenSpace = !cwd ? confirmedDirectories.get(agentKey([coreId, "live"], machineId, binding)) : undefined;
      const launchSpace = current?.spaceId ?? launch?.spaceId;
      const confirmed = saved.find(({ id }) => id === launchSpace)?.id;
      let spaceId = confirmed ?? candidates[0]?.space.id ?? saved.find(({ id }) => id === chosenSpace)?.id;
      if (!confirmed && sessionId && candidates[1]?.length === candidates[0]?.length) {
        for (const { space, length } of candidates) {
          if (length !== candidates[0]?.length) break;
          let layout = layouts.get(space.id);
          if (!layout) {
            layout = (machine ? targets.layout({ spaceId: space.id, spaceRevision: space.revision }, signal) : (localLayout?.read(space.id, false) ?? Promise.resolve(undefined))).catch(() => undefined);
            layouts.set(space.id, layout);
          }
          const view = await layout;
          if (view && sessionPlacement(view.layout, sessionId)) {
            spaceId = space.id;
            break;
          }
        }
      }
      if (!spaceId) {
        spaceId = `discovered-${launchHash([coreId, machineId, cwd && os ? directoryKey(os, cwd) : null]).slice(0, 32)}`;
        if (!derived.has(spaceId)) {
          const name = cwd && os ? targetPath(os).basename(cwd) || targetPath(os).parse(cwd).root : (machine?.name ?? "本机");
          derived.set(spaceId, { coreId, space: { id: spaceId, name, root: cwd, machineId } });
        }
      }
      roots.push({
        sessionId,
        provider: current?.provider === "shell" ? (providerOf(terminal) ?? "shell") : (current?.provider ?? providerOf(terminal) ?? "shell"),
        title: current?.name ?? terminal.name ?? terminal.address,
        state: "live",
        waiting: current?.waiting?.active ?? false,
        terminal,
        location: { machine: machine?.name ?? null, machineId, spaceId },
      });
    }
    const rows = project([coreId, "live"], roots, live);
    if (previous?.coreId === coreId) {
      const discovered = new Set(rows.map(({ agent }) => agent.id));
      // Core's aggregate list can omit a timed-out relay. Confirm an absent remote terminal before dropping it.
      const missing = previous.rows.filter(({ agent }) => {
        const machine = agent.machineId && machineById.get(agent.machineId);
        const address = machine ? `${machine.name}/${agent.address?.split("/").at(-1)}` : null;
        return machine && address && !rejected.has(address) && !discovered.has(agent.id) && (machine.state !== "connected" || !live.has(address));
      });
      const retained = await Promise.all(
        missing.map(async (row) => {
          const machine = machineById.get(row.agent.machineId!)!;
          if (machine.state !== "connected") return row;
          const address = `${machine.name}/${row.terminal.address.split("/").at(-1)}`;
          try {
            const raw = await client.call<Facts>("terminal.get", { terminal: address }, signal);
            // 复核取回的最新事实同样要过归属校验：同代次内改为其他 Vault 的进程不再保留旧标题、地址和目录。
            const binding = processBinding(raw);
            const prior = processBinding({ ...row.terminal, address });
            return raw.state === "live" && ownsTerminal(raw, api.vault.vaultId) && binding && prior && sameProcess(binding, prior) ? row : undefined;
          } catch (error) {
            if (error instanceof HerdrError && error.kind === "not_found") return undefined;
            return row;
          }
        }),
      );
      for (const row of retained) {
        if (!row) continue;
        const known = row.agent.spaceId && currentSpaces.get(row.agent.spaceId);
        if (known && !derived.has(known.space.id)) derived.set(known.space.id, known);
        rows.push({ ...row, agent: { ...row.agent, offline: true } });
      }
    }
    signal.throwIfAborted();
    // 终端结束或消失后回收：外部附着记录与已确认目录只为仍在列表中的进程保留。
    machines.pruneAttachments(
      coreId,
      rows.flatMap(({ terminal }) => processBinding(terminal) ?? []),
    );
    const present = new Set(rows.map(({ agent }) => agent.id));
    for (const agentId of confirmedDirectories.keys()) if (!present.has(agentId)) confirmedDirectories.delete(agentId);
    previous = { coreId, rows };
    currentSpaces = derived;
    return { rows, snapshot: { coreId, agents: rows.map(({ agent }) => agent), spaces: [...derived.values()].map(({ space }) => space) } };
  }

  api.defineCapability(bindCapability(workbenchAgentDescriptors.tree, async ({ signal }, input) => (await facts(input, signal)).map(({ agent }) => agent)));
  api.defineCapability(bindCapability(workbenchAgentDescriptors.live, async ({ signal }) => (await liveFacts(signal)).snapshot));
  api.defineCapability(
    bindCapability(workbenchAgentDescriptors.attach, async ({ signal }, { agentId }) => {
      const { snapshot, rows } = await liveFacts(signal);
      const row = rows.find(({ agent }) => agent.id === agentId);
      const coreId = snapshot.coreId;
      if (!coreId || row?.agent.offline) throw errors.notFound("原终端尚未连接");
      const binding = row && processBinding(row.terminal);
      if (!row || !binding) throw errors.versionConflict("原终端已结束或进程代次已变化");
      const derived = row.agent.spaceId && currentSpaces.get(row.agent.spaceId);
      if (derived) {
        openedSpaces.delete(agentId);
        openedSpaces.set(agentId, derived);
        // 进程结束后视图仍可保存，故不按列表回收；只限制累积数量，淘汰最早打开的。
        for (const oldest of openedSpaces.keys()) {
          if (openedSpaces.size <= maxOpenedSpaces) break;
          openedSpaces.delete(oldest);
        }
      }
      if (row.agent.sessionId) return { sessionId: row.agent.sessionId };
      const terminal = await machines.attachDiscovered(coreId, row.agent.machineId ?? null, binding, row.agent.title, signal);
      return { sessionId: terminal.id };
    }),
  );
  api.defineCapability(
    bindCapability(workbenchAgentDescriptors.save, async ({ signal }, input) => {
      api.vault.files.assertWritable();
      const receiptKey = `${input.agentId}\u0000${input.id}`;
      const receipt = savedReceipts.get(receiptKey);
      if (receipt) {
        const existing = [...spaces.list(), ...spaces.listRemote()].find(({ id }) => id === receipt.spaceId);
        if (existing) {
          if (receipt.name === input.name && (input.directory === undefined || receipt.directory === input.directory)) return existing;
          throw errors.versionConflict(`已保存为常用 Space「${existing.name}」`);
        }
        savedReceipts.delete(receiptKey);
      }
      const opened = openedSpaces.get(input.agentId);
      const binding = opened?.space.id === input.id ? opened : previous?.rows.some(({ agent }) => agent.id === input.agentId && agent.spaceId === input.id) ? currentSpaces.get(input.id) : undefined;
      if (!binding) throw errors.notFound("工作目录需要重新确认");
      const { space, coreId } = binding;
      const directory = space.root ?? input.directory;
      if (!directory) throw errors.invalidInput("请选择工作目录");
      const saved = space.machineId ? await targets.save({ name: input.name, machineId: space.machineId, directory }, signal, coreId) : spaces.save({ name: input.name, root: directory }, true);
      if (!space.root) confirmedDirectories.set(input.agentId, saved.id);
      openedSpaces.delete(input.agentId); // 已保存为常用 Space，之后按已保存目录匹配，不再需要派生记录
      savedReceipts.delete(receiptKey);
      savedReceipts.set(receiptKey, { spaceId: saved.id, name: input.name, directory });
      for (const oldest of savedReceipts.keys()) {
        if (savedReceipts.size <= maxOpenedSpaces) break;
        savedReceipts.delete(oldest);
      }
      return saved;
    }),
  );
  return {
    async hasActiveSpace(spaceId: string, signal: AbortSignal) {
      const { rows } = await liveFacts(signal);
      return rows.some(({ agent }) => agent.spaceId === spaceId);
    },
  };
}
