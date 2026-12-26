import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { expect, test } from "vitest";

function parsed(file: string) {
  const name = fileURLToPath(new URL("../src/ui/" + file, import.meta.url));
  return ts.createSourceFile(
    name,
    readFileSync(name, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
}
function imports(file: string) {
  return parsed(file).statements.flatMap((s) =>
    ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier) ? [s.moduleSpecifier.text] : [],
  );
}
test("memory list, manual capture, individual review, batch review and evidence have separate state owners", () => {
  const entry = parsed("KnowledgeMemory.tsx");
  const panelImports = imports("KnowledgeMemory.tsx");
  expect(panelImports).toEqual(
    expect.arrayContaining(["./KnowledgeMemoryDetails.js", "./KnowledgeMemoryTableReview.js", "@huhu/ui/data-table"]),
  );
  const declarations = entry.statements.filter(ts.isFunctionDeclaration).map((s) => s.name?.text);
  expect(declarations).not.toContain("MemoryDetails");
  expect(declarations).not.toContain("BatchReview");
  expect(
    entry.statements.some(
      (s) =>
        ts.isExportDeclaration(s) &&
        s.moduleSpecifier &&
        ts.isStringLiteral(s.moduleSpecifier) &&
        s.moduleSpecifier.text === "./RememberMemory.js",
    ),
  ).toBe(false);
  const entries = parsed("knowledge-view-assets.ts");
  const lazy = new Set<string>();
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const target = node.arguments[0];
      if (target && ts.isStringLiteral(target)) lazy.add(target.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(entries);
  for (const name of ["KnowledgeMemory", "RememberMemory", "KnowledgeJobs", "VaultTextIndex"]) {
    expect(lazy.has("./" + name + ".js")).toBe(true);
  }
  const capture = imports("RememberMemory.tsx");
  expect(capture).toContain("@huhu/ui/date-controls");
  for (const file of [
    "RememberMemory.tsx",
    "KnowledgeMemoryDetails.tsx",
    "KnowledgeMemoryTableReview.tsx",
    "KnowledgeMemoryEvidence.tsx",
  ]) {
    const direct = imports(file);
    expect(direct).not.toContain("./KnowledgeMemory.js");
    expect(direct).not.toContain("@huhu/ui/data-table");
  }
  expect(imports("KnowledgeMemoryDetails.tsx")).toContain("./KnowledgeMemoryEvidence.js");
  expect(imports("knowledge-memory-view-model.ts").every((s) => s === "@huhu/contracts")).toBe(true);
});
