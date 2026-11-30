import { errors, NATIVE_HISTORY_SERVICE, NativeHistoryRow, NativeHistorySource, NativeHistoryTarget, NativeHistoryWindow, NativeHistoryWindowInput, type NativeHistoryReader } from "@huhu/contracts";
import type { HerdrCore } from "@huhu/herdr-client";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { machineTerminalId, machineTerminalView } from "../../shared/machines.js";
import { launchHash } from "../launch-binding.js";
import type { HcMachines } from "../hc-machines.js";
import type { PinStore } from "../pins.js";
import type { SpaceStore } from "../spaces.js";
import { selectTargetMachine, TargetMachine } from "../target-machine.js";
import type { TargetWorkspaces } from "../target-workspaces.js";
import type { NativeHistory } from "./evidence-window.js";
import { historyProfileKey, isUuidHistoryId } from "./scanner.js";

const base = { plugin: "homecli", desktopOnly: true, exposable: false, defaultExposed: false } as const;
const read = { ...base, scope: "read", risk: "normal" } as const;
const write = { ...base, scope: "execute", risk: "high" } as const;
const action = z.enum(["resume", "fork"]);
export const nativeHistoryDescriptors = {
  list: defineCapabilityDescriptor({
    ...read,
    name: "homecli.history.list",
    title: "浏览目标机原生历史",
    description: "列出选定工作区内有身份的原生会话。",
    input: NativeHistoryTarget,
    output: z.object({ entries: z.array(NativeHistoryRow.extend({ pinned: z.boolean() })), limited: z.boolean() }),
  }),
  read: defineCapabilityDescriptor({ ...read, name: "homecli.history.read", title: "读取原生历史窗口", description: "读取所选来源修订的有界原句和事件谱系。", input: NativeHistoryWindowInput, output: NativeHistoryWindow }),
  pin: defineCapabilityDescriptor({
    ...write,
    name: "homecli.history.pin",
    title: "固定原生会话",
    description: "在当前工作区固定该来源。",
    input: z.strictObject({ source: NativeHistorySource, pinned: z.boolean() }),
    output: z.strictObject({ pinned: z.boolean() }),
  }),
  launch: defineCapabilityDescriptor({
    ...write,
    name: "homecli.history.launch",
    title: "从目标机原生历史启动",
    description: "在原目标和资料目录恢复或分支受支持的会话。",
    input: z.strictObject({ source: NativeHistorySource, action, id: machineTerminalId }),
    output: machineTerminalView,
  }),
};

export function registerNativeHistory(api: HuhuApi, service: NativeHistory, core: HerdrCore, spaces: SpaceStore, machines: HcMachines, workspaces: TargetWorkspaces, pins: PinStore) {
  const reader: NativeHistoryReader = { read: service.read.bind(service) };
  api.provide(NATIVE_HISTORY_SERVICE, reader);
  const d = nativeHistoryDescriptors;
  api.defineCapability(
    bindCapability(d.list, async ({ signal }, input) => {
      const result = await service.list(input, signal);
      const pinned = pins.list(input.spaceId);
      return { ...result, entries: result.entries.map((row) => ({ ...row, pinned: pinned.has(row.sourceId) })).sort((a, b) => Number(b.pinned) - Number(a.pinned)) };
    }),
  );
  api.defineCapability(bindCapability(d.read, ({ signal }, input) => reader.read(input, () => true, signal)));
  api.defineCapability(
    bindCapability(d.pin, async ({ signal }, { source, pinned }) => {
      api.vault.files.assertWritable();
      if ((await service.resolve(source, signal)).state !== "exact") throw errors.notFound("该原生历史修订已变化");
      pins.set(source.spaceId, source.sourceId, pinned);
      return { pinned };
    }),
  );
  api.defineCapability(
    bindCapability(d.launch, async ({ signal }, input) => {
      api.vault.files.assertWritable();
      const { source } = input;
      const space = spaces.remote(source.spaceId, source.spaceRevision);
      const installed = (await workspaces.cli(source, signal)).find(({ provider }) => provider === source.provider)?.path;
      if (!installed) throw errors.notFound(`目标机未安装 ${source.provider}`);
      const selected = await selectTargetMachine(core, source.machineId, signal);
      if (selected.coreId !== source.coreId || selected.machine.id !== space.machineId) throw errors.versionConflict(String(space.revision));
      const target = new TargetMachine(selected, signal);
      const resolved = await service.resolve(source, signal);
      if (resolved.state !== "exact") throw errors.notFound("该原生历史修订已变化");
      const { found } = resolved;
      const id = source.nativeSessionId;
      const forkHash = launchHash([input.id, source.sourceId]);
      const forkId = `${forkHash.slice(0, 8)}-${forkHash.slice(8, 12)}-4${forkHash.slice(13, 16)}-8${forkHash.slice(17, 20)}-${forkHash.slice(20, 32)}`;
      if (source.provider !== "pi" && !isUuidHistoryId(id)) throw errors.invalidInput("原生会话 UUID 无效");
      const help = await target.run([installed, ...(source.provider === "codex" ? [input.action] : []), "--help"], found.row.cwd);
      if (help.code !== 0) throw errors.invalidInput(`目标机的 ${source.provider} 无法执行此历史操作`);
      const flag = (name: string) => help.stdout.split(/\r?\n/u).some((line) => line.trimStart().startsWith("-") && line.split(/[^\w-]+/u).includes(name));
      let program: { argv: string[]; env?: Record<string, string> };
      if (source.provider === "codex" && /\bSESSION_ID\b/u.test(help.stdout)) {
        program = { argv: [installed, input.action, id], env: { [historyProfileKey(source.provider)]: found.profile } };
      } else if (source.provider === "claude" && flag("--resume") && (input.action === "resume" || (flag("--fork-session") && flag("--session-id")))) {
        program = { argv: [installed, "--resume", id, ...(input.action === "fork" ? ["--fork-session", "--session-id", forkId] : [])], env: { [historyProfileKey(source.provider)]: found.profile } };
      } else if (source.provider === "pi" && (input.action === "resume" ? flag("--session") : flag("--fork") && flag("--session-id"))) {
        program = { argv: [installed, input.action === "resume" ? "--session" : "--fork", found.file, ...(input.action === "fork" ? ["--session-id", forkId] : [])], env: { PI_CODING_AGENT_SESSION_DIR: found.profile } };
      } else {
        throw errors.invalidInput(`目标机的 ${source.provider} 未报告此历史操作支持`);
      }
      return machines.launchProgram({ id: source.machineId, name: selected.machine.name }, found.row.cwd, input.id, program, signal);
    }),
  );
}
