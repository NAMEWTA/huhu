import { decodeKnowledgeRef, type KnowledgeCapabilityOutput, type KnowledgeReadItem } from "@huhu/contracts";

export type Result = KnowledgeCapabilityOutput<"knowledge.search">;

export type Details = KnowledgeCapabilityOutput<"knowledge.read">;

export type SourceList = KnowledgeCapabilityOutput<"knowledge.sources.list">;

export type Source = SourceList["sources"][number];

export const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function sourceFor(item: KnowledgeReadItem, sources: ReadonlyMap<string, Source>) {
  for (const ref of item.sourceRefs) {
    const source = sources.get(decodeKnowledgeRef(ref).id);
    if (source) return source;
  }
}

export function describeSource(source: Source | undefined, fallback: string) {
  if (source?.locator.kind === "session")
    return source.locator.session.machine + " · " + source.locator.session.provider;
  if (source?.locator.kind === "vault") return source.locator.path;
  return fallback;
}

export type ScopeFields = { projectId: string; userId: string; agentId: string; teamId: string };

export const scopeFields = { projectId: "项目", userId: "用户", agentId: "Agent", teamId: "团队" } satisfies Record<
  keyof ScopeFields,
  string
>;
