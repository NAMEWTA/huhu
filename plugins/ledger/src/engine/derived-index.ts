import { createHash } from "node:crypto";
import { accessSync, constants, lstatSync, mkdirSync, unlinkSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { VaultFiles } from "@huhu/vault";
import type { z } from "zod";

export const ledgerCachePath = ".huhu/cache/ledger.sqlite";
const schemaVersion = 1;
type Scope = { vaultId: string; bookId: string; sourceVersion: string; businessDay: string; timeZone: string };

function cacheFile(files: VaultFiles) {
  const directory = files.abs(".huhu/cache");
  if (lstatSync(files.abs(".huhu")).isSymbolicLink()) return;
  mkdirSync(directory, { recursive: true });
  if (!lstatSync(directory).isDirectory()) return;
  accessSync(directory, constants.W_OK);
  const file = files.abs(ledgerCachePath);
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (stat && (!stat.isFile() || stat.nlink !== 1)) return;
  if (stat) accessSync(file, constants.W_OK);
  // This disposable index uses in-memory journals. Never follow an unexpected sidecar.
  for (const suffix of ["-journal", "-wal", "-shm"]) if (lstatSync(file + suffix, { throwIfNoEntry: false })) return;
  return file;
}

function openIndex(file: string) {
  const db = new DatabaseSync(file);
  try {
    db.exec("PRAGMA busy_timeout=0; PRAGMA trusted_schema=OFF; PRAGMA journal_mode=MEMORY");
    if (db.prepare("PRAGMA user_version").get()?.["user_version"] !== schemaVersion) {
      db.exec(`BEGIN;
        DROP TABLE IF EXISTS aggregates;
        CREATE TABLE aggregates (
          vaultId TEXT NOT NULL, bookId TEXT NOT NULL, sourceVersion TEXT NOT NULL,
          businessDay TEXT NOT NULL, timeZone TEXT NOT NULL, query TEXT NOT NULL,
          payload TEXT NOT NULL, checksum TEXT NOT NULL,
          PRIMARY KEY (vaultId, bookId, query)
        ) STRICT;
        PRAGMA user_version=${schemaVersion};
        COMMIT;`);
    }
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

function corrupt(error: unknown) {
  // SQLITE_CORRUPT and SQLITE_NOTADB only. Busy, read-only and I/O errors
  // must leave the file alone, including on Windows.
  return (
    typeof error === "object" && error !== null && "errcode" in error && (error.errcode === 11 || error.errcode === 26)
  );
}

function closeIndex(db?: DatabaseSync) {
  try {
    db?.close();
  } catch {
    // Even a failed cache close cannot invalidate a computed result.
  }
}

export function aggregate<T>(
  files: VaultFiles,
  scope: Scope,
  query: string,
  schema: z.ZodType<T>,
  compute: () => T,
): T {
  if (files.readOnly) return compute();
  const { vaultId, bookId, sourceVersion, businessDay, timeZone } = scope;
  const key = [vaultId, bookId, sourceVersion, businessDay, timeZone, query];
  const checksum = (payload: string) => createHash("sha256").update(JSON.stringify(key)).update(payload).digest("hex");
  let db: DatabaseSync | undefined;
  let file: string | undefined;
  try {
    file = cacheFile(files);
    if (file) {
      db = openIndex(file);
      const row = db
        .prepare(
          "SELECT payload, checksum FROM aggregates WHERE vaultId=? AND bookId=? AND sourceVersion=? AND businessDay=? AND timeZone=? AND query=?",
        )
        .get(...key);
      const payload = row?.["payload"];
      if (typeof payload === "string" && row?.["checksum"] === checksum(payload)) {
        const value = schema.parse(JSON.parse(payload));
        closeIndex(db);
        return value;
      }
    }
  } catch (error) {
    closeIndex(db);
    db = undefined;
    if (file && corrupt(error)) {
      try {
        if (cacheFile(files) === file) {
          unlinkSync(file);
          db = openIndex(file);
        }
      } catch {
        // Rebuild only on confirmed corruption. Never retry a busy or failed write.
      }
    }
  }

  // Source errors must propagate. No ledger write depends on this projection.
  if (!db) return compute();
  try {
    const value = compute();
    try {
      const payload = JSON.stringify(value);
      db.exec("BEGIN");
      db.prepare(
        "DELETE FROM aggregates WHERE vaultId=? AND bookId=? AND (sourceVersion<>? OR businessDay<>? OR timeZone<>?)",
      ).run(vaultId, bookId, sourceVersion, businessDay, timeZone);
      db.prepare("INSERT OR REPLACE INTO aggregates VALUES (?,?,?,?,?,?,?,?)").run(...key, payload, checksum(payload));
      db.prepare(
        "DELETE FROM aggregates WHERE rowid IN (SELECT rowid FROM aggregates ORDER BY rowid DESC LIMIT -1 OFFSET 128)",
      ).run();
      db.exec("COMMIT");
    } catch {
      // Closing rolls back an incomplete projection, including SQLITE_FULL.
    }
    return value;
  } finally {
    closeIndex(db);
  }
}
