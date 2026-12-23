import { mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { errors, HuhuError, type HcObservationOption, type HcObservationTarget } from "@huhu/contracts";
import {
  findOnPath,
  HerdrError,
  verifyCoreHello,
  type CoreHello,
  type HerdrClient,
  type HerdrCore,
} from "@huhu/herdr-client";
import { z } from "zod";
import {
  machineTerminalId,
  type MachineAddInput,
  type MachineSelection,
  type MachineStatus,
  type MachineTerminalView,
  type TargetPaneTerminal,
} from "../shared/machines.js";
import type { ManagedLaunchReceipt } from "../shared/workspace-layout.js";
import { launchHash, processBinding, sameProcess, type ProcessBinding, type Terminal } from "./launch-binding.js";
import { sshConfigHosts } from "./ssh-config-hosts.js";
import { selectTargetMachine, TargetMachine, type TargetPlatform } from "./target-machine.js";

const methods = [
  "machine.list",
  "machine.add",
  "machine.connect",
  "machine.rename",
  "machine.rm",
  "terminal.list",
  "terminal.get",
  "terminal.run",
  "terminal.attach",
];
const bindingSchema = z.strictObject({ address: z.string(), createdMs: z.int().positive(), pid: z.int().positive() });
const machineReply = z.object({
  name: z.string(),
  id: z.string(),
  host: z.string(),
  target: z.string(),
  version: z.string(),
  state: z.string(),
  session: z.string().nullish(),
  via: z.boolean().optional(),
  temporary: z.boolean().optional(),
  keeps_running_after_logout: z.boolean().nullish(),
  why: z.string().optional(),
  os: z.string().optional(),
  arch: z.string().optional(),
});

const recordSchema = z.strictObject({
  id: machineTerminalId,
  coreId: z.string(),
  machineId: z.string().nullable(),
  label: z.string(),
  intent: z.string(),
  binding: bindingSchema.optional(),
  controlled: z.literal(true).optional(),
  spaceId: z.string().optional(),
  checkoutRoot: z.string().min(1).optional(),
});
type MachineRecord = z.infer<typeof recordSchema> & { external?: true };
type WorkspaceLaunchKey = { spaceId: string; coreId: string; machineId: string; intent: string };
type WorkspaceLaunchClaim = { intent: string; coreId: string; document: string; name?: string | undefined };
export const workspaceParkedLabel = "huhu.workspace.parked";

const interactiveKinds = new Set(["hc_missing", "incompatible", "needs_login", "auth_failed", "host_key"]);
const unavailable = (message: string) => new HuhuError("HERDR_UNAVAILABLE", message);
const stale = () => new HuhuError("VERSION_CONFLICT", "原机器或终端已变化，请重新核对");
const unknown = () => new HuhuError("RUN_UNKNOWN", "启动结果待核对，请使用原请求", { details: { outcome: "unknown" } });

export function machineAddArgs(input: MachineAddInput): string[] {
  return [
    "machine",
    "add",
    ...(input.name ? ["--name", input.name] : []),
    ...(input.session ? ["--session", input.session] : []),
    ...(input.temporary ? ["--temp"] : []),
    ...(input.kind === "via" ? ["--via", input.command] : ["--", input.target]),
  ];
}

export class HcMachines {
  private readonly streams = new Map<
    string,
    Set<{ coreId: string; machine: string; sessionId: string; close(): void }>
  >();
  private readonly relayGeneration = new Map<string, number>();
  private readonly connecting = new Map<string, Promise<MachineStatus>>();
  private readonly removing = new Set<string>();
  private readonly pendingCleanup = new Map<string, string>();
  private readonly attachments = new Map<string, MachineRecord>();
  private readonly platforms = new Map<string, { os: TargetPlatform; arch: string }>();

  constructor(
    private readonly core: HerdrCore,
    private readonly scope: {
      vaultId: string;
      deviceId: string;
      stateDir: string;
      signal: AbortSignal;
      readOnly: boolean;
    },
    private readonly host = { home: os.homedir(), ssh: () => findOnPath("ssh"), platform: process.platform },
  ) {}

  private async client(start: boolean, signal?: AbortSignal) {
    const lifetime = signal ? AbortSignal.any([signal, this.scope.signal]) : this.scope.signal;
    lifetime.throwIfAborted();
    const client = start ? await this.core.ensure(lifetime) : await this.core.peek(lifetime);
    if (client === "absent") return null;
    if (client === null) throw unavailable("无法读取所选 Herdr Core");
    const hello = verifyCoreHello(await client.call("hello", { generation: 1 }, lifetime), methods, [
      "framed",
      "attach",
    ]);
    return { client, hello, signal: lifetime };
  }

  private async rows(client: HerdrClient, signal?: AbortSignal) {
    return z.object({ machines: z.array(machineReply) }).parse(await client.call("machine.list", {}, signal)).machines;
  }

  revokeRelay(machineId: string) {
    this.relayGeneration.set(machineId, (this.relayGeneration.get(machineId) ?? 0) + 1);
    const streams = this.streams.get(machineId);
    if (!streams) return;
    for (const stream of streams) {
      stream.close();
      streams.delete(stream);
    }
    this.streams.delete(machineId);
  }

  private observeRelays(coreId: string | undefined, rows: z.infer<typeof machineReply>[]) {
    for (const [machineId, streams] of this.streams) {
      const current = rows.find(({ id }) => id === machineId);
      if (
        current?.state !== "connected" ||
        [...streams].some((stream) => stream.coreId !== coreId || stream.machine !== current.name)
      )
        this.revokeRelay(machineId);
    }
  }

  revokeTerminal(sessionId: string) {
    for (const streams of this.streams.values()) {
      for (const stream of streams) if (stream.sessionId === sessionId) stream.close();
    }
  }

  private watchRelay(
    machineId: string,
    coreId: string,
    machine: string,
    sessionId: string,
    generation: number,
    close: () => void,
  ) {
    if (this.removing.has(machineId) || (this.relayGeneration.get(machineId) ?? 0) !== generation) {
      close();
      return () => undefined;
    }
    const stream = { coreId, machine, sessionId, close };
    const streams = this.streams.get(machineId) ?? new Set<typeof stream>();
    streams.add(stream);
    this.streams.set(machineId, streams);
    return () => {
      streams.delete(stream);
      if (!streams.size && this.streams.get(machineId) === streams) this.streams.delete(machineId);
    };
  }

  get canControl(): boolean {
    return !this.scope.readOnly;
  }

  private status(row: z.infer<typeof machineReply>, coreId: string): MachineStatus {
    const probe = this.platforms.get(`${coreId}:${row.id}`);
    return {
      id: row.id,
      name: row.name,
      host: row.host,
      target: row.target,
      version: row.version,
      state: row.state,
      session: row.session ?? null,
      temporary: row.temporary ?? false,
      keepsRunningAfterLogout: row.keeps_running_after_logout ?? null,
      ...(row.why && { why: row.why }),
      ...(row.os && { os: row.os }),
      ...(row.arch && { arch: row.arch }),
      ...probe,
    };
  }

  private async selected(client: HerdrClient, selection: MachineSelection, signal?: AbortSignal) {
    const row = (await this.rows(client, signal)).find(
      ({ id, name }) => id === selection.id && name === selection.name,
    );
    if (!row) throw stale();
    return row;
  }

  async list(start: boolean, signal?: AbortSignal, showRecent = true) {
    try {
      const current = await this.client(start && this.canControl, signal);
      const cleanup = [...this.pendingCleanup];
      const rows = current ? await this.rows(current.client, current.signal) : [];
      for (const [id, coreId] of cleanup) {
        if (current?.hello.core.id === coreId && this.pendingCleanup.get(id) === coreId)
          this.reconcileRemoval(coreId, id, rows);
      }
      this.observeRelays(current?.hello.core.id, rows);
      const daemon =
        current && showRecent
          ? await current.client
              .call<{ keeps_running_after_logout?: boolean }>("server.status", {}, current.signal)
              .catch(() => null)
          : null;
      return {
        ownership: this.core.ownership,
        local: {
          os: process.platform,
          arch: process.arch,
          keepsRunningAfterLogout: daemon?.keeps_running_after_logout ?? null,
        },
        engineHost: os.hostname(),
        core: current
          ? { id: current.hello.core.id, host: current.hello.core.name, version: current.hello.version }
          : null,
        machines: current ? rows.map((row) => this.status(row, current.hello.core.id)) : [],
        recent: showRecent
          ? this.recent(current?.hello.core.id).filter(
              ({ machineId }) => machineId === null || rows.some(({ id }) => id === machineId),
            )
          : [],
      };
    } catch (error) {
      if (!signal?.aborted) this.observeRelays(undefined, []);
      throw error;
    }
  }

  async connectionOptions() {
    return {
      aliases: await sshConfigHosts(this.host.home),
      sshAvailable: Boolean(this.host.ssh()),
      platform: this.host.platform,
    };
  }

  rememberPlatform(target: TargetMachine, platform: { os: TargetPlatform; arch: string }) {
    this.platforms.set(`${target.binding.coreId}:${target.machineId}`, platform);
  }

  async inspect(selection: MachineSelection, signal?: AbortSignal) {
    const lifetime = signal ? AbortSignal.any([signal, this.scope.signal]) : this.scope.signal;
    const target = new TargetMachine(await selectTargetMachine(this.core, selection.id, lifetime), lifetime);
    if (target.binding.machine.name !== selection.name) throw stale();
    const platform = await target.platform();
    this.rememberPlatform(target, platform);
    return platform;
  }

  private async ready(signal?: AbortSignal) {
    if (this.scope.readOnly) throw errors.permissionDenied("只能在可写 Vault 中修改机器或启动终端");
    const current = await this.client(true, signal);
    if (!current) throw unavailable("所选 Core 未运行");
    return current;
  }

  private needsSsh(): void {
    if (!this.host.ssh()) throw unavailable("Engine 宿主缺少 OpenSSH 客户端，请安装 OpenSSH 后重试");
  }

  async add(input: MachineAddInput, id: string, interactive: boolean, signal?: AbortSignal) {
    if (input.kind === "ssh") this.needsSsh();
    const current = await this.ready(signal);
    if (!interactive) {
      const previous = this.read(id);
      if (previous)
        return {
          kind: "terminal" as const,
          terminal: await this.maintenance(current, id, "添加机器", machineAddArgs(input)),
        };
      try {
        await current.client.call(
          "machine.add",
          {
            ...(input.kind === "ssh" ? { target: input.target } : { via: input.command }),
            ...(input.name && { name: input.name }),
            ...(input.session && { session: input.session }),
            temporary: input.temporary ?? false,
          },
          current.signal,
        );
        return { kind: "added" as const };
      } catch (error) {
        if (!(error instanceof HerdrError) || !error.kind) throw error;
        const firstHostKey =
          input.kind === "ssh" &&
          error.kind === "unreachable" &&
          /host key verification failed|authenticity of host[^\n]*can.t be established/iu.test(error.message);
        if (!interactiveKinds.has(error.kind) && !firstHostKey) throw error;
        return { kind: "requires-terminal" as const, reason: error.message };
      }
    }
    return {
      kind: "terminal" as const,
      terminal: await this.maintenance(current, id, "添加机器", machineAddArgs(input)),
    };
  }

  connect(selection: MachineSelection, signal?: AbortSignal) {
    const inFlight = this.connecting.get(selection.id);
    if (inFlight) return inFlight;
    const operation = this.connectSelected(selection, signal).finally(() => this.connecting.delete(selection.id));
    this.connecting.set(selection.id, operation);
    return operation;
  }

  private async connectSelected(selection: MachineSelection, signal?: AbortSignal) {
    const { client, hello, signal: lifetime } = await this.ready(signal);
    await this.selected(client, selection, lifetime);
    this.revokeRelay(selection.id);
    const row = machineReply.parse(await client.call("machine.connect", { machine: selection.name }, lifetime));
    if (row.id !== selection.id) throw stale();
    return this.status(row, hello.core.id);
  }

  private reconcileRemoval(coreId: string, machineId: string, rows: z.infer<typeof machineReply>[]) {
    const removed = !rows.some(({ id }) => id === machineId);
    if (removed) {
      this.platforms.delete(`${coreId}:${machineId}`);
      for (const [id, record] of this.attachments) {
        if (record.coreId === coreId && record.machineId === machineId) this.attachments.delete(id);
      }
    }
    this.pendingCleanup.delete(machineId);
    return removed;
  }

  async change(action: "rename" | "remove", selection: MachineSelection, newName?: string, signal?: AbortSignal) {
    const { id, name } = selection;
    if (id === "local") throw errors.permissionDenied("不能修改或删除本机");
    if (this.removing.has(id)) throw new HuhuError("VERSION_CONFLICT", "正在删除该机器，请稍候");
    if (action === "remove") this.removing.add(id);
    try {
      const { client, hello, signal: lifetime } = await this.ready(signal);
      if (id === hello.core.id || id === hello.core.name) throw errors.permissionDenied("不能修改或删除本机");
      await this.selected(client, selection, lifetime);
      if (action === "rename") {
        this.revokeRelay(id);
        await client.call("machine.rename", { machine: name, new_name: newName }, lifetime);
        return { ok: true as const };
      }

      let failure: unknown;
      try {
        this.revokeRelay(id);
        await client.call("machine.rm", { machine: name }, lifetime);
      } catch (error) {
        failure = error;
      }
      // A lost reply is ambiguous. Only the same Core's inventory can confirm removal.
      const coreId = hello.core.id;
      this.pendingCleanup.set(id, coreId);
      const rows = await this.rows(client, lifetime);
      if (!this.reconcileRemoval(coreId, id, rows)) {
        throw failure ?? unavailable("机器仍在列表中，请重试删除");
      }
      return { ok: true as const };
    } finally {
      if (action === "remove") this.removing.delete(id);
    }
  }

  async maintain(action: "login" | "update", selection: MachineSelection, id: string, signal?: AbortSignal) {
    const current = await this.ready(signal);
    const row = await this.selected(current.client, selection, current.signal);
    if (!row.via) this.needsSsh();
    return this.maintenance(
      current,
      id,
      action === "login" ? `登录 ${selection.name}` : `更新 ${selection.name}`,
      ["machine", action, "--", selection.name],
      selection.id,
    );
  }

  shell(selection: MachineSelection, cwd: string | undefined, id: string, signal?: AbortSignal) {
    return this.launchTarget(selection, cwd, id, undefined, signal);
  }

  async launchTarget(
    selection: MachineSelection,
    cwd: string | undefined,
    id: string,
    executable: string | undefined,
    signal?: AbortSignal,
  ) {
    return this.launchProgram(selection, cwd, id, executable ? { argv: [executable] } : undefined, signal);
  }

  async launchProgram(
    selection: MachineSelection,
    cwd: string | undefined,
    id: string,
    program: { argv: string[]; env?: Record<string, string>; controlled?: true } | undefined,
    signal?: AbortSignal,
    space?: { id: string; assertCurrent(): void; launch?: WorkspaceLaunchClaim },
  ) {
    const current = await this.ready(signal);
    const row = await this.selected(current.client, selection, current.signal);
    if (row.state !== "connected") throw unavailable(`${row.name}：${row.why ?? row.state}`);
    if (row.id === current.hello.core.id || row.id === current.hello.core.name)
      throw unavailable("目标机标识与 Engine Core 冲突");
    const { controlled, ...params } = program ?? {};
    const launch = space?.launch;
    if (launch && current.hello.core.id !== launch.coreId) throw stale();
    space?.assertCurrent();
    return this.run(
      current,
      id,
      launch?.name ?? `${program ? "Agent" : "Shell"} · ${row.name}`,
      row.id,
      { on: row.id, ...(cwd && { cwd }), ...params },
      { cwd, program, kind: "workspace", spaceId: space?.id },
      controlled,
      space?.id,
      launch && cwd ? { ...launch, cwd } : undefined,
    );
  }

  async recoverWorkspaceLaunch(id: string, key: WorkspaceLaunchKey, signal?: AbortSignal) {
    const record = this.read(id);
    if (!record) return undefined;
    const { spaceId, coreId, machineId, checkoutRoot, intent } = record;
    if (
      spaceId !== key.spaceId ||
      coreId !== key.coreId ||
      machineId !== key.machineId ||
      intent !== key.intent ||
      !checkoutRoot
    )
      throw stale();
    const facts = await this.terminal(id, signal).catch(() => {
      throw unknown();
    });
    const receipt: ManagedLaunchReceipt = {
      machineId,
      coreId,
      spaceId,
      checkoutRoot,
      address: facts.view.address,
      processGeneration: facts.identity.processGeneration,
    };
    return { terminal: facts.view, receipt, live: facts.state === "live" };
  }

  private async maintenance(
    current: Awaited<ReturnType<HcMachines["ready"]>>,
    id: string,
    label: string,
    args: string[],
    target?: string,
  ) {
    const executable = this.core.executable() ?? (await this.core.prepareExecutable());
    return this.run(
      current,
      id,
      label,
      null,
      { argv: [executable, ...args], env: this.core.commandEnvironment() },
      { args, target },
    );
  }

  async maintenanceExit(id: string, signal?: AbortSignal) {
    const original = this.read(id);
    const current = await this.client(false, signal);
    if (!original?.binding || original.machineId !== null || !current || current.hello.core.id !== original.coreId)
      throw stale();
    const address = original.binding.address;
    const terminal = await current.client.call<Terminal>("terminal.get", { terminal: address }, current.signal);
    // Finished records can omit their PID. Their creation and all launch labels must still agree.
    const details =
      terminal.state === "finished" && terminal.pid == null ? { ...terminal, pid: original.binding.pid } : terminal;
    this.assertBinding(original, details, address);
    return terminal.state === "finished" ? (terminal.exit_code ?? null) : undefined;
  }

  private file(id: string) {
    return path.join(this.scope.stateDir, `${machineTerminalId.parse(id)}.json`);
  }

  private read(id: string): MachineRecord | undefined {
    try {
      return recordSchema.parse(JSON.parse(readFileSync(this.file(id), "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }

  private recent(coreId: string | undefined): MachineTerminalView[] {
    if (!coreId) return [];
    let files: string[];
    try {
      files = readdirSync(this.scope.stateDir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    return files
      .filter((name) => name.endsWith(".json") && machineTerminalId.safeParse(name.slice(0, -5)).success)
      .map((name) => ({
        id: name.slice(0, -5),
        at: statSync(path.join(this.scope.stateDir, name), { throwIfNoEntry: false })?.mtimeMs ?? 0,
      }))
      .sort((a, b) => b.at - a.at)
      .slice(0, 12)
      .flatMap(({ id }) => {
        const record = this.read(id);
        return record && record.coreId === coreId
          ? [{ id, label: record.label, machineId: record.machineId, address: record.binding?.address ?? "待核对" }]
          : [];
      });
  }

  workspaceLaunches(spaceId: string, coreId: string, machineId: string) {
    let entries: string[];
    try {
      entries = readdirSync(this.scope.stateDir, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map(({ name }) => name);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    return entries.flatMap((name) => {
      const id = machineTerminalId.safeParse(name.replace(/\.json$/u, ""));
      if (!name.endsWith(".json") || !id.success) return [];
      const record = this.read(id.data);
      return record?.spaceId === spaceId && record.coreId === coreId && record.machineId === machineId ? [record] : [];
    });
  }

  allowsInput(id: string) {
    const record = this.attachments.get(id) ?? this.read(id);
    return !!record && this.canControl && !record.controlled && !record.external;
  }

  async attachDiscovered(
    coreId: string,
    machineId: string | null,
    binding: ProcessBinding,
    label: string,
    signal?: AbortSignal,
  ) {
    const current = await this.client(false, signal);
    if (!current || current.hello.core.id !== coreId || binding.address.includes("/") !== (machineId !== null))
      throw stale();
    const { client, signal: active } = current;
    const id = `hc-terminal-${launchHash([this.scope.vaultId, coreId, machineId, binding.address.split("/").at(-1), binding.createdMs, binding.pid]).slice(0, 32)}`;
    const record: MachineRecord = { id, coreId, machineId, label, intent: id, binding, external: true };
    const address = await this.address(client, record, active);
    if (address !== binding.address) throw stale();
    const { terminal } = this.assertBinding(
      record,
      await client.call("terminal.get", { terminal: address }, active),
      address,
    );
    if (terminal.state !== "live") throw stale();
    active.throwIfAborted();
    this.attachments.set(id, record);
    return this.view(record, { ...binding, address }, terminal);
  }

  /** 外部附着只在进程仍列在当前 Core 时保留；进程结束、Core 更换后回收，重新附着由 homecli.sessions.attach 再建立。 */
  pruneAttachments(coreId: string, live: readonly { machineId: string | null; binding: ProcessBinding }[]) {
    for (const [id, record] of this.attachments) {
      const binding = record.binding;
      if (
        record.coreId !== coreId ||
        !binding ||
        !live.some((candidate) => {
          const address = candidate.binding.address;
          return (
            candidate.machineId === record.machineId &&
            address.split("/").at(-1) === binding.address.split("/").at(-1) &&
            sameProcess(candidate.binding, { ...binding, address })
          );
        })
      ) {
        this.attachments.delete(id);
        this.revokeTerminal(id);
      }
    }
  }

  matchingLaunch(id: string, coreId: string, machineId: string | null, terminal: Terminal) {
    const record = this.read(id);
    if (!record?.binding || record.coreId !== coreId || record.machineId !== machineId) return;
    try {
      this.assertBinding(record, terminal, terminal.address);
      if (record.binding.address.split("/").at(-1) === terminal.address.split("/").at(-1)) return record;
    } catch {
      // The saved address may refer to a different process generation.
    }
  }

  private generation(record: MachineRecord) {
    return (
      record.binding &&
      launchHash([
        record.coreId,
        record.machineId,
        record.binding.address.split("/").at(-1),
        record.binding.pid,
        record.binding.createdMs,
      ])
    );
  }

  async observationTargets(signal?: AbortSignal): Promise<HcObservationOption[]> {
    const listing = await this.list(false, signal);
    const coreId = listing.core?.id;
    if (!coreId) return [];
    const machines: HcObservationOption[] = listing.machines.map(({ id, name }) => ({
      target: { kind: "hc-machine", id, machineId: id, coreId },
      title: name,
    }));
    return machines.concat(
      listing.recent.flatMap(({ id, machineId, label }) => {
        const record = this.read(id);
        const processGeneration = record && this.generation(record);
        if (!record || !machineId || !processGeneration) return [];
        const name = listing.machines.find((item) => item.id === machineId)?.name;
        return [
          {
            target: { kind: "hc-session" as const, id, machineId, coreId, processGeneration },
            title: `${name ?? machineId} · ${label}`,
          },
        ];
      }),
    );
  }

  async observe(
    target: HcObservationTarget,
    signal?: AbortSignal,
  ): Promise<"running" | "not_started" | "waiting_input" | "completed" | "failed" | "unknown"> {
    if (target.kind === "hc-machine") {
      const current = await this.list(false, signal, false);
      if (current.core?.id !== target.coreId || target.id !== target.machineId) return "unknown";
      const state = current.machines.find(({ id }) => id === target.machineId)?.state;
      if (state === "connected") return "running";
      if (state === "connecting") return "not_started";
      return state === "needs_login" || state === "needs_update" ? "waiting_input" : "unknown";
    }
    if (!machineTerminalId.safeParse(target.id).success) return "unknown";
    const record = this.read(target.id);
    if (
      !record ||
      record.coreId !== target.coreId ||
      record.machineId !== target.machineId ||
      this.generation(record) !== target.processGeneration
    )
      return "unknown";
    const current = await this.terminal(target.id, signal);
    if (current.view.exitCode === undefined) return current.state === "live" ? "running" : "unknown";
    if (current.view.exitCode === null) return "unknown";
    return current.view.exitCode === 0 ? "completed" : "failed";
  }

  private labels(id: string) {
    return { "huhu.vault": this.scope.vaultId, "huhu.device": this.scope.deviceId, "huhu.hc-terminal": id };
  }

  async takeover(
    client: HerdrClient,
    coreId: string,
    machineId: string,
    spaceId: string,
    label: string,
    binding: ProcessBinding,
    signal: AbortSignal,
  ) {
    if (!this.canControl) throw errors.permissionDenied("终端不可接管");
    const id = "hc-terminal-" + randomUUID();
    const record: MachineRecord = { id, coreId, machineId, spaceId, label, intent: id, binding };
    mkdirSync(this.scope.stateDir, { recursive: true, mode: 0o700 });
    await client.call(
      "terminal.label",
      { terminal: binding.address, labels: { ...this.labels(id), "huhu.space": spaceId } },
      signal,
    );
    const raw = await client.call<Terminal>("terminal.get", { terminal: binding.address }, signal);
    this.assertBinding(record, raw, binding.address);
    if (raw.state !== "live") throw stale();
    writeFileSync(this.file(id), JSON.stringify(record), { flag: "wx", mode: 0o600, flush: true });
    return { sessionId: id, generation: this.generation(record)! };
  }

  private async run(
    { client, hello, signal }: Awaited<ReturnType<HcMachines["ready"]>>,
    id: string,
    label: string,
    machineId: string | null,
    params: object,
    request: unknown,
    controlled?: true,
    spaceId?: string,
    launch?: WorkspaceLaunchClaim & { cwd: string },
  ): Promise<MachineTerminalView> {
    const file = this.file(id);
    const intent = launch?.intent ?? launchHash({ machineId, request });
    const labels = {
      ...this.labels(id),
      ...(spaceId && { "huhu.space": spaceId }),
      ...(launch && { [workspaceParkedLabel]: launch.document }),
    };
    mkdirSync(this.scope.stateDir, { recursive: true, mode: 0o700 });
    signal.throwIfAborted();
    let record: MachineRecord = {
      id,
      intent,
      label,
      coreId: hello.core.id,
      machineId,
      ...(controlled && { controlled }),
      ...(spaceId && { spaceId }),
      ...(launch && { checkoutRoot: launch.cwd }),
    };
    let start = false;
    try {
      writeFileSync(file, JSON.stringify(record), { flag: "wx", mode: 0o600, flush: true });
      start = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const previous = this.read(id);
      if (
        !previous ||
        previous.intent !== intent ||
        previous.coreId !== hello.core.id ||
        previous.machineId !== machineId ||
        previous.spaceId !== spaceId
      )
        throw stale();
      record = previous;
    }
    if (start) {
      const launched = await client.call<{ address: string }>(
        "terminal.run",
        { ...params, labels, name: `huhu-hc-${id.slice(-16)}`, no_parent: true, keep: false },
        signal,
      );
      if (machineId !== null) {
        const machine = (await this.rows(client, signal)).find((row) => row.id === machineId);
        if (!machine || !launched.address.startsWith(`${machine.name}/`)) throw stale();
      }
      return this.bind(record, await client.call<Terminal>("terminal.get", { terminal: launched.address }, signal));
    }
    return record.binding ? this.readTerminal(client, record, signal) : this.recover(client, record, signal);
  }

  private async recover(client: HerdrClient, record: MachineRecord, signal?: AbortSignal) {
    const labels = this.labels(record.id);
    const { terminals } = await client.call<{ terminals: Terminal[] }>("terminal.list", { all: true, labels }, signal);
    if (!Array.isArray(terminals) || terminals.length !== 1 || !terminals[0]) throw unknown();
    const terminal = terminals[0];
    if (record.machineId !== null) {
      const machine = (await this.rows(client, signal)).find(({ id }) => id === record.machineId);
      if (!machine || !terminal.address.startsWith(`${machine.name}/`)) throw stale();
    } else if (terminal.address.includes("/")) throw stale();
    return this.bind(record, terminal);
  }

  private assertBinding(record: MachineRecord, raw: unknown, address?: string) {
    const terminal = raw as Terminal | null;
    if (!terminal || typeof terminal !== "object") throw unknown();
    // Core may omit the PID once a process has exited. Still verify creation time,
    // terminal address and ownership against the saved binding below.
    const binding = processBinding(
      terminal.state === "finished" && terminal.pid == null && record.binding
        ? { ...terminal, pid: record.binding.pid }
        : terminal,
    );
    if (!binding) throw unknown();
    if (record.external) {
      if (terminal.labels?.["huhu.vault"]) throw errors.permissionDenied("原终端属于受控的 Huhu 会话");
    } else if (!Object.entries(this.labels(record.id)).every(([key, value]) => terminal.labels?.[key] === value))
      throw unknown();
    if (
      record.checkoutRoot &&
      (terminal.cwd !== record.checkoutRoot || terminal.labels?.["huhu.space"] !== record.spaceId)
    )
      throw unknown();
    if (record.binding && (!address || !sameProcess({ ...record.binding, address }, binding))) throw stale();
    return { binding, terminal };
  }

  private bind(record: MachineRecord, raw: Terminal) {
    const saved = this.read(record.id);
    if (!saved || saved.intent !== record.intent) throw stale();
    if (saved.binding) {
      if (saved.binding.address.split("/").at(-1) !== raw.address.split("/").at(-1)) throw stale();
      const { binding, terminal } = this.assertBinding(saved, raw, raw.address);
      return this.view(saved, binding, terminal);
    }
    const { binding, terminal } = this.assertBinding(record, raw);
    const file = this.file(record.id);
    const temporary = `${file}.${randomUUID()}.tmp`;
    writeFileSync(temporary, JSON.stringify({ ...record, binding }), { flag: "wx", mode: 0o600, flush: true });
    renameSync(temporary, file);
    return this.view(record, binding, terminal);
  }

  private view(record: MachineRecord, binding: ProcessBinding, terminal: Terminal): MachineTerminalView {
    return {
      id: record.id,
      label: record.label,
      machineId: record.machineId,
      address: binding.address,
      ...(terminal.state === "finished" && { exitCode: terminal.exit_code ?? null }),
    };
  }

  private async address(client: HerdrClient, record: MachineRecord, signal?: AbortSignal) {
    if (!record.binding) throw unknown();
    if (record.machineId === null) return record.binding.address;
    const machine = (await this.rows(client, signal)).find(({ id }) => id === record.machineId);
    if (!machine || machine.state !== "connected")
      throw unavailable(`原机器尚未连接${machine?.why ? `：${machine.why}` : ""}`);
    return `${machine.name}/${record.binding.address.split("/").at(-1)}`;
  }

  renameDisplay(id: string, label: string) {
    const record = this.read(id);
    if (!record?.binding || !this.allowsInput(id)) throw errors.permissionDenied("当前终端为观察视图");
    const file = this.file(id);
    const temporary = `${file}.${randomUUID()}.tmp`;
    writeFileSync(temporary, JSON.stringify({ ...record, label }), { flag: "wx", mode: 0o600, flush: true });
    renameSync(temporary, file);
  }

  cachedWorkspacePane(id: string, machineId: string, coreId: string): TargetPaneTerminal {
    const record = this.read(id);
    if (record?.machineId === machineId && record.coreId === coreId) {
      return { id, machineId, label: record.label, address: record.binding?.address ?? "", connection: "unknown" };
    }
    return { id, machineId, label: "原终端", address: "", connection: "invalid" };
  }

  async reviewWorkspacePane(
    id: string,
    target: TargetMachine["binding"],
    inventory: ReadonlyMap<string, Terminal>,
    signal?: AbortSignal,
  ): Promise<{ pane: TargetPaneTerminal; terminal?: Terminal }> {
    const record = this.read(id);
    const { coreId, machine, client } = target;
    const base = {
      id,
      label: record?.label ?? "原终端",
      machineId: machine.id,
      address: record?.binding ? `${machine.name}/${record.binding.address.split("/").at(-1)}` : "",
    };
    if (!record || record.machineId !== machine.id || record.coreId !== coreId)
      return { pane: { ...base, connection: "invalid" } };
    if (!record.binding) return { pane: { ...base, connection: "unknown" } };
    let terminal = inventory.get(base.address);
    if (!terminal) {
      try {
        terminal = await client.call<Terminal>("terminal.get", { terminal: base.address }, signal);
      } catch (error) {
        signal?.throwIfAborted();
        return {
          pane: {
            ...base,
            connection: error instanceof HerdrError && error.kind === "not_found" ? "invalid" : "unknown",
          },
        };
      }
    }
    const owned = Object.entries(this.labels(id)).every(([key, value]) => terminal.labels?.[key] === value);
    if (
      !owned ||
      terminal.address !== base.address ||
      terminal.created_ms !== record.binding.createdMs ||
      (terminal.pid != null && terminal.pid !== record.binding.pid)
    ) {
      this.revokeTerminal(id);
      return { pane: { ...base, connection: "invalid" } };
    }
    const generation = this.generation(record);
    if (terminal.state === "finished")
      return { pane: { ...base, generation, connection: "ended", exitCode: terminal.exit_code ?? null }, terminal };
    try {
      this.assertBinding(record, terminal, base.address);
      return {
        pane: { ...base, generation, connection: "live", ...(record.controlled && { controlled: true }) },
        terminal,
      };
    } catch {
      return { pane: { ...base, connection: "unknown" } };
    }
  }

  private async readTerminal(
    client: HerdrClient,
    record: MachineRecord,
    signal?: AbortSignal,
  ): Promise<MachineTerminalView> {
    const address = await this.address(client, record, signal);
    const { binding, terminal } = this.assertBinding(
      record,
      await client.call("terminal.get", { terminal: address }, signal),
      address,
    );
    return this.view(record, binding, terminal);
  }

  async terminal(id: string, signal?: AbortSignal) {
    let record = this.attachments.get(id) ?? this.read(id);
    if (!record) throw unknown();
    const current = await this.client(false, signal);
    if (!current) throw unavailable("原 Core 尚未连接");
    if (current.hello.core.id !== record.coreId) throw stale();
    if (!record.binding && this.canControl) {
      await this.recover(current.client, record, current.signal);
      record = this.read(id);
    }
    if (!record?.binding) throw unknown();
    const saved = record;
    const relayGeneration = saved.machineId !== null ? (this.relayGeneration.get(saved.machineId) ?? 0) : 0;
    const address = await this.address(current.client, saved, current.signal);
    const { binding, terminal } = this.assertBinding(
      saved,
      await current.client.call("terminal.get", { terminal: address }, current.signal),
      address,
    );
    const view = this.view(saved, binding, terminal);
    return {
      view,
      state: terminal.state,
      identity: {
        coreId: saved.coreId,
        machineId: saved.machineId,
        ...(saved.spaceId && { spaceId: saved.spaceId }),
        processGeneration: this.generation(saved)!,
        pid: binding.pid,
        controlled: saved.controlled === true,
        external: saved.external === true,
      },
      watchRelay: (close: () => void) =>
        saved.machineId !== null
          ? this.watchRelay(saved.machineId, saved.coreId, address.split("/")[0]!, saved.id, relayGeneration, close)
          : () => undefined,
      verify: async (client: HerdrClient, hello: CoreHello) => {
        if (hello.core.id !== saved.coreId || view.address !== (await this.address(client, saved, current.signal)))
          throw stale();
        await this.readTerminal(client, saved, current.signal);
      },
      verifyTerminal: (terminal: unknown) => {
        this.assertBinding(saved, terminal, view.address);
      },
    };
  }
}
