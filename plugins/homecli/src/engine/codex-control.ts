import { signature } from "./provider-control.js";
import { ExecutionReceiptSchema } from "@huhu/contracts";
import { z } from "zod";

export const Id = z.string().regex(/^[A-Za-z0-9._-]{1,128}$/);
const Digest = z.string().regex(/^[a-f0-9]{64}$/);
export const HistoryProof = z.strictObject({ historyId: Digest, revision: Digest, source: Digest });
export const Resume = HistoryProof.extend({
  threadId: z.uuid(),
  file: z.string().min(1),
  cwd: z.string().min(1),
  physical: z.string().min(1),
  dispatchId: z.string().min(1),
});
export const StartupRefusal = z.strictObject({
  attempt: Id,
  address: Id,
  pid: z.int().positive(),
  reason: z.enum([
    "app_server_unavailable",
    "app_server_protocol_unsupported",
    "provider_binary_changed",
    "launch_configuration_changed",
    "controlled_configuration_unavailable",
  ]),
});
export const ResumeRefusal = z.strictObject({
  attempt: Id,
  source: Digest,
  address: Id,
  pid: z.number().int().positive(),
  reason: z.literal("history_writer_busy"),
});
export const LaunchConfiguration = z.object({
  node: z.string(),
  helper: z.string(),
  command: z.string(),
  args: z.array(z.string()),
  home: z.string(),
  model: z.string().optional(),
  effort: z.string().optional(),
  fast: z.boolean(),
  binaryStamp: Digest,
  helperStamp: Digest,
  configStamp: Digest.nullable(),
});
export const Launch = z.looseObject({
  secret: Digest,
  attempt: Id,
  vaultId: Id,
  machineId: Id,
  sessionId: Id,
  coreId: Id,
  resume: Resume.optional(),
});
export const AnswerAck = z.strictObject({ fingerprint: Digest });
export const ResolvedAnswer = AnswerAck.extend({
  turnId: Id,
  itemId: Id,
  questionId: Id,
  offset: z.int().nonnegative(),
});
export const StopWrite = z.strictObject({ fingerprint: Digest, threadId: Id, turnId: Id });
const Item = z.strictObject({ threadId: Id, turnId: Id, itemId: Id });
export const NativeReport = z.strictObject({
  source: z.discriminatedUnion("kind", [
    Item.extend({ kind: z.literal("question"), rpcId: z.union([z.int(), Id]), questionId: Id }),
    Item.extend({ kind: z.literal("result") }),
  ]),
  receipt: ExecutionReceiptSchema,
});
export type Control = z.infer<typeof Launch> & { directory: string };
export const pipe = (secret: string) => "\\\\.\\pipe\\huhu-codex-" + signature(secret, "socket", 1);
