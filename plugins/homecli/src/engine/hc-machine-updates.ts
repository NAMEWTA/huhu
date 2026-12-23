import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { HuhuError } from "@huhu/contracts";
import { HerdrClient, HerdrError, verifyCoreHello, type HerdrCore } from "@huhu/herdr-client";
import type { MachineSelection, MachineUpdateState } from "../shared/machines.js";
import { parseHcVersion, type HcHostRuntime } from "./hc-host-runtime.js";
import type { HcMachines } from "./hc-machines.js";
import { selectTargetMachine, TargetMachine } from "./target-machine.js";

const unavailable = (message: string) => new HuhuError("HERDR_UNAVAILABLE", message);
const repairStates = new Set(["needs_update", "incompatible", "hc_missing"]);

function compareVersion(installed: string, stable: string) {
  const current = installed.split(/[-+]/u, 1)[0]!.split(".").map(Number);
  const latest = stable.split(".").map(Number);
  for (const [index, part] of current.entries()) {
    if (part !== latest[index]) return part - latest[index]!;
  }
  return installed.split("+")[0]!.includes("-") ? -1 : 0;
}

export class HcMachineUpdates {
  private readonly states = new Map<string, MachineUpdateState>();
  private readonly pending = new Map<string, Promise<MachineUpdateState>>();

  constructor(
    private readonly core: HerdrCore,
    private readonly runtime: HcHostRuntime,
    private readonly machines: HcMachines,
    private readonly lifetime: AbortSignal,
  ) {}

  snapshot() {
    return Object.fromEntries(this.states);
  }

  check(selection?: MachineSelection) {
    const id = selection?.id ?? "local";
    const active = this.pending.get(id);
    if (active) return active;
    const signal = AbortSignal.any([this.lifetime, AbortSignal.timeout(185_000)]);
    const update = (state: MachineUpdateState) => {
      this.states.set(id, state);
      return state;
    };
    const previous = this.states.get(id);
    update({
      phase: "checking",
      ...(previous?.version && { version: previous.version }),
      ...(previous?.latest && { latest: previous.latest }),
    });
    const result = this.checkSelected(update, signal, selection)
      .catch((failure: unknown) => {
        const previous = this.states.get(id);
        return update({
          ...previous,
          phase: "failed",
          reason: failure instanceof Error ? failure.message : String(failure),
        });
      })
      .finally(() => this.pending.delete(id));
    this.pending.set(id, result);
    return result;
  }

  private async checkSelected(
    set: (state: MachineUpdateState) => MachineUpdateState,
    signal: AbortSignal,
    selection?: MachineSelection,
  ) {
    const remote = selection
      ? await this.authorizedTarget(selection, signal, () => set({ phase: "updating" }))
      : undefined;
    const installed = remote ? undefined : await this.runtime.inspectExecutable(signal);
    const version = remote ? await this.remoteVersion(remote, signal) : installed?.version;
    if (!version) throw unavailable("无法核对所选机器的 HC 版本");
    set({ phase: "checking", version });
    const latest = await this.runtime.latestRelease(signal);
    const order = compareVersion(version, latest);
    if (order >= 0) return set({ phase: order === 0 ? "latest" : "ahead", version, latest });
    set({ phase: "updating", version, latest });
    signal.throwIfAborted();
    let actual: string | undefined;
    if (remote && selection) {
      this.machines.revokeRelay(selection.id);
      const result = await this.updateRemote(remote, latest, signal);
      if (result && result.code !== 0)
        throw unavailable(
          result.stderr.trim().slice(0, 700) || result.stdout.trim().slice(0, 700) || "目标机的官方 HC 更新失败",
        );
      actual = await this.remoteVersion(remote, signal, selection);
    } else {
      const updated = await this.runtime.update(this.core, latest);
      this.core.dispose();
      const client = await this.core.ensure(signal);
      const hello = await this.runtime.handshake(client, signal);
      actual = updated.version;
      if (compareVersion(hello.version, latest) < 0)
        throw unavailable(`实测运行版本 HC ${hello.version}，尚未核实更新至 HC ${latest}`);
    }
    if (!actual || compareVersion(actual, latest) < 0)
      throw unavailable(`更新命令已退出，实测仍为 HC ${actual ?? version}`);
    return set({ phase: "updated", version: actual, latest });
  }

  private async authorizedTarget(selection: MachineSelection, signal: AbortSignal, onRepair: () => void) {
    const listing = await this.machines.list(false, signal, false);
    const machine = listing.machines.find(({ id, name }) => id === selection.id && name === selection.name);
    if (!machine || !listing.core) throw unavailable("原目标机器或 Core 待绑定");
    if (repairStates.has(machine.state)) {
      onRepair();
      const repair = await this.machines.maintain("update", selection, `hc-terminal-${randomUUID()}`, signal);
      while (true) {
        const exitCode = await this.machines.maintenanceExit(repair.id, signal);
        if (exitCode !== undefined) {
          if (exitCode !== 0) throw unavailable("目标机协议修复失败，请在机器管理中核对授权连接");
          break;
        }
        await delay(500, undefined, { signal });
      }
      await this.machines.connect(selection, signal);
    }
    const current = await selectTargetMachine(this.core, selection.id, signal);
    if (current.coreId !== listing.core.id || current.machine.name !== selection.name)
      throw unavailable("原目标机器或 Core 已变化");
    return current;
  }

  private async updateRemote(expected: TargetMachine["binding"], latest: string, signal: AbortSignal) {
    const client = new HerdrClient({ endpoint: this.core.endpoint, timeoutMs: 125_000 });
    try {
      await client.connect(signal);
      const hello = verifyCoreHello(await client.call("hello", { generation: 1 }, signal), [
        "machine.list",
        "machine.exec",
      ]);
      const { machines } = await client.call<{ machines: { id: string; name: string; state: string }[] }>(
        "machine.list",
        {},
        signal,
      );
      if (
        hello.core.id !== expected.coreId ||
        !machines.some(
          ({ id, name, state }) =>
            id === expected.machine.id && name === expected.machine.name && state === "connected",
        )
      ) {
        throw unavailable("原目标机器或 Core 已变化");
      }
      try {
        return await new TargetMachine({ ...expected, client }, signal).run(
          ["hc", "update", "--json", "--version", latest],
          undefined,
          120,
        );
      } catch (failure) {
        signal.throwIfAborted();
        if (
          !(failure instanceof HuhuError && failure.code === "HERDR_UNAVAILABLE") &&
          !(failure instanceof HerdrError && ["unavailable", "timeout"].includes(failure.kind ?? ""))
        )
          throw failure;
        // The official command can restart the relay before delivering its response.
        // Only a new version read may confirm success. Never send the update a second time.
        return undefined;
      }
    } finally {
      client.close();
    }
  }

  private async remoteVersion(expected: TargetMachine["binding"], signal: AbortSignal, reconnect?: MachineSelection) {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(15_000)]);
    while (true) {
      let binding: TargetMachine["binding"];
      try {
        binding = await selectTargetMachine(this.core, expected.machine.id, deadline);
      } catch (error) {
        if (!(error instanceof HuhuError) || error.code !== "HERDR_UNAVAILABLE" || deadline.aborted) throw error;
        if (reconnect) {
          const selected = reconnect;
          reconnect = undefined;
          const possible = await this.machines.list(false, deadline, false).catch(() => undefined);
          const machine = possible?.machines.find(({ id, name }) => id === selected.id && name === selected.name);
          if (
            possible?.core?.id === expected.coreId &&
            machine &&
            ["disconnected", "unreachable", "failed"].includes(machine.state)
          ) {
            await this.machines.connect(selected, deadline).catch(() => undefined);
          }
        }
        await delay(500, undefined, { signal: deadline }).catch(() => {
          throw error;
        });
        continue;
      }
      if (binding.coreId !== expected.coreId || binding.machine.name !== expected.machine.name)
        throw unavailable("原目标机器或 Core 已变化");
      const output = await new TargetMachine(binding, deadline).expect(["hc", "--version"]);
      const version = parseHcVersion(output);
      if (!version) throw unavailable("目标机未报告可核对的 HC 版本");
      return version;
    }
  }
}
