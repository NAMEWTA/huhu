import { errors } from "@huhu/contracts";
import type { HerdrCore } from "@huhu/herdr-client";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { machineTerminalId, machineTerminalView } from "../shared/machines.js";
import type { HcMachines } from "./hc-machines.js";
import type { SpaceStore } from "./spaces.js";
import { selectTargetMachine, TargetMachine } from "./target-machine.js";

const scope = z.strictObject({ spaceId: z.string().min(1).max(128), spaceRevision: z.int().positive() });
const template = z.object({ name: z.string(), description: z.string(), error: z.string().optional() });
const listing = z.object({ templates: z.array(template) });
const base = { plugin: "homecli", desktopOnly: true, exposable: false, defaultExposed: false } as const;
const list = defineCapabilityDescriptor({ ...base, scope: "read", risk: "normal", name: "homecli.sessions.templates", title: "目标机模板", description: "读取所选 Core 上的官方 HC 模板。", input: scope, output: z.array(template) });
const launch = defineCapabilityDescriptor({
  ...base,
  scope: "execute",
  risk: "high",
  name: "homecli.sessions.launchTemplate",
  title: "运行目标模板",
  description: "在目标工作目录按官方 HC 模板打开可见终端。",
  input: scope.extend({ id: machineTerminalId, template: z.string().min(1).max(128) }),
  output: machineTerminalView,
});

export const workbenchTemplateDescriptors = [list, launch];

export function registerWorkbenchTemplates(api: HuhuApi, spaces: SpaceStore, core: HerdrCore, machines: HcMachines) {
  async function remote(input: z.infer<typeof scope>, signal: AbortSignal) {
    const space = spaces.remote(input.spaceId, input.spaceRevision);
    const binding = await selectTargetMachine(core, space.machineId, signal);
    if (space.coreId !== binding.coreId) throw errors.permissionDenied("目标 Core 已变化");
    const target = new TargetMachine(binding, signal);
    const templates = listing.parse(JSON.parse(await target.expect(["hc", "templates", "--json"], space.root))).templates;
    return { binding, target, space, templates };
  }

  api.defineCapability(
    bindCapability(list, async ({ signal }, input) => {
      if (!spaces.list().some(({ id }) => id === input.spaceId)) return (await remote(input, signal)).templates;
      spaces.validateForLaunch(input.spaceId, input.spaceRevision);
      const client = await core.peek(signal);
      if (client === "absent") return [];
      if (!client) throw errors.invalidInput("无法连接所选 Core");
      return listing.parse(await client.call("templates.list", {}, signal)).templates;
    }),
  );
  api.defineCapability(
    bindCapability(launch, async ({ signal }, input) => {
      api.vault.files.assertWritable();
      if (spaces.list().some(({ id }) => id === input.spaceId)) {
        const space = spaces.validateForLaunch(input.spaceId, input.spaceRevision);
        return machines.launchLocalTemplate(space.root, input.id, input.template, signal);
      }
      const { binding, target, space, templates } = await remote(input, signal);
      if (!templates.some(({ name, error }) => name === input.template && !error)) throw errors.notFound("所选目标的 HC 模板不可用");
      if ((await target.directory(space.os, space.root)) !== space.root) throw errors.invalidInput("目标工作目录已发生变化");
      return machines.launchProgram({ id: binding.machine.id, name: binding.machine.name }, space.root, input.id, { argv: [input.template] }, signal, {
        id: space.id,
        assertCurrent: () => spaces.remote(space.id, space.revision),
      });
    }),
  );
}
