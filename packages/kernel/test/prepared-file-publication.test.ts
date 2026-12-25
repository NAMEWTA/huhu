import { PluginManifestSchema } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import {
  CapabilityRegistry,
  createHuhuContext,
  EventBus,
  PluginManager,
  type PreparedFilePublication,
  type VaultServices,
} from "../src/index.js";

test("prepared ordinary file publication keeps the builtin Notes batch internal and normal event callbacks unchanged", async () => {
  const bus = new EventBus(() => "fixture");
  const { root, facade } = createHuhuContext({
    registry: new CapabilityRegistry(),
    events: bus,
    vault: { vaultId: "fixture" } as VaultServices,
    call: async () => null,
  });
  const manager = new PluginManager(root, facade, bus);
  const completed = vi.fn();
  const notes = vi.fn();
  const external = vi.fn();
  const anotherBuiltin = vi.fn();
  const direct = vi.fn();
  let owner: PreparedFilePublication | undefined;
  const paths = Array.from({ length: 65 }, (_, i) => `ordinary/note-${i}.md`);
  for (const [id, origin, capture] of [
    ["notes", "builtin", notes],
    ["ordinary-external", "external", external],
    ["ordinary-builtin", "builtin", anotherBuiltin],
  ] as const) {
    manager.register({
      manifest: PluginManifestSchema.parse({
        id,
        origin,
        permissions: [],
        defaultEnabled: true,
        title: id,
        description: "",
        version: "1.0.0",
      }),
      apply: (_, api) => {
        api.events.subscribe((...args) => {
          if (args[0].type !== "vault.fileChanged") return;
          capture(...args);
          if (id !== "notes" || !args[1]) return;
          const batch = args[1];
          if (!owner) owner = batch;
          expect(batch).toBe(owner);
          batch.afterPublication(completed);
        });
      },
    });
  }
  const off = bus.subscribe((event) => {
    if (event.type === "vault.fileChanged") direct(event);
  });
  try {
    for (const id of ["notes", "ordinary-external", "ordinary-builtin"])
      expect(await manager.enable(id)).toBe("active");
    const ordinary = bus.publish("vault.fileChanged", { path: "before.md", change: "modified" });
    for (const capture of [notes, external, anotherBuiltin, direct])
      expect(capture.mock.calls).toEqual([[ordinary]]);
    for (const capture of [notes, external, anotherBuiltin, direct]) capture.mockClear();

    const beforeFile = vi.fn((relative: string) => {
      expect(relative).toBe(paths[beforeFile.mock.calls.length - 1]);
      expect(completed).not.toHaveBeenCalled();
    });
    await bus.publishPreparedFiles(paths, beforeFile);
    expect(beforeFile.mock.calls.map(([relative]) => relative)).toEqual(paths);
    expect(completed).toHaveBeenCalledTimes(1);
    expect(owner).toBeDefined();
    const events = direct.mock.calls.map(([event]) => event);
    expect(events.map((event) => event.payload.path)).toEqual(paths);
    for (const event of events) expect(Object.keys(event).sort()).toEqual(["at", "id", "payload", "type", "vaultId"]);
    expect(external.mock.calls).toEqual(direct.mock.calls);
    expect(anotherBuiltin.mock.calls).toEqual(direct.mock.calls);
    expect(notes.mock.calls).toEqual(events.map((event) => [event, owner]));
    expect(events.map((event) => event.payload.change)).toEqual(paths.map(() => "created"));
    const after = bus.publish("vault.fileChanged", { path: "after.md", change: "modified" });
    for (const capture of [notes, external, anotherBuiltin, direct])
      expect(capture).toHaveBeenLastCalledWith(after);
  } finally {
    off();
    await manager.disposeAll();
  }
});
