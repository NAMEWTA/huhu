import { createHash } from "node:crypto";
import { lstatSync, rmSync } from "node:fs";
import { errors } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";

const resource = z
  .string()
  .max(512)
  .regex(/^(?:tasks|tasks-new|tasks-quick)\/[^/\\\p{Cc}]+$/u);
const value = z
  .string()
  .max(8 * 1024 * 1024)
  .nullable();
const local = { plugin: "tasks", risk: "normal", desktopOnly: true, exposable: false, defaultExposed: false } as const;
export const draftDescriptors = {
  draftRead: defineCapabilityDescriptor({
    ...local,
    name: "tasks.drafts.read",
    title: "读取本机任务草稿",
    description: "读取当前桌面端保存在 Vault 本机目录下的任务未提交草稿",
    scope: "read",
    input: z.strictObject({ resource }),
    output: z.strictObject({ value }),
  }),
  draftWrite: defineCapabilityDescriptor({
    ...local,
    name: "tasks.drafts.write",
    title: "暂存或清除本机任务草稿",
    description: "写入或清除当前桌面端保存在 Vault 本机目录下的任务未提交草稿",
    scope: "write",
    idempotency: "handler",
    input: z.strictObject({ resource, value }),
    output: z.strictObject({ saved: z.boolean() }),
  }),
};

export function registerLocalDrafts(api: HuhuApi) {
  const { files } = api.vault;
  const directory = ".huhu/local/task-drafts";
  function checkedPath(context: CapabilityContext, key: string) {
    if (context.caller !== "desktop") throw errors.permissionDenied("仅本机桌面可使用任务草稿");
    context.signal.throwIfAborted();
    context.assertCapabilityCurrent?.();
    // Input never supplies a path. Local drafts must not follow a link into synced content.
    for (const parent of [".huhu", ".huhu/local", directory]) {
      const entry = lstatSync(files.abs(parent), { throwIfNoEntry: false });
      if (entry && !entry.isDirectory()) throw errors.permissionDenied("任务草稿目录异常");
    }
    const rel = directory + "/" + createHash("sha256").update(key).digest("hex") + ".json";
    const file = lstatSync(files.abs(rel), { throwIfNoEntry: false });
    if (file && (!file.isFile() || file.nlink !== 1)) throw errors.permissionDenied("任务草稿文件异常");
    return rel;
  }
  api.defineCapability(
    bindCapability(draftDescriptors.draftRead, (context, input) => {
      const path = checkedPath(context, input.resource);
      return { value: files.read(path)?.bytes.toString("utf8") ?? null };
    }),
  );
  api.defineCapability(
    bindCapability(draftDescriptors.draftWrite, (context, input) => {
      files.assertWritable();
      const path = checkedPath(context, input.resource);
      return files.withCommit([path], async (write) => {
        const verify = () => {
          checkedPath(context, input.resource);
        };
        verify();
        if (input.value === null) rmSync(files.abs(path), { force: true });
        else await write(path, Buffer.from(input.value), { beforeCommit: verify });
        return { saved: input.value !== null };
      });
    }),
  );
}
