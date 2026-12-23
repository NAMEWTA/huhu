import { beforeAll, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { checkPluginManifests, extractDirectCapabilities, readDeclarations } from "../../../scripts/check-plugin-manifests.mjs";

let declarations;
beforeAll(async () => {
  declarations = await readDeclarations();
}, 90_000);

function run(snapshot) {
  const issues = [];
  const status = checkPluginManifests(snapshot, (issue) => issues.push(issue));
  return { status, issues };
}

test("the real desktop, engine, UI and CSS registrations agree with all ten builtin manifests", () => {
  expect(declarations.engine).toHaveLength(10);
  expect(run(declarations)).toEqual({ status: 0, issues: [] });
  expect(declarations.manifests.safe.contributes.commands).toEqual(["safe.lock"]);
  expect(declarations.manifests.notes.contributes.commands).not.toContain("notes.openDaily");
  expect(declarations.manifests.notes.contributes.capabilities).toContain("notes.openDaily");
  expect(declarations.manifests.tasks.contributes.capabilities).toContain("tasks.receipts.consume");
  expect(declarations.manifests.homecli.contributes.capabilities).toContain("homecli.runs.dispatch");
  expect(declarations.manifests.versioning.contributes.capabilities).toEqual(expect.arrayContaining(["git.history", "sync.preview.file"]));
});

test.each([
  [
    "versioning.capabilities: missing git.history",
    (d) => {
      const c = d.manifests.versioning.contributes;
      c.capabilities = c.capabilities.filter((id) => id !== "git.history");
    },
  ],
  ["notes.capabilities: extra notes.unknown", (d) => d.manifests.notes.contributes.capabilities.push("notes.unknown")],
  ["safe.commands: missing safe.lock", (d) => d.manifests.safe.contributes.commands.pop()],
  ["tasks.modules: missing tasks", (d) => d.manifests.tasks.contributes.modules.pop()],
  ["homecli.settingsPages: missing homecli", (d) => d.manifests.homecli.contributes.settingsPages.pop()],
  ["ssh.homeWidgets: missing hosts", (d) => d.manifests.ssh.contributes.homeWidgets.pop()],
  ["tasks.dependsOn: unknown plugin nonexistent", (d) => d.manifests.tasks.dependsOn.push("nonexistent")],
  ["tasks.dependsOn: self dependency", (d) => d.manifests.tasks.dependsOn.push("tasks")],
  ["tasks.dependsOn: extra safe", (d) => d.manifests.tasks.dependsOn.push("safe")],
  [
    "dependsOn: cycle tasks -> homecli -> tasks",
    (d) => {
      d.manifests.tasks.dependsOn.push("homecli");
      d.manifests.homecli.dependsOn.push("tasks");
    },
  ],
  ["ledger.optionalDeps: missing notes", (d) => d.manifests.ledger.optionalDeps.pop()],
  [
    "mcp.defaultEnabled: expected true",
    (d) => {
      d.manifests.mcp.defaultEnabled = false;
    },
  ],
  [
    "mail.activation: expected vault-open",
    (d) => {
      d.manifests.mail.activation = "on-demand";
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
])("the offline checker exits nonzero for %s", (message, mutate) => {
  const snapshot = structuredClone(declarations);
  mutate(snapshot);
  const { status, issues } = run(snapshot);
  expect(status).toBe(1);
  expect(issues).toContainEqual(expect.stringContaining(message));
});

const dispatchFile = "plugins/homecli/src/engine/dispatch-capabilities.ts";
const dispatch = readFileSync(new URL("../../../" + dispatchFile, import.meta.url), "utf8");
const target = "homecli.workspaces.targets";

test.each(['"name": "homecli.workspaces.targets"', "[`name`]: `homecli.workspaces.targets`"])("extracts HomeCLI's aliased private registration with %s and rejects a missing manifest entry", (property) => {
  const source = dispatch.replace(`name: "${target}"`, property);
  expect(source).not.toBe(dispatch);
  const registrations = extractDirectCapabilities("homecli", new Map([[dispatchFile, source]]));
  expect(registrations).toHaveLength(7);
  expect(registrations).toContainEqual({ plugin: "homecli", id: target });
  const snapshot = structuredClone(declarations);
  const backend = snapshot.engine.find(({ id }) => id === "homecli");
  backend.capabilities = [...backend.capabilities.filter(({ id }) => !registrations.some((entry) => entry.id === id)), ...registrations];
  expect(run(snapshot)).toEqual({ status: 0, issues: [] });
  const listing = snapshot.manifests.homecli.contributes;
  listing.capabilities = listing.capabilities.filter((name) => name !== target);
  expect(run(snapshot)).toEqual({ status: 1, issues: [`homecli.capabilities: missing ${target}`] });
});

test("uses the local constant at the registration site", () => {
  const source = [
    'import {defineCapability as def} from "@huhu/kernel";',
    'const operation = "tasks.wrong";',
    "function register(api) {",
    '  const operation = "tasks.receipts.consume" as const;',
    "  api.defineCapability(def({name: operation}));",
    "}",
  ].join("\n");
  expect(extractDirectCapabilities("tasks", new Map([["fixture.ts", source]]))).toEqual([{ plugin: "tasks", id: "tasks.receipts.consume" }]);
});

test("follows a shared constant across a relative import and a shorthand property", () => {
  const sources = new Map([
    ["plugins/tasks/src/engine/names.ts", 'export const receipt = "tasks.receipts.consume" as const;'],
    ["plugins/tasks/src/engine/fixture.ts", 'import {receipt as name} from "./names.js"; api.defineCapability({name});'],
  ]);
  expect(extractDirectCapabilities("tasks", sources)).toEqual([{ plugin: "tasks", id: "tasks.receipts.consume" }]);
});

test.each(["defineCapability({name: chooseName()})", "defineCapability({name: `tasks.${action}`})", "defineCapability({[key]: 'tasks.private'})", "defineCapability({name: 'tasks.private', ...unknown})", "runtimeDefinition()"])(
  "rejects an unresolved private registration %s at its source line",
  (argument) => {
    const source = 'import {defineCapability} from "@huhu/kernel";\n\napi.defineCapability(' + argument + ");";
    expect(() => extractDirectCapabilities("tasks", new Map([["plugins/tasks/src/engine/fixture.ts", source]]))).toThrow("plugins/tasks/src/engine/fixture.ts:3: cannot statically resolve api.defineCapability name");
  },
);
