import type { MachineStatus } from "../shared/machines.js";
import type { TargetPlatform } from "./target-machine.js";
import { z } from "zod";

export const requiredMachineMethods = [
  "machine.list",
  "machine.add",
  "machine.connect",
  "machine.rename",
  "machine.rm",
  "terminal.list",
  "terminal.get",
  "terminal.run",
  "terminal.attach",
];

export const machineReply = z.object({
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

export const machineListReply = z.object({ machines: z.array(machineReply) });
export type WireMachine = z.infer<typeof machineReply>;

export function projectMachineStatus(
  row: WireMachine,
  probe: { os: TargetPlatform; arch: string } | undefined,
): MachineStatus {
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
