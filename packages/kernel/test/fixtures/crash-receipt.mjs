// A real isolated process exits at the actual durable dispatcher boundary.
import { assertSyntheticCrashRoot, holdCrashBoundary } from "../../../../tests/fixtures/owned-crash.ts";
import { appendFileSync } from "node:fs";
import { Vault } from "@huhu/vault";
import { connect, effect, key, request } from "./receipt-crash-fixture.ts";

const [root, phase] = process.argv.slice(2);
if (!root || (phase !== "accepted" && phase !== "completed"))
  throw new Error("invalid synthetic receipt crash arguments");
assertSyntheticCrashRoot(root);
const vault = await Vault.open(root);
/** @param {"accepted" | "completed"} state */
const mark = (state) => {
  const receipt = dispatcher.readOperation("cli", "cli", key);
  if (
    !receipt.ok ||
    !receipt.opId ||
    typeof receipt.data !== "object" ||
    receipt.data === null ||
    !("state" in receipt.data) ||
    receipt.data.state !== state
  )
    throw new Error("did not reach the real receipt phase");
  holdCrashBoundary(root, JSON.stringify({ state, operationId: receipt.opId }));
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
