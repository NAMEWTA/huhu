import { assertSyntheticCrashRoot, holdCrashBoundary } from "../../../../tests/fixtures/owned-crash.ts";
import { DatabaseSync } from "node:sqlite";
import { ledgerEngine } from "../fixture.ts";
import { bookPath, stateSchema } from "../../src/engine/store.ts";

const [root, bookId, phase] = process.argv.slice(2);
if (!root || !bookId || (phase !== "before" && phase !== "after"))
  throw new Error("invalid synthetic ledger crash arguments");
assertSyntheticCrashRoot(root);
const engine = await ledgerEngine(root, false, undefined, { zone: () => "UTC" });
const prior = await engine.call("ledger.records.list", { bookId });
await engine.call("ledger.books.update", {
  bookId,
  expectedRevision: prior.book.revision,
  name: "Crash recovered book",
});
const source = engine.vault.files.read(bookPath(bookId));
if (!source || stateSchema.parse(JSON.parse(source.bytes.toString("utf8"))).book.name !== "Crash recovered book")
  throw new Error("the actual authoritative book write was not confirmed");
const original = DatabaseSync.prototype.exec;
/**
 * @this {DatabaseSync}
 * @param {string} sql
 */
DatabaseSync.prototype.exec = function (sql) {
  if (
    sql === "COMMIT" &&
    this.isTransaction &&
    this.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name='aggregates'").get()
  ) {
    const row = this.prepare(
      "SELECT payload FROM aggregates WHERE bookId=? AND sourceVersion=? AND query='accounts'",
    ).get(bookId, source.version);
    if (
      typeof row?.payload !== "string" ||
      !row.payload ||
      JSON.parse(row.payload).book?.name !== "Crash recovered book"
    )
      throw new Error("did not reach the actual derived accounts transaction for the confirmed source version");
    if (phase === "after") {
      original.call(this, sql);
      if (this.isTransaction) throw new Error("actual derived transaction did not commit");
    }
    holdCrashBoundary(root, `ledger-${phase}-actual-source-and-projection`);
  }
  return original.call(this, sql);
};
await engine.call("ledger.accounts.list", { bookId });
throw new Error("did not reach the selected actual projection interruption");
