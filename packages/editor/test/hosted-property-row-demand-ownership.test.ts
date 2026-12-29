import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, test } from "vitest";
import { emittedOwnershipChunks } from "./fixtures/vite-ownership-output.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const app = path.join(root, "src/vendor/open-knowledge/app/src");
const core = path.join(root, "src/vendor/open-knowledge/core/src");
const vault = path.join(root, "../vault/src/semantic");
const codec = path.join(vault, "frontmatter-codec.ts");
const fence = path.join(vault, "frontmatter-fence.ts");
const aliases = new Map([
  ["@huhu/vault/frontmatter-codec", codec],
  ["@huhu/vault/frontmatter-fence", fence],
  ["@inkeep/open-knowledge-core/bridge", path.join(core, "bridge/index.ts")],
  ["@inkeep/open-knowledge-core/extensions/frontmatter", path.join(core, "extensions/frontmatter.ts")],
  ["@inkeep/open-knowledge-core/frontmatter/tags", path.join(core, "frontmatter/tags.ts")],
]);
const component = (file: string) => path.join(app, "components", file);
const inputs = {
  host: path.join(root, "src/rich/index.ts"),
  rich: path.join(root, "src/rich/RichMarkdownEditor.tsx"),
  preview: path.join(app, "editor/link-preview/internal-doc-preview.ts"),
  wiki: path.join(root, "../../plugins/notes/src/shared/wiki.ts"),
  eager: component("PropertyPanel.tsx"),
  eagerReadonly: component("ReadonlyPropertyPanel.tsx"),
};
const widget = component("PropertyWidgets.tsx");
const row = component("FrontmatterRow.tsx");
const body = component("PropertyPanelRows.tsx");
const readonlyBody = component("ReadonlyPropertyRows.tsx");
const demand = component("DeferredPropertyPanel.tsx");
const properties = path.join(root, "src/rich/DocumentProperties.tsx");
const model = component("property-value-model.ts");
const selected = new Set(
  [
    ...Object.values(inputs),
    ...aliases.values(),
    path.join(core, "bridge/bind-frontmatter-doc.ts"),
    path.join(core, "bridge/frontmatter-region.ts"),
    path.join(core, "frontmatter/yaml-codec.ts"),
    component("property-document.ts"),
    widget,
    row,
    body,
    readonlyBody,
    demand,
    properties,
    model,
    component("ObjectWidget.tsx"),
    component("PropertyPanelController.tsx"),
    component("ReadonlyPropertyPanelController.tsx"),
    component("PropertyAddFooter.tsx"),
    component("AddPropertyNameField.tsx"),
    path.join(app, "comments/PropertyCommentButton.tsx"),
  ].map(normalized),
);
function normalized(id: string) {
  return id.replace(/\?[\s\S]*$/u, "").replaceAll("\\", "/");
}
function owner(id: string, importer?: string): string | null {
  if (selected.has(normalized(id))) return id;
  const aliased = aliases.get(id);
  if (aliased) return aliased;
  if (id === "./frontmatter-fence.js" && importer && normalized(importer) === normalized(codec)) return fence;
  const candidate = id.startsWith("@/")
    ? path.resolve(app, id.slice(2))
    : id.startsWith(".") && importer
      ? path.resolve(path.dirname(importer), id)
      : null;
  if (candidate === null) return null;
  for (const suffix of ["", ".ts", ".tsx"]) {
    if (selected.has(normalized(candidate + suffix))) return candidate + suffix;
  }
  return null;
}

test("hosted rich entry leaves actual property rows for property use, including the public readonly export", async () => {
  const result = await build({
    root,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [
      {
        name: "actual-property-owner",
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
        output: { format: "esm", entryFileNames: "[name].js", chunkFileNames: "properties-[hash].js" },
      },
    },
  });
  const chunks = emittedOwnershipChunks(result);
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  function entry(name: keyof typeof inputs) {
    const match = chunks.find(
      (chunk) => chunk.facadeModuleId && normalized(chunk.facadeModuleId) === normalized(inputs[name]),
    );
    if (!match) throw new Error("missing real property entry " + name);
    return match;
  }
  function closure(name: keyof typeof inputs, includeDynamic: boolean) {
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
      if (includeDynamic) pending.push(...chunk.dynamicImports.filter((id) => byName.has(id)));
    }
    return modules;
  }
  expect(entry("host").exports).toContain("ReadonlyPropertyPanel");
  expect(entry("eager").exports).toContain("PropertyPanel");
  expect(entry("eagerReadonly").exports).toEqual(expect.arrayContaining(["ReadonlyPropertyPanel", "ReadonlyRow"]));
  expect(closure("eager", false).has(normalized(row))).toBe(true);
  expect(closure("eagerReadonly", false).has(normalized(widget))).toBe(true);
  expect(closure("rich", false).has(normalized(properties))).toBe(true);
  for (const name of ["host", "rich", "preview", "wiki"] as const) {
    expect(closure(name, false).has(normalized(codec)), name + " loads YAML for plain text").toBe(false);
    expect(closure(name, false).has(normalized(fence)), name + " needs the exact delimiter grammar").toBe(true);
    if (name !== "wiki") expect(closure(name, true).has(normalized(codec))).toBe(true);
  }
  // The old graph fails here because both rendered row families are real static
  // imports, not because an implementation file is absent.
  for (const name of ["host", "rich"] as const) {
    const cold = closure(name, false);
    expect({ row: cold.has(normalized(row)), widget: cold.has(normalized(widget)) }).toEqual({
      row: false,
      widget: false,
    });
    expect(cold.has(normalized(inputs.eager))).toBe(false);
    expect(cold.has(normalized(inputs.eagerReadonly))).toBe(false);
    expect(cold.has(normalized(demand))).toBe(true);
    expect(cold.has(normalized(model))).toBe(true);
    expect(cold.has(normalized(body))).toBe(false);
    expect(cold.has(normalized(readonlyBody))).toBe(false);
    const used = closure(name, true);
    for (const owner of [row, widget, body, readonlyBody]) expect(used.has(normalized(owner))).toBe(true);
  }
});
