import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AutomationInspectResultSchema, errors, PluginManifestSchema } from "@huhu/contracts";
import { VaultFiles } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import fixtureManifest from "../../../tests/fixtures/automation-action/extension/huhu-plugin.json";
import { fixtureReceiptPath, readFixtureReceipt } from "../../../tests/fixtures/automation-action/receipts.js";
import {
  BUILTIN_ONLY_PERMISSIONS,
  CapabilityRegistry,
  createHuhuContext,
  EventBus,
  ExternalPlugins,
  PERMISSION_TABLE,
  permissionsAllow,
  PluginManager,
  type VaultServices,
} from "../src/index.js";
import { externalCommandDescriptors } from "../src/plugins/command-descriptors.js";

const extension = fileURLToPath(new URL("../../../tests/fixtures/automation-action/extension/", import.meta.url));

test.each([
  {
    name: "foreign action prefix",
    path: ["definition", "actionId"],
    mutate: (body: typeof fixtureManifest) => {
      body.contributes.automationActions[0]!.definition.actionId = "other.record";
    },
  },
  {
    name: "missing command",
    path: ["executeCommandId"],
    mutate: (body: typeof fixtureManifest) => {
      body.contributes.automationActions[0]!.executeCommandId = "missing";
    },
  },
  {
    name: "foreign command owner",
    path: ["executeCommandId"],
    mutate: (body: typeof fixtureManifest) => {
      body.contributes.commandDescriptors[1]!.owner = "other";
    },
  },
  {
    name: "write preflight",
    path: ["preflightCommandId"],
    mutate: (body: typeof fixtureManifest) => {
      body.contributes.commandDescriptors[0]!.scope = "write";
      body.contributes.commandDescriptors[0]!.retry = "durable-steps";
    },
  },
  {
    name: "write inspect",
    path: ["inspectCommandId"],
    mutate: (body: typeof fixtureManifest) => {
      body.contributes.commandDescriptors[2]!.scope = "write";
      body.contributes.commandDescriptors[2]!.retry = "durable-steps";
    },
  },
  {
    name: "duplicate command",
    path: ["executeCommandId"],
    mutate: (body: typeof fixtureManifest) => {
      body.contributes.commandDescriptors.push(body.contributes.commandDescriptors[1]!);
    },
  },
  {
    name: "shared phase command",
    path: ["inspectCommandId"],
    mutate: (body: typeof fixtureManifest) => {
      body.contributes.automationActions[0]!.inspectCommandId = "preflight";
    },
  },
  {
    name: "non-object output",
    path: ["executeCommandId"],
    mutate: (body: typeof fixtureManifest) => {
      body.contributes.commandDescriptors[1]!.output.type = "string";
    },
  },
])("rejects $name on the precise action declaration path", ({ path, mutate }) => {
  const body = structuredClone(fixtureManifest);
  mutate(body);
  const result = PluginManifestSchema.safeParse(body);
  expect(result.success).toBe(false);
  expect(result.error?.issues).toContainEqual(
    expect.objectContaining({ path: ["contributes", "automationActions", 0, ...path] }),
  );
});

test("rejects duplicate actions and undeclared fields of a manifest action", () => {
  const body = structuredClone(fixtureManifest);
  const action = body.contributes.automationActions[0]!;
  body.contributes.automationActions.push({ ...action });
  const duplicate = PluginManifestSchema.safeParse(body);
  expect(duplicate.error?.issues).toContainEqual(
    expect.objectContaining({ path: ["contributes", "automationActions", 1, "definition", "actionId"] }),
  );
  const unknown = {
    ...fixtureManifest,
    contributes: { ...fixtureManifest.contributes, automationActions: [{ ...action, caller: "desktop" }] },
  };
  expect(PluginManifestSchema.safeParse(unknown).success).toBe(false);
});

test("inspects the installable fixture and observes its domain receipt from outside the package", async () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-automation-action-"));
  const files = new VaultFiles(directory.path);
  const registry = new CapabilityRegistry();
  const events = new EventBus(() => "fixture-vault");
  const lifecycle = createHuhuContext({
    registry,
    events,
    vault: { vaultId: "fixture-vault", files } as VaultServices,
    call: async () => null,
  });
  const plugins = new PluginManager(lifecycle.root, lifecycle.facade, events);
  const external = new ExternalPlugins({
    root: directory.path,
    readOnly: files.readOnly,
    assertWritable: () => files.assertWritable(),
    registry,
    plugins,
    preferences: { selection: () => ({ source: "default" }), update: async () => ({ revision: 0 }) },
    vaultInstance: "fixture-instance",
    dispatcher: () => {
      throw new Error("inspection cannot dispatch");
    },
  });
  const info = external.inspect(extension);
  expect(info.manifest.contributes.automationActions).toHaveLength(1);
  expect(info.manifest.permissions).toContain("automations.register");
  expect(PERMISSION_TABLE["automations.register"]).toEqual([]);
  expect(BUILTIN_ONLY_PERMISSIONS.has("automations.register")).toBe(false);
  expect(permissionsAllow(["automations.register"], "notes.create", "write")).toBe(false);

  const descriptors = externalCommandDescriptors(info.manifest, info.manifest.version);
  expect(descriptors.map(({ commandId, capability }) => [commandId, capability.scope])).toEqual([
    ["preflight", "read"],
    ["execute", "write"],
    ["inspect", "read"],
  ]);
  type Handler = (
    input: unknown,
    context: {
      call: (
        capability: string,
        input: { path?: string; name?: string; body?: string },
        step?: string,
      ) => Promise<unknown>;
    },
  ) => Promise<unknown>;
  const handlers = new Map<string, Handler>();
  const loaded = (await import(path.join(info.dir, info.main))) as {
    activate(api: { registerCommand(id: string, handler: Handler): void }): void;
  };
  loaded.activate({
    registerCommand: (id, handler) => {
      handlers.set(id, handler);
    },
  });
  const call = vi.fn(async (capability: string, input: { path?: string; name?: string; body?: string }) => {
    if (capability === "notes.create" && input.name && input.body) {
      const path = `${input.name}.md`;
      await files.write(path, Buffer.from(input.body), { expectedVersion: null });
      return { path };
    }
    if (capability === "notes.read" && input.path) {
      const note = files.read(input.path);
      if (!note) throw errors.notFound("receipt missing");
      return { text: note.bytes.toString("utf8") };
    }
    throw errors.permissionDenied(capability);
  });
  const operationRef = "fixture-operation";
  const run = async (id: string, input: unknown) => {
    const descriptor = descriptors.find(({ commandId }) => commandId === id)!.capability;
    return descriptor.output.parse(await handlers.get(id)!(descriptor.input.parse(input), { call }));
  };
  expect(AutomationInspectResultSchema.parse(await run("inspect", { operationRef })).kind).toBe(
    "confirmed-not-accepted",
  );
  expect(readFixtureReceipt(files, operationRef)).toEqual({ state: "absent", count: 0 });
  await run("execute", { operationRef, target: { kind: "fixture-object", id: "first" }, params: {} });
  const effect = AutomationInspectResultSchema.parse(await run("inspect", { operationRef }));
  expect(effect).toMatchObject({ kind: "accepted", effect: { operationRef } });
  expect(readFixtureReceipt(new VaultFiles(directory.path), operationRef)).toEqual({
    state: "accepted",
    count: 1,
    path: fixtureReceiptPath(operationRef),
  });
  expect(call.mock.calls.filter(([name]) => name === "notes.create")).toHaveLength(1);
});
