import { HcObservationOption } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import {
  machineAddInput,
  machineSelection,
  machineStatus,
  machineTerminalId,
  machineTerminalView,
  machineUpdateState,
} from "../shared/machines.js";
import type { HcMachineUpdates } from "./hc-machine-updates.js";
import type { HcMachines } from "./hc-machines.js";
import { hostPreparationTimeoutMs } from "./host-runtime-capabilities.js";

const local = { plugin: "homecli", exposable: false, defaultExposed: false, desktopOnly: true } as const;
const read = { ...local, scope: "read", risk: "normal" } as const;
const mutate = { ...local, scope: "execute", risk: "high", idempotency: "handler" } as const;
const start = z.strictObject({ id: machineTerminalId });
const empty = z.strictObject({});

export const machineDescriptors = {
  list: defineCapabilityDescriptor({
    ...read,
    desktopOnly: false,
    name: "homecli.machines.list",
    title: "读取 HC 机器",
    description: "读取现有 Core 上的机器和连接状态。",
    input: empty,
    output: z.strictObject({
      ownership: z.enum(["owned", "borrowed", "shared"]),
      engineHost: z.string(),
      local: z.object({ os: z.string(), arch: z.string(), keepsRunningAfterLogout: z.boolean().nullable() }),
      core: z.strictObject({ id: z.string(), host: z.string(), version: z.string() }).nullable(),
      machines: z.array(machineStatus),
      recent: z.array(machineTerminalView),
    }),
  }),
  observeTargets: defineCapabilityDescriptor({
    ...read,
    name: "homecli.sessions.observationTargets",
    title: "列出可观察的 HC 对象",
    description: "按原机器和进程代次选择机器或会话。",
    input: empty,
    output: z.array(HcObservationOption),
  }),
  open: defineCapabilityDescriptor({
    ...mutate,
    name: "homecli.machines.open",
    title: "打开 HC 机器工作台",
    description: "连接所选 Core，受管实例可按需启动。",
    input: empty,
    output: empty,
    timeoutMs: hostPreparationTimeoutMs,
  }),
  options: defineCapabilityDescriptor({
    ...read,
    name: "homecli.machines.options",
    title: "读取 OpenSSH 入口",
    description: "显示 Engine 宿主的 OpenSSH 客户端与 Host 别名。",
    input: empty,
    output: z.strictObject({ aliases: z.array(z.string()), sshAvailable: z.boolean(), platform: z.string() }),
  }),
  inspect: defineCapabilityDescriptor({
    ...read,
    name: "homecli.machines.inspect",
    title: "读取目标系统与架构",
    description: "通过 HC 在已连接目标机上核对操作系统与 CPU。",
    input: machineSelection,
    output: z.strictObject({ os: z.enum(["linux", "darwin", "win32"]), arch: z.string() }),
  }),
  add: defineCapabilityDescriptor({
    ...mutate,
    name: "homecli.machines.add",
    title: "添加 HC 机器",
    description: "通过 HC 添加 OpenSSH 目标或自定义传输目标。",
    input: start.extend({ target: machineAddInput, interactive: z.boolean() }),
    output: z.discriminatedUnion("kind", [
      z.strictObject({ kind: z.literal("added") }),
      z.strictObject({ kind: z.literal("requires-terminal"), reason: z.string() }),
      z.strictObject({ kind: z.literal("terminal"), terminal: machineTerminalView }),
    ]),
  }),
  connect: defineCapabilityDescriptor({
    ...mutate,
    name: "homecli.machines.connect",
    title: "重新连接 HC 机器",
    description: "在 HC 协议层重新连接已登记的机器。",
    input: machineSelection,
    output: machineStatus,
  }),
  checkUpdate: defineCapabilityDescriptor({
    ...mutate,
    name: "homecli.machines.checkUpdate",
    title: "检测与更新 HC",
    description: "核对所选机器和官方稳定版，按当前安装来源更新并重新读取实际版本。",
    timeoutMs: hostPreparationTimeoutMs,
    input: z.strictObject({ target: machineSelection.optional() }),
    output: machineUpdateState,
  }),
  updateState: defineCapabilityDescriptor({
    ...read,
    name: "homecli.machines.updateState",
    title: "读取 HC 检测进度",
    description: "读取各机器最新的检测与更新进度。",
    input: empty,
    output: z.record(z.string(), machineUpdateState),
  }),
  maintenance: defineCapabilityDescriptor({
    ...mutate,
    name: "homecli.machines.maintenance",
    title: "打开机器维护终端",
    description: "在可见终端执行官方登录或更新。",
    input: start.extend({ target: machineSelection, action: z.enum(["login", "update"]) }),
    output: machineTerminalView,
  }),
  change: defineCapabilityDescriptor({
    ...mutate,
    name: "homecli.machines.change",
    title: "重命名或移除 HC 机器",
    description: "变更所选的机器条目，移除会忘记连接并保留远端终端。",
    input: z.discriminatedUnion("action", [
      z.strictObject({ action: z.literal("rename"), target: machineSelection, name: machineSelection.shape.name }),
      z.strictObject({ action: z.literal("remove"), target: machineSelection }),
    ]),
    output: z.strictObject({ ok: z.literal(true) }),
  }),
  shell: defineCapabilityDescriptor({
    ...mutate,
    name: "homecli.machines.shell",
    title: "打开远端 Shell",
    description: "在已连接的目标机器和目录创建 Shell。",
    input: start.extend({
      target: machineSelection,
      cwd: z
        .string()
        .min(1)
        .max(4096)
        .regex(/^[^\p{Cc}]+$/u)
        .optional(),
    }),
    output: machineTerminalView,
  }),
  terminal: defineCapabilityDescriptor({
    ...read,
    name: "homecli.machines.terminal",
    title: "核对原 HC 终端",
    description: "读取原机器和进程的终端状态，供当前视图重新附着。",
    input: start,
    output: machineTerminalView,
  }),
};

export function registerHcMachines(api: HuhuApi, machines: HcMachines, updates: HcMachineUpdates) {
  const d = machineDescriptors;
  api.defineCapability(
    bindCapability(d.list, async ({ signal, caller }) => {
      const local = caller === "desktop";
      const listing = await machines.list(false, signal, local);
      return local
        ? listing
        : { ...listing, machines: listing.machines.map((machine) => ({ ...machine, target: "" })) };
    }),
  );
  api.defineCapability(bindCapability(d.observeTargets, ({ signal }) => machines.observationTargets(signal)));
  api.defineCapability(
    bindCapability(d.open, async ({ signal }) => {
      await machines.list(true, signal);
      return {};
    }),
  );
  api.defineCapability(bindCapability(d.options, () => machines.connectionOptions()));
  api.defineCapability(bindCapability(d.inspect, ({ signal }, input) => machines.inspect(input, signal)));
  api.defineCapability(
    bindCapability(d.add, ({ signal }, input) => machines.add(input.target, input.id, input.interactive, signal)),
  );
  api.defineCapability(bindCapability(d.connect, ({ signal }, input) => machines.connect(input, signal)));
  api.defineCapability(
    bindCapability(d.checkUpdate, (_context, { target }) => {
      api.vault.files.assertWritable();
      return updates.check(target);
    }),
  );
  api.defineCapability(bindCapability(d.updateState, () => updates.snapshot()));
  api.defineCapability(
    bindCapability(d.maintenance, ({ signal }, input) =>
      machines.maintain(input.action, input.target, input.id, signal),
    ),
  );
  api.defineCapability(
    bindCapability(d.change, ({ signal }, input) =>
      machines.change(input.action, input.target, input.action === "rename" ? input.name : undefined, signal),
    ),
  );
  api.defineCapability(
    bindCapability(d.shell, ({ signal }, input) => machines.shell(input.target, input.cwd, input.id, signal)),
  );
  api.defineCapability(
    bindCapability(d.terminal, async ({ signal }, input) => (await machines.terminal(input.id, signal)).view),
  );
}
