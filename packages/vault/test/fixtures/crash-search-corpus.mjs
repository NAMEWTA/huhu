// 子进程只接受父测试传来的合成 Vault；在真实边界停住，等待外部终止。
import { assertSyntheticCrashRoot, holdCrashBoundary } from "../../../../tests/fixtures/owned-crash.ts";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Vault, VaultIndex } from "../../src/index.ts";

const [root, phase] = process.argv.slice(2);
if (!root || (phase !== "before" && phase !== "after")) throw new Error("invalid synthetic crash fixture arguments");
assertSyntheticCrashRoot(root);
const vault = await Vault.open(root);
const index = new VaultIndex(vault.root, vault.files);
if (!(await index.build()) || index.searchIncomplete || index.searchCacheFailure)
  throw new Error("original corpus was not ready");
// Ordinary edits are durable before the derived-cache transaction is interrupted.
writeFileSync(path.join(root, "a.md"), "editedcrash ordinary text\n", { flush: true });
writeFileSync(path.join(root, "c.md"), "addedcrash ordinary text\n", { flush: true });
const original = DatabaseSync.prototype.exec;
/**
 * @this {DatabaseSync}
 * @param {string} sql
 */
DatabaseSync.prototype.exec = function (sql) {
  if (
    sql === "COMMIT" &&
    this.isTransaction &&
    this.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name='corpus'").get()
  ) {
    const find = this.prepare("SELECT terms FROM corpus WHERE path=?");
    const aTerms = find.get("a.md")?.terms;
    const cTerms = find.get("c.md")?.terms;
    if (typeof aTerms !== "string" || typeof cTerms !== "string")
      throw new Error("did not reach actual corpus transaction containing both ordinary paths");
    /** @type {unknown} */
    const a = JSON.parse(aTerms);
    /** @type {unknown} */
    const c = JSON.parse(cTerms);
    if (
      !Array.isArray(a) ||
      !Array.isArray(c) ||
      typeof a[1] !== "string" ||
      typeof c[1] !== "string" ||
      !a[1].includes("editedcrash") ||
      !c[1].includes("addedcrash")
    )
      throw new Error("did not reach actual corpus transaction containing both ordinary paths");
    if (phase === "after") {
      original.call(this, sql);
      if (this.isTransaction) throw new Error("actual corpus commit did not settle");
    }
    holdCrashBoundary(root, `corpus-${phase}-actual-rows`);
  }
  return original.call(this, sql);
};
index.applyChanges([
  { path: "a.md", change: "modified" },
  { path: "c.md", change: "created" },
]);
throw new Error("the actual commit interruption did not execute");
