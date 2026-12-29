import { readdirSync, readFileSync } from "node:fs";
import { PluginManifestSchema } from "@huhu/contracts";
import { expect, test } from "vitest";

test("all bundled manifests declare the approved defaults", () => {
  const directory = new URL("../../../plugins/", import.meta.url);
  const manifests = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) =>
      PluginManifestSchema.parse(
        JSON.parse(readFileSync(new URL(`${entry.name}/huhu-plugin.json`, directory), "utf8")),
      ),
    );
  expect(new Set(manifests.map(({ id }) => id)).size).toBe(manifests.length);
  expect(Object.fromEntries(manifests.map((manifest) => [manifest.id, manifest.defaultEnabled]))).toEqual({
    automations: true,
    homecli: false,
    ledger: false,
    mail: false,
    mcp: true,
    notes: true,
    safe: false,
    ssh: false,
    tasks: true,
    tools: false,
    versioning: false,
  });
});
