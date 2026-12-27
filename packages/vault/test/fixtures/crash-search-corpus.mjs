// 子进程只接受父测试传来的合成 Vault；在真实边界停住，等待外部终止。
import { assertSyntheticCrashRoot, holdCrashBoundary } from "../../../../tests/fixtures/owned-crash.ts";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Vault, VaultIndex } from "../../src/index.ts";

const [root, mode, phase] = process.argv.slice(2);
if (!root || (mode !== "initial" && mode !== "update" && mode !== "watch") || (phase !== "before" && phase !== "after"))
  throw new Error("invalid synthetic crash fixture arguments");
assertSyntheticCrashRoot(root);
const vault = await Vault.open(root);
const index = new VaultIndex(vault.root, vault.files);
const markers = new Map([
  ["a.md", "editedcrash"],
  ["b.md", "keepcrash"],
]);
const batch = Array.from({ length: 65 }, (_, i) => {
  const title = `watch${String(i).padStart(3, "0")}`;
  return { path: title + ".md", marker: "marker" + title };
});
if (mode !== "watch") markers.set("c.md", "addedcrash");
if (mode !== "initial") {
  if (!(await index.build()) || index.searchIncomplete || index.searchCacheFailure)
    throw new Error("original corpus was not ready");
  // Ordinary edits are durable before the derived-cache transaction is interrupted.
  if (mode === "watch") {
    for (const doc of batch) {
      writeFileSync(path.join(root, doc.path), doc.marker + " watchbatch\n", { flag: "wx", flush: true });
      markers.set(doc.path, doc.marker);
    }
  } else {
    writeFileSync(path.join(root, "a.md"), "editedcrash ordinary text\n", { flush: true });
    writeFileSync(path.join(root, "c.md"), "addedcrash ordinary text\n", { flush: true });
  }
} else if (existsSync(path.join(root, ".huhu/cache/search.sqlite"))) {
  throw new Error("first build must begin without a corpus");
}
let beforeApplyCount = 0;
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
    const rows = this.prepare("SELECT path, terms FROM corpus ORDER BY path").all();
    if (rows.length !== markers.size) throw new Error("unexpected corpus size at selected commit");
    for (const row of rows) {
      const marker = typeof row.path === "string" && markers.get(row.path);
      if (!marker || typeof row.terms !== "string") throw new Error("missing corpus row at selected commit");
      /** @type {unknown} */
      const terms = JSON.parse(row.terms);
      if (!Array.isArray(terms) || typeof terms[1] !== "string" || !terms[1].includes(marker))
        throw new Error("selected transaction did not contain the expected source text");
    }
    if (mode === "watch") {
      if (beforeApplyCount !== 1) throw new Error("watch batch did not reach exactly one publication");
      const hits = index.query("watchbatch", { limit: 100 }).hits;
      if (hits.length !== batch.length || batch.some((doc, i) => hits[i]?.path !== doc.path || !index.entry(doc.path)))
        throw new Error("incomplete in-memory watch batch at corpus commit");
    }
    if (phase === "after") {
      original.call(this, sql);
      if (this.isTransaction) throw new Error("actual corpus commit did not settle");
    }
    holdCrashBoundary(root, `corpus-${mode}-${phase}-actual-rows`);
  }
  return original.call(this, sql);
};
if (mode === "initial") {
  await index.build();
} else if (mode === "watch") {
  // A synchronous fallback would exercise a different transaction path.
  index.applyChanges = () => {
    throw new Error("watch batch fell back to synchronous replay");
  };
  const pending = index.prepareWatchChanges(
    batch.map(({ path }) => ({ path, change: "created" })),
    () => true,
    () => {
      beforeApplyCount++;
      if (index.query("watchbatch").hits.length || batch.some((doc) => index.entry(doc.path)))
        throw new Error("watch batch visible before publication");
    },
  );
  if (!pending) throw new Error("watch batch was not admitted");
  await pending;
} else {
  index.applyChanges([
    { path: "a.md", change: "modified" },
    { path: "c.md", change: "created" },
  ]);
}
throw new Error("the actual commit interruption did not execute");
