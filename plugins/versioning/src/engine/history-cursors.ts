import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { errors } from "@huhu/contracts";
import type { ShadowPosition } from "./shadow-history-reader.js";

export type HistorySource = "edit" | "restore" | "checkpoint" | "sync" | "external";

export interface HistoryEntry {
  id: string;
  at: string;
  source: HistorySource;
  title: string | null;
  path: string;
  /** 改名前的路径（该版本记录时文件所在路径）。 */
  size: number;
}

export interface HistoryPage {
  entries: HistoryEntry[];
  next: string | null;
  snapshot: string;
}

export interface HistoryPageOptions {
  owner: string;
  cursor?: string;
  anchor?: string;
  signal?: AbortSignal;
  check?: () => void;
  visible?: (entry: HistoryEntry) => boolean;
}

type HistoryPagePosition = { kind: "shadow"; position: ShadowPosition } | { kind: "managed"; offset: number };
type HistoryPageCursor = {
  owner: string;
  path: string;
  snapshot: string;
  position: HistoryPagePosition;
  anchor: string | null;
  expires: number;
};

export const MAX_HISTORY_WINDOWS = 8;
const MAX_HISTORY_CURSORS = 128;
const HISTORY_CURSOR_TTL = 5 * 60_000;
export const historyOid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
export const stalePage = () => errors.versionConflict("文件历史已变化，请重新读取时间线。");
export const historyStamp = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export class HistoryCursors {
  private readonly historyCursors = new Map<string, HistoryPageCursor>();
  get(id: string, path: string, owner: string): HistoryPageCursor {
    const cursor = this.historyCursors.get(id);
    if (!cursor || cursor.expires <= Date.now() || cursor.path !== path || cursor.owner !== owner) throw stalePage();
    return cursor;
  }

  issue(cursor: Omit<HistoryPageCursor, "expires">): string {
    const now = Date.now();
    for (const [id, previous] of this.historyCursors) {
      if (previous.expires <= now) this.historyCursors.delete(id);
      else if (
        previous.owner === cursor.owner &&
        previous.path === cursor.path &&
        previous.snapshot === cursor.snapshot &&
        previous.anchor === cursor.anchor &&
        JSON.stringify(previous.position) === JSON.stringify(cursor.position)
      )
        return id;
    }
    while (this.historyCursors.size >= MAX_HISTORY_CURSORS) {
      this.historyCursors.delete(this.historyCursors.keys().next().value!);
    }
    const id = randomUUID();
    this.historyCursors.set(id, { ...cursor, expires: now + HISTORY_CURSOR_TTL });
    return id;
  }
}
