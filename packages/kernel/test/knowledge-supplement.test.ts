import { encodeKnowledgeRef } from "@huhu/contracts";
import { expect, test } from "vitest";
import { bindKnowledgeResources } from "../src/knowledge-access.js";

test("supplement bindings use the snapshot purpose for pages and independent evidence authority for proof", () => {
  const supplement = { snapshotId: "snap-example", purpose: "export", policyEpoch: 3, deletionEpoch: 2 };
  expect(bindKnowledgeResources("knowledge.search", { supplement })?.purpose).toBe("export");
  expect(bindKnowledgeResources("knowledge.search", { view: "memory", reviewOnly: true })?.purpose).toBe("recall");
  for (const kind of ["wiki", "memory", "source", "evidence"] as const) {
    const id = { wiki: "wiki-example", memory: "mem-example", source: "src-example", evidence: "evd-example" }[kind];
    const ref = encodeKnowledgeRef({ kind, id, revision: "r1" });
    const read = { ref, supplement: { ...supplement, queryId: "query-example" } };
    expect(bindKnowledgeResources("knowledge.read", read)?.purpose).toBe(kind === "evidence" || kind === "source" ? "evidence" : "export");
    expect(bindKnowledgeResources("knowledge.read", { ref })?.purpose).toBe(kind === "evidence" ? "evidence" : "recall");
  }
});
