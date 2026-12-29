import { beforeAll, expect, test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  checkPluginManifests,
  extractDirectCapabilities,
  readDeclarations,
  hasTypedManifestEntries,
} from "../../../scripts/check-plugin-manifests.mjs";

/** @param {Awaited<ReturnType<typeof readDeclarations>>} value */
function checkedFixture(value) {
  assert.ok(hasTypedManifestEntries(value), "Expected the original builtin fixture's declaration lists");
  return value;
}
/** @typedef {ReturnType<typeof checkedFixture>} DeclarationSnapshot */
/** @type {DeclarationSnapshot} */
let declarations;
beforeAll(async () => {
  let stage = "start";
  try {
    declarations = checkedFixture(
      await readDeclarations((next) => {
        stage = next;
      }),
    );
  } catch (error) {
    const code =
      error !== null && (typeof error === "object" || typeof error === "function") && "code" in error
        ? error.code
        : undefined;
    const message = error instanceof Error ? error.message : "";
    const nativeCode = new Set([
      "ERR_MODULE_NOT_FOUND",
      "MODULE_NOT_FOUND",
      "ERR_DLOPEN_FAILED",
      "EACCES",
      "EPERM",
      "ENOENT",
      "ERR_UNKNOWN_FILE_EXTENSION",
    ]);
    const kind =
      typeof code === "string" && nativeCode.has(code)
        ? code
        : /Cannot find module|Failed to load url|Failed to resolve import/i.test(message)
          ? "MODULE_RESOLUTION"
          : error instanceof SyntaxError
            ? "SYNTAX"
            : /timed out|TimeoutError/i.test(message)
              ? "TIMEOUT"
              : "OTHER";
    // Emit only fixed classifications, never raw file paths or module error content.
    throw Error("A22_MANIFEST_SETUP_DIAGNOSTIC " + stage + " " + kind);
  }
}, 90_000);

/**
 * @template T
 * @param {T} value
 * @returns {NonNullable<T>}
 */
function required(value) {
  assert.ok(value !== undefined && value !== null, "Expected original plugin manifest fixture value");
  return value;
}

/**
 * @param {DeclarationSnapshot} snapshot
 * @param {keyof DeclarationSnapshot["manifests"]} id
 */
function manifest(snapshot, id) {
  return required(snapshot.manifests[id]);
}

/**
 * @param {DeclarationSnapshot} snapshot
 * @param {keyof DeclarationSnapshot["manifests"]} id
 */
function contributions(snapshot, id) {
  return required(manifest(snapshot, id).contributes);
}

/** @param {DeclarationSnapshot} snapshot */
function run(snapshot) {
  /** @type {string[]} */
  const issues = [];
  const status = checkPluginManifests(snapshot, (issue) => issues.push(issue));
  return { status, issues };
}

test("the real desktop, engine, UI and CSS registrations agree with all builtin manifests", () => {
  const require = createRequire(import.meta.url);
  const nativeDictionary = require.resolve("../../../packages/vault/src/index/knowledge-dictionary.cjs");
  // The runner must import the real checked-in CJS entry, not a fabricated
  // default. Registration has no reason to call it or parse dictionary data.
  expect(require.cache[nativeDictionary]?.exports).toBeTypeOf("function");
  expect(declarations.engine.map(({ id }) => id).sort()).toEqual(Object.keys(declarations.manifests).sort());
  expect(contributions(declarations, "tools").capabilities).toEqual([
    "tools.deepseek.read",
    "tools.deepseek.configure",
    "tools.ocr.stage",
    "tools.ocr.discard",
    "tools.ocr.recognize",
    "tools.webSearch.query",
  ]);
  expect(run(declarations)).toEqual({ status: 0, issues: [] });
  expect(contributions(declarations, "safe").commands).toEqual(["safe.lock"]);
  expect(contributions(declarations, "notes").commands).not.toContain("notes.openDaily");
  expect(contributions(declarations, "notes").capabilities).toContain("notes.openDaily");
  expect(contributions(declarations, "tasks").capabilities).toContain("tasks.receipts.consume");
  const capabilities = declarations.engine.flatMap((entry) => entry.capabilities);
  for (const id of ["tasks.receipts.consume", "ssh.hosts.import.preview", "ssh.hosts.import.confirm"]) {
    expect(
      capabilities.filter((entry) => entry.id === id),
      id,
    ).toHaveLength(1);
  }
  expect(contributions(declarations, "homecli").capabilities).toContain("homecli.runs.dispatch");
  expect(contributions(declarations, "versioning").capabilities).toEqual(
    expect.arrayContaining([
      "git.history",
      "history.timelinePage",
      "sync.preview.file",
      "git.commit.approved",
      "git.discard.approved",
      "git.discard.preview",
    ]),
  );
  for (const id of ["git.commit.approved", "git.discard.approved", "git.discard.preview", "history.timelinePage"])
    expect(
      capabilities.filter((entry) => entry.id === id),
      id,
    ).toHaveLength(1);
});

/** @type {[string, (snapshot: DeclarationSnapshot) => unknown][]} */
const ordinaryManifestCases = [
  [
    "versioning.capabilities: missing git.history",
    (d) => {
      const c = contributions(d, "versioning");
      c.capabilities = required(c.capabilities).filter((id) => id !== "git.history");
    },
  ],
  [
    "notes.capabilities: extra notes.unknown",
    (d) => required(contributions(d, "notes").capabilities).push("notes.unknown"),
  ],
  ["safe.commands: missing safe.lock", (d) => required(contributions(d, "safe").commands).pop()],
  ["tasks.modules: missing tasks", (d) => required(contributions(d, "tasks").modules).pop()],
  ["homecli.settingsPages: missing homecli", (d) => required(contributions(d, "homecli").settingsPages).pop()],
  ["ssh.homeWidgets: missing hosts", (d) => required(contributions(d, "ssh").homeWidgets).pop()],
  ["tasks.dependsOn: unknown plugin nonexistent", (d) => required(manifest(d, "tasks").dependsOn).push("nonexistent")],
  ["tasks.dependsOn: self dependency", (d) => required(manifest(d, "tasks").dependsOn).push("tasks")],
  ["tasks.dependsOn: extra safe", (d) => required(manifest(d, "tasks").dependsOn).push("safe")],
  [
    "dependsOn: cycle tasks -> homecli -> tasks",
    (d) => {
      required(manifest(d, "tasks").dependsOn).push("homecli");
      required(manifest(d, "homecli").dependsOn).push("tasks");
    },
  ],
  ["ledger.optionalDeps: missing notes", (d) => required(manifest(d, "ledger").optionalDeps).pop()],
  [
    "mcp.defaultEnabled: expected true",
    (d) => {
      manifest(d, "mcp").defaultEnabled = false;
    },
  ],
  [
    "mail.activation: expected vault-open",
    (d) => {
      manifest(d, "mail").activation = "on-demand";
    },
  ],
  [
    "externalizeDeps.exclude: missing @huhu/plugin-mcp",
    (d) => {
      d.excluded = d.excluded.filter((name) => name !== "@huhu/plugin-mcp");
    },
  ],
  [
    "CSS prefixes: missing mail-",
    (d) => {
      d.prefixes = d.prefixes.filter((name) => name !== "mail-");
    },
  ],
  [
    "CSS prefixes: missing mcp-",
    (d) => {
      d.prefixes = d.prefixes.filter((name) => name !== "mcp-");
    },
  ],
];
test.each(ordinaryManifestCases)("the offline checker exits nonzero for %s", (message, mutate) => {
  const snapshot = structuredClone(declarations);
  mutate(snapshot);
  const { status, issues } = run(snapshot);
  expect(status).toBe(1);
  expect(issues).toContainEqual(expect.stringContaining(message));
});

const dispatchFile = "plugins/homecli/src/engine/dispatch-capabilities.ts";
const dispatch = readFileSync(new URL("../../../" + dispatchFile, import.meta.url), "utf8");
const target = "homecli.workspaces.targets";

test.each([
  [`name: "${target}"`, '"name": "homecli.workspaces.targets"'],
  [`name: "${target}"`, "[`name`]: `homecli.workspaces.targets`"],
  ["api.defineCapability(", "(api.defineCapability)("],
  ["api.defineCapability(", "const register = api.defineCapability; register("],
  ["api.defineCapability(", "const { defineCapability: reg } = api; reg("],
  ["api.defineCapability(", 'const { ["defineCapability"]: reg } = api; const register = reg; register('],
  [
    "api.defineCapability(",
    '((<typeof api.defineCapability>(api["defineCapability"]! as typeof api.defineCapability)) satisfies typeof api.defineCapability)(',
  ],
])(
  "rewriting %s as %s preserves all seven private registrations and detects the missing manifest entry",
  (before, after) => {
    const source = dispatch.replace(before, after);
    expect(source).not.toBe(dispatch);
    const registrations = extractDirectCapabilities("homecli", new Map([[dispatchFile, source]]));
    expect(registrations).toHaveLength(7);
    expect(registrations).toContainEqual({ plugin: "homecli", id: target });
    const snapshot = structuredClone(declarations);
    const backend = required(snapshot.engine.find(({ id }) => id === "homecli"));
    backend.capabilities = [
      ...backend.capabilities.filter(({ id }) => !registrations.some((entry) => entry.id === id)),
      ...registrations,
    ];
    expect(run(snapshot)).toEqual({ status: 0, issues: [] });
    const listing = contributions(snapshot, "homecli");
    listing.capabilities = required(listing.capabilities).filter((name) => name !== target);
    expect(run(snapshot)).toEqual({ status: 1, issues: [`homecli.capabilities: missing ${target}`] });
  },
);

test("uses the local constant at the registration site", () => {
  const source = [
    'import {defineCapability as def} from "@huhu/kernel";',
    'const operation = "tasks.wrong";',
    "function register(api) {",
    '  const operation = "tasks.receipts.consume" as const;',
    "  api.defineCapability(def({name: operation}));",
    "}",
  ].join("\n");
  expect(extractDirectCapabilities("tasks", new Map([["fixture.ts", source]]))).toEqual([
    { plugin: "tasks", id: "tasks.receipts.consume" },
  ]);
});

test("follows a shared constant across a relative import and a shorthand property", () => {
  const sources = new Map([
    ["plugins/tasks/src/engine/names.ts", 'export const receipt = "tasks.receipts.consume" as const;'],
    [
      "plugins/tasks/src/engine/fixture.ts",
      'import {receipt as name} from "./names.js"; api.defineCapability({name});',
    ],
  ]);
  expect(extractDirectCapabilities("tasks", sources)).toEqual([{ plugin: "tasks", id: "tasks.receipts.consume" }]);
});

test.each([
  "defineCapability({name: chooseName()})",
  "defineCapability({name: `tasks.${action}`})",
  "defineCapability({[key]: 'tasks.private'})",
  "defineCapability({name: 'tasks.private', ...unknown})",
  "runtimeDefinition()",
])("rejects an unresolved private registration %s at its source line", (argument) => {
  const source = 'import {defineCapability} from "@huhu/kernel";\n\napi.defineCapability(' + argument + ");";
  expect(() => extractDirectCapabilities("tasks", new Map([["plugins/tasks/src/engine/fixture.ts", source]]))).toThrow(
    "plugins/tasks/src/engine/fixture.ts:3: cannot statically resolve api.defineCapability name",
  );
});

const fixtureFile = "plugins/homecli/src/engine/fixture.ts";
/** @param {...string} lines */
function extractFixture(...lines) {
  return extractDirectCapabilities("homecli", new Map([[fixtureFile, lines.join("\n")]]));
}

test("preserves source order across direct calls, repeated aliases and nested scopes", () => {
  const entries = extractFixture(
    'import {defineCapability} from "@huhu/kernel";',
    'const register = api["defineCapability"];',
    "type Register = typeof api.defineCapability;",
    'register(defineCapability({name:"homecli.first"}));',
    'api.defineCapability({name:"homecli.second"});',
    'function another() { const local = register; local({name:"homecli.third"}); }',
  );
  expect(entries.map(({ id }) => id)).toEqual(["homecli.first", "homecli.second", "homecli.third"]);
});

test("checks every use of a local method alias without treating type references, a shadow or the kernel helper as registrations", () => {
  expect(
    extractFixture(
      'import {defineCapability as def} from "@huhu/kernel";',
      "const {defineCapability} = api;",
      "const reg = (defineCapability as typeof api.defineCapability)!;",
      "type Register = typeof reg;",
      "function unrelated(reg: Register) { return reg; }",
      'reg(def({name: "homecli.first"}));',
      'def({name: "homecli.helper"});',
      '((reg satisfies Register))({name: "homecli.second"});',
    ),
  ).toEqual([
    { plugin: "homecli", id: "homecli.first" },
    { plugin: "homecli", id: "homecli.second" },
  ]);
});

test.each([
  ["", "(api.defineCapability)(runtimeDefinition());"],
  ["const register = api.defineCapability; register({name: 'homecli.first'});", "register(runtimeDefinition());"],
  ["", "consume(api.defineCapability);"],
  ["", 'let register = api["defineCapability"];'],
  ["", "const send = () => (api.defineCapability!);"],
  ["", "api.defineCapability.bind(api);"],
  ["const { defineCapability: reg } = api;", "consume(reg);"],
  ["const { defineCapability } = api;", "const escaped = { defineCapability };"],
  ["const reg = api.defineCapability; const other = reg;", "let escaped = other;"],
  ["const reg = api.defineCapability;", "export {reg};"],
  ["", "let { defineCapability: reg } = api;"],
  ["", "({ defineCapability: reg } = api);"],
  ["", "api[chooseKey()](runtimeDefinition());"],
  ["const api = getApi();", "api[chooseKey()](runtimeDefinition());"],
  ["", "export const register = api.defineCapability; register({name: 'homecli.first'});"],
  ["const reg = api.defineCapability; reg({name: 'homecli.first'});", "returnValue(reg);"],
  ["const {defineCapability} = api;", "const send = () => defineCapability;"],
])("rejects unsafe registration use at the use site: %s %s", (setup, use) => {
  expect(() => extractFixture(setup, "", use)).toThrow(`${fixtureFile}:3:`);
});

const localCap = 'const cap = { ...definition, name: "homecli.original" };';
test("keeps a proven local definition and ignores writes to a different symbol", () => {
  expect(
    extractFixture(
      localCap,
      "function mutateOther(cap) { cap.name = chooseName(); }",
      "const alias = cap; const label = alias.name;",
      "api.defineCapability(alias);",
    ),
  ).toEqual([{ plugin: "homecli", id: "homecli.original" }]);
});

test.each([
  "cap.name = chooseName();",
  'cap["name"] = chooseName();',
  "delete cap.name;",
  "cap.handler = another;",
  "(cap as CapabilityDefinition).name ||= chooseName();",
  "({ value: cap.name } = updates);",
  "Object.assign(cap, overrides);",
  "mutate(cap);",
  "const alias = (cap as CapabilityDefinition); mutate(alias);",
  "const alter = () => { cap.name = chooseName(); };",
  "const leaked = {cap};",
  "const leak = () => cap;",
])("rejects a mutable or escaped local definition at its registration: %s", (mutation) => {
  expect(() =>
    extractFixture(
      "function registerAnother(api, definition, chooseName) {",
      localCap,
      mutation,
      "api.defineCapability(cap);",
      "}",
    ),
  ).toThrow(`${fixtureFile}:4: cannot statically resolve api.defineCapability name`);
});

test("follows the identity of a definition returned by the kernel helper", () => {
  expect(() =>
    extractFixture(
      'import {defineCapability as def} from "@huhu/kernel";',
      localCap,
      "const wrapped = def(cap); wrapped.name = chooseName();",
      "api.defineCapability(cap);",
    ),
  ).toThrow(`${fixtureFile}:4:`);
});

const literalFactory = 'function makeCaps(): [{ name: string }] { return [{ name: "homecli.original" }]; }';
/** @param {string} statement */
const tupleFactory = (statement) =>
  `function makeCaps() { const defs = [{ name: "homecli.original" }]; ${statement} return defs; }`;
const destructure = "const [cap] = makeCaps();";
const accessor = 'const cap = { name: "homecli.original", get x() { this.name = "changed"; return 1; } };';

test.each([
  ["literal tuple", literalFactory, destructure, ""],
  ["tuple item changed before return", tupleFactory('defs[0].name = "changed";'), destructure, ""],
  ["tuple escaped before return", tupleFactory("mutate(defs);"), destructure, ""],
  ["conditional early return", tupleFactory('if (condition) return [{ name: "changed" }];'), destructure, ""],
  ["write after destructuring", literalFactory, destructure, "cap.name = chooseName();"],
  ["getter read", accessor, "", "void cap.x;"],
  ["getter read via alias", accessor, "const alias = cap;", 'void alias["x"];'],
  ["getter read via spread", accessor, "", "const copy = {...cap};"],
  ["unknown property", localCap, "", "void cap.unknown;"],
  ["unknown computed key", localCap, "", "void cap[key];"],
  ["definition used as its own computed key", localCap, "", "void cap[cap as unknown as string];"],
])("rejects %s at the registration line", (_reason, setup, binding, use) => {
  expect(() => extractFixture(setup, binding, use, "api.defineCapability(cap);")).toThrow(
    `${fixtureFile}:4: cannot statically resolve api.defineCapability name`,
  );
});
