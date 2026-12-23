import { KnowledgePassage, KnowledgeRef, errors, type KnowledgeCapabilityInput } from "@huhu/contracts";
import { z } from "zod";
import { createAnchor, refind, type Span } from "../comments/anchor.js";
import { bodyStart, resolveRange } from "../comments/service.js";
import { findAllPassages, markdownPassageText } from "../comments/passage-match.js";
import { safeEvidenceText } from "./evidence-filter.js";

const contextSize = 96;
export const rememberedPassage = KnowledgePassage.extend({ ref: KnowledgeRef, repeated: z.boolean() });
export type RememberedPassage = z.infer<typeof rememberedPassage>;
type Selection = NonNullable<KnowledgeCapabilityInput<"memory.remember">["sourceSelection"]>;

function capture(text: string, span: Span) {
  // Bound the original passed to the comment resolver so a repeated quote cannot expand its context past the limit.
  const from = Math.max(bodyStart(text), span.start - contextSize);
  const snippet = text.slice(from, span.end + contextSize);
  const { exact, prefix, suffix } = createAnchor(snippet, span.start - from, span.end - from, contextSize);
  return {
    start: span.start,
    end: span.end,
    exact,
    prefix: safeEvidenceText(prefix) ? prefix : "",
    suffix: safeEvidenceText(suffix) ? suffix : "",
  };
}

export function rememberPassage(text: string, input: Selection): RememberedPassage {
  const { start, end, ...context } = input;
  const quote = markdownPassageText(input.quote).trim();
  const from = bodyStart(text);
  const span =
    start !== undefined &&
    end !== undefined &&
    start >= from &&
    markdownPassageText(text.slice(start, end)).trim() === quote
      ? { start, end }
      : resolveRange(text, context);
  if (
    !quote ||
    span.start < bodyStart(text) ||
    span.end > text.length ||
    span.end - span.start > 8000 ||
    markdownPassageText(text.slice(span.start, span.end)).trim() !== quote ||
    !safeEvidenceText(text.slice(span.start, span.end))
  ) {
    throw errors.invalidInput("选区与已保存的正文不一致，请重新选择");
  }
  const anchor = capture(text, span);
  const repeated = findAllPassages(text.slice(bodyStart(text)), quote).length > 1;
  return { ...anchor, ref: input.ref, repeated };
}

export function locatePassage(text: string, anchor: RememberedPassage, sameRevision: boolean) {
  if (sameRevision && text.slice(anchor.start, anchor.end) === anchor.exact) {
    const { exact, prefix, suffix, start, end } = anchor;
    return { state: "located" as const, passage: { exact, prefix, suffix, start, end } };
  }
  const found = refind(text, anchor, bodyStart(text));
  if (
    found.status === "orphaned" ||
    found.rewritten ||
    markdownPassageText(text.slice(found.start, found.end)) !== markdownPassageText(anchor.exact) ||
    (anchor.repeated &&
      ((!anchor.prefix && !anchor.suffix) ||
        !text.slice(0, found.start).endsWith(anchor.prefix) ||
        !text.slice(found.end).startsWith(anchor.suffix)))
  ) {
    return { state: "unavailable" as const };
  }
  return { state: "located" as const, passage: capture(text, found) };
}
