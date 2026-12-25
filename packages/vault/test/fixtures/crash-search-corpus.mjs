// 子进程只接受父测试传来的合成 Vault；与 crash-op.mjs 一样用真实进程退出模拟中断。
import { writeFileSync, writeSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Vault, VaultIndex } from "../../src/index.ts";

const [root, phase] = process.argv.slice(2);
if (!root || !["before", "after"].includes(phase)) throw new Error("invalid synthetic crash fixture arguments");
const vault = await Vault.open(root);
const index = new VaultIndex(vault.root, vault.files);
if (!(await index.build()) || index.searchIncomplete || index.searchCacheFailure)
  throw new Error("original corpus was not ready");
// Ordinary edits are durable before the derived-cache transaction is interrupted.
writeFileSync(path.join(root, "a.md"), "editedcrash ordinary text\n", { flush: true });
writeFileSync(path.join(root, "c.md"), "addedcrash ordinary text\n", { flush: true });
const original = DatabaseSync.prototype.exec;
DatabaseSync.prototype.exec = function (sql) {
  if (
    sql === "COMMIT" &&
    this.isTransaction &&
    this.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name='corpus'").get()
  ) {
    const find = this.prepare("SELECT terms FROM corpus WHERE path=?");
    const a = JSON.parse(find.get("a.md")?.terms ?? "null");
    const c = JSON.parse(find.get("c.md")?.terms ?? "null");
    if (!Array.isArray(a) || !Array.isArray(c) || !a[1]?.includes("editedcrash") || !c[1]?.includes("addedcrash"))
      throw new Error("did not reach actual corpus transaction containing both ordinary paths");
    if (phase === "after") {
      original.call(this, sql);
      if (this.isTransaction) throw new Error("actual corpus commit did not settle");
    }
    writeSync(1, `corpus-${phase}-actual-rows\n`);
    // No finally, index.close, Vault.close or application cleanup. A failure
    // before this exact physical boundary is a failed test, not a crash success.
    process.exit(7);
  }
  return original.call(this, sql);
};
index.applyChanges([
  { path: "a.md", change: "modified" },
  { path: "c.md", change: "created" },
]);
throw new Error("the actual commit interruption did not execute");
