import { createHash } from "node:crypto";
import type { VaultFiles } from "../../../packages/vault/src/write.js";
import { z } from "zod";

const receiptSchema = z.strictObject({
  format: z.literal(1),
  operationRef: z.string().min(1),
  target: z.strictObject({ kind: z.literal("fixture-object"), id: z.enum(["first", "second"]) }),
  acceptedCount: z.literal(1),
});

export const fixtureReceiptPath = (operationRef: string): string =>
  `automation-fixture-${createHash("sha256").update(operationRef).digest("hex")}.md`;

/** Observe the actual note effect outside the installed extension and across Vault restarts. */
export function readFixtureReceipt(
  files: Pick<VaultFiles, "read">,
  operationRef: string,
): { state: "accepted"; count: 1; path: string } | { state: "absent"; count: 0 } | { state: "unknown" } {
  const path = fixtureReceiptPath(operationRef);
  try {
    const note = files.read(path);
    if (!note) return { state: "absent", count: 0 };
    const receipt = receiptSchema.parse(JSON.parse(note.bytes.toString("utf8")));
    return receipt.operationRef === operationRef
      ? { state: "accepted", count: receipt.acceptedCount, path }
      : { state: "unknown" };
  } catch {
    return { state: "unknown" };
  }
}
