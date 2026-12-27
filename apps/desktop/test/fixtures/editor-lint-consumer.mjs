import assert from "node:assert/strict";
import { createRequire, registerHooks } from "node:module";
const [entry, profile, block] = process.argv.slice(2);
if (entry === undefined || profile === undefined) throw new Error("Missing real lint probe entry or profile");
const base = new URL(".", entry).href;
// jsdom 31 is the actual locked CommonJS package, which does not ship declarations.
// Check the actual runtime boundary instead of pretending it has the Node global shape.
/** @type {unknown} */
const jsdom = createRequire(import.meta.url)("jsdom");
if (typeof jsdom !== "object" || jsdom === null || !("JSDOM" in jsdom) || typeof jsdom.JSDOM !== "function")
  throw new Error("Missing actual locked jsdom constructor");
/** @type {unknown} */
const dom = Reflect.construct(jsdom.JSDOM, ["<!doctype html>"]);
if (
  typeof dom !== "object" ||
  dom === null ||
  !("window" in dom) ||
  typeof dom.window !== "object" ||
  dom.window === null
)
  throw new Error("Missing actual jsdom window");
const documentWindow = dom.window;
if (
  !("document" in documentWindow) ||
  typeof documentWindow.document !== "object" ||
  documentWindow.document === null ||
  !("Event" in documentWindow) ||
  typeof documentWindow.Event !== "function" ||
  !("close" in documentWindow) ||
  typeof documentWindow.close !== "function"
)
  throw new Error("Incomplete actual jsdom DOM surface");
Object.assign(globalThis, { window: documentWindow, document: documentWindow.document, Event: documentWindow.Event });
/** @type {Set<string>} */
const loaded = new Set();
let rejectNextImport = false;
registerHooks({
  resolve(specifier, context, next) {
    const resolved = next(specifier, context);
    if (rejectNextImport && resolved.url.startsWith(base)) {
      rejectNextImport = false;
      throw new Error("test: first lint configuration import unavailable");
    }
    return resolved;
  },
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
/** @typedef {typeof front | typeof modern} FixtureFrontmatterProfile */
/** @param {Partial<{markdownlint:typeof markdown, frontmatter:FixtureFrontmatterProfile, okf:typeof okf}>} selected */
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
/**
 * @param {string} name
 * @returns {name is keyof typeof profiles}
 */
function selectedProfile(name) {
  return name === "markdown" || name === "front" || name === "modern" || name === "okf" || name === "all";
}
/** @type {Array<{label:string,files:string[]}>} */
const stages = [];
/** @param {string} label */
function capture(label) {
  stages.push({ label, files: [...loaded] });
}
capture("initial");
const data = {};
if (profile === "hosted") {
  let requests = 0;
  const detach = m.attachOkFetch(async () => {
    requests++;
    return Response.json(requests === 2 ? {} : { effective: { enabled: true, plugins: profiles.all } });
  });
  m.setHostLintAvailable(false);
  data.disabled = await m.fetchEffectiveLintConfig(doc);
  data.requests = requests;
  data.counts = m.countDiagnosticsBySource([{ source: "links", severity: "warning" }]);
  capture("host-disabled");
  m.setHostLintAvailable(true);
  rejectNextImport = true;
  data.unavailable = await m.fetchEffectiveLintConfig(doc);
  assert.equal(rejectNextImport, false, "fixture must block an actual first metadata import");
  data.invalid = await m.fetchEffectiveLintConfig(doc);
  data.retried = await m.fetchEffectiveLintConfig(doc);
  capture("configured");
  data.total = requests;
  detach();
  const writes = { original: 0, next: 0, fallback: 0 };
  const failed = () => Response.json({}, { status: 400 });
  const restoreFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    writes.fallback++;
    return failed();
  };
  const leave = m.attachOkFetch(async () => {
    writes.original++;
    return failed();
  });
  const saving = [
    m.fixLintDoc(doc),
    m.writeMarkdownlintRule("MD001", null),
    m.removeFrontmatterSchemaField(doc, "age"),
  ];
  leave();
  const release = m.attachOkFetch(async () => {
    writes.next++;
    return failed();
  });
  await Promise.all(saving);
  release();
  globalThis.fetch = restoreFetch;
  data.writes = writes;
} else if (profile === "sync") {
  const fixed = m.fixDocument(text, config(profiles.markdown), doc);
  assert.equal(typeof fixed, "string", "public fixDocument must stay synchronous");
  data.fixed = fixed;
} else {
  /** @param {{id:string, defaultSlice:{enabled:boolean},frontmatter?:unknown}} definition */
  const describeDefinition = ({ id, defaultSlice, frontmatter }) => [id, defaultSlice.enabled, Boolean(frontmatter)];
  data.defaults = m.definitions.map(describeDefinition);
  data.governing = m.selectGoverningFrontmatterSchemas(config(profiles.front), doc);
  data.only = m.selectFrontmatterOnlyConfig(config(profiles.all)).plugins.markdownlint.enabled;
  const properties = m.propertiesForDoc(config(profiles.all), doc);
  data.fields = {
    age: properties.schemaFields.get("age"),
    status: properties.enumConstraints.get("status"),
    markdownEnabled: properties.frontmatterConfig.plugins.markdownlint.enabled,
    inactive: m.propertiesForDoc(config(profiles.markdown), doc).frontmatterConfig,
  };
  data.grammar = [
    m.FrontmatterSchemasListSuccessSchema.safeParse({ schemas: [], truncated: false }).success,
    m.LintConfigResponseSchema.safeParse({}).success,
    m.LintFixResultSchema.safeParse({}).success,
    m.ValidationAuditCountsResponseSchema.safeParse({}).success,
    m.ValidationAuditResponseSchema.safeParse({}).success,
  ];
  /** @param {{id:string}} entry */
  const ruleID = (entry) => entry.id;
  data.rules = m.MARKDOWNLINT_RULE_CATALOG.map(ruleID);
  data.counts = m.countDiagnosticsBySource([{ source: "frontmatter", severity: "error" }]);
  data.disabled = await m.lintDocument(text, m.DEFAULT_LINTER_CONFIG, doc);
  data.globallyOff = await m.lintDocument(text, { ...config(profiles.all), enabled: false }, doc);
  capture("disabled");
  if (profile !== "ordinary") {
    if (!selectedProfile(profile)) throw new Error("Unknown real lint profile: " + profile);
    /** @typedef {{source:"markdownlint"|"frontmatter"|"okf",phase:"lint"|"fix",docName?:string,message:string}} LintFailure */
    /** @type {LintFailure[]} */
    const failures = [];
    /** @param {LintFailure} event */
    const captureFailure = (event) => {
      failures.push(event);
    };
    data.diagnostics = await m.lintDocument(text, config(profiles[profile]), doc, captureFailure);
    data.failures = failures;
    data.counts = m.countDiagnosticsBySource(data.diagnostics);
    /** @param {{code:string}} diagnostic */
    const diagnosticCode = (diagnostic) => diagnostic.code;
    data.scoped = data.diagnostics.filter(m.isFrontmatterScoped).map(diagnosticCode);
    capture("selected");
    data.again = await m.lintDocument(text, config(profiles[profile]), doc);
    capture("repeat");
  }
}
documentWindow.close();
process.stdout.write(JSON.stringify({ stages, data }));
