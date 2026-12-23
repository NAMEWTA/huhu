import os from "node:os";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import type { HerdrCore } from "@huhu/herdr-client";
import { z } from "zod";
import type { HcHostRuntime } from "./hc-host-runtime.js";

const base = { plugin: "homecli", exposable: false, defaultExposed: false, input: z.strictObject({}) } as const;
// Preparation can spend up to 180 seconds in the installer before starting and verifying Core.
export const hostPreparationTimeoutMs = 210_000;
const operation = {
  ...base,
  desktopOnly: true,
  scope: "execute",
  risk: "high",
  timeoutMs: hostPreparationTimeoutMs,
  output: z.object({ ok: z.literal(true) }),
} as const;
export const runtimeDescriptors = {
  status: defineCapabilityDescriptor({
    ...base,
    scope: "read",
    risk: "normal",
    name: "homecli.runtime.status",
    title: "HC 宿主状态",
    description: "读取准备进度、可执行文件与运行中的 Core。",
    output: z.object({
      host: z.string(),
      phase: z.enum([
        "idle",
        "checking",
        "waiting",
        "download",
        "install",
        "handshake",
        "ready",
        "failed",
        "cancelled",
      ]),
      reason: z.string().optional(),
      executable: z
        .object({ path: z.string(), version: z.string(), source: z.string(), manager: z.string().nullable() })
        .nullable(),
      daemon: z.object({ version: z.string(), generation: z.number(), features: z.array(z.string()) }).nullable(),
      ownership: z.enum(["owned", "borrowed", "shared"]),
    }),
  }),
  prepare: defineCapabilityDescriptor({
    ...operation,
    name: "homecli.runtime.prepare",
    title: "准备宿主 HC",
    description: "查找或安装官方 HC 并连接当前 Core。",
  }),
  cancel: defineCapabilityDescriptor({
    ...operation,
    name: "homecli.runtime.cancel",
    title: "取消 HC 准备",
    description: "取消当前宿主准备，保留已安装的文件。",
  }),
  update: defineCapabilityDescriptor({
    ...operation,
    name: "homecli.runtime.update",
    title: "更新宿主 HC",
    description: "运行官方更新并重新核对当前 Core。",
  }),
};

export function registerHostRuntime(api: HuhuApi, runtime: HcHostRuntime, core: HerdrCore) {
  const d = runtimeDescriptors;
  api.defineCapability(
    bindCapability(d.status, async ({ caller, signal }) => {
      const client = await core.peek(signal).catch(() => null);
      const daemon =
        client && client !== "absent"
          ? await client
              .call<{ version: string; generation: number; features: string[] }>("hello", {}, signal)
              .catch(() => null)
          : null;
      return {
        host: os.hostname(),
        phase: runtime.phase,
        reason: runtime.reason,
        executable: caller === "desktop" ? runtime.executable : null,
        daemon,
        ownership: core.ownership,
      };
    }),
  );
  api.defineCapability(
    bindCapability(d.prepare, async ({ signal }) => {
      api.vault.files.assertWritable();
      if (core.ownership !== "borrowed" && !runtime.executable) await core.prepareExecutable();
      const client = await core.ensure(signal);
      if (runtime.phase !== "ready") await runtime.handshake(client, signal);
      return { ok: true as const };
    }),
  );
  api.defineCapability(
    bindCapability(d.cancel, () => {
      runtime.cancel();
      return { ok: true as const };
    }),
  );
  api.defineCapability(
    bindCapability(d.update, async ({ signal }) => {
      api.vault.files.assertWritable();
      await runtime.update(core);
      core.dispose();
      await core.ensure(signal);
      return { ok: true as const };
    }),
  );
}
