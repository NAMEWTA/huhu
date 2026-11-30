import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { errors } from "@huhu/contracts";
import type { HerdrCore } from "@huhu/herdr-client";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { machineTerminalId } from "../shared/machines.js";
import { leaves } from "../shared/workspace-layout.js";
import type { HcMachines } from "./hc-machines.js";
import type { SessionsService } from "./sessions.js";
import type { SpaceStore } from "./spaces.js";
import { selectTargetMachine, TargetMachine, targetPath } from "./target-machine.js";
import type { TargetWorkspaces } from "./target-workspaces.js";
import { hasRemoteTerminalControl } from "./terminal-bridge.js";

export const workbenchTransferDescriptor = defineCapabilityDescriptor({
  plugin: "homecli",
  scope: "execute",
  risk: "high",
  desktopOnly: true,
  exposable: false,
  defaultExposed: false,
  name: "homecli.workspaces.local.terminalFile",
  title: "文件送到当前终端",
  description: "核对当前输入控制和目标进程，在目标机写入一个文件后返回路径。",
  input: z.strictObject({
    spaceId: z.string().min(1).max(128),
    spaceRevision: z.int().positive(),
    sessionId: z.string().min(1).max(128),
    controlId: z.uuid(),
    name: z
      .string()
      .min(1)
      .max(240)
      .regex(/^[^/\\:\p{Cc}]+$/u)
      .refine((value) => value !== "." && value !== ".."),
    data: z.base64().max(4 * 1024 * 1024),
  }),
  output: z.object({ path: z.string(), shell: z.enum(["posix", "powershell"]) }),
});

export function registerWorkbenchTransfer(api: HuhuApi, sessions: SessionsService, spaces: SpaceStore, core: HerdrCore, machines: HcMachines, targets: TargetWorkspaces) {
  api.defineCapability(
    bindCapability(workbenchTransferDescriptor, async ({ signal }, input) => {
      api.vault.files.assertWritable();
      const data = Buffer.from(input.data, "base64");
      const extension = /\.[a-z0-9]{1,10}$/iu.exec(input.name)?.[0] ?? "";
      const name = `file-${randomUUID()}${extension}`;
      if (!machineTerminalId.safeParse(input.sessionId).success) {
        spaces.validateForLaunch(input.spaceId, input.spaceRevision);
        const verify = async () => {
          const { roots } = await sessions.workspaceTerminalFacts(input.spaceId);
          const original = roots.get(input.sessionId);
          if (original?.terminal?.state !== "live" || !original.generation || sessions.workspaceControl(input.sessionId, input.controlId) !== "manual") throw errors.permissionDenied("当前终端已断开或处于观察模式");
          signal.throwIfAborted();
          return original.generation;
        };
        const generation = await verify();
        const directory = await mkdtemp(path.join(os.tmpdir(), "huhu-terminal-"));
        const saved = path.join(directory, name);
        try {
          await writeFile(saved, data, { flag: "wx", mode: 0o600, signal });
          if ((await verify()) !== generation) throw errors.permissionDenied("当前终端进程已变化");
          return { path: saved, shell: process.platform === "win32" ? ("powershell" as const) : ("posix" as const) };
        } catch (cause) {
          await rm(directory, { recursive: true, force: true });
          throw cause;
        }
      }

      const remote = spaces.remote(input.spaceId, input.spaceRevision);
      const view = await targets.layout(input, signal);
      if (!view.layout.tabs.some(({ pane }) => leaves(pane).some(({ sessionId }) => sessionId === input.sessionId))) throw errors.permissionDenied("当前终端不在目标工作区");
      const verify = async () => {
        const current = await machines.terminal(input.sessionId, signal);
        if (current.state !== "live" || current.identity.machineId !== remote.machineId || current.identity.coreId !== remote.coreId || !hasRemoteTerminalControl(machines, current, input.controlId))
          throw errors.permissionDenied("目标机或终端控制权无法核对");
        return current.identity.processGeneration;
      };
      const generation = await verify();
      const binding = await selectTargetMachine(core, remote.machineId, signal);
      if (binding.coreId !== remote.coreId) throw errors.permissionDenied("原目标 Core 已变化");
      const target = new TargetMachine(binding, signal);
      const directory = (
        await target.command(
          remote.os,
          'umask 077; mktemp -d "${TMPDIR:-/tmp}/huhu-terminal.XXXXXXXXXX"',
          '[IO.Directory]::CreateDirectory((Join-Path ([IO.Path]::GetTempPath()) ("huhu-terminal-"+[guid]::NewGuid()))).FullName',
          [],
          remote.root,
        )
      ).trim();
      const style = targetPath(remote.os);
      if (!style.isAbsolute(directory) || /\p{Cc}/u.test(directory) || !style.basename(directory).startsWith("huhu-terminal")) throw errors.invalidInput("目标机未返回可用的临时目录");
      const saved = style.join(directory, name);
      const receipt = z.object({ bytes: z.int().nonnegative(), path: z.string() }).parse(await binding.client.call("file.write", { on: remote.machineId, path: saved, data: input.data }, signal));
      if (receipt.bytes !== data.length || style.relative(saved, receipt.path) !== "") throw errors.invalidInput("目标机未确认完整写入");
      if ((await verify()) !== generation) throw errors.permissionDenied("目标终端进程已变化");
      return { path: saved, shell: remote.os === "win32" ? ("powershell" as const) : ("posix" as const) };
    }),
  );
}
