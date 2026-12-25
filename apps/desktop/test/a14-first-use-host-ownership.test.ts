import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { expect, test } from "vitest";

const directory = path.resolve(import.meta.dirname, "../../../tests/e2e/workflows");
const ordinary = [
  ["system-page-style-first-use", 1],
  ["notes-math-style-first-use", 2],
  ["notes-knowledge-view-first-use", 1],
  ["notes-source-mode-first-use", 1],
  ["notes-first-catalog", 1],
] as const;

function program(name: string) {
  const file = path.join(directory, name + ".spec.ts");
  return ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
}

function walk(node: ts.Node, inspect: (node: ts.Node) => void) {
  inspect(node);
  ts.forEachChild(node, (child) => walk(child, inspect));
}

test.each(ordinary)(
  "%s selects the real isolated desktop launch and the owned natural close for each fixture",
  (name, count) => {
    const source = program(name);
    const launches = new Map<string, string>();
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
      if (statement.moduleSpecifier.text !== "../helpers/launch.js") continue;
      const names = statement.importClause?.namedBindings;
      if (!names || !ts.isNamedImports(names)) continue;
      for (const element of names.elements) {
        const imported = (element.propertyName ?? element.name).text;
        if (imported === "openApp" || imported === "openOwnedApp") launches.set(element.name.text, imported);
      }
    }
    const calls: string[] = [];
    walk(source, (node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && launches.has(node.expression.text))
        calls.push(launches.get(node.expression.text)!);
    });
    expect(calls).toEqual(Array.from({ length: count }, () => "openOwnedApp"));
  },
);

test("the independent no-Vault and restore sample still launches twice with one actual profile and no pinned Vault", () => {
  const source = program("home-route-style-first-use");
  let calls = 0;
  let deletedVault = false;
  let retainedProfile = false;
  walk(source, (node) => {
    if (ts.isDeleteExpression(node) && ts.isPropertyAccessExpression(node.expression))
      deletedVault ||=
        node.expression.expression.getText(source) === "env" && node.expression.name.text === "HUHU_VAULT";
    if (!ts.isCallExpression(node)) return;
    if (ts.isIdentifier(node.expression) && node.expression.text === "launch") calls++;
    if (!ts.isPropertyAccessExpression(node.expression) || node.expression.getText(source) !== "electron.launch")
      return;
    const config = node.arguments[0];
    if (!config || !ts.isObjectLiteralExpression(config)) return;
    retainedProfile ||= config.properties.some(
      (prop) =>
        ts.isPropertyAssignment(prop) &&
        prop.name.getText(source) === "args" &&
        ts.isArrayLiteralExpression(prop.initializer) &&
        prop.initializer.elements.some((arg) => ts.isIdentifier(arg) && arg.text === "profile"),
    );
  });
  expect({ calls, deletedVault, retainedProfile }).toEqual({ calls: 2, deletedVault: true, retainedProfile: true });
});
