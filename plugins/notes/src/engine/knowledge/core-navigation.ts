import { KnowledgeRef, decodeKnowledgeRef } from "@huhu/contracts";

export function coreIndexText(refs: readonly KnowledgeRef[]) {
  return "# 核心记忆\n\n" + refs.map((ref) => "- <" + ref + ">").join("\n") + "\n";
}

export function isCoreIndex(path: string, root: string) {
  return path.startsWith(root + "/") && /^wiki-[a-f0-9]{24}\/MEMORY\.md$/.test(path.slice(root.length + 1));
}

export function pruneCoreReferences(text: string, denied: ReadonlySet<string>) {
  return text
    .split(/(?<=\n)/u)
    .filter((line) => {
      const target = /^- <([^<>]+)>[\t ]*\r?\n?$/u.exec(line)?.[1];
      const ref = KnowledgeRef.safeParse(target);
      if (!ref.success) return true;
      const { kind, id } = decodeKnowledgeRef(ref.data);
      return kind !== "memory" || !denied.has(id);
    })
    .join("");
}
