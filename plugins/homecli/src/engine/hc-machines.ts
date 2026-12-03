import { mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { errors, HuhuError, type HcObservationOption, type HcObservationTarget } from "@huhu/contracts";
import { findOnPath, HerdrError, verifyCoreHello, type CoreHello, type HerdrClient, type HerdrCore } from "@huhu/herdr-client";
import { z } from "zod";
import { machineTerminalId, type MachineAddInput, type MachineSelection, type MachineStatus, type MachineTerminalView } from "../shared/machines.js";
import type { ManagedLaunchReceipt } from "../shared/workspace-layout.js";
import { launchHash, processBinding, sameProcess, type ProcessBinding, type Terminal } from "./launch-binding.js";
import { sshConfigHosts } from "./ssh-config-hosts.js";
import { selectTargetMachine, TargetMachine, type TargetPlatform } from "./target-machine.js";

const methods = ["machine.list", "machine.add", "machine.connect", "machine.rename", "machine.rm", "terminal.list", "terminal.get", "terminal.run", "terminal.attach"];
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
  private readonly attachments = new Map<string, MachineRecord>();
  private readonly platforms = new Map<string, { os: TargetPlatform; arch: string }>();

  constructor(
    private readonly core: HerdrCore,
    private readonly scope: { vaultId: string; deviceId: string; stateDir: string; signal: AbortSignal; readOnly: boolean },
    private readonly host = { home: os.homedir(), ssh: () => findOnPath("ssh"), platform: process.platform },
  ) {}

  private async client(start: boolean, signal?: AbortSignal) {
    const lifetime = signal ? AbortSignal.any([signal, this.scope.signal]) : this.scope.signal;
    lifetime.throwIfAborted();
    const client = start ? await this.core.ensure(lifetime) : await this.core.peek(lifetime);
    if (client === "absent") return null;
    if (client === null) throw unavailable("无法读取所选 Herdr Core");
    const hello = verifyCoreHello(await client.call("hello", { generation: 1 }, lifetime), methods, ["framed", "attach"]);
    return { client, hello, signal: lifetime };
  }

  private async rows(client: HerdrClient, signal?: AbortSignal) {
    return z.object({ machines: z.array(machineReply) }).parse(await client.call("machine.list", {}, signal)).machines;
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
    const row = (await this.rows(client, signal)).find(({ id, name }) => id === selection.id && name === selection.name);
    if (!row) throw stale();
    return row;
  }

  async list(start: boolean, signal?: AbortSignal, showRecent = true) {
    const current = await this.client(start && this.canControl, signal);
    const daemon = current && showRecent ? await current.client.call<{ keeps_running_after_logout?: boolean }>("server.status", {}, current.signal).catch(() => null) : null;
    return {
      ownership: this.core.ownership,
      local: { os: process.platform, arch: process.arch, keepsRunningAfterLogout: daemon?.keeps_running_after_logout ?? null },
      engineHost: os.hostname(),
      core: current ? { id: current.hello.core.id, host: current.hello.core.name, version: current.hello.version } : null,
      machines: current ? (await this.rows(current.client, current.signal)).map((row) => this.status(row, current.hello.core.id)) : [],
      recent: showRecent ? this.recent(current?.hello.core.id) : [],
    };
  }

  async connectionOptions() {
    return { aliases: await sshConfigHosts(this.host.home), sshAvailable: Boolean(this.host.ssh()), platform: this.host.platform };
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
      if (previous) return { kind: "terminal" as const, terminal: await this.maintenance(current, id, "添加机器", machineAddArgs(input)) };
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
        const firstHostKey = input.kind === "ssh" && error.kind === "unreachable" && /host key verification failed|authenticity of host[^\n]*can.t be established/iu.test(error.message);
        if (!interactiveKinds.has(error.kind) && !firstHostKey) throw error;
        return { kind: "requires-terminal" as const, reason: error.message };
      }
    }
    return { kind: "terminal" as const, terminal: await this.maintenance(current, id, "添加机器", machineAddArgs(input)) };
  }

  async connect(selection: MachineSelection, signal?: AbortSignal) {
    const { client, hello, signal: lifetime } = await this.ready(signal);
    await this.selected(client, selection, lifetime);
    return this.status(machineReply.parse(await client.call("machine.connect", { machine: selection.name }, lifetime)), hello.core.id);
  }

  async change(action: "rename" | "remove", selection: MachineSelection, newName?: string, signal?: AbortSignal) {
    const { client, hello, signal: lifetime } = await this.ready(signal);
    await this.selected(client, selection, lifetime);
    await client.call(
      action === "rename" ? "machine.rename" : "machine.rm",
      {
        machine: selection.name,
        ...(action === "rename" && { new_name: newName }),
      },
      lifetime,
    );
    if (action === "remove") this.platforms.delete(`${hello.core.id}:${selection.id}`);
    return { ok: true as const };
  }

  async maintain(action: "login" | "update", selection: MachineSelection, id: string, signal?: AbortSignal) {
    const current = await this.ready(signal);
    const row = await this.selected(current.client, selection, current.signal);
    if (!row.via) this.needsSsh();
    return this.maintenance(current, id, action === "login" ? `登录 ${selection.name}` : `更新 ${selection.name}`, ["machine", action, "--", selection.name], selection.id);
  }

  shell(selection: MachineSelection, cwd: string | undefined, id: string, signal?: AbortSignal) {
    return this.launchTarget(selection, cwd, id, undefined, signal);
  }

  async launchTarget(selection: MachineSelection, cwd: string | undefined, id: string, executable: string | undefined, signal?: AbortSignal) {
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
    if (row.id === current.hello.core.id || row.id === current.hello.core.name) throw unavailable("目标机标识与 Engine Core 冲突");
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
    if (spaceId !== key.spaceId || coreId !== key.coreId || machineId !== key.machineId || intent !== key.intent || !checkoutRoot) throw stale();
    const facts = await this.terminal(id, signal).catch(() => {
      throw unknown();
    });
    const receipt: ManagedLaunchReceipt = { machineId, coreId, spaceId, checkoutRoot, address: facts.view.address, processGeneration: facts.identity.processGeneration };
    return { terminal: facts.view, receipt, live: facts.state === "live" };
  }

  private async maintenance(current: Awaited<ReturnType<HcMachines["ready"]>>, id: string, label: string, args: string[], target?: string) {
    const executable = this.core.executable() ?? (await this.core.prepareExecutable());
    return this.run(current, id, label, null, { argv: [executable, ...args], env: this.core.commandEnvironment() }, { args, target });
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
      .map((name) => ({ id: name.slice(0, -5), at: statSync(path.join(this.scope.stateDir, name), { throwIfNoEntry: false })?.mtimeMs ?? 0 }))
      .sort((a, b) => b.at - a.at)
      .slice(0, 12)
      .flatMap(({ id }) => {
        const record = this.read(id);
        return record && record.coreId === coreId ? [{ id, label: record.label, machineId: record.machineId, address: record.binding?.address ?? "待核对" }] : [];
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
    return !!record && this.canControl && !record.controlled;
  }

  async attachDiscovered(coreId: string, machineId: string | null, binding: ProcessBinding, label: string, signal?: AbortSignal) {
    const current = await this.client(false, signal);
    if (!current || current.hello.core.id !== coreId || binding.address.includes("/") !== (machineId !== null)) throw stale();
    const { client, signal: active } = current;
    const id = `hc-terminal-${launchHash([this.scope.vaultId, coreId, machineId, binding.address.split("/").at(-1), binding.createdMs, binding.pid]).slice(0, 32)}`;
    const record: MachineRecord = { id, coreId, machineId, label, intent: id, binding, external: true };
    const address = await this.address(client, record, active);
    if (address !== binding.address) throw stale();
    const { terminal } = this.assertBinding(record, await client.call("terminal.get", { terminal: address }, active), address);
    if (terminal.state !== "live") throw stale();
    active.throwIfAborted();
    this.attachments.set(id, record);
    return this.view(record, { ...binding, address }, terminal);
  }

  /** 外部附着只在进程仍列在当前 Core 时保留；进程结束、Core 更换后回收，重新附着由 homecli.sessions.attach 再建立。 */
  pruneAttachments(coreId: string, live: readonly ProcessBinding[]) {
    for (const [id, record] of this.attachments) {
      const binding = record.binding;
      if (record.coreId !== coreId || !binding || !live.some((candidate) => sameProcess(candidate, binding))) this.attachments.delete(id);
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
    return record.binding && launchHash([record.coreId, record.machineId, record.binding.address.split("/").at(-1), record.binding.pid, record.binding.createdMs]);
  }

  async observationTargets(signal?: AbortSignal): Promise<HcObservationOption[]> {
    const listing = await this.list(false, signal);
    const coreId = listing.core?.id;
    if (!coreId) return [];
    const machines: HcObservationOption[] = listing.machines.map(({ id, name }) => ({ target: { kind: "hc-machine", id, machineId: id, coreId }, title: name }));
    return machines.concat(
      listing.recent.flatMap(({ id, machineId, label }) => {
        const record = this.read(id);
        const processGeneration = record && this.generation(record);
        if (!record || !machineId || !processGeneration) return [];
        const name = listing.machines.find((item) => item.id === machineId)?.name;
        return [{ target: { kind: "hc-session" as const, id, machineId, coreId, processGeneration }, title: `${name ?? machineId} · ${label}` }];
      }),
    );
  }

  async observe(target: HcObservationTarget, signal?: AbortSignal): Promise<"running" | "not_started" | "waiting_input" | "completed" | "failed" | "unknown"> {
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
    if (!record || record.coreId !== target.coreId || record.machineId !== target.machineId || this.generation(record) !== target.processGeneration) return "unknown";
    const current = await this.terminal(target.id, signal);
    if (current.view.exitCode === undefined) return current.state === "live" ? "running" : "unknown";
    if (current.view.exitCode === null) return "unknown";
    return current.view.exitCode === 0 ? "completed" : "failed";
  }

  private labels(id: string) {
    return { "huhu.vault": this.scope.vaultId, "huhu.device": this.scope.deviceId, "huhu.hc-terminal": id };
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
    const labels = { ...this.labels(id), ...(spaceId && { "huhu.space": spaceId }), ...(launch && { [workspaceParkedLabel]: launch.document }) };
    mkdirSync(this.scope.stateDir, { recursive: true, mode: 0o700 });
    signal.throwIfAborted();
    let record: MachineRecord = { id, intent, label, coreId: hello.core.id, machineId, ...(controlled && { controlled }), ...(spaceId && { spaceId }), ...(launch && { checkoutRoot: launch.cwd }) };
    let start = false;
    try {
      writeFileSync(file, JSON.stringify(record), { flag: "wx", mode: 0o600, flush: true });
      start = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const previous = this.read(id);
      if (!previous || previous.intent !== intent || previous.coreId !== hello.core.id || previous.machineId !== machineId || previous.spaceId !== spaceId) throw stale();
      record = previous;
    }
    if (start) {
      const launched = await client.call<{ address: string }>("terminal.run", { ...params, labels, name: `huhu-hc-${id.slice(-16)}`, no_parent: true, keep: false }, signal);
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
    const binding = processBinding(terminal);
    if (!binding) throw unknown();
    if (record.external) {
      if (terminal.labels?.["huhu.vault"]) throw errors.permissionDenied("原终端属于受控的 Huhu 会话");
    } else if (!Object.entries(this.labels(record.id)).every(([key, value]) => terminal.labels?.[key] === value)) throw unknown();
    if (record.checkoutRoot && (terminal.cwd !== record.checkoutRoot || terminal.labels?.["huhu.space"] !== record.spaceId)) throw unknown();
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
    if (!machine || machine.state !== "connected") throw unavailable(`原机器尚未连接${machine?.why ? `：${machine.why}` : ""}`);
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

  private async readTerminal(client: HerdrClient, record: MachineRecord, signal?: AbortSignal): Promise<MachineTerminalView> {
    const address = await this.address(client, record, signal);
    const { binding, terminal } = this.assertBinding(record, await client.call("terminal.get", { terminal: address }, signal), address);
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
    const address = await this.address(current.client, saved, current.signal);
    const { binding, terminal } = this.assertBinding(saved, await current.client.call("terminal.get", { terminal: address }, current.signal), address);
    const view = this.view(saved, binding, terminal);
    return {
      view,
      state: terminal.state,
      identity: { coreId: saved.coreId, machineId: saved.machineId, processGeneration: this.generation(saved)!, pid: binding.pid, controlled: saved.controlled === true, external: saved.external === true },
      verify: async (client: HerdrClient, hello: CoreHello) => {
        if (hello.core.id !== saved.coreId || view.address !== (await this.address(client, saved, current.signal))) throw stale();
        await this.readTerminal(client, saved, current.signal);
      },
      verifyTerminal: (terminal: unknown) => {
        this.assertBinding(saved, terminal, view.address);
      },
    };
  }
}
