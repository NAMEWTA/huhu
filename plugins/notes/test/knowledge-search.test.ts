import { encodeKnowledgeRef, type KnowledgeReadItem } from "@huhu/contracts";
import { expect, test } from "vitest";
import { rankKnowledge, type SearchDocument } from "../src/engine/knowledge/search.js";

function document(n: number, roots: string[] = [], projectId = "project-a"): SearchDocument {
  const id = "mem-" + String(n).padStart(6, "0");
  const revision = "r1";
  const item: KnowledgeReadItem = {
    id, revision, ref: encodeKnowledgeRef({ kind: "memory", id, revision }),
    title: "港口手册 " + n, path: "memories/" + id + ".md", corpus: "memory", contentKind: "memory",
    sourceRefs: [], evidence: [], claimIds: [], rootEvidenceIds: roots, evidenceStatus: "none",
    trust: { status: "active", origin: "owner", confirmed: true, epistemic: "explicit", independentRoots: roots.length },
    time: { recordedAt: "2026-12-12T00:00:00Z", validFrom: null, validTo: null },
    applicability: { scope: { projectId } }, coverage: { state: "complete" },
    freshness: { state: "current", checkedAt: null, manifestRevision: null, processedThrough: null },
  };
  return { item, body: "铜湾码头\n\n## 人工记录\n\n夜间接驳", tags: "" };
}

const rank = (docs: SearchDocument[], query = "銅灣") => rankKnowledge(docs, query, query === "*", Infinity, true).hits;

test("exact titles, aliases, identifiers and paths can select page 201 before local comparison", () => {
  const docs = Array.from({ length: 205 }, (_, n) => document(n + 1));
  const target = docs[200]!;
  target.aliases = ["銅灣"];
  target.tags = "深水航道";
  target.links = [docs[0]!.item.title];
  docs[0]!.links = [target.item.title];
  for (const query of ["铜湾", target.item.id, target.item.path!, target.item.title]) {
    expect(rank(docs, query)[0]).toMatchObject({ item: { ref: target.item.ref }, lanes: expect.arrayContaining(["exact"]) });
  }
  expect(rank(docs, "深水航道")).toMatchObject([{ item: { ref: target.item.ref }, lanes: ["fts"] }]);
  const ids = (rows: SearchDocument[]) => rank(rows, "夜間接駁").map(({ item }) => item.id);
  expect(ids(docs)).toEqual(docs.map(({ item }) => item.id));
  expect(ids([...docs].reverse())).toEqual(ids(docs));
  expect(rank(docs, "*")).toHaveLength(205);
});

test("same page and identical roots collapse, but partial, disputed, unrooted and cross-scope claims remain", () => {
  const first = document(1, ["a", "b"]);
  const corrected = { ...document(2, ["b", "a"]), preferred: true };
  const disputed = document(3, ["a", "b"]);
  disputed.item.trust.epistemic = "disputed";
  const others = [disputed, document(4, ["a"]), document(5), document(6), document(7, ["a", "b"], "project-b")];
  const rows = [first, first, corrected, ...others];
  expect(rank(rows).map(({ item }) => item.id)).toEqual([corrected, ...others].map(({ item }) => item.id));
  expect(rank(rows, "*").map(({ item }) => item.id)).toEqual([first, corrected, ...others].map(({ item }) => item.id));
});
