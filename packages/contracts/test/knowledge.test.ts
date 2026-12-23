import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  decodeKnowledgeRef,
  encodeKnowledgeRef,
  KNOWLEDGE_CAPABILITY_CONTRACTS,
  KNOWLEDGE_LIMITS,
  KINDS,
  KnowledgeCoverage,
  KnowledgeError,
  KnowledgeReadInput,
  KnowledgeRef,
  KnowledgeSearchInput,
  KnowledgeSourceCoverage,
  KnowledgeTime,
} from "../src/index.js";

describe("knowledge reference", () => {
  it.each([
    ["source", "note-example01"],
    ["source", "src-example01"],
    ["wiki", "wiki-example01"],
    ["memory", "mem-example01"],
    ["evidence", "evd-example01"],
  ] as const)("pins %s %s and its optional fragment", (kind, id) => {
    for (const parts of [
      { kind, id, revision: "r12" },
      { kind, id, revision: "r12", fragmentId: "frag-example01" },
    ]) {
      const ref = encodeKnowledgeRef(parts);
      expect(ref).toBe(
        `huhu://knowledge/${kind}/${id}?revision=r12${"fragmentId" in parts ? "#fragment=frag-example01" : ""}`,
      );
      expect(decodeKnowledgeRef(ref)).toEqual(parts);
      expect(KnowledgeReadInput.parse({ ref }).ref).toBe(ref);
    }
  });

  it.each([
    "huhu://knowledge/source/note-example01",
    "huhu://knowledge/source/note-example01?revision=r1&revision=r2",
    "huhu://knowledge/source/note-example01?revision=r1#fragment=../../file",
    "huhu://knowledge/source/%6eote-example01?revision=r1",
    "huhu://knowledge/wiki/../note-example01?revision=r1",
    "huhu://other/source/note-example01?revision=r1",
  ])("rejects noncanonical reference %s", (ref) => {
    expect(KnowledgeRef.safeParse(ref).success).toBe(false);
    expect(() => decodeKnowledgeRef(ref)).toThrow();
  });
});

describe("knowledge capabilities", () => {
  it("requires a complete snapshot binding for automatic selection and a query for pinned reads", () => {
    const supplement = { snapshotId: "snap-example01", purpose: "export", policyEpoch: 2, deletionEpoch: 1 };
    const query = { query: "项目", limit: 5, supplement };
    expect(KnowledgeSearchInput.parse(query)).toMatchObject(query);
    for (const patch of [
      { view: "raw" },
      { view: "memory", reviewOnly: true },
      { limit: 6 },
      { cursor: "next" },
      { freshness: "allow_stale" },
      { supplement: { ...supplement, purpose: undefined } },
      { supplement: { ...supplement, subject: "desktop" } },
      { supplement: { ...supplement, deletionEpoch: undefined } },
    ]) {
      expect(KnowledgeSearchInput.safeParse({ ...query, ...patch }).success).toBe(false);
    }
    const ref = encodeKnowledgeRef({ kind: "memory", id: "mem-example01", revision: "r1" });
    const read = { ref, supplement: { ...supplement, queryId: "query-example01" } };
    expect(KnowledgeReadInput.parse(read)).toMatchObject(read);
    for (const patch of [
      { supplement },
      { ref: decodeKnowledgeRef(ref) },
      { freshness: "allow_stale" },
      { cursor: "next" },
    ]) {
      expect(KnowledgeReadInput.safeParse({ ...read, ...patch }).success).toBe(false);
    }
  });

  it("converts every request and response schema for discovery with distinct MCP names", () => {
    const names = Object.keys(KNOWLEDGE_CAPABILITY_CONTRACTS);
    expect(names).toHaveLength(42);
    expect(names).not.toContain("knowledge.index.status");
    expect(names).not.toContain("knowledge.index.rebuild");
    expect(new Set(names.map((name) => name.replaceAll(".", "_"))).size).toBe(names.length);
    for (const { input, output } of Object.values(KNOWLEDGE_CAPABILITY_CONTRACTS)) {
      expect(z.toJSONSchema(input, { io: "input" })).toHaveProperty("$schema");
      expect(z.toJSONSchema(output, { io: "output" })).toHaveProperty("$schema");
    }
  });

  it("binds job reads to a plan and rejects caller-supplied occurrence facts", () => {
    const jobs = KNOWLEDGE_CAPABILITY_CONTRACTS;
    const planId = "plan-fixture";
    const jobId = "50f88246-bac4-4c4c-aa7c-b21dff50299a";
    expect(jobs["knowledge.jobs.plan"].input.parse({ stage: "consolidate" })).toEqual({ stage: "consolidate" });
    expect(jobs["knowledge.jobs.list"].input.parse({ planId })).toMatchObject({ planId });
    expect(jobs["knowledge.jobs.read"].input.parse({ planId, jobId })).toEqual({ planId, jobId });
    for (const extra of [
      { planId },
      { trigger: "manual" },
      { lastSuccessfulAt: null },
      { completedAt: null },
      { batchId: "0".repeat(64) },
    ]) {
      expect(jobs["knowledge.jobs.run"].input.safeParse({ stage: "consolidate", ...extra }).success).toBe(false);
    }
  });

  it("defaults to current auto results and rejects request-supplied authority and intent", () => {
    expect(KnowledgeSearchInput.parse({ query: "答复风格" })).toEqual({
      query: "答复风格",
      view: "auto",
      freshness: "required",
      limit: KNOWLEDGE_LIMITS.queryResults,
    });
    expect(KnowledgeSearchInput.safeParse({ query: "x", principal: "owner" }).success).toBe(false);
    expect(KnowledgeSearchInput.safeParse({ query: "x", limit: 21 }).success).toBe(false);
    expect(KNOWLEDGE_CAPABILITY_CONTRACTS["wiki.compile"].input.safeParse({ intentKey: "claim" }).success).toBe(false);
    expect(
      KNOWLEDGE_CAPABILITY_CONTRACTS["knowledge.sources.configure"].input.safeParse({
        sourceId: "src-example01",
        expectedRevision: "r1",
        permissions: { recall: true },
        path: "/tmp/other",
      }).success,
    ).toBe(false);
  });

  it("keeps coverage, valid time, and domain errors explicit", () => {
    expect(KnowledgeCoverage.safeParse({ state: "partial", gaps: [] }).success).toBe(false);
    expect(
      KnowledgeSourceCoverage.safeParse({
        state: "partially-parsed",
        indexedByName: true,
        parserVersion: "pdf-1",
        covered: [{ kind: "page", page: 1 }],
        missing: [{ anchor: { kind: "page", page: 2 }, reason: "OCR unavailable" }],
      }).success,
    ).toBe(true);
    const time = {
      validFrom: "2026-10-01T00:00:00Z",
      validTo: "2026-11-01T00:00:00Z",
      recordedAt: "2026-12-01T00:00:00Z",
    };
    expect(KnowledgeTime.safeParse(time).success).toBe(true);
    expect(KnowledgeTime.safeParse({ ...time, validTo: time.validFrom }).success).toBe(false);
    expect(
      KnowledgeError.safeParse({
        code: "NOT_FOUND",
        message: "确切版本不可用",
        retryable: false,
        details: { reason: "REVISION_UNAVAILABLE" },
      }).success,
    ).toBe(true);
  });
});

it("keeps memory and Wiki in one root and accepts only typed provenance and user annotations", () => {
  expect(KINDS.memory.dir).toBe(KINDS.wiki.dir);
  expect(KINDS.memory.nested).toBe(true);
  const source = encodeKnowledgeRef({ kind: "source", id: "src-example01", revision: "r1" });
  const page = {
    huhu: { kind: "memory", id: "mem-example01", schema: 1 },
    title: "开发环境",
    tags: ["本机"],
    aliases: ["环境"],
    memory: { type: "decision", scope: { projectId: "p" }, condition: "测试时", sources: [source] },
  };
  const parse = KINDS.memory.schema.safeParse;
  expect(parse(page).success).toBe(true);
  for (const changes of [
    { sources: ["example.md"] },
    { confirmed: true },
    { locked: false },
    { permissions: { export: true } },
  ]) {
    expect(parse({ ...page, memory: { ...page.memory, ...changes } }).success).toBe(false);
  }
  expect(parse({ ...page, confirmed: true }).success).toBe(false);
});
