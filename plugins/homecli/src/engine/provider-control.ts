import { createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { type Socket } from "node:net";
import path from "node:path";
import { z } from "zod";

// The local helper protocol is common. Each adapter owns its launch schema,
// pipe namespace and session identity; no provider state is shared here.
const Digest = z.string().regex(/^[a-f0-9]{64}$/);
export const signature = (key: string, purpose: string, data: unknown) =>
  createHmac("sha256", Buffer.from(key, "hex"))
    .update(JSON.stringify([purpose, data]))
    .digest("hex");
export const authentic = (actual: unknown, expected: string) =>
  typeof actual === "string" &&
  Digest.safeParse(actual).success &&
  timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));

export function signedFile<T>(
  control: { secret: string; directory: string },
  name: string,
  schema: z.ZodType<T>,
): T | null {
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
