import { errors, isWorkbenchCaller } from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import type { Context } from "@huhu/cordis";
import { bindCapability, defineCapabilityDescriptor as descriptor, durableExternal, type HuhuApi } from "@huhu/kernel";
import { OperationLog } from "@huhu/vault";
import path from "node:path";
import { z } from "zod";
import { GuideService, type GuideVersions } from "./service.js";

export { GuideService } from "./service.js";

const publicTool = { plugin: "agent-guide", risk: "normal", exposable: true, defaultExposed: false } as const;
const Status = z.enum(["current", "missing", "outdated", "conflict", "preserved", "needs-check", "error"]);
const FilePath = z.string().min(1).describe("guide.status 返回的自带技能文件路径");
const FileInfo = z.object({ path: FilePath, status: Status, contentVersion: z.string().nullable(), error: z.string().nullable() });
const SkillInfo = z.object({
  name: z.string(),
  title: z.string(),
  description: z.string(),
  directory: z.string(),
  status: Status,
  owned: z.boolean(),
  collision: z.boolean(),
  error: z.string().nullable(),
});
const StatusDto = z.object({ version: z.string(), readOnly: z.boolean(), overall: Status, skills: z.array(SkillInfo), files: z.array(FileInfo) });
const Versions = z.record(FilePath, z.string().nullable());
const Opt = z.object({ path: FilePath.optional(), expectedVersions: Versions.optional() });

export const guideCapabilityDescriptors = {
  status: descriptor({
    name: "guide.status",
    title: "读取指南状态",
    description: "读取指南状态。",
    ...publicTool,
    scope: "read",
    input: z.object({}),
    output: StatusDto,
  }),
  view: descriptor({
    name: "guide.view",
    title: "阅读指南",
    description: "阅读指南。",
    ...publicTool,
    scope: "read",
    risk: "high",
    input: z.object({ path: FilePath }),
    output: FileInfo.extend({ current: z.string().nullable(), builtin: z.string().nullable(), binary: z.boolean() }),
  }),
  check: descriptor({
    name: "guide.check",
    title: "检查指南",
    description: "检查指南。",
    ...publicTool,
    scope: "write",
    ...durableExternal,
    input: z.object({}),
    output: StatusDto,
  }),
  preserve: descriptor({
    name: "guide.preserve",
    title: "保留当前指南",
    description: "保留当前指南。",
    ...publicTool,
    scope: "write",
    ...durableExternal,
    input: Opt,
    output: StatusDto,
  }),
  restoreBuiltin: descriptor({
    name: "guide.restoreBuiltin",
    title: "恢复内置指南",
    description: "恢复内置指南。",
    ...publicTool,
    scope: "write",
    risk: "high",
    ...durableExternal,
    input: Opt.extend({ skill: z.string().min(1).optional().describe("按名称恢复整套技能，同名自建目录需要明确选择整套恢复") }),
    output: StatusDto.extend({ backupId: z.string().nullable() }),
  }),
  backupsList: descriptor({
    name: "guide.backups.list",
    title: "列出指南备份",
    description: "列出指南备份。",
    ...publicTool,
    scope: "read",
    input: z.object({}),
    output: z.array(z.object({ id: z.string(), files: z.array(FilePath) })),
  }),
  backupsRestore: descriptor({
    name: "guide.backups.restore",
    title: "恢复指南备份",
    description: "恢复指南备份。",
    ...publicTool,
    scope: "write",
    risk: "high",
    ...durableExternal,
    input: z.object({ id: z.string(), expectedVersions: Versions.optional() }),
    output: StatusDto,
  }),
};

export function apply(_ctx: Context, api: HuhuApi, version: string): GuideService {
  const svc = new GuideService({
    files: api.vault.files,
    operations: new OperationLog(api.vault.files, path.join(api.vault.stateDir, "operations")),
    version,
  });
  api.provide("agent-guide", svc);
  const versions = (c: CapabilityContext, expected: GuideVersions | undefined) => {
    if (!isWorkbenchCaller(c.caller) && expected === undefined) throw errors.invalidInput("必须提供目标指南文件版本");
    return expected;
  };
  api.defineCapability(bindCapability(guideCapabilityDescriptors.status, () => svc.status()));
  api.defineCapability(bindCapability(guideCapabilityDescriptors.view, (_c, i) => svc.view(i.path)));
  api.defineCapability(
    bindCapability(guideCapabilityDescriptors.check, (c) => {
      if (!isWorkbenchCaller(c.caller)) api.vault.files.assertWritable();
      return svc.check(isWorkbenchCaller(c.caller));
    }),
  );
  api.defineCapability(bindCapability(guideCapabilityDescriptors.preserve, (c, i) => svc.preserve(i.path, versions(c, i.expectedVersions))));
  api.defineCapability(bindCapability(guideCapabilityDescriptors.restoreBuiltin, (c, i) => svc.restoreBuiltin(i.path, versions(c, i.expectedVersions), i.skill)));
  api.defineCapability(bindCapability(guideCapabilityDescriptors.backupsList, () => svc.backups()));
  api.defineCapability(bindCapability(guideCapabilityDescriptors.backupsRestore, (c, i) => svc.restoreBackup(i.id, versions(c, i.expectedVersions))));
  return svc;
}
