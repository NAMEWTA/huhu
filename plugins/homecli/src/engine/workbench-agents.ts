import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { randomUUID } from "node:crypto";
import { HerdrError, type HerdrCore } from "@huhu/herdr-client";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { machineTerminalId } from "../shared/machines.js";
import {
  LiveTerminalsSchema,
  WorkbenchAgentSchema,
  type DerivedSpace,
  type LiveTerminals,
  type WorkbenchAgent,
} from "../shared/workbench-agents.js";
import { agentById } from "../shared/catalog.js";
import { leaves } from "../shared/workspace-layout.js";
import type { HcMachines } from "./hc-machines.js";
import {
  hasLaunchLabels,
  identifyCore,
  launchHash,
  launchLabels,
  processBinding,
  sameProcess,
  type Terminal,
} from "./launch-binding.js";
import type { SessionsService } from "./sessions.js";
import type { SpaceStore } from "./spaces.js";
import { scopedParent } from "./workspace-layout.js";
import {
  selectTargetMachine,
  TargetMachine,
  targetGit,
  targetPath,
  targetPlatform,
  type TargetPlatform,
} from "./target-machine.js";
import { SpaceSchema, spaceCanLaunch, type Space } from "../shared/space.js";
import { directoryKey, terminalDirectory } from "./workbench-spaces.js";
import type { TargetWorkspaces } from "./target-workspaces.js";
import { ExternalSessionOwnership } from "./external-session-ownership.js";
import { localGit, localWorktreeDirectory, registrationProject } from "./project-worktrees.js";

const scope = z.strictObject({ spaceId: z.string().min(1).max(128), spaceRevision: z.int().positive() });
const liveSelection = z.strictObject({ agentId: z.string().regex(/^[a-f0-9]{64}$/u) });
const base = { plugin: "homecli", exposable: false, defaultExposed: false, scope: "read", risk: "normal" } as const;
export const workbenchAgentDescriptors = {
  takeover: defineCapabilityDescriptor({
    ...base,
    desktopOnly: true,
    scope: "execute",
    risk: "high",
    name: "homecli.sessions.takeover",
    title: "接管外部终端",
    description: "重新核实当前机器、进程代际和 Space 后授权输入与终止。",
    input: liveSelection.extend(scope.shape),
    output: z.strictObject({ sessionId: z.string(), generation: z.string() }),
  }),
  tree: defineCapabilityDescriptor({
    ...base,
    name: "homecli.sessions.agents",
    title: "工作区 Agent 树",
    description: "核对所选工作区的 Agent 和子终端。",
    input: scope,
    output: z.array(WorkbenchAgentSchema),
  }),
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
  assign: defineCapabilityDescriptor({
    ...base,
    desktopOnly: true,
    scope: "write",
    name: "homecli.sessions.assignSpace",
    title: "归入 Space",
    description: "将核实的同一代外部进程归入同机已有 Space。",
    input: liveSelection.extend(scope.shape),
    output: SpaceSchema,
  }),
  save: defineCapabilityDescriptor({
    ...base,
    desktopOnly: true,
    scope: "execute",
    name: "homecli.workspaces.saveDiscovered",
    title: "保存为常用 Space",
    description: "在当前 Vault 保存已发现的终端目录。",
    input: liveSelection.extend({
      id: z.string(),
      name: z.string().trim().min(1),
      directory: z.string().min(1).optional(),
    }),
    output: SpaceSchema,
  }),
};

type Facts = Terminal & {
  title?: string;
  status?: { state?: string; app?: string | null };
  status_ms?: number;
  foreground?: { cwd?: string } | null;
};
type Row = { agent: WorkbenchAgent; terminal: Facts };
type AgentRoot = {
  sessionId: string | null;
  provider: string;
  title: string;
  state: string;
  waiting?: boolean;
  terminal: Facts | undefined;
  controlled?: boolean;
  location?: Pick<
    WorkbenchAgent,
    "machine" | "machineId" | "spaceId" | "offline" | "external" | "checkoutRoot" | "branch"
  >;
};
type DerivedBinding = { space: DerivedSpace; coreId: string };
const maxOpenedSpaces = 32;

/** 带 huhu.vault 标签的终端只属于该 Vault；没有标签的是外部终端，仍可被当前 Vault 发现。 */
export function ownsTerminal(terminal: Pick<Terminal, "labels">, vaultId: string): boolean {
  const owner = terminal.labels?.["huhu.vault"];
  return owner === undefined || owner === vaultId;
}

function agentKey(
  identity: [string, string],
  machineId: string | null,
  binding: NonNullable<ReturnType<typeof processBinding>>,
) {
  return launchHash([identity, machineId, binding.address.split("/").at(-1), binding.pid, binding.createdMs]);
}

const sameHost = (a: string, b: string) =>
  (a.includes("/") ? a.split("/")[0] : null) === (b.includes("/") ? b.split("/")[0] : null);
const cleanTitle = (value: string) =>
  value
    .replace(/^(?:\[ [!.] \] |[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "")
    .trim()
    .slice(0, 200);

function status(terminal: Facts | undefined, state: string, waiting = false): WorkbenchAgent["activity"] {
  if (terminal?.state === "finished" || state === "exited" || state === "failed") return "ended";
  if (!terminal || terminal.state !== "live") return "unknown";
  if (terminal.status?.state === "blocked") return "action";
  if (terminal.status?.state === "done") return "done";
  if (waiting) return "action";
  if (terminal.status?.state === "idle") return "waiting";
  return "running";
}

function project(identity: [string, string], roots: AgentRoot[], terminals: Map<string, Facts>): Row[] {
  const anchored = new Map(roots.flatMap((root) => (root.terminal ? [[root.terminal.address, root] as const] : [])));
  const byParent = new Map<string, Facts[]>();
  for (const terminal of terminals.values()) {
    const parent = scopedParent(terminal);
    if (terminal.state !== "live" || !parent || !sameHost(parent, terminal.address) || !processBinding(terminal))
      continue;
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
      ...(activity === "done" && { completedAt: terminal.status_ms ?? binding.createdMs }),
      ...(root.controlled && { controlled: root.controlled }),
      ...root.location,
      ...(terminal.cwd && { cwd: terminal.cwd }),
      ...(terminal.foreground?.cwd && { currentCwd: terminal.foreground.cwd }),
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

export function registerWorkbenchAgents(
  api: HuhuApi,
  sessions: SessionsService,
  spaces: SpaceStore,
  core: HerdrCore,
  machines: HcMachines,
  targets: TargetWorkspaces,
  ownership = new ExternalSessionOwnership(),
) {
  const openedSpaces = new Map<string, DerivedBinding>();
  const assignmentFile = path.join(api.vault.stateDir, "homecli", "external-space-assignments.json");
  const assignmentSchema = z.record(z.string().regex(/^[a-f0-9]{64}$/u), z.string().min(1).max(128));
  const assignments = new Map<string, string>();
  try {
    for (const [agent, space] of Object.entries(
      assignmentSchema.parse(JSON.parse(readFileSync(assignmentFile, "utf8"))),
    ))
      assignments.set(agent, space);
  } catch {
    // Discovery also works with a new device state directory.
  }
  function writeAssignment(agent: string, spaceId: string) {
    const updated = new Map(assignments);
    updated.set(agent, spaceId);
    mkdirSync(path.dirname(assignmentFile), { recursive: true });
    const temporary = `${assignmentFile}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(Object.fromEntries(updated)), { flush: true });
    renameSync(temporary, assignmentFile);
    assignments.set(agent, spaceId);
  }
  /** 已保存的派生 Space 回执（agentId + 派生 id → 持久 Space id 及提交参数），原参数重试据此幂等返回。 */
  const savedReceipts = new Map<string, { spaceId: string; name: string; directory: string | null }>();
  let currentSpaces = new Map<string, DerivedBinding>();
  let previous: { coreId: string; rows: Row[] } | undefined;
  const retired = new Map<string, "ended" | "invalid">();
  function retire(row: Row, outcome: "ended" | "invalid") {
    retired.set(row.agent.id, outcome);
    assignments.delete(row.agent.id);
    if (outcome === "invalid" && row.agent.sessionId) machines.revokeTerminal(row.agent.sessionId);
    for (const oldest of retired.keys()) {
      if (retired.size <= 256) break;
      retired.delete(oldest);
    }
  }

  async function facts(input: z.infer<typeof scope>, signal: AbortSignal): Promise<Row[]> {
    const local = spaces.list().find(({ id }) => id === input.spaceId);
    if (local) {
      if (local.revision !== input.spaceRevision) throw errors.versionConflict(String(local.revision));
      const { terminals, roots } = await sessions.workspaceTerminalFacts(input.spaceId);
      const views = [...roots.values()].map(({ record, terminal }) => ({
        sessionId: record.id,
        provider: record.provider === "shell" && terminal ? (providerOf(terminal) ?? "shell") : record.provider,
        title: record.name,
        state: record.state,
        waiting: record.waiting?.active ?? false,
        controlled: Boolean(record.controlled || record.dispatchOwned),
        location: { spaceId: local.id, checkoutRoot: record.launchReceipt?.checkoutRoot ?? local.root },
        terminal,
      }));
      return project(
        [spaces.machineId, input.spaceId],
        views,
        new Map([...terminals].filter(([, terminal]) => ownsTerminal(terminal, api.vault.vaultId))),
      );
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
    const terminals = new Map(
      reply.terminals
        .filter(
          (terminal) => terminal.address.startsWith(`${machine.name}/`) && ownsTerminal(terminal, api.vault.vaultId),
        )
        .map((terminal) => [terminal.address, terminal]),
    );
    const roots = [];
    for (const sessionId of ids) {
      const raw = [...terminals.values()].find((terminal) => terminal.labels?.["huhu.hc-terminal"] === sessionId);
      const launch = raw && machines.matchingLaunch(sessionId, remote.coreId, remote.machineId, raw);
      if (raw && launch) {
        roots.push({
          sessionId,
          provider: providerOf(raw) ?? "shell",
          title: raw.name ?? raw.address,
          state: raw.state ?? "unknown",
          terminal: raw,
          controlled: launch.controlled === true,
          location: { spaceId: remote.id, machineId: remote.machineId, machine: machine.name },
        });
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
      ownership.invalidate();
      const rows = (previous?.rows ?? []).map(({ agent, terminal }) => ({
        terminal,
        agent: { ...agent, offline: true },
      }));
      return {
        rows,
        snapshot: {
          coreId: null,
          agents: rows.map(({ agent }) => agent),
          spaces: [...currentSpaces.values()].map(({ space }) => space),
          retired: Object.fromEntries(retired),
        },
      };
    }
    const coreId = listing.core.id;
    if (previous && previous.coreId !== coreId) {
      ownership.invalidate();
      previous.rows.forEach((row) => retire(row, "invalid"));
    }
    const { terminals } = await client.call<{ terminals: Facts[] }>("terminal.list", {}, signal);
    // 同一 Core 可同时运行其他 Vault 的受控终端：记录已明确拒绝的进程，构造 Agent 树、派生 Space 及缺失复核时均直接排除。
    const rejected = new Set(
      terminals
        .filter((terminal) => terminal.state === "live" && !ownsTerminal(terminal, api.vault.vaultId))
        .map((terminal) => terminal.address),
    );
    const live = new Map(
      terminals
        .filter(
          (terminal) =>
            terminal.state === "live" && processBinding(terminal) && ownsTerminal(terminal, api.vault.vaultId),
        )
        .map((terminal) => [terminal.address, terminal]),
    );
    const machineByName = new Map(listing.machines.map((row) => [row.name, row]));
    const machineById = new Map(listing.machines.map((row) => [row.id, row]));
    const localOs = targetPlatform.parse(listing.local.os);
    const local = spaces.list().filter(spaceCanLaunch);
    const remote = spaces
      .listRemote()
      .filter(spaceCanLaunch)
      .map(({ id, revision }) => spaces.remote(id, revision))
      .filter((space) => space.coreId === coreId);
    const platforms = new Map<string, TargetPlatform>();
    await Promise.all(
      listing.machines.map(async (machine) => {
        const known = targetPlatform.safeParse(machine.os);
        const os = known.success ? known.data : remote.find(({ machineId }) => machineId === machine.id)?.os;
        if (os) platforms.set(machine.id, os);
        else if (
          machine.state === "connected" &&
          [...live.keys()].some((address) => address.startsWith(`${machine.name}/`))
        ) {
          const platform = await machines.inspect(machine, signal).catch(() => null);
          if (platform) platforms.set(machine.id, platform.os);
        }
      }),
    );
    signal.throwIfAborted();

    const derived = new Map<string, DerivedBinding>();
    const roots: AgentRoot[] = [];
    const rootsByAddress = new Map<string, AgentRoot>();
    const destinations = new Map<
      string | null,
      { os: TargetPlatform; saved: (typeof local)[number][]; directories: string[] }
    >();
    destinations.set(null, { os: localOs, saved: local, directories: [] });
    for (const machine of listing.machines) {
      const os = platforms.get(machine.id);
      if (machine.state !== "connected") ownership.invalidate(JSON.stringify([coreId, machine.id]));
      else if (os)
        destinations.set(machine.id, {
          os,
          saved: remote.filter(({ machineId }) => machine.id === machineId),
          directories: [],
        });
    }
    for (const terminal of live.values()) {
      const binding = processBinding(terminal)!;
      const machine = binding.address.includes("/") ? machineByName.get(binding.address.split("/")[0]!) : null;
      if (binding.address.includes("/") && machine?.state !== "connected") continue;
      const machineId = machine?.id ?? null;
      const localId = terminal.labels?.["huhu.session"];
      const record = !machine && localId && /^sess-[a-z0-9-]+$/iu.test(localId) ? sessions.find(localId) : undefined;
      const attempt = record?.launchReceipt?.attempt;
      const current =
        record &&
        attempt?.binding &&
        attempt.core.id === coreId &&
        sameProcess(attempt.binding, binding) &&
        hasLaunchLabels(terminal, launchLabels(api.vault.vaultId, record))
          ? record
          : undefined;
      const labelled = machineTerminalId.safeParse(terminal.labels?.["huhu.hc-terminal"]);
      const launch = labelled.success ? machines.matchingLaunch(labelled.data, coreId, machineId, terminal) : undefined;
      const launchSpace = current?.spaceId ?? launch?.spaceId;
      const target = destinations.get(machineId);
      const managed = target?.saved.find(({ id }) => id === launchSpace);
      const assignmentId = managed ? undefined : assignments.get(agentKey([coreId, "live"], machineId, binding));
      const assigned = assignmentId ? target?.saved.find(({ id }) => id === assignmentId) : undefined;
      const checkedRoot = managed
        ? (current?.launchReceipt?.checkoutRoot ?? launch?.checkoutRoot ?? managed.root)
        : undefined;
      const controlled = !!(current?.controlled || current?.dispatchOwned || launch?.controlled);
      const root: AgentRoot = {
        sessionId: current?.id ?? launch?.id ?? null,
        provider:
          current?.provider === "shell"
            ? (providerOf(terminal) ?? "shell")
            : (current?.provider ?? providerOf(terminal) ?? "shell"),
        title: current?.name ?? terminal.name ?? terminal.address,
        state: "live",
        waiting: current?.waiting?.active ?? false,
        terminal,
        controlled,
        location: {
          machine: machine?.name ?? null,
          machineId,
          spaceId: managed?.id ?? (assigned ? assigned.id : null),
          external: !launchSpace && !controlled,
          ...(checkedRoot && { checkoutRoot: checkedRoot }),
        },
      };
      const cwd = target && terminalDirectory(target.os, terminal.cwd);
      const directory = managed && checkedRoot ? checkedRoot : cwd;
      if (target && directory) target.directories.push(directory);
      roots.push(root);
      rootsByAddress.set(terminal.address, root);
    }
    const owners = new Map<string | null, Awaited<ReturnType<ExternalSessionOwnership["resolve"]>>>();
    await Promise.all(
      [...destinations].map(async ([machineId, { os, saved, directories }]) => {
        if (!directories.length || !saved.length) return;
        const machine = machineId ? machineById.get(machineId) : undefined;
        const target = machine ? new TargetMachine({ client, coreId, machine }, signal) : undefined;
        const canonical = target ? (directory: string) => target.directory(os, directory) : localWorktreeDirectory;
        const git = target ? targetGit(target) : localGit(signal);
        owners.set(
          machineId,
          await ownership.resolve(
            JSON.stringify([coreId, machineId]),
            { os, spaces: saved, git, canonical, signal },
            directories,
          ),
        );
      }),
    );
    for (const root of roots) {
      const { terminal, location } = root;
      if (!terminal || !location) continue;
      const machineId = location.machineId ?? null;
      const os = destinations.get(machineId)?.os;
      const cwd = os ? terminalDirectory(os, terminal.cwd) : null;
      const rootDirectory = location.checkoutRoot ?? cwd;
      const match = rootDirectory && owners.get(machineId)?.get(rootDirectory);
      if (match && (!location.spaceId || location.spaceId === match.spaceId)) {
        location.spaceId = match.spaceId;
        location.checkoutRoot = match.root;
        location.branch = match.branch;
      }
    }
    // A verified controlled parent may locate an independently unassigned child.
    for (const root of roots) {
      const { terminal, location } = root;
      if (!terminal || !location || location.spaceId) continue;
      let child = terminal;
      const chain = new Set([child.address]);
      while (child.die_with_parent) {
        const address = scopedParent(child);
        const parent = address && rootsByAddress.get(address);
        if (
          !address ||
          !parent ||
          !parent.terminal ||
          parent.location?.machineId !== location.machineId ||
          chain.has(address) ||
          (child.created_ms ?? 0) < (parent.terminal.created_ms ?? 0)
        )
          break;
        if (parent.controlled && parent.location?.spaceId && !parent.location.spaceId.startsWith("discovered-")) {
          location.spaceId = parent.location.spaceId;
          location.checkoutRoot = parent.location.checkoutRoot;
          location.branch = parent.location.branch;
          location.external = false;
          break;
        }
        chain.add(address);
        child = parent.terminal;
      }
      if (location.spaceId) continue;
      const machineId = location.machineId ?? null;
      const os = destinations.get(machineId)?.os;
      const cwd = os ? terminalDirectory(os, terminal.cwd) : null;
      const id = `discovered-${launchHash([coreId, machineId, cwd && os ? directoryKey(os, cwd) : null]).slice(0, 32)}`;
      if (!derived.has(id)) {
        const name =
          cwd && os ? targetPath(os).basename(cwd) || targetPath(os).parse(cwd).root : (location.machine ?? "本机");
        derived.set(id, { coreId, space: { id, name, root: cwd, machineId } });
      }
      location.spaceId = id;
    }
    const rows = project([coreId, "live"], roots, live);
    if (previous?.coreId === coreId) {
      const discovered = new Set(rows.map(({ agent }) => agent.id));
      // Core can omit a timed-out relay or temporarily lose a live process binding.
      // Verify absences against the original address and creation before dropping or retaining a row.
      const missing = previous.rows.flatMap((row) => {
        const { agent, terminal } = row;
        const machine = agent.machineId ? machineById.get(agent.machineId) : undefined;
        if (agent.machineId && !machine) {
          retire(row, "invalid");
          return [];
        }
        const address = machine ? `${machine.name}/${terminal.address.split("/").at(-1)}` : terminal.address;
        const connected = !machine || machine.state === "connected";
        if (discovered.has(agent.id)) return [];
        if (rejected.has(address) || (connected && live.has(address))) {
          retire(row, "invalid");
          return [];
        }
        return [{ row, address, connected }];
      });
      const retained = await Promise.all(
        missing.map(async ({ row, address, connected }) => {
          if (!connected) return row;
          try {
            const raw = await client.call<Facts>("terminal.get", { terminal: address }, signal);
            const prior = processBinding({ ...row.terminal, address });
            if (
              !prior ||
              raw.address !== address ||
              !ownsTerminal(raw, api.vault.vaultId) ||
              raw.created_ms !== prior.createdMs ||
              (raw.pid != null && raw.pid !== prior.pid)
            ) {
              retire(row, "invalid");
              return undefined;
            }
            if (raw.state !== "live") {
              retire(row, raw.state === "finished" ? "ended" : "invalid");
              return undefined;
            }
            const binding = processBinding(raw);
            const unverified =
              !binding && raw.pid == null && raw.reason !== "spawn_pending" && raw.created_ms === prior.createdMs;
            if ((binding && sameProcess(binding, prior)) || unverified) return row;
            retire(row, "invalid");
            return undefined;
          } catch (error) {
            if (error instanceof HerdrError && error.kind === "not_found") {
              retire(row, "invalid");
              return undefined;
            }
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
      rows.flatMap(({ agent, terminal }) => {
        const binding = processBinding(terminal);
        return binding ? [{ machineId: agent.machineId ?? null, binding }] : [];
      }),
    );
    for (const { agent } of rows) retired.delete(agent.id);
    previous = { coreId, rows };
    currentSpaces = derived;
    return {
      rows,
      snapshot: {
        coreId,
        agents: rows.map(({ agent }) => agent),
        spaces: [...derived.values()].map(({ space }) => space),
        retired: Object.fromEntries(retired),
      },
    };
  }

  api.defineCapability(
    bindCapability(workbenchAgentDescriptors.tree, async ({ signal }, input) =>
      (await facts(input, signal)).map(({ agent }) => agent),
    ),
  );
  api.defineCapability(
    bindCapability(workbenchAgentDescriptors.live, async ({ signal }) => (await liveFacts(signal)).snapshot),
  );
  api.defineCapability(
    bindCapability(
      workbenchAgentDescriptors.takeover,
      async ({ caller, delegatedBy, signal }, { agentId, spaceId, spaceRevision }) => {
        if (caller !== "desktop" || delegatedBy) throw errors.permissionDenied("仅桌面工作台可接管外部终端");
        api.vault.files.assertWritable();
        const { rows, snapshot } = await liveFacts(signal);
        const row = rows.find((item) => item.agent.id === agentId);
        const agent = row?.agent;
        const original = row && processBinding(row.terminal);
        const client = core.connected;
        if (
          !client ||
          !snapshot.coreId ||
          !original ||
          !agent?.external ||
          agent.offline ||
          agent.controlled ||
          agent.spaceId !== spaceId ||
          agent.parentId
        )
          throw errors.permissionDenied("仅能接管当前 Space 内已核实的外部根终端");
        const identity = await identifyCore(client);
        const terminal = await client.call<Terminal>("terminal.get", { terminal: original.address }, signal);
        const current = processBinding(terminal);
        if (
          core.connected !== client ||
          identity.id !== snapshot.coreId ||
          !current ||
          !sameProcess(original, current) ||
          terminal.state !== "live" ||
          !terminal.cwd ||
          terminal.parent ||
          Object.keys(terminal.labels ?? {}).some((key) => key.startsWith("huhu."))
        )
          throw errors.versionConflict("进程身份或所有权已变化");
        signal.throwIfAborted();
        const label = agent.title;
        if (agent.machineId) {
          const space = spaces.remote(spaceId, spaceRevision);
          if (space.hidden || space.machineId !== agent.machineId || space.coreId !== identity.id)
            throw errors.permissionDenied("目标工作区已变化");
          return machines.takeover(client, identity.id, space.machineId, space.id, label, current, signal);
        }
        const space = spaces.validateForLaunch(spaceId, spaceRevision);
        const id = "sess-" + randomUUID();
        const receipt = {
          vaultId: api.vault.vaultId,
          machineId: space.machineId,
          intentHash: agentId,
          executionHash: agentId,
          argvHash: null,
          attempt: { id: randomUUID(), core: identity, binding: current },
        };
        return sessions.takeover(
          client,
          {
            id,
            name: label,
            spaceId,
            provider: "shell",
            model: null,
            state: "running",
            requestId: randomUUID(),
            terminalId: current.address,
            launchReceipt: receipt,
            cwd: terminal.cwd,
            createdAt: new Date(current.createdMs).toISOString(),
          },
          signal,
        );
      },
    ),
  );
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
      const terminal = await machines.attachDiscovered(
        coreId,
        row.agent.machineId ?? null,
        binding,
        row.agent.title,
        signal,
      );
      return { sessionId: terminal.id };
    }),
  );
  api.defineCapability(
    bindCapability(workbenchAgentDescriptors.assign, async ({ signal }, { agentId, spaceId, spaceRevision }) => {
      api.vault.files.assertWritable();
      const { rows, snapshot } = await liveFacts(signal);
      const row = rows.find((entry) => entry.agent.id === agentId);
      const agent = row?.agent;
      const binding = row && processBinding(row.terminal);
      const client = core.connected;
      if (!snapshot.coreId || !client || !binding || !agent?.external || agent.offline)
        throw errors.versionConflict("原终端尚未连接、已结束或归属已变化");
      const original = await client.call<Facts>("terminal.get", { terminal: binding.address }, signal);
      const verified = processBinding(original);
      if (
        !verified ||
        original.state !== "live" ||
        !sameProcess(verified, binding) ||
        !ownsTerminal(original, api.vault.vaultId) ||
        core.connected !== client
      ) {
        throw errors.versionConflict("原终端正在变化，请重新核对");
      }
      signal.throwIfAborted();
      const destination = agent.machineId
        ? spaces.remote(spaceId, spaceRevision)
        : spaces.validateForLaunch(spaceId, spaceRevision);
      if (
        "coreId" in destination &&
        (destination.coreId !== snapshot.coreId || destination.machineId !== agent.machineId)
      )
        throw errors.invalidInput("请选择同机 Space");
      if (destination.hidden) throw errors.invalidInput("请先恢复已隐藏的 Space");
      writeAssignment(agentId, destination.id);
      return SpaceSchema.parse(destination);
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
          if (receipt.name === input.name && (input.directory === undefined || receipt.directory === input.directory))
            return existing;
          throw errors.versionConflict(`已保存为常用 Space「${existing.name}」`);
        }
        savedReceipts.delete(receiptKey);
      }
      const opened = openedSpaces.get(input.agentId);
      const binding =
        opened?.space.id === input.id
          ? opened
          : previous?.rows.some(({ agent }) => agent.id === input.agentId && agent.spaceId === input.id)
            ? currentSpaces.get(input.id)
            : undefined;
      if (!binding) throw errors.notFound("工作目录需要重新确认");
      const { space, coreId } = binding;
      const directory = space.root ?? input.directory;
      if (!directory) throw errors.invalidInput("请选择工作目录");
      let saved: Space;
      if (space.machineId)
        saved = await targets.save({ name: input.name, machineId: space.machineId, directory }, signal, coreId);
      else {
        const root = localWorktreeDirectory(directory);
        if (!root) throw errors.invalidInput("请选择可用的本机工作目录");
        const project = await registrationProject(localGit(signal), root, path, localWorktreeDirectory, signal);
        saved = spaces.save({ name: input.name, root: project.root }, true);
      }
      if (!space.root && previous?.rows.some(({ agent }) => agent.id === input.agentId))
        writeAssignment(input.agentId, saved.id);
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
