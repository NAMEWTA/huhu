import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { expect, test } from "vitest";
const root = path.resolve(import.meta.dirname, "../../../plugins/notes/src");
function staticRuntimeEdges(start: string) {
  const local = new Set<string>();
  const external = new Set<string>();
  function visit(file: string) {
    if (local.has(file)) return;
    local.add(file);
    if (file.endsWith(".css")) {
      const sheet = readFileSync(file, "utf8");
      for (const [, spec] of sheet.matchAll(/^@import ["'](\.\/.+?)["'];/gm)) {
        if (spec) visit(path.resolve(path.dirname(file), spec));
      }
      return;
    }
    const ast = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    for (const n of ast.statements) {
      if (!ts.isImportDeclaration(n) && !ts.isExportDeclaration(n)) continue;
      if (!n.moduleSpecifier || !ts.isStringLiteral(n.moduleSpecifier)) continue;
      if (ts.isImportDeclaration(n)) {
        if (n.importClause?.isTypeOnly) continue;
        const bindings = n.importClause?.namedBindings;
        if (
          !n.importClause?.name &&
          bindings &&
          ts.isNamedImports(bindings) &&
          bindings.elements.length &&
          bindings.elements.every((e) => e.isTypeOnly)
        )
          continue;
      } else if (
        n.isTypeOnly ||
        (n.exportClause &&
          ts.isNamedExports(n.exportClause) &&
          n.exportClause.elements.length &&
          n.exportClause.elements.every((e) => e.isTypeOnly))
      )
        continue;
      const spec = n.moduleSpecifier.text;
      if (!spec.startsWith(".")) {
        external.add(spec);
        continue;
      }
      const base = path.resolve(path.dirname(file), spec.replace(/\.js$/, ""));
      if (spec.endsWith(".css")) {
        if (existsSync(base)) visit(base);
        continue;
      }
      const next = [base + ".ts", base + ".tsx", path.join(base, "index.ts"), path.join(base, "index.tsx")].find(
        existsSync,
      );
      if (next && (next === root || next.startsWith(root + path.sep))) visit(next);
    }
  }
  visit(path.join(root, start));
  return { local: [...local].map((f) => path.relative(root, f).replaceAll("\\", "/")), external: [...external] };
}
test("direct ordinary Notes owns its actual editor and governance; it does not statically execute the wiki, memory, or inspector", () => {
  const core = staticRuntimeEdges("ui/NotesModule.tsx");
  expect(core.local).toContain("ui/NoteDocument.tsx");
  expect(
    core.local.filter((x) =>
      [
        "ui/KnowledgeWiki.tsx",
        "ui/KnowledgeMemory.tsx",
        "ui/RememberMemory.tsx",
        "ui/KnowledgeJobs.tsx",
        "ui/VaultTextIndex.tsx",
        "ui/NoteInspector.tsx",
      ].includes(x),
    ),
  ).toEqual([]);
  expect(core.local).toContain("ui/KnowledgeRestoreNotice.tsx");
  expect(core.local).toContain("ui/pending-memories.ts");
  expect(core.external).not.toContain("@huhu/ui/date-controls");
  expect(core.external).not.toContain("@huhu/ui/data-table");
  expect(staticRuntimeEdges("ui/KnowledgeMemory.tsx").external).toEqual(
    expect.arrayContaining(["@huhu/ui/date-controls", "@huhu/ui/data-table", "@huhu/ui/master-detail"]),
  );
  const dialog = staticRuntimeEdges("ui/RememberMemory.tsx");
  expect(dialog.external).toContain("@huhu/ui/date-controls");
  expect(dialog.external).not.toContain("@huhu/ui/data-table");
  expect(dialog.external).not.toContain("@huhu/ui/master-detail");
  for (const module of ["KnowledgeMemory", "KnowledgeJobs", "VaultTextIndex"])
    expect(dialog.local).not.toContain("ui/" + module + ".tsx");
  expect(staticRuntimeEdges("ui/KnowledgeWiki.tsx").external).toContain("@huhu/ui/data-table");
  expect(staticRuntimeEdges("ui/NoteInspector.tsx").local).toContain("ui/KnowledgeSources.tsx");
});

test("one archive entry owns the home, type list and record without loading them for ordinary Notes", () => {
  const ordinary = staticRuntimeEdges("ui/index.tsx").local;
  const archive = staticRuntimeEdges("ui/NotesArchivePane.tsx").local;
  expect(ordinary).toContain("ui/archives/ArchivesSidebar.tsx");
  expect(ordinary).toContain("ui/NotesArchiveGate.tsx");
  const assets = readFileSync(path.join(root, "ui/knowledge-view-assets.ts"), "utf8");
  expect(assets).toContain('notesFeature(() => import("./NotesArchivePane.js"))');
  for (const owner of [
    "ui/NotesArchivePane.tsx",
    "ui/archives/ArchivesHome.tsx",
    "ui/archives/ArchiveBrowser.tsx",
    "ui/archives/ArchiveTypeCollection.tsx",
    "ui/archives/ArchiveRecordView.tsx",
    "ui/archives/ArchivesViews.tsx",
    "ui/archives/ArchiveBodyEditor.tsx",
    "ui/archives/TypeEditorDialog.tsx",
    "ui/notes-archive-records.css",
  ]) {
    expect(ordinary).not.toContain(owner);
    expect(archive).toContain(owner);
  }
});

test("the ordinary file never ships the panel body styles, but each real first-use owner does", () => {
  const styles = (start: string) =>
    staticRuntimeEdges(start)
      .local.filter((file) => file.endsWith(".css"))
      .map((file) => readFileSync(path.join(root, file), "utf8"))
      .join("\n");
  const file = styles("ui/index.tsx");
  expect(file).toContain(".notes-document-toolbar");
  const archive = styles("ui/NotesArchivePane.tsx");
  for (const marker of [".notes-archive-crumb-bar {", ".notes-archive-crumb-bar button", ".notes-archive-tree {"]) {
    expect(file).toContain(marker);
    expect(archive).not.toContain(marker);
  }
  for (const marker of [
    ".notes-archive-view[data-detail-focus]",
    ".notes-archive-icons",
    ".notes-archive-body",
    ".notes-archive-invalid",
    ".notes-file-branch",
  ]) {
    expect(file).not.toContain(marker);
    expect(archive).toContain(marker);
  }
  for (const marker of [".notes-kn-wiki-layout", ".notes-kn-source-memories", ".notes-kn-timeline-range"]) {
    expect(file, "ordinary document owns " + marker).not.toContain(marker);
    for (const view of ["ui/KnowledgeWiki.tsx", "ui/KnowledgeMemory.tsx", "ui/NoteInspector.tsx"])
      expect(styles(view), view + " owns " + marker).toContain(marker);
  }
  const dialog = styles("ui/RememberMemory.tsx");
  for (const marker of [".notes-kn-switch-row", ".notes-knowledge-memory-preview", ".notes-knowledge-fields"]) {
    expect(file).not.toContain(marker);
    expect(dialog).toContain(marker);
  }
  expect(file).toContain(".notes-restore-notice");
  expect(file).toContain(".notes-knowledge-model-form");
});

test("the Wiki keeps one bounded article owner without pulling its rich editor into ordinary Notes", () => {
  const source = readFileSync(path.join(root, "ui/KnowledgeWiki.tsx"), "utf8");
  expect(source.split("\n").length - 1).toBeLessThanOrEqual(950);
  const view = readFileSync(path.join(root, "ui/WikiArticleView.tsx"), "utf8");
  expect(view.split("\n").length - 1).toBeLessThanOrEqual(450);
  const wiki = staticRuntimeEdges("ui/KnowledgeWiki.tsx");
  expect(wiki.local).toContain("ui/WikiArticleView.tsx");
  expect(wiki.local).toContain("ui/wiki-presentation.ts");
  expect(wiki.external).not.toContain("@huhu/editor/rich");
  expect(staticRuntimeEdges("ui/NotesModule.tsx").local).not.toContain("ui/WikiArticleView.tsx");
});
