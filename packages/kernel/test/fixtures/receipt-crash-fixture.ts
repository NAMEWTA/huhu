import path from "node:path";
import type { Vault } from "@huhu/vault";
import { z } from "zod";
import { CapabilityRegistry, Dispatcher, GatewayAudit, IdempotencyStore, OperationReceipts } from "../../src/index.js";

export const request = {
  capability: "fixture.receiptCrash",
  input: { value: "ordinary" },
  requestId: "original",
  intentKey: "ordinary-original-intent",
};
export const key = { capability: request.capability, intentKey: request.intentKey };
export const effect = (vault: Vault) => path.join(vault.root, "ordinary-effect.txt");
export const file = (vault: Vault) => path.join(vault.runtimeDir, "invocation-intents.ndjson");
export function connect(vault: Vault, execute: () => { done: true }) {
  const registry = new CapabilityRegistry();
  registry.register({
    name: request.capability,
    plugin: "fixture",
    scope: "write",
    input: z.object({ value: z.string() }),
    output: z.object({ done: z.literal(true) }),
    idempotency: "durable",
    exposable: true,
    defaultExposed: true,
    handler: execute,
  });
  return new Dispatcher({
    registry,
    readOnly: vault.readOnly,
    operations: { ledger: new OperationReceipts(file(vault)), vaultInstance: vault.id },
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: () => true,
    pluginOrigin: () => "builtin",
    grantedPermissions: () => [],
    toolAccess: () => ({ state: "ready", revision: 1, choices: { [request.capability]: true } }),
  });
}
