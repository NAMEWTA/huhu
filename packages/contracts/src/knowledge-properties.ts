const managedKeys = ["huhu", "memory"] as const;
const managedWikiKeys = ["huhu", "wiki"] as const;

/** A rendering and edit constraint. The knowledge policy owns authorization. */
export function managedKnowledgePropertyKeys(properties: Record<string, unknown>): readonly string[] {
  const identity = properties["huhu"];
  if (typeof identity !== "object" || identity === null || !("kind" in identity)) return [];
  if (identity.kind === "wiki") return managedWikiKeys;
  return identity.kind === "memory" ? managedKeys : [];
}
