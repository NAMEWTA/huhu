import type { CapabilityCatalogEntry, McpCatalogView, McpSourcesView } from "@huhu/contracts";
import { expect, it, vi } from "vitest";
import {
  canChangeTool,
  matchTools,
  mcpAvailability,
  previewToolChanges,
  saveToolPlan,
  toolDirectory,
  toolStatus,
} from "../src/ui/tool-directory.js";

function capability(name: string, plugin: string, patch: Partial<CapabilityCatalogEntry> = {}): CapabilityCatalogEntry {
  return {
    name,
    title: name,
    plugin,
    scope: "read",
    description: "Cached excerpt",
    input: {},
    output: {},
    exposable: true,
    availability: "active",
    selected: false,
    exposed: false,
    ...patch,
  };
}

function externalSource(sourceId: string, displayName: string): McpSourcesView["sources"][number] {
  return {
    source: {
      sourceId,
      displayName,
      namespace: sourceId,
      configuration: {
        transport: "streamable-http",
        url: "http://localhost",
        headers: {},
        authentication: { kind: "none" },
      },
      revision: 0,
      enabled: true,
    },
    state: "ready",
    approved: false,
    checkedAt: null,
    diagnostic: null,
    credential: { state: "unconfigured", account: null },
  };
}

const catalog: McpCatalogView = {
  catalogRevision: 4,
  policyRevision: 9,
  entries: [
    {
      kind: "tool",
      sourceId: "builtin",
      upstreamIdentity: "notes.list",
      publicKey: "notes_list",
      description: "",
      selected: false,
    },
    {
      kind: "tool",
      sourceId: "notes",
      upstreamIdentity: "echo",
      publicKey: "notes_fixture__echo",
      description: "Cached output",
      selected: true,
    },
    {
      kind: "tool",
      sourceId: "fixture",
      upstreamIdentity: "echo",
      publicKey: "other__echo",
      description: "Echo",
      selected: false,
    },
    {
      kind: "prompt",
      sourceId: "fixture",
      upstreamIdentity: "echo",
      publicKey: "other__echo",
      description: "",
      selected: false,
    },
  ],
};

it("requires matching service and host status and a visible endpoint", () => {
  const mcp = { enabled: true, url: null, activePort: 42001, configuredPort: null, restartRequired: false };
  const host = {
    listener: { state: "stopped", reason: "disabled", requested: null },
    engineMode: "resident",
    mcpEnabled: true,
    localMcpUrl: null,
  } as const;
  expect(mcpAvailability(mcp, undefined)).toBe("unknown");
  expect(mcpAvailability(mcp, host)).toBe("unknown");
  expect(mcpAvailability(mcp, { ...host, localMcpUrl: "http://127.0.0.1:42001/mcp" })).toBe("ready");
  expect(mcpAvailability({ ...mcp, enabled: false }, host)).toBe("unknown");
  expect(mcpAvailability({ ...mcp, enabled: false }, { ...host, mcpEnabled: false })).toBe("closed");
});

it("keeps the saved choice separate from runtime, publication, SSH grants and source availability", () => {
  const selected = { selected: true, exposed: true };
  const { rows } = toolDirectory(
    [
      capability("tasks.list", "tasks", selected),
      capability("tasks.create", "tasks", { selected: true, availability: "plugin-disabled" }),
      capability("tasks.update", "tasks", { selected: true }),
      capability("ssh.list", "ssh", selected),
    ],
    catalog,
    [{ ...externalSource("notes", "Docs"), state: "offline" }],
  );
  expect(toolStatus(rows[0]!, "closed")).toBe("服务已关闭");
  expect(toolStatus(rows[0]!, "unknown")).toBe("服务状态未知");
  expect(rows.map((row) => toolStatus(row, "ready", 0))).toEqual([
    "可调用",
    "模块已停用",
    "尚未生效",
    "无授权主机",
    "来源离线",
    "来源状态未知",
  ]);
  expect(toolStatus(rows[3]!, "ready", 1)).toBe("可调用");
  expect(matchTools(rows, "", [], ["open"]).map((row) => row.name)).toContain("notes_fixture__echo");
});

it("uses namespaced source filters and combines text, sources and selected states", () => {
  expect(toolDirectory([], undefined, []).rows).toEqual([]);
  const { rows, sources } = toolDirectory([capability("notes.list", "notes")], catalog, [
    externalSource("notes", "Docs A"),
    externalSource("fixture", "Docs B"),
  ]);
  expect(sources.map(({ id }) => id)).toEqual(
    expect.arrayContaining(["builtin:notes", "external:notes", "external:fixture"]),
  );
  expect(rows.map(({ name }) => name)).toEqual(["notes.list", "notes_fixture__echo", "other__echo"]);
  expect(matchTools(rows, " CACHED ", ["builtin:notes", "external:notes"], ["closed"]).map(({ name }) => name)).toEqual(
    ["notes.list"],
  );
  expect(
    matchTools(rows, "echo", ["external:notes", "external:fixture"], ["open", "closed"]).map(({ name }) => name),
  ).toEqual(["notes_fixture__echo", "other__echo"]);
});

it("preserves individual opening, unavailable, revocation, and unpublishable tool rules", () => {
  const { rows } = toolDirectory(
    [
      capability("safe.reveal", "safe", { individualExposure: true }),
      capability("tasks.create", "tasks", { availability: "plugin-disabled", selected: true }),
      capability("access.keys.create", "kernel", { exposable: false }),
    ],
    catalog,
    [externalSource("notes", "Docs A")],
  );
  expect(canChangeTool(rows[0]!, true, false)).toBe(true);
  expect(canChangeTool(rows[0]!, true, true)).toBe(false);
  expect(canChangeTool(rows[1]!, true, false)).toBe(false);
  expect(canChangeTool(rows[1]!, false, true)).toBe(true);
  expect(canChangeTool(rows[2]!, true, false)).toBe(false);
  expect(canChangeTool(rows[3]!, false, true)).toBe(true);
  expect(canChangeTool(rows[4]!, true, false)).toBe(false);
});

it("previews and writes both policy kinds as scoped patches with their original CAS revisions", async () => {
  const { rows } = toolDirectory([capability("notes.list", "notes")], catalog, [
    externalSource("notes", "Docs A"),
    externalSource("fixture", "Docs B"),
  ]);
  const call = vi.fn(async (name: string) => {
    if (name === "gateway.policy.preview")
      return {
        revision: 12,
        catalogRevision: "hash",
        targets: [{ capability: "notes.list", selected: false, exposed: true, risk: "normal", scope: "read" }],
      };
    return { revision: 13 };
  });
  const engine = { call: call as unknown as Parameters<typeof previewToolChanges>[0]["call"] };
  const [builtin, external] = await previewToolChanges(
    engine,
    [
      { row: rows[0]!, selected: true },
      { row: rows[1]!, selected: false },
    ],
    { builtin: 12, external: catalog },
  );
  const changes = [{ capability: "notes.list", exposed: true }];
  const choices = [{ sourceId: "notes", kind: "tool", upstreamIdentity: "echo", selected: false }];
  expect(call.mock.calls).toEqual([
    ["gateway.policy.preview", { changes, expectedRevision: 12 }],
    ["mcp.policy.preview", { choices, expectedPolicyRevision: 9, expectedCatalogRevision: 4 }],
  ]);
  expect(builtin?.targets).toMatchObject([{ name: "notes.list", before: false, after: true }]);
  expect(external?.targets).toMatchObject([{ name: "notes_fixture__echo", before: true, after: false }]);
  await saveToolPlan(engine, builtin!);
  await saveToolPlan(engine, external!);
  expect(call.mock.calls.slice(2)).toEqual([
    [
      "gateway.policy.update",
      { changes, expectedRevision: 12, catalogRevision: "hash" },
      { write: true, idempotencyKey: builtin?.requestId },
    ],
    [
      "mcp.policy.update",
      { choices, expectedPolicyRevision: 9, expectedCatalogRevision: 4 },
      { write: true, idempotencyKey: external?.requestId },
    ],
  ]);
});
