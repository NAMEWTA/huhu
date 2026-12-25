import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import ts from "typescript";
import { build } from "vite";
import { okAliases } from "../../../../packages/editor/build/aliases.mjs";

const requiredConsumers = [
  "editor/SourceEditor.tsx",
  "editor/extensions/markdown-lint-decorations.ts",
  "editor/source-lint/markdown-lint-source.ts",
  "editor/useFrontmatterDiagnostics.ts",
  "lib/frontmatter-schema-fields.ts",
];
function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return ["__tests__", "fixtures"].includes(entry.name) ? [] : sourceFiles(file);
    return entry.isFile() &&
      /\.tsx?$/.test(entry.name) &&
      !/\.(?:test|spec|test-helper|type-tests|d)\.tsx?$/.test(entry.name)
      ? [file]
      : [];
  });
}
const api = "@inkeep/open-knowledge-core/markdown/lint";
const engines = ["ajv", "ajv-formats", "markdownlint"];

function importSurface(editor) {
  const imports = new Map();
  const sourceRoot = path.join(editor, "src/vendor/open-knowledge/app/src");
  const found = new Set();
  for (const file of sourceFiles(sourceRoot)) {
    const text = readFileSync(file, "utf8");
    if (!text.includes(api)) continue;
    const syntax = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    let matched = 0;
    for (const node of syntax.statements) {
      if (
        !ts.isImportDeclaration(node) ||
        !node.importClause ||
        node.importClause.isTypeOnly ||
        !ts.isStringLiteral(node.moduleSpecifier)
      )
        continue;
      const spec = node.moduleSpecifier.text;
      const names = node.importClause.namedBindings;
      if (!(spec === api || spec.startsWith(api + "/")) || !names || !ts.isNamedImports(names)) continue;
      for (const item of names.elements) {
        if (item.isTypeOnly) continue;
        const name = (item.propertyName ?? item.name).text;
        // Before the split the same editor property reader takes metadata from the full plugin objects.
        const exposed = name === "LINT_PLUGINS" || name === "LINT_PLUGIN_DEFINITIONS" ? "definitions" : name;
        const previous = imports.get(exposed);
        if (previous)
          assert.deepEqual(previous, [name, spec], "renderer consumers disagree on the runtime owner of " + exposed);
        imports.set(exposed, [name, spec]);
        matched++;
      }
    }
    if (matched) found.add(path.relative(sourceRoot, file).split(path.sep).join("/"));
  }
  for (const rel of requiredConsumers) assert.ok(found.has(rel), "missing production lint imports: " + rel);
  return [...imports]
    .map(([exposed, [name, spec]]) => "export {" + name + " as " + exposed + "} from " + JSON.stringify(spec) + ";")
    .join("\n");
}

function lookupRoots(editor) {
  const require = createRequire(path.join(editor, "package.json"));
  return engines.map((name) => {
    let dir = path.dirname(realpathSync(require.resolve(name)));
    for (;;) {
      let named;
      try {
        named = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")).name;
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      if (named === name) return [name, dir];
      const up = path.dirname(dir);
      if (up === dir) throw Error("Package root not found: " + name);
      dir = up;
    }
  });
}

// Use actual renderer imports, the shipped alias map and browser linker. No backend is mocked or
// marked external. Report only emitted chunks actually loaded in a fresh native ESM process.
export async function buildLintScope(root, out, fullApi = false) {
  const editor = path.join(root, "packages/editor");
  const vault = path.join(root, "packages/vault");
  const packageRoots = lookupRoots(editor);
  const input = path.join(out, "projection.mjs");
  mkdirSync(out, { recursive: true });
  writeFileSync(
    input,
    fullApi ? "export {DEFAULT_LINTER_CONFIG,fixDocument} from " + JSON.stringify(api) + ";" : importSurface(editor),
  );
  const codec = JSON.parse(readFileSync(path.join(vault, "package.json"), "utf8")).exports["./frontmatter-codec"];
  assert.equal(typeof codec, "string");
  const result = await build({
    root,
    configFile: false,
    envFile: false,
    publicDir: false,
    cacheDir: path.join(out, "vite-cache"),
    logLevel: "silent",
    resolve: {
      alias: [...okAliases(editor), { find: "@huhu/vault/frontmatter-codec", replacement: path.join(vault, codec) }],
    },
    build: {
      target: "es2022",
      minify: true,
      write: false,
      modulePreload: false,
      reportCompressedSize: false,
      rolldownOptions: {
        input,
        preserveEntrySignatures: "strict",
        output: { format: "es", entryFileNames: "entry.mjs", chunkFileNames: "assets/[name]-[hash].mjs" },
      },
    },
  });
  const chunks = {};
  for (const chunk of (Array.isArray(result) ? result : [result]).flatMap((x) => x.output)) {
    if (chunk.type !== "chunk") continue;
    const dest = path.join(out, chunk.fileName);
    mkdirSync(path.dirname(dest), { recursive: true });
    writeFileSync(dest, chunk.code);
    const members = Object.keys(chunk.modules);
    chunks[chunk.fileName] = {
      bytes: gzipSync(chunk.code, { level: 9 }).length,
      engines: packageRoots
        .filter(([, dir]) => members.some((file) => file.startsWith(dir + path.sep)))
        .map(([name]) => name),
    };
  }
  assert.ok(chunks["entry.mjs"]);
  return { out, chunks };
}

export function exerciseLint({ out, chunks }, profile, blockMarkdown = false) {
  const block = blockMarkdown ? Object.entries(chunks).find(([, c]) => c.engines.includes("markdownlint"))?.[0] : null;
  if (blockMarkdown)
    assert.ok(block && block !== "entry.mjs", "fault control requires a real isolated markdownlint backend");
  const run = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./editor-lint-consumer.mjs", import.meta.url)),
      pathToFileURL(path.join(out, "entry.mjs")).href,
      profile,
      block ?? "",
    ],
    {
      encoding: "utf8",
      maxBuffer: 1024 * 1024,
      timeout: 20000,
    },
  );
  if (run.error) throw run.error;
  assert.equal(run.status, 0, run.stderr);
  const result = JSON.parse(run.stdout);
  for (const stage of result.stages) {
    assert.ok(stage.files.includes("entry.mjs"));
    for (const file of stage.files) assert.ok(chunks[file], "ESM trace is outside emitted graph: " + file);
    stage.engines = [...new Set(stage.files.flatMap((file) => chunks[file].engines))].sort();
    stage.gzip9 = stage.files.reduce((sum, file) => sum + chunks[file].bytes, 0);
  }
  return result;
}
