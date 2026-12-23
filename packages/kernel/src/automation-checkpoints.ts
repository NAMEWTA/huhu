import { createHash } from "node:crypto";
import {
  AutomationExecutionReceiptSchema,
  errors,
  type AutomationExecutionReceipt,
  type AutomationInspectResult,
  type ScopedAutomationHandlers,
} from "@huhu/contracts";
import { machineId, VaultFiles } from "@huhu/vault";
import { z } from "zod";
import type { VaultServices } from "./context.js";

const checkpoint = z.strictObject({
  operationRef: z.string(),
  receipt: AutomationExecutionReceiptSchema.nullable(),
});
type Execution = Parameters<ScopedAutomationHandlers["execute"]>[1];

/** A domain with irreversible I/O must preserve uncertainty when its result is lost. */
export class AutomationCheckpoints {
  private readonly files: VaultFiles;

  constructor(
    vault: Pick<VaultServices, "files" | "stateDir">,
    private readonly domain: string,
  ) {
    this.files = new VaultFiles(vault.stateDir, undefined, vault.files.readOnly);
  }

  private path(ref: string): string {
    const digest = createHash("sha256").update(ref).digest("hex");
    return `runtime/${machineId()}/automation-effects/${this.domain}/${digest}.json`;
  }

  private read(ref: string) {
    const stored = this.files.read(this.path(ref));
    if (!stored) return null;
    const row = checkpoint.parse(JSON.parse(stored.bytes.toString("utf8")));
    if (row.operationRef !== ref) throw errors.idempotencyMismatch();
    return row;
  }

  inspect(ref: string): AutomationInspectResult {
    const row = this.read(ref);
    if (!row) return { kind: "confirmed-not-accepted", reason: "领域尚未领取该操作" };
    if (!row.receipt) return { kind: "unknown", reason: "领域已领取，最终结果待核实" };
    return { kind: "accepted", effect: row.receipt };
  }

  async run(
    context: Execution,
    perform: () => Promise<AutomationExecutionReceipt>,
  ): Promise<AutomationExecutionReceipt> {
    const { operationRef } = context.occurrence;
    const prior = this.read(operationRef);
    if (prior)
      return (
        prior.receipt ?? { state: "unknown", operationRef, domainRef: null, safeSummary: "领域已领取，最终结果待核实" }
      );
    const path = this.path(operationRef);
    const admitted = await this.files.write(path, Buffer.from(JSON.stringify({ operationRef, receipt: null })), {
      expectedVersion: null,
      beforeCommit: context.assertAdmissible,
    });
    const receipt = AutomationExecutionReceiptSchema.parse(await perform());
    if (receipt.operationRef !== operationRef) throw errors.idempotencyMismatch();
    await this.files.write(path, Buffer.from(JSON.stringify({ operationRef, receipt })), {
      expectedVersion: admitted.version,
    });
    return receipt;
  }
}

/** Normalize a domain's stable request ID for the plan intent protocol's UUID key. */
export function automationIntentId(value: string): string {
  const key = createHash("sha256").update(value).digest("hex");
  return `${key.slice(0, 8)}-${key.slice(8, 12)}-4${key.slice(13, 16)}-8${key.slice(17, 20)}-${key.slice(20, 32)}`;
}
