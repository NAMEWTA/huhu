import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { JSDOM } from "jsdom";
const [entry, profile, block] = process.argv.slice(2);
const base = new URL(".", entry).href;
const documentWindow = new JSDOM("<!doctype html>").window;
globalThis.window = documentWindow;
globalThis.document = documentWindow.document;
globalThis.Event = documentWindow.Event;
const loaded = new Set();
registerHooks({
  load(url, context, next) {
    if (url.startsWith(base)) {
      const name = decodeURIComponent(url.slice(base.length));
      if (block && name === block) throw new Error("test: selected validator unavailable");
      loaded.add(name);
    }
    return next(url, context);
  },
});
const m = await import(entry);
const text = "---\nname: text\n---\n#Heading\n\nText   \n",
  doc = "notes/probe.md";
const markdown = { enabled: true, rules: { default: false, MD009: true, MD018: true, MD041: true } };
const front = {
  enabled: true,
  schemas: [
    {
      file: "shape.json",
      schema: { type: "object", required: ["age"], properties: { name: { type: "number" }, age: { type: "integer" } } },
    },
  ],
};
const modern = {
  enabled: true,
  schemas: [
    {
      file: "modern.json",
      schema: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        required: ["priority"],
        properties: { name: { type: "boolean" } },
      },
    },
  ],
};
const okf = { enabled: true, rules: {} };
const config = (selected) => ({
  ...m.DEFAULT_LINTER_CONFIG,
  plugins: { ...m.DEFAULT_LINTER_CONFIG.plugins, ...selected },
});
const profiles = {
  markdown: { markdownlint: markdown },
  front: { frontmatter: front },
  modern: { frontmatter: modern },
  okf: { okf },
  all: { markdownlint: markdown, frontmatter: front, okf },
};
const stages = [];
function capture(label) {
  stages.push({ label, files: [...loaded] });
}
capture("initial");
const data = {};
if (profile === "sync") {
  const fixed = m.fixDocument(text, config(profiles.markdown), doc);
  assert.equal(typeof fixed, "string", "public fixDocument must stay synchronous");
  data.fixed = fixed;
} else {
  data.defaults = m.definitions.map(({ id, defaultSlice, frontmatter }) => [
    id,
    defaultSlice.enabled,
    Boolean(frontmatter),
  ]);
  data.governing = m.selectGoverningFrontmatterSchemas(config(profiles.front), doc);
  data.only = m.selectFrontmatterOnlyConfig(config(profiles.all)).plugins.markdownlint.enabled;
  data.grammar = [
    m.FrontmatterSchemasListSuccessSchema.safeParse({ schemas: [], truncated: false }).success,
    m.LintConfigResponseSchema.safeParse({}).success,
    m.LintFixResultSchema.safeParse({}).success,
    m.ValidationAuditCountsResponseSchema.safeParse({}).success,
    m.ValidationAuditResponseSchema.safeParse({}).success,
  ];
  data.rules = m.MARKDOWNLINT_RULE_CATALOG.map((x) => x.id);
  data.counts = m.countDiagnosticsBySource([{ source: "frontmatter", severity: "error" }]);
  data.disabled = await m.lintDocument(text, m.DEFAULT_LINTER_CONFIG, doc);
  data.globallyOff = await m.lintDocument(text, { ...config(profiles.all), enabled: false }, doc);
  capture("disabled");
  if (profile !== "ordinary") {
    const failures = [];
    data.diagnostics = await m.lintDocument(text, config(profiles[profile]), doc, (event) => failures.push(event));
    data.failures = failures;
    data.counts = m.countDiagnosticsBySource(data.diagnostics);
    data.scoped = data.diagnostics.filter(m.isFrontmatterScoped).map((x) => x.code);
    capture("selected");
    data.again = await m.lintDocument(text, config(profiles[profile]), doc);
    capture("repeat");
  }
}
documentWindow.close();
process.stdout.write(JSON.stringify({ stages, data }));
