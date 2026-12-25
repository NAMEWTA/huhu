// The synthetic plan is created by the real runtime in the parent. Exit from
// its ordinary PlanDatabase transaction only at a verified physical boundary.
import { assertSyntheticCrashRoot, holdCrashBoundary } from "../../../../tests/fixtures/owned-crash.ts";
import { Vault } from "@huhu/vault";
import { PlanDatabase } from "../../src/engine/plan-database.ts";

const [root, planId, phase] = process.argv.slice(2);
if (!root || !planId || !["before", "after"].includes(phase)) throw new Error("invalid synthetic plan crash arguments");
assertSyntheticCrashRoot(root);
const vault = await Vault.open(root);
const database = new PlanDatabase(vault.files, () => false);
const mark = () => {
  holdCrashBoundary(root, `plan-${phase}-actual-suspension`);
};
database.write((db) => {
  if (!db.isTransaction || db.prepare("SELECT COUNT(*) AS n FROM occurrences WHERE plan_id=?").get(planId)?.n !== 1)
    throw new Error("actual plan history and transaction not found");
  db.prepare("UPDATE plans SET suspended=1 WHERE plan_id=?").run(planId);
  if (db.prepare("SELECT suspended FROM plans WHERE plan_id=?").get(planId)?.suspended !== 1)
    throw new Error("actual ordinary plan suspension was not written");
  if (phase === "before") mark();
});
if (phase === "after") {
  if (database.read((db) => db.prepare("SELECT suspended FROM plans WHERE plan_id=?").get(planId)?.suspended) !== 1)
    throw new Error("actual plan transaction did not commit");
  mark();
}
throw new Error("did not reach selected real process interruption");
