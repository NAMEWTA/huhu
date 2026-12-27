import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildLintScope, exerciseLint } from "./fixtures/editor-lint-graph.mjs";

const root = resolve(import.meta.dirname, "../../..");
const scratch = mkdtempSync(join(tmpdir(), "huhu-editor-lint-test-"));
const schemas = ["ajv", "ajv-formats"];
let renderer: Awaited<ReturnType<typeof buildLintScope>>;
beforeAll(async () => {
  renderer = await buildLintScope(root, join(scratch, "renderer"));
}, 30000);
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

describe("local editor validation uses only the selected real engines", () => {
  it("keeps hosted rich editing free of lint metadata until a configuration is available", async () => {
    const hosted = await buildLintScope(root, join(scratch, "hosted"), "hosted");
    const { data, stages } = exerciseLint(hosted, "hosted");
    expect(data.disabled).toBeNull();
    expect(data.requests).toBe(0);
    expect(data.counts.links.warningCount).toBe(1);
    expect(stages[1].metadata).toEqual([]);
    expect(stages[1].files).toEqual(stages[0].files);
    expect(data.unavailable).toBeNull();
    expect(data.invalid).toBeNull();
    expect(data.retried.plugins.frontmatter.schemas[0].schema.required).toEqual(["age"]);
    expect(data.total).toBe(3);
    expect(data.writes).toEqual({ original: 3, next: 0, fallback: 0 });
    expect(stages[2].metadata).toEqual([
      "applies-to.ts",
      "config-schemas.ts",
      "okf-frontmatter/schemas.ts",
      "plugin-definitions.ts",
    ]);
    expect(stages[2].engines).toEqual([]);
  }, 30000);

  it("keeps ordinary source editing and synchronous property metadata independent of all three validators", () => {
    const { data, stages } = exerciseLint(renderer, "ordinary");
    expect(data.defaults).toEqual([
      ["markdownlint", false, false],
      ["frontmatter", false, true],
      ["okf", false, true],
    ]);
    expect(data.governing).toHaveLength(1);
    expect(data.governing[0].schema.required).toEqual(["age"]);
    expect(data.only).toBe(false);
    expect(data.fields).toEqual({
      age: { type: "number", required: true },
      status: { values: ["draft", "stable", "deprecated"], multi: false },
      markdownEnabled: false,
      inactive: null,
    });
    expect(data.rules).toContain("MD009");
    expect(data.disabled).toEqual([]);
    expect(data.globallyOff).toEqual([]);
    expect(stages[0].engines).toEqual([]);
    expect(stages[1].files).toEqual(stages[0].files);
  });
  const cases = [
    ["markdown", ["markdownlint"], ["MD009", "MD018", "MD041"]],
    ["front", schemas, ["required", "type"]],
    ["modern", schemas, ["required", "type"]],
    ["okf", schemas, ["frontmatter-required"]],
    ["all", [...schemas, "markdownlint"], ["MD009", "MD018", "MD041", "required", "type", "frontmatter-required"]],
  ] as const;
  it.each(cases)(
    "validates the first %s document, including precise fixes, then reuses its backend",
    (profile, engines, codes) => {
      const { data, stages } = exerciseLint(renderer, profile);
      expect(data.failures).toEqual([]);
      expect(data.diagnostics.map(({ code }: { code: string }) => code)).toEqual(codes);
      expect(data.again).toEqual(data.diagnostics);
      expect(stages[1].engines).toEqual([]);
      expect(stages[2].engines).toEqual(engines);
      expect(stages[3].files).toEqual(stages[2].files);
      if (profile === "markdown" || profile === "all") {
        expect(data.diagnostics[0]).toMatchObject({
          source: "markdownlint",
          severity: "warning",
          fixes: [{ range: { start: { line: 5, character: 4 }, end: { line: 5, character: 7 } }, newText: "" }],
        });
      }
      if (profile === "front" || profile === "modern") {
        expect(data.diagnostics[0]).toMatchObject({
          source: "frontmatter",
          frontmatterScope: "missing",
          frontmatterProperty: profile === "front" ? "age" : "priority",
        });
        expect(data.diagnostics[1].message).toContain(profile === "front" ? "number" : "boolean");
      }
    },
  );
  it("reports an unavailable selected backend and still runs subsequent configured validators", () => {
    const { data } = exerciseLint(renderer, "all", true);
    expect(data.failures).toEqual([
      {
        source: "markdownlint",
        phase: "lint",
        docName: "notes/probe.md",
        message: "test: selected validator unavailable",
      },
    ]);
    expect(data.diagnostics.map(({ source }: { source: string }) => source)).toEqual([
      "frontmatter",
      "frontmatter",
      "okf",
    ]);
  });
  it("retains the synchronous full API fix, without turning the public result into a Promise", async () => {
    const scope = await buildLintScope(root, join(scratch, "public"), true);
    const { data } = exerciseLint(scope, "sync");
    expect(data.fixed).toBe("---\nname: text\n---\n# Heading\n\nText\n");
  }, 30000);
});
