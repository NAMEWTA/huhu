// A real isolated process exits at the actual durable dispatcher boundary.
import { appendFileSync, writeSync } from "node:fs";
import { Vault } from "@huhu/vault";
import { connect, effect, key, request } from "./receipt-crash-fixture.ts";

const [root, phase] = process.argv.slice(2);
if (!root || !["accepted", "completed"].includes(phase)) throw new Error("invalid synthetic receipt crash arguments");
const vault = await Vault.open(root);
const mark = (state) => {
  const receipt = dispatcher.readOperation("cli", "cli", key);
  if (!receipt.ok || !receipt.opId || receipt.data?.state !== state)
    throw new Error("did not reach the real receipt phase");
  writeSync(1, JSON.stringify({ state, operationId: receipt.opId }) + "\n");
  // No graceful close/final acknowledgement. The ordinary effect and its
  // preceding admission have already used actual durable writes.
  process.exit(7);
};
const dispatcher = connect(vault, () => {
  appendFileSync(effect(vault), "one ordinary effect\n", { flush: true });
  if (phase === "accepted") mark("accepted");
  return { done: true };
});
const result = await dispatcher.call("cli", request);
if (!result.ok) throw new Error("actual ordinary dispatcher operation did not complete");
if (phase === "completed") mark("completed");
throw new Error("did not exit at the selected real boundary");
