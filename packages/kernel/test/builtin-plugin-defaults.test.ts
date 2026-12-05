import { readdirSync, readFileSync } from "node:fs";
import { PluginManifestSchema } from "@huhu/contracts";
import { expect, test } from "vitest";
import { createMcpSourcePlugin } from "../src/mcp-sources/index.js";

test("ten bundled manifests and the built-in MCP plugin declare the approved defaults", () => {
  const directory = new URL("../../../plugins/", import.meta.url);
  const bundled = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => PluginManifestSchema.parse(JSON.parse(readFileSync(new URL(`${entry.name}/huhu-plugin.json`, directory), "utf8"))));
  const mcp = createMcpSourcePlugin({ hostId: "fixture-host", vaultInstance: "fixture-vault", isBuiltinName: () => false, publishSignal: () => undefined });
  const manifests = [...bundled, mcp.manifest];
  expect(manifests).toHaveLength(11);
  expect(Object.fromEntries(manifests.map((manifest) => [manifest.id, manifest.defaultEnabled]))).toEqual({
    automations: true,
    homecli: false,
    inbox: false,
    ledger: false,
    mail: false,
    mcp: false,
    notes: true,
    safe: false,
    ssh: false,
    tasks: true,
    versioning: false,
  });
});
