import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { build } from "vite";
import { expect, test } from "vitest";
import { emittedOwnershipChunks } from "./fixtures/vite-ownership-output.mjs";

const editorRoot = fileURLToPath(new URL("..", import.meta.url));
const app = path.join(editorRoot, "src/vendor/open-knowledge/app/src");
const eventOwner = path.join(app, "editor/navigation-event-contract.ts");
const outline = path.join(app, "components/OutlinePanel.tsx");
const problems = path.join(app, "components/ProblemsPanel.tsx");
const inputs = {
  rich: path.join(app, "editor/TiptapEditor.tsx"),
  source: path.join(app, "editor/SourceEditor.tsx"),
  lint: path.join(app, "editor/extensions/markdown-lint-decorations.ts"),
  links: path.join(app, "components/LinksPanel.tsx"),
  outline,
  problems,
};
const normalized = (name: string) => name.replace(/\?[\s\S]*$/u, "").replaceAll("\\", "/");
const selected = new Set([...Object.values(inputs), eventOwner].map(normalized));

function owner(id: string, importer?: string): string | null {
  if (selected.has(normalized(id))) return id;
  const candidate = id.startsWith("@/")
    ? path.resolve(app, id.slice(2))
    : id.startsWith(".") && importer
      ? path.resolve(path.dirname(importer), id)
      : null;
  if (!candidate) return null;
  for (const extension of ["", ".ts", ".tsx"]) {
    const file = candidate + extension;
    if (selected.has(normalized(file))) return file;
  }
  return null;
}

test("closed ordinary and source editor navigation does not ship either hidden upstream presentation owner", async () => {
  // These are the actual production importers and both actual panel entries. The
  // scoped Vite graph externalizes other owners, not the two owners under test.
  // This is an import ownership test, not a production bundle-size claim.
  const result = await build({
    root: editorRoot,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [
      {
        name: "actual-navigation-owner",
        enforce: "pre",
        resolveId(id, importer) {
          return owner(id, importer);
        },
      },
    ],
    build: {
      write: false,
      minify: false,
      reportCompressedSize: false,
      modulePreload: false,
      rolldownOptions: {
        input: inputs,
        preserveEntrySignatures: "strict",
        external(id, importer) {
          return owner(id, importer) === null;
        },
        output: { format: "esm", entryFileNames: "[name].js", chunkFileNames: "navigation-[hash].js" },
      },
    },
  });
  const chunks = emittedOwnershipChunks(result);
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  function entry(name: keyof typeof inputs) {
    const found = chunks.find(
      (chunk) => chunk.facadeModuleId && normalized(chunk.facadeModuleId) === normalized(inputs[name]),
    );
    if (!found) throw new Error("missing real navigation owner " + name);
    return found;
  }
  function closure(name: keyof typeof inputs) {
    const pending = [entry(name).fileName];
    const seen = new Set<string>();
    const modules = new Set<string>();
    while (pending.length) {
      const next = pending.pop();
      if (next === undefined || seen.has(next)) continue;
      seen.add(next);
      const chunk = byName.get(next);
      if (!chunk) continue;
      for (const id of Object.keys(chunk.modules)) modules.add(normalized(id));
      pending.push(...chunk.imports.filter((id) => byName.has(id)));
    }
    return modules;
  }
  // Compatibility requires actual presentation owners and their old named
  // exports to remain when an explicit consumer really imports them.
  expect(entry("outline").exports).toEqual(expect.arrayContaining(["OutlinePanel", "OUTLINE_NAV_EVENT"]));
  expect(entry("problems").exports).toEqual(expect.arrayContaining(["ProblemsPanel", "LINT_NAV_EVENT"]));
  const observation = Object.fromEntries(
    (["rich", "source", "lint", "links"] as const).map((name) => {
      const members = closure(name);
      return [
        name,
        {
          outline: members.has(normalized(outline)),
          problems: members.has(normalized(problems)),
          events: members.has(normalized(eventOwner)),
        },
      ];
    }),
  );
  expect(observation).toEqual(
    Object.fromEntries(
      Object.keys(observation).map((name) => [name, { outline: false, problems: false, events: true }]),
    ),
  );

  // The leaf must stay completely synchronous: only exact typed event data and
  // literal constants, no React/UI import or lazy promise on an editor transaction.
  const source = ts.createSourceFile(eventOwner, readFileSync(eventOwner, "utf8"), ts.ScriptTarget.Latest, true);
  const values = new Map<string, string>();
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement)) {
      expect(statement.importClause?.isTypeOnly).toBe(true);
    } else if (ts.isInterfaceDeclaration(statement)) {
      expect(["OutlineNavDetail", "LintNavDetail"]).toContain(statement.name.text);
    } else {
      expect(ts.isVariableStatement(statement)).toBe(true);
      if (!ts.isVariableStatement(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        if (
          !ts.isIdentifier(declaration.name) ||
          !declaration.initializer ||
          !ts.isStringLiteral(declaration.initializer)
        )
          throw new Error("navigation event contract contains a runtime computation");
        values.set(declaration.name.text, declaration.initializer.text);
      }
    }
  }
  expect(Object.fromEntries(values)).toEqual({
    OUTLINE_NAV_EVENT: "open-knowledge:outline-nav",
    OUTLINE_NAV_BREADCRUMB: "ok-outline-nav",
    OUTLINE_NAV_DISPATCH_BREADCRUMB: "ok-outline-nav-dispatch",
    OUTLINE_NAV_SETTLED_BREADCRUMB: "ok-outline-nav-settled",
    LINT_NAV_EVENT: "open-knowledge:lint-nav",
  });
});
