const { DatabaseSync } = require("node:sqlite");

const db = new DatabaseSync(":memory:", { allowExtension: true });
try {
  db.loadExtension(process.argv[2], "sqlite3_vec_init");
  db.enableLoadExtension(false);
  db.exec(`
    CREATE VIRTUAL TABLE vectors USING vec0(scope TEXT partition key, embedding FLOAT[3] distance_metric=cosine);
    INSERT INTO vectors(rowid,scope,embedding) VALUES
      (1,'allowed','[1,0,0]'),
      (2,'allowed','[0.8,0.6,0]'),
      (3,'other','[1,0,0]'),
      (4,'allowed','[0,1,0]');
  `);
  const rows = db
    .prepare(`
    SELECT rowid, distance FROM vectors
    WHERE embedding MATCH ? AND k = 1 AND scope = ? AND rowid IN (?, ?)
    ORDER BY distance
  `)
    .all("[1,0,0]", "allowed", 2, 4);
  const lexical = db.prepare("SELECT sqlite_compileoption_used('ENABLE_FTS5') AS enabled").get();
  process.parentPort.postMessage({
    backend: "sqlite-vec",
    node: process.versions.node,
    sqlite: db.prepare("SELECT sqlite_version() AS version").get().version,
    extension: db.prepare("SELECT vec_version() AS version").get().version,
    fts5: Boolean(lexical.enabled),
    rows,
    matches: rows.length === 1 && rows[0].rowid === 2 && Math.abs(rows[0].distance - 0.2) < 1e-6,
  });
} catch (error) {
  process.parentPort.postMessage({ error: String(error), matches: false });
  process.exitCode = 1;
} finally {
  db.close();
}
