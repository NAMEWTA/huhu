import { createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { type Socket } from "node:net";
import path from "node:path";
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
export const signature = (key: string, purpose: string, data: unknown) =>
  createHmac("sha256", Buffer.from(key, "hex"))
    .update(JSON.stringify([purpose, data]))
    .digest("hex");
const authentic = (actual: unknown, expected: string) =>
  typeof actual === "string" &&
  Digest.safeParse(actual).success &&
  timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
export const pipe = (secret: string) => "\\\\.\\pipe\\huhu-codex-" + signature(secret, "socket", 1);
export function signedFile<T>(control: Control, name: string, schema: z.ZodType<T>): T | null {
  try {
    const { data, mac } = JSON.parse(readFileSync(path.join(control.directory, name + ".json"), "utf8")) as {
      data: unknown;
      mac: unknown;
    };
    return authentic(mac, signature(control.secret, name, data)) ? schema.parse(data) : null;
  } catch {
    return null;
  }
}

export function controlResponse<S extends string>(
  socket: Socket,
  nonce: string,
  secret: string,
  purpose: string,
  schema: z.ZodType<S>,
): Promise<S | "unknown"> {
  return new Promise((resolve) => {
    let buffer = "";
    const finish = (status: S | "unknown") => {
      clearTimeout(timer);
      socket.off("data", receive);
      socket.off("close", closed);
      resolve(status);
    };
    const closed = () => finish("unknown");
    const receive = (chunk: string) => {
      buffer += chunk;
      if (buffer.length > 256) finish("unknown");
      else if (buffer.endsWith("\n")) {
        try {
          const frame = JSON.parse(buffer) as { status: unknown; mac: unknown };
          const status = schema.parse(frame.status);
          finish(authentic(frame.mac, signature(secret, purpose, [nonce, status])) ? status : "unknown");
        } catch {
          finish("unknown");
        }
      }
    };
    const timer = setTimeout(() => finish("unknown"), 2_000);
    socket.once("close", closed).on("data", receive);
  });
}

export function authenticate(socket: Socket, nonce: string, secret: string): Promise<boolean> {
  return new Promise((resolve) => {
    let buffer = "";
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      socket.off("data", receive);
      socket.off("close", closed);
      resolve(ok);
    };
    const closed = () => finish(false);
    const receive = (chunk: string) => {
      buffer += chunk;
      if (buffer.length > 65) finish(false);
      else if (buffer.endsWith("\n")) finish(authentic(buffer.slice(0, -1), signature(secret, "ready", nonce)));
    };
    const timer = setTimeout(() => finish(false), 2_000);
    socket
      .setEncoding("utf8")
      .once("connect", () => socket.write(nonce + "\n"))
      .on("data", receive)
      .once("close", closed);
  });
}
