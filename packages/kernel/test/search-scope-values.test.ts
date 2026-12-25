import type { KnowledgeScope } from "@huhu/contracts";
import { expect, test } from "vitest";
import { KnowledgeAccessGate } from "../src/knowledge-access.js";

test("实时范围等价保留双向扩展字段、即时修改和用途", () => {
  const reader = { caller: "cli", subject: "test-reader" };
  const grant: KnowledgeScope & { region?: string } = { scopeId: "scope-fixture", teamId: "blue" };
  const candidate: typeof grant = { ...grant };
  const gate = new KnowledgeAccessGate(
    ".",
    () => ({
      active: true,
      available: true,
      roots: [],
      paths: [],
      grants: [{ subject: reader.subject, scope: grant, purposes: ["recall"] }],
    }),
    () => ["scope-fixture"],
  );
  const access = gate.guard(reader);
  expect(access.allowScope(candidate)).toBe(true);
  candidate.region = "north";
  expect(access.allowScope(candidate)).toBe(false);
  grant.region = "north";
  expect(access.allowScope(candidate)).toBe(true);
  delete candidate.region;
  expect(access.allowScope(candidate)).toBe(false);
  delete grant.region;
  grant.teamId = "red";
  expect(access.allowScope(candidate)).toBe(false);
  candidate.teamId = "red";
  expect(access.allowScope(candidate)).toBe(true);
  expect(access.allowScope(candidate, "export")).toBe(false);
});
