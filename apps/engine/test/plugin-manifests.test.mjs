import { beforeAll, expect, test } from "vitest";
import { checkPluginManifests, readDeclarations } from "../../../scripts/check-plugin-manifests.mjs";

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
