import { KnowledgeCandidateBatch, type KnowledgeRef } from "@huhu/contracts";
import { z } from "zod";
import { inspectEvidence } from "./evidence-filter.js";

export interface ExtractionMaterial {
  ref: KnowledgeRef;
  text: string;
  rootEvidenceIds: readonly string[];
}
type Candidate = z.infer<typeof KnowledgeCandidateBatch>["candidates"][number];

export function verifyCandidates(candidates: readonly Candidate[], material: readonly ExtractionMaterial[]) {
  const byRef = new Map(material.map((row) => [row.ref, row]));
  const accepted: { candidate: Candidate; rootEvidenceIds: string[] }[] = [];
  const rejected: ("unsafe-output" | "unsupported-quote")[] = [];
  for (const candidate of candidates) {
    if (
      [
        candidate.statement,
        candidate.subject,
        candidate.attribute,
        candidate.condition ?? "",
        ...candidate.evidence.map(({ quote }) => quote),
      ].some((text) => inspectEvidence(text).reason)
    ) {
      rejected.push("unsafe-output");
      continue;
    }
    const roots = new Set<string>();
    const supported = candidate.evidence.every(({ ref, quote }) => {
      const source = byRef.get(ref);
      const excerpt = quote.trim();
      if (!source || !excerpt || !source.text.includes(excerpt)) return false;
      for (const id of source.rootEvidenceIds) roots.add(id);
      return true;
    });
    if (!supported || !roots.size) {
      rejected.push("unsupported-quote");
      continue;
    }
    accepted.push({ candidate, rootEvidenceIds: [...roots].sort() });
  }
  return { accepted, rejected };
}
