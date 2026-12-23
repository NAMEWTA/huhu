import { errors } from "@huhu/contracts";
import type { HerdrCore } from "@huhu/herdr-client";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import {
  LaunchDisplayNameSchema,
  WorkspaceLaunchViewSchema,
  WorkspaceTargetSchema,
} from "../shared/workspace-layout.js";
import type { SpaceStore } from "./spaces.js";
import { selectTargetMachine, TargetMachine } from "./target-machine.js";
import type { WorkspaceLayoutService } from "./workspace-layout.js";

const scope = z.strictObject({ spaceId: z.string().min(1).max(128), spaceRevision: z.int().positive() });
const template = z.object({ name: z.string(), description: z.string(), error: z.string().optional() });
const listing = z.object({ templates: z.array(template) });
export async function targetTemplates(target: TargetMachine, cwd: string) {
  return listing.parse(JSON.parse(await target.expect(["hc", "templates", "--json"], cwd))).templates;
}
const base = { plugin: "homecli", desktopOnly: true, exposable: false, defaultExposed: false } as const;
const list = defineCapabilityDescriptor({
  ...base,
  scope: "read",
  risk: "normal",
  name: "homecli.sessions.templates",
  title: "目标机模板",
  description: "读取所选 Core 上的官方 HC 模板。",
  input: scope,
  output: z.array(template),
});
const launch = defineCapabilityDescriptor({
  ...base,
  scope: "execute",
  risk: "high",
  name: "homecli.sessions.launchTemplate",
  title: "运行目标模板",
  description: "在目标工作目录按官方 HC 模板打开可见终端。",
  idempotency: "handler",
  input: scope.extend({
    requestId: z.string().regex(/^[A-Za-z0-9_-]{8,110}$/u),
    template: z.string().min(1).max(128),
    checkoutRoot: z.string().min(1).max(4096).optional(),
    name: LaunchDisplayNameSchema.optional(),
    baseVersion: z.int().nonnegative(),
    target: WorkspaceTargetSchema,
  }),
  output: WorkspaceLaunchViewSchema,
});

export const workbenchTemplateDescriptors = [list, launch];

export function registerWorkbenchTemplates(
  api: HuhuApi,
  spaces: SpaceStore,
  core: HerdrCore,
  workspaceLayout: WorkspaceLayoutService,
) {
  async function remote(input: z.infer<typeof scope>, signal: AbortSignal) {
    const space = spaces.remote(input.spaceId, input.spaceRevision);
    const binding = await selectTargetMachine(core, space.machineId, signal);
    if (space.coreId !== binding.coreId) throw errors.permissionDenied("目标 Core 已变化");
    const target = new TargetMachine(binding, signal);
    return targetTemplates(target, space.root);
  }

  api.defineCapability(
    bindCapability(list, async ({ signal }, input) => {
      if (!spaces.list().some(({ id }) => id === input.spaceId)) return remote(input, signal);
      spaces.validateForLaunch(input.spaceId, input.spaceRevision);
      const client = await core.peek(signal);
      if (client === "absent") return [];
      if (!client) throw errors.invalidInput("无法连接所选 Core");
      return listing.parse(await client.call("templates.list", {}, signal)).templates;
    }),
  );
  api.defineCapability(
    bindCapability(launch, async ({ signal }, { target, baseVersion, ...input }) => {
      api.vault.files.assertWritable();
      return workspaceLayout.launch({ ...input, provider: "shell" }, target, baseVersion, signal);
    }),
  );
}
