import { decodeKnowledgeRef, type KnowledgeRef } from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import { z } from "zod";
import { knowledgeRecordStep, readKnowledgeRecord } from "./catalog.js";
import type { KnowledgeMemory, MemoryRecord } from "./memory.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { KNOWLEDGE_DIR, type KnowledgeSnapshot } from "./publication.js";

const prefix = KNOWLEDGE_DIR + "/records/use-receipts/";
const receipt = z.strictObject({
  memoryId: z.string(),
  revision: z.string(),
  content: z.string(),
  session: z.string(),
  at: z.iso.datetime(),
});

function contentIdentity(row: MemoryRecord) {
  return hashKnowledgeBytes(
    JSON.stringify([row.statement, row.type, row.scope, row.condition, row.validFrom, row.validTo]),
  );
}

export function memoryUseWrites(
  view: KnowledgeSnapshot,
  memory: Pick<KnowledgeMemory, "get">,
  ctx: CapabilityContext,
  refs: readonly KnowledgeRef[],
  at: string,
) {
  const session = hashKnowledgeBytes(
    JSON.stringify([ctx.session?.credentialId ?? ctx.subject ?? ctx.caller, ctx.session?.clientSessionId ?? null]),
  );
  return [...new Set(refs)].flatMap((ref) => {
    const target = decodeKnowledgeRef(ref);
    if (target.kind !== "memory") return [];
    const row = memory.get(view, target.id);
    if (!row || row.revision !== target.revision || row.status !== "active") return [];
    const content = contentIdentity(row);
    const path = prefix + row.id + "/" + at.slice(0, 10) + "-" + session + "-" + content + ".json";
    if (view.read(path)) return [];
    return [knowledgeRecordStep(path, { memoryId: row.id, revision: row.revision, content, session, at }, null)];
  });
}

export function memoryUse(view: KnowledgeSnapshot, row: MemoryRecord, now: number) {
  const content = contentIdentity(row);
  const sessions = new Set<string>();
  let last = 0;
  const monthAgo = now - 30 * 86_400_000;
  for (const path of view.entries(prefix + row.id + "/")) {
    const value = readKnowledgeRecord(view, path, receipt)?.data;
    if (!value || value.content !== content) continue;
    const at = Date.parse(value.at);
    last = Math.max(last, at);
    if (at >= monthAgo && at <= now) sessions.add(value.session);
  }
  return { recentSessions: sessions.size, last };
}
