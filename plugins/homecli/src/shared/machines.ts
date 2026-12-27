import { z } from "zod";

const name = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_.-]{0,31}$/u, "名称需要以字母或数字开头，最多 32 个小写字母、数字、点、连字符或下划线")
  .refine((value) => !/^t[1-9][0-9bcdfghjkmnpqrstvwxyz]*$/u.test(value), "名称不能与 HC 终端 ID 同形");
const safeText = z
  .string()
  .min(1)
  .max(4096)
  .regex(/^[^\p{Cc}]+$/u);
const destination = safeText
  .trim()
  .min(1)
  .refine((value) => !value.startsWith("-") && !/\s/u.test(value), "请输入一个 OpenSSH 目标或 Host 别名");
const session = name.optional();

export const machineAddInput = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("ssh"),
    target: destination,
    name: name.optional(),
    session,
    temporary: z.boolean().optional(),
  }),
  z.strictObject({
    kind: z.literal("via"),
    command: safeText.refine((value) => value.trim() !== ""),
    name,
    session,
    temporary: z.boolean().optional(),
  }),
]);

export const machineSelection = z.strictObject({ id: z.string().min(1).max(128), name });
export const machineStatus = machineSelection.extend({
  host: z.string(),
  target: z.string(),
  state: z.string(),
  version: z.string(),
  session: z.string().nullable(),
  temporary: z.boolean(),
  keepsRunningAfterLogout: z.boolean().nullable(),
  why: z.string().optional(),
  os: z.string().optional(),
  arch: z.string().optional(),
});
export const machineTerminalId = z
  .string()
  .regex(/^hc-terminal-(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/u);
export const machineTerminalView = z.strictObject({
  id: machineTerminalId,
  address: z.string(),
  label: z.string(),
  machineId: z.string().nullable(),
  exitCode: z.int().nullable().optional(),
});

export type MachineAddInput = z.infer<typeof machineAddInput>;
export type MachineSelection = z.infer<typeof machineSelection>;
export type MachineStatus = z.infer<typeof machineStatus>;
export type MachineTerminalView = z.infer<typeof machineTerminalView>;

export const targetPaneTerminal = machineTerminalView.extend({
  controlled: z.boolean().optional(),
  keep: z.boolean().optional(),
  connection: z.enum(["live", "ended", "unknown", "invalid"]),
  attention: z.string().optional(),
  provider: z.string().optional(),
  cwd: z.string().optional(),
  generation: z.string().optional(),
});
export type TargetPaneTerminal = z.infer<typeof targetPaneTerminal>;

export const machineUpdateState = z.strictObject({
  phase: z.enum(["checking", "updating", "latest", "ahead", "updated", "failed"]),
  version: z.string().optional(),
  latest: z.string().optional(),
  reason: z.string().optional(),
});
export type MachineUpdateState = z.infer<typeof machineUpdateState>;
