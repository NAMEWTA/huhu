const managedKeys = ["huhu", "memory"] as const;

/** A rendering and edit constraint. The knowledge policy owns authorization. */
export function managedKnowledgePropertyKeys(properties: Record<string, unknown>): readonly string[] {
  const identity = properties["huhu"];
  if (typeof identity !== "object" || identity === null || !("kind" in identity)) return [];
  return identity.kind === "memory" || identity.kind === "wiki" ? managedKeys : [];
}
