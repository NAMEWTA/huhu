// The synthetic plan is created by the real runtime in the parent. Exit from
// its ordinary PlanDatabase transaction only at a verified physical boundary.
import { assertSyntheticCrashRoot, holdCrashBoundary } from "../../../../tests/fixtures/owned-crash.ts";
import { readFileSync } from "node:fs";
import path from "node:path";
import { AUTOMATION_DATABASE_PATH, Vault } from "@huhu/vault";
import { PlanDatabase } from "../../src/engine/plan-database.ts";

const [root, planId, phase] = process.argv.slice(2);
if (!root || !planId || (phase !== "before" && phase !== "after" && phase !== "nonhot"))
  throw new Error("invalid synthetic plan crash arguments");
assertSyntheticCrashRoot(root);
const vault = await Vault.open(root);
const database = new PlanDatabase(vault.files, () => false);
const file = path.join(root, AUTOMATION_DATABASE_PATH);
const original = readFileSync(file);
const mark = () => {
  holdCrashBoundary(root, `plan-${phase}-actual-suspension`);
};
database.write((db) => {
  const plan = db.prepare("SELECT suspended,next_at_ms FROM plans WHERE plan_id=?").get(planId);
  if (
    !db.isTransaction ||
    plan?.suspended !== 0 ||
    typeof plan?.next_at_ms !== "number" ||
    db.prepare("SELECT COUNT(*) AS n FROM occurrences WHERE plan_id=?").get(planId)?.n !== 1
  )
    throw new Error("actual recurring plan history and transaction not found");
  // Only this owned synthetic connection: constrain the SQLite pager so
  // the real suspended row and its due index are spilled before COMMIT.
  // A one-row cache-only update can otherwise leave a non-hot zero header.
  // No file or journal bytes are modified by the fixture outside SQLite.
  if (phase === "before") db.exec("PRAGMA cache_size=1; PRAGMA cache_spill=1");
  db.prepare("UPDATE plans SET suspended=1 WHERE plan_id=?").run(planId);
  if (db.prepare("SELECT suspended FROM plans WHERE plan_id=?").get(planId)?.suspended !== 1)
    throw new Error("actual ordinary plan suspension was not written");
  if (phase !== "after") {
    const journal = readFileSync(file + "-journal");
    const hot = phase === "before";
    const magic = hot ? "d9d505f920a163d7" : "0000000000000000";
    if (
      journal.length <= 512 ||
      journal.subarray(0, 8).toString("hex") !== magic ||
      readFileSync(file).equals(original) === hot
    )
      throw new Error(
        hot ? "real spilled hot journal boundary not reached" : "real cached non-hot journal boundary not reached",
      );
    mark();
  }
});
if (phase === "after") {
  if (database.read((db) => db.prepare("SELECT suspended FROM plans WHERE plan_id=?").get(planId)?.suspended) !== 1)
    throw new Error("actual plan transaction did not commit");
  mark();
}
throw new Error("did not reach selected real process interruption");
