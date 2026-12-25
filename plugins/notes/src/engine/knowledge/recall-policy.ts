import { HuhuError, decodeKnowledgeRef, errors, type KnowledgeCapabilityInput, type KnowledgeRefParts, type KnowledgeScope } from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import type { KnowledgeSnapshot } from "./publication.js";

export type Purpose = KnowledgeCapabilityInput<"knowledge.context.get">["purpose"];
export type Budget = KnowledgeCapabilityInput<"knowledge.search">["budget"];
export type Target = KnowledgeCapabilityInput<"knowledge.read">["ref"];
export type ContextRequest = KnowledgeCapabilityInput<"knowledge.context.get">;
export type Supplement = NonNullable<KnowledgeCapabilityInput<"knowledge.search">["supplement"]>;
export const desktopOwner = (ctx: CapabilityContext) => ctx.caller === "desktop" && (ctx.subject ?? ctx.caller) === "desktop";
export const known = () => errors.notFound("资料不存在或不可访问");
export const unavailable = () =>
  new HuhuError("NOT_FOUND", "找不到指定的来源修订", { details: { reason: "REVISION_UNAVAILABLE" } });

export function refParts(ref: Target): Omit<KnowledgeRefParts, "revision"> & { revision?: string | undefined } {
  return typeof ref === "string" ? decodeKnowledgeRef(ref) : ref;
}

export function owner(ctx: CapabilityContext) {
  return ctx.subject ?? ctx.caller;
}

export function epochs(view: KnowledgeSnapshot) {
  return { policyEpoch: view.publication?.policyEpoch ?? 0, deletionEpoch: view.publication?.deletionEpoch ?? 0 };
}

// One authorization projection per scan. The live guard is fetched again before issuing a result.
export function requestScope(ctx: CapabilityContext): CapabilityContext {
  const gate = ctx.currentKnowledge?.();
  return gate ? { ...ctx, currentKnowledge: () => gate } : ctx;
}

export function permitted(ctx: CapabilityContext, scope: KnowledgeScope, purpose: Purpose = "recall") {
  return ctx.caller === "desktop" || ctx.currentKnowledge?.().allowScope(scope, purpose) === true;
}
