import { KnowledgeRef, KnowledgeScope, type KnowledgeSource } from "@huhu/contracts";
import { z } from "zod";
import type { ExtractionMaterial } from "./admission.js";
import { knowledgeRecordStep, readKnowledgeRecord } from "./catalog.js";
import { scopeIdentity } from "./maintenance-policy.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import { KNOWLEDGE_DIR, type KnowledgeSnapshot } from "./publication.js";

// One receipt belongs to an evidence root, never to a pathname or the last page read.
// The source ref points at retained evidence. No transcript is duplicated here.
export const extractionPrefix = KNOWLEDGE_DIR + "/jobs/extraction/";
export const ExtractionReceipt = z.strictObject({
  scope: KnowledgeScope,
  session: z.string().nullable(),
  ref: KnowledgeRef,
  roots: z.array(z.string()).min(1),
  offset: z.int().positive(),
  complete: z.boolean(),
  fingerprint: z.string(),
  candidates: z.array(KnowledgeRef),
  updatedAt: z.iso.datetime(),
});
export type ExtractionReceipt = z.infer<typeof ExtractionReceipt>;

export function sessionIdentity(source: KnowledgeSource, vault: string) {
  if (source.locator.kind !== "session") return null;
  const { coreId, machine, provider, profileId, sessionId } = source.locator.session;
  if (!sessionId || !machine || !provider || !profileId || !coreId) return null;
  return hashKnowledgeBytes(
    JSON.stringify([vault, scopeIdentity(source.scope), coreId, machine, provider, profileId, sessionId]),
  );
}

export function extractionIdentity(source: KnowledgeSource, fragment: ExtractionMaterial, vault: string) {
  const roots = [...new Set(fragment.rootEvidenceIds)].sort();
  const key = hashKnowledgeBytes(
    JSON.stringify([vault, scopeIdentity(source.scope), roots, hashKnowledgeBytes(fragment.text)]),
  );
  return { roots, key, path: extractionPrefix + key + ".json" };
}

export function extractionWindow(
  view: KnowledgeSnapshot,
  source: KnowledgeSource,
  fragment: ExtractionMaterial,
  vault: string,
  remaining: number,
  limit: number,
) {
  const { roots, key, path } = extractionIdentity(source, fragment, vault);
  const prior = readKnowledgeRecord(view, path, ExtractionReceipt);
  if (prior?.data.complete) return;
  const start = prior?.data.offset ?? 0;
  let text = fragment.text.slice(start);
  if (Buffer.byteLength(text) > remaining) {
    // Do not cut a normal event just to fill the previous request.
    if (remaining < limit) return { blocked: true } as const;
    let length = 0;
    let bytes = 0;
    for (const character of text) {
      bytes += Buffer.byteLength(character);
      if (bytes > remaining) break;
      length += character.length;
    }
    if (!length) return { blocked: true } as const;
    text = text.slice(0, length);
  }
  const offset = start + text.length;
  const complete = offset === fragment.text.length;
  return {
    blocked: false,
    ref: fragment.ref,
    key,
    text,
    complete,
    write(refs: KnowledgeRef[], result: string) {
      const data: ExtractionReceipt = {
        scope: source.scope,
        session: sessionIdentity(source, vault),
        ref: fragment.ref,
        roots,
        offset,
        complete,
        fingerprint: hashKnowledgeBytes(JSON.stringify([prior?.data.fingerprint, start, offset, result])),
        candidates: [...new Set([...(prior?.data.candidates ?? []), ...refs])],
        updatedAt: new Date().toISOString(),
      };
      return knowledgeRecordStep(path, ExtractionReceipt.parse(data), prior?.version ?? null);
    },
  } as const;
}
