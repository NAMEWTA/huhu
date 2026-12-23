import { encodeKnowledgeRef } from "@huhu/contracts";
import { expect, test } from "vitest";
import { bindKnowledgeResources, KnowledgeAccessGate } from "../src/knowledge-access.js";

test("browser package receipts keep external destinations without admitting document paths", () => {
  const gate = new KnowledgeAccessGate(
    import.meta.dirname,
    () => ({ active: true, available: true, roots: ["Wiki"], paths: [], grants: [] }),
    () => [],
  );
  const project = (name: string, receipt: object) =>
    gate.project({ caller: "web", subject: "fixture" }, name, bindKnowledgeResources(name, {}, true), receipt);
  const saved = { path: "/exports/server.zip" };
  const restored = { targetDir: "/restored/vault" };
  expect(project("vault.browserPackage.save", saved)).toEqual(saved);
  expect(project("vault.browserPackage.restore", restored)).toEqual(restored);
  expect(() => project("vault.browserPackage.save", { ...saved, notePath: "Wiki/hidden.md" })).toThrow();
  expect(() => project("vault.browserPackage.restore", { ...restored, path: "Wiki/hidden.md" })).toThrow();
  expect(() => project("notes.read", saved)).toThrow();
});

test("supplement bindings use the snapshot purpose for pages and independent evidence authority for proof", () => {
  const supplement = { snapshotId: "snap-example", purpose: "export", policyEpoch: 3, deletionEpoch: 2 };
  expect(bindKnowledgeResources("knowledge.search", { supplement })?.purpose).toBe("export");
  expect(bindKnowledgeResources("knowledge.search", { view: "memory", reviewOnly: true })?.purpose).toBe("recall");
  for (const kind of ["wiki", "memory", "source", "evidence"] as const) {
    const id = { wiki: "wiki-example", memory: "mem-example", source: "src-example", evidence: "evd-example" }[kind];
    const ref = encodeKnowledgeRef({ kind, id, revision: "r1" });
    const read = { ref, supplement: { ...supplement, queryId: "query-example" } };
    expect(bindKnowledgeResources("knowledge.read", read)?.purpose).toBe(
      kind === "evidence" || kind === "source" ? "evidence" : "export",
    );
    expect(bindKnowledgeResources("knowledge.read", { ref })?.purpose).toBe(
      kind === "evidence" ? "evidence" : "recall",
    );
  }
});
