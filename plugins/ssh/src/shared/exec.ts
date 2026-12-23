import { z } from "zod";

const Cursor = z.int().nonnegative();
export const ExecOutputPage = z.strictObject({
  fromCursor: Cursor,
  nextCursor: Cursor,
  endCursor: Cursor,
  skippedBytes: Cursor,
  truncated: z.boolean(),
  text: z.string(),
});

export const WorkbenchExecResult = z.strictObject({
  execId: z.string(),
  state: z.enum(["exited", "unknown"]),
  reason: z.enum([
    "exit-code",
    "remote-signal",
    "dispatch-timeout",
    "exit-unreported",
    "disconnected",
    "cancel-unconfirmed",
    "timeout-unconfirmed",
  ]),
  exitCode: z.int().nonnegative().nullable(),
  exitSignal: z.string().nullable(),
  stopRequested: z.enum(["cancel", "timeout"]).nullable(),
  ms: z.int().nonnegative(),
  stdout: ExecOutputPage,
  stderr: ExecOutputPage,
});
export type WorkbenchExecResult = z.infer<typeof WorkbenchExecResult>;
