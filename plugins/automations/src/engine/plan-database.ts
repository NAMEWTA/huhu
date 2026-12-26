import { closeSync, lstatSync, mkdirSync, openSync, readSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { DOMAIN_AUTOMATION_ACTIONS, errors, HuhuError, TASK_AUTOMATION_ACTIONS } from "@huhu/contracts";
import { AUTOMATION_DATABASE_PATH, type VaultFiles } from "@huhu/vault";
import { drainPlanChanges, observePlanWrites, type PlanChange } from "./plan-changes.js";

const applicationId = 0x48554150;
const schemaVersion = 5;

const schema = `
  CREATE TABLE plans (
    plan_id TEXT PRIMARY KEY NOT NULL,
    revision TEXT NOT NULL,
    management_kind TEXT NOT NULL CHECK (management_kind IN ('builtin', 'user')),
    vault_instance TEXT NOT NULL,
    source_plugin TEXT NOT NULL,
    object_kind TEXT NOT NULL,
    object_id TEXT NOT NULL,
    action_id TEXT NOT NULL,
    action_version TEXT NOT NULL,
    definition_id TEXT,
    definition_version TEXT,
    scope_key TEXT,
    owner_scope TEXT NOT NULL,
    owner_machine TEXT,
    owner_connection TEXT,
    intent TEXT NOT NULL CHECK (intent IN ('enabled', 'paused')),
    state TEXT NOT NULL CHECK (state IN ('scheduled', 'paused', 'blocked', 'finished', 'retired')),
    next_at TEXT,
    next_at_ms INTEGER,
    next_slot_key TEXT,
    schedule_zone TEXT,
    suspended INTEGER NOT NULL DEFAULT 0 CHECK (suspended IN (0, 1)),
    created_at TEXT NOT NULL,
    search_text TEXT NOT NULL,
    payload TEXT NOT NULL,
    reminder_task_id TEXT GENERATED ALWAYS AS (CASE
      WHEN management_kind = 'user' AND source_plugin = 'tasks' AND action_id = '${TASK_AUTOMATION_ACTIONS.reminder}' AND object_kind = 'task' THEN object_id
      WHEN management_kind = 'user' AND source_plugin = 'automations' AND action_id = '${DOMAIN_AUTOMATION_ACTIONS.reminder}' THEN json_extract(payload, '$.params.task.id')
    END) VIRTUAL
  ) STRICT;
  CREATE UNIQUE INDEX builtin_instance ON plans (definition_id, scope_key, object_kind, object_id) WHERE management_kind = 'builtin';
  CREATE INDEX plans_due ON plans (next_at_ms, plan_id) WHERE next_at_ms IS NOT NULL;
  CREATE INDEX plans_owner_due ON plans (owner_scope, owner_machine, owner_connection, next_at_ms, plan_id) WHERE next_at_ms IS NOT NULL;
  CREATE INDEX plans_suspend ON plans (vault_instance, action_id, suspended, next_at_ms, plan_id) WHERE next_at_ms IS NOT NULL;
  CREATE INDEX plans_wall_clock ON plans (schedule_zone, plan_id) WHERE schedule_zone IS NOT NULL;
  CREATE INDEX plans_directory ON plans (vault_instance, created_at DESC, plan_id DESC) WHERE state <> 'retired';
  CREATE INDEX plans_source ON plans (vault_instance, source_plugin, created_at DESC, plan_id DESC) WHERE state <> 'retired';
  CREATE INDEX plans_object ON plans (vault_instance, object_kind, object_id, created_at DESC, plan_id DESC) WHERE state <> 'retired';
  CREATE INDEX plans_reminder_task ON plans (vault_instance, reminder_task_id, created_at DESC, plan_id DESC) WHERE reminder_task_id IS NOT NULL;
  CREATE INDEX plans_retired_object ON plans (vault_instance, source_plugin, object_kind, object_id, owner_scope, owner_machine) WHERE state = 'retired' AND management_kind = 'builtin';
  CREATE INDEX plans_kind ON plans (vault_instance, management_kind, created_at DESC, plan_id DESC) WHERE state <> 'retired';
  CREATE INDEX plans_action ON plans (vault_instance, action_id, created_at DESC, plan_id DESC) WHERE state <> 'retired';
  CREATE INDEX plans_state ON plans (vault_instance, state, created_at DESC, plan_id DESC) WHERE state <> 'retired';

  CREATE TABLE occurrences (
    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
    occurrence_id TEXT NOT NULL UNIQUE,
    plan_id TEXT NOT NULL REFERENCES plans (plan_id),
    revision TEXT NOT NULL,
    slot_key TEXT,
    manual_key TEXT UNIQUE,
    at TEXT NOT NULL,
    phase TEXT NOT NULL CHECK (phase IN ('claimed', 'dispatched', 'acknowledged')),
    state TEXT NOT NULL CHECK (state IN ('waiting', 'running', 'completed', 'no-change', 'skipped', 'missed', 'cancelled', 'failed', 'unknown')),
    operation_ref TEXT NOT NULL,
    frozen_input TEXT NOT NULL,
    retry_at_ms INTEGER NOT NULL DEFAULT 0,
    coalesced INTEGER NOT NULL DEFAULT 0 CHECK (coalesced IN (0, 1)),
    payload TEXT NOT NULL,
    CHECK ((slot_key IS NULL) <> (manual_key IS NULL)),
    UNIQUE (plan_id, revision, slot_key)
  ) STRICT;
  CREATE INDEX occurrences_by_operation ON occurrences (operation_ref);
  CREATE INDEX occurrences_by_plan ON occurrences (plan_id, at DESC, occurrence_id DESC);
  CREATE INDEX occurrences_by_time ON occurrences (at DESC, occurrence_id DESC);
  CREATE INDEX occurrences_pending ON occurrences (retry_at_ms, sequence) WHERE state IN ('waiting', 'running', 'unknown');
  CREATE INDEX occurrences_plan_pending ON occurrences (plan_id, sequence) WHERE state IN ('waiting', 'running', 'unknown');
  CREATE UNIQUE INDEX occurrences_coalesced ON occurrences (plan_id) WHERE coalesced = 1 AND phase = 'claimed' AND state = 'waiting';

  CREATE TABLE effects (
    effect_id TEXT PRIMARY KEY NOT NULL,
    occurrence_id TEXT NOT NULL REFERENCES occurrences (occurrence_id),
    operation_ref TEXT NOT NULL,
    payload TEXT NOT NULL,
    UNIQUE (occurrence_id, operation_ref)
  ) STRICT;
  CREATE INDEX effects_by_occurrence ON effects (occurrence_id, effect_id);
  CREATE INDEX effects_by_operation ON effects (operation_ref, occurrence_id);

  CREATE TABLE activity_samples (
    sequence INTEGER PRIMARY KEY,
    plan_id TEXT NOT NULL REFERENCES plans(plan_id),
    revision TEXT NOT NULL,
    action_id TEXT NOT NULL,
    operation_ref TEXT NOT NULL UNIQUE,
    payload TEXT NOT NULL
  ) STRICT;
  CREATE INDEX activity_samples_by_plan ON activity_samples(plan_id, revision, sequence DESC);

  CREATE TABLE intents (
    principal TEXT NOT NULL,
    intent_id TEXT NOT NULL,
    request_digest TEXT NOT NULL,
    plan_id TEXT NOT NULL REFERENCES plans (plan_id),
    result TEXT NOT NULL,
    PRIMARY KEY (principal, intent_id)
  ) WITHOUT ROWID, STRICT;
  PRAGMA application_id = ${applicationId};
  PRAGMA user_version = ${schemaVersion};
`;

function storageError(reason: string, retryable = false): HuhuError {
  return new HuhuError("INTERNAL", "自动化计划库不可用", { details: { reason }, retryable });
}

function sqliteFailure(error: unknown): HuhuError {
  if (error instanceof HuhuError) return error;
  const failure = error as { code?: string; errcode?: number };
  if (failure.code === "ENOSPC" || (failure.errcode !== undefined && (failure.errcode & 0xff) === 13))
    return storageError("disk-full");
  if (failure.code === "EBUSY") return storageError("busy", true);
  if (failure.errcode === 776) return storageError("hot-journal");
  if (failure.errcode !== undefined) {
    const primary = failure.errcode & 0xff;
    if (primary === 5 || primary === 6) return storageError("busy", true);
    if (primary === 11 || primary === 26) return storageError("corrupt");
    if (primary === 3 || primary === 8 || primary === 14) return storageError("unreadable");
  }
  if (failure.code === "EACCES" || failure.code === "EPERM") return storageError("unreadable");
  return storageError("invalid-database");
}

function checkHeader(file: string): void {
  const header = Buffer.alloc(100);
  const fd = openSync(file, "r");
  try {
    if (
      readSync(fd, header, 0, header.length, 0) !== header.length ||
      header.toString("ascii", 0, 16) !== "SQLite format 3\0"
    ) {
      throw storageError("corrupt");
    }
    // Detect WAL before SQLite has a chance to open or create its shared-memory file.
    if (header[18] === 2 || header[19] === 2) throw storageError("wal-format");
    if (header[18] !== 1 || header[19] !== 1) throw storageError("invalid-database");
  } finally {
    closeSync(fd);
  }
}

function transaction<T>(database: DatabaseSync, write: boolean, run: (database: DatabaseSync) => T): T {
  database.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
  try {
    const result = run(database);
    database.exec("COMMIT");
    return result;
  } catch (error) {
    if (database.isTransaction) database.exec("ROLLBACK");
    throw error;
  }
}

// 事务仅同步使用 get/all/run，不跨 await 保留游标。限制动态 SQL 的驻留数量。
class PlanConnection extends DatabaseSync {
  private readonly statements = new Map<string, StatementSync>();

  override prepare(...args: Parameters<DatabaseSync["prepare"]>): StatementSync {
    if (args.length !== 1) return super.prepare(...args);
    const [sql] = args;
    const previous = this.statements.get(sql);
    if (previous) return previous;
    const statement = super.prepare(sql);
    if (this.statements.size >= 128) this.statements.delete(this.statements.keys().next().value!);
    this.statements.set(sql, statement);
    return statement;
  }

  override close() {
    this.statements.clear();
    super.close();
  }
}

/** The plan manager and scheduler share this connection. Transaction callbacks are synchronous. */
export class PlanDatabase {
  readonly readOnly: boolean;
  private database?: DatabaseSync;
  private closed = false;

  constructor(
    private readonly files: VaultFiles,
    private readonly domainBlocked: (payload: string) => boolean,
    private readonly observer?: { instance: string; vaultId: string; publish(change: PlanChange): void },
  ) {
    this.readOnly = files.readOnly;
  }

  private open(create: boolean): DatabaseSync | undefined {
    if (this.closed) throw errors.engineClosing();
    if (this.database) return this.database;

    // Resolve against the original Vault. Scratch state never owns the journal.
    for (const directory of [".huhu", ".huhu/automations"]) {
      const entry = lstatSync(this.files.abs(directory), { throwIfNoEntry: false });
      if (entry && !entry.isDirectory()) throw storageError("invalid-directory");
    }
    const file = this.files.abs(AUTOMATION_DATABASE_PATH);
    const entry = lstatSync(file, { throwIfNoEntry: false });
    if (entry && !entry.isFile()) throw storageError("invalid-file");
    for (const suffix of ["-journal", "-wal", "-shm"]) {
      const sidecar = lstatSync(file + suffix, { throwIfNoEntry: false });
      if (sidecar && !sidecar.isFile()) throw storageError("invalid-file");
      if (sidecar && (suffix !== "-journal" || !entry))
        throw storageError(suffix === "-journal" ? "missing-main-file" : "wal-format");
    }
    if (!entry && !create) return undefined;
    if (entry) checkHeader(file);
    else mkdirSync(path.dirname(file), { recursive: true });

    const database = new PlanConnection(file, { readOnly: this.readOnly });
    try {
      const mode = database.prepare(this.readOnly ? "PRAGMA journal_mode" : "PRAGMA journal_mode=DELETE").get()?.[
        "journal_mode"
      ];
      if (mode !== "delete") throw storageError("journal-mode");
      if (!entry) transaction(database, true, (db) => db.exec(schema));
      if (
        database.prepare("PRAGMA application_id").get()?.["application_id"] !== applicationId ||
        database.prepare("PRAGMA user_version").get()?.["user_version"] !== schemaVersion
      ) {
        throw storageError("invalid-schema");
      }
      database.function("plan_domain_blocked", { directOnly: true }, (payload) =>
        Number(this.domainBlocked(String(payload))),
      );
      if (this.observer && !this.readOnly) observePlanWrites(database);
      this.database = database;
      return database;
    } catch (error) {
      database.close();
      throw error;
    }
  }

  read<T>(run: (database: DatabaseSync) => T): T | undefined {
    try {
      const database = this.open(false);
      return database && transaction(database, false, run);
    } catch (error) {
      throw sqliteFailure(error);
    }
  }

  write<T>(run: (database: DatabaseSync) => T): T {
    if (this.readOnly) throw errors.readOnlyVault();
    const observer = this.observer;
    let changes: PlanChange[] = [];
    let result: T;
    try {
      result = transaction(this.open(true)!, true, (db) => {
        const value = run(db);
        if (observer) changes = drainPlanChanges(db, observer.instance, observer.vaultId);
        return value;
      });
    } catch (error) {
      throw sqliteFailure(error);
    }
    for (const change of changes) observer?.publish(change);
    return result;
  }

  close(): void {
    this.closed = true;
    this.database?.close();
    delete this.database;
  }
}
