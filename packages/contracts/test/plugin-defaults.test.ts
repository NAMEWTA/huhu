import {
  PluginDiagnosticReasonCodeSchema,
  PluginManifestSchema,
  PluginReasonCodeSchema,
  desiredEnabled,
  type PluginSelection,
  type PluginStatus,
} from "@huhu/contracts";
import { describe, expect, test } from "vitest";
import meetingNotesManifest from "../../../skills/huhu-dev/assets/meeting-notes/huhu-plugin.json";

const manifestFields = { id: "test-plugin", title: "Test plugin", description: "", version: "1.0.0" };

describe.each([
  { declaration: "true", fields: { defaultEnabled: true }, defaultValue: true },
  { declaration: "false", fields: { defaultEnabled: false }, defaultValue: false },
  { declaration: "omitted", fields: {}, defaultValue: false },
])("a manifest with defaultEnabled $declaration", ({ fields, defaultValue }) => {
  const manifest = PluginManifestSchema.parse({ ...manifestFields, origin: "builtin", ...fields });

  test.each([
    { selection: { source: "default" }, expected: { selectionSource: "default", desiredEnabled: defaultValue } },
    { selection: { source: "user", enabled: true }, expected: { selectionSource: "user", desiredEnabled: true } },
    { selection: { source: "user", enabled: false }, expected: { selectionSource: "user", desiredEnabled: false } },
  ] satisfies { selection: PluginSelection; expected: Pick<PluginStatus, "selectionSource" | "desiredEnabled"> }[])(
    "keeps the choice and source $selection with result $expected",
    ({ selection, expected }) => {
      const actual = {
        selectionSource: selection.source,
        desiredEnabled: desiredEnabled(manifest, selection),
      } satisfies Pick<PluginStatus, "selectionSource" | "desiredEnabled">;
      expect(actual).toEqual(expected);
    },
  );
});

describe.each(["builtin", "external"] as const)("%s plugin manifest parsing", (origin) => {
  test.each([true, false])("retains the literal %s", (defaultEnabled) => {
    const parsed = PluginManifestSchema.parse({ ...manifestFields, origin, defaultEnabled });
    expect(parsed).toHaveProperty("defaultEnabled", defaultEnabled);
  });

  test("leaves an omitted default absent", () => {
    const parsed = PluginManifestSchema.parse({ ...manifestFields, origin });
    expect(parsed).not.toHaveProperty("defaultEnabled");
  });

  test.each(["false", 1, 0, null])("rejects the non-boolean value %j at defaultEnabled", (defaultEnabled) => {
    const parsed = PluginManifestSchema.safeParse({ ...manifestFields, origin, defaultEnabled });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues).toContainEqual(
      expect.objectContaining({ code: "invalid_type", path: ["defaultEnabled"], expected: "boolean" }),
    );
  });
});

test("the author guide example parses as an external command with an explicit off default", () => {
  const manifest = PluginManifestSchema.parse(meetingNotesManifest);
  expect(manifest.origin).toBe("external");
  expect(manifest.defaultEnabled).toBe(false);
  expect(manifest.dependsOn).toEqual(["notes"]);
  expect(manifest.contributes.commandDescriptors).toEqual([
    expect.objectContaining({ commandId: "create", owner: manifest.id, dependencies: ["notes.create"] }),
  ]);
  expect(desiredEnabled(manifest, { source: "default" })).toBe(false);
  expect(desiredEnabled(manifest, { source: "user", enabled: true })).toBe(true);
});

describe("plugin status reason codes", () => {
  test("shares the eight diagnostics and includes the two plugin lifecycle messages", () => {
    const diagnostics = [
      "plugin-disabled",
      "missing-dependency",
      "dependency-disabled",
      "untrusted",
      "hash-mismatch",
      "read-only",
      "activation-failed",
      "invalid-manifest",
    ];
    expect(PluginDiagnosticReasonCodeSchema.options).toEqual(diagnostics);
    expect(PluginReasonCodeSchema.options).toEqual([...diagnostics, "awaiting-activation", "cleanup-unconfirmed"]);

    for (const reason of ["awaiting-activation", "cleanup-unconfirmed"]) {
      expect(PluginReasonCodeSchema.parse(reason)).toBe(reason);
      expect(PluginDiagnosticReasonCodeSchema.safeParse(reason).success).toBe(false);
    }
    expect(PluginReasonCodeSchema.safeParse("unknown").success).toBe(false);
  });
});
