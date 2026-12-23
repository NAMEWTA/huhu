import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { OccurrenceDetailSchema, PlanMutationResultSchema, type EventPayload, type TaskDto } from "@huhu/contracts";
import { Vault } from "@huhu/vault";
import { expect, test } from "vitest";
import { WebSocket } from "ws";
import { boot, type RunningEngine } from "../src/boot.js";

test("retired periodic files survive opening and reopening while live plans and receipts notify authenticated clients", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-periodic-retirement-"));
  const sockets: WebSocket[] = [];
  let engine: RunningEngine | undefined;
  try {
    const vault = await Vault.open(root, { create: true });
    await vault.close();
    const directory = path.join(vault.stateDir, "automations");
    const oldPlan = "retired-periodic";
    const oldOccurrence = "periodic-" + "a".repeat(64);
    const at = "2025-01-01T00:00:00.000Z";
    const revision = randomUUID();
    const object = { kind: "vault", id: vault.id };
    const plan = {
      planId: oldPlan,
      revision,
      title: "旧周期",
      owner: "old-owner",
      machineId: "old-machine",
      createdAt: at,
      updatedAt: at,
      lastOccurrence: oldOccurrence,
      intent: "enabled",
      everySeconds: 1,
      source: { plugin: "notes", object },
      action: { capability: "wiki.compile", object, summary: "旧周期" },
    };
    const occurrence = {
      occurrenceId: oldOccurrence,
      plan: { planId: oldPlan, revision },
      timing: { trigger: "manual" },
      state: "completed",
      acceptedAt: at,
      frozenInput: { revision: 0, digest: "original", input: null },
      execution: null,
      effects: [],
    };
    const files = [
      path.join(directory, "periodic-plans.json"),
      path.join(directory, "periodic-occurrences", oldOccurrence + ".json"),
      path.join(directory, "periodic-occurrences.sqlite"),
    ] as const;
    mkdirSync(path.dirname(files[1]), { recursive: true });
    writeFileSync(files[0], JSON.stringify({ plans: [plan], imported: ["notes"] }) + "\n");
    writeFileSync(files[1], JSON.stringify(occurrence) + "\n");
    const old = new DatabaseSync(files[2]);
    try {
      old.exec(
        "CREATE TABLE occurrences(sequence INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, plan TEXT NOT NULL, payload TEXT NOT NULL)",
      );
      old
        .prepare("INSERT INTO occurrences(id,plan,payload) VALUES (?,?,?)")
        .run(oldOccurrence, oldPlan, JSON.stringify(occurrence));
    } finally {
      old.close();
    }
    const originals = files.map((file) => readFileSync(file));

    engine = await boot({ vaultPath: root });
    const call = async (capability: string, input: object = {}) => {
      const result = await engine!.dispatcher.call("desktop", {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      });
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      return result.data;
    };
    const checkOld = async () => {
      expect(await call("automations.plans.read", { planId: oldPlan })).toBeNull();
      expect(await call("automations.plans.readOccurrence", { occurrenceId: oldOccurrence })).toBeNull();
      expect(await call("automations.plans.history", { planId: oldPlan, limit: 10 })).toMatchObject({
        occurrences: [],
      });
      expect(files.map((file) => readFileSync(file))).toEqual(originals);
    };
    await checkOld();
    const connect = async (token: string) => {
      const ws = new WebSocket(`ws://127.0.0.1:${engine!.port}/ws/events`, [`bearer.${token}`]);
      sockets.push(ws);
      const changes: EventPayload<"entity.changed">[] = [];
      ws.on("message", (raw) => {
        const frame = JSON.parse(String(raw));
        if (frame.type === "entity.changed") changes.push(frame.payload);
      });
      await new Promise<void>((resolve, reject) => {
        ws.once("open", resolve);
        ws.once("error", reject);
      });
      return changes;
    };
    await expect(connect(engine.cliToken)).rejects.toThrow(/403/);
    const subscribers = await Promise.all([connect(engine.rendererToken), connect(engine.rendererToken)]);
    const saved = PlanMutationResultSchema.parse(
      await call("automations.plans.createUser", {
        actionId: "automations.reminder.notify",
        target: object,
        params: { text: "新计划", mode: "both" },
        intent: "enabled",
        trigger: { kind: "interval", every: 24, unit: "hours" },
        intentId: randomUUID(),
      }),
    );
    if (saved.outcome !== "completed") throw new Error(JSON.stringify(saved));
    const { planId, revision: currentRevision } = saved.plan;
    const accepted = PlanMutationResultSchema.parse(
      await call("automations.plans.runNow", { planId, expectedRevision: currentRevision, intentId: randomUUID() }),
    );
    if (accepted.outcome !== "admitted") throw new Error(JSON.stringify(accepted));
    const { occurrenceId } = accepted.occurrence;
    const detail = async () =>
      OccurrenceDetailSchema.parse(await call("automations.plans.readOccurrence", { occurrenceId }));
    await expect
      .poll(async () => (await detail()).effects.map((effect) => effect.domainRef?.kind).sort(), { timeout: 15000 })
      .toEqual(["notification", "task"]);
    for (const changes of subscribers) {
      await expect
        .poll(() => changes.filter((row) => row.planId === planId))
        .toEqual(
          expect.arrayContaining([
            { kind: "automation-plan", planId, id: planId, sourcePlugin: "automations", op: "updated" },
            { kind: "automation-occurrence", planId, id: occurrenceId, sourcePlugin: "automations", op: "updated" },
          ]),
        );
    }
    for (const ws of sockets) ws.terminate();
    await engine.shutdown();
    engine = undefined;
    engine = await boot({ vaultPath: root });
    await checkOld();
    expect(await call("automations.plans.read", { planId })).toMatchObject({ planId, revision: currentRevision });
    const tasks = (await call("tasks.list")) as TaskDto[];
    expect(tasks).toHaveLength(1);
    expect((await detail()).effects).toContainEqual(
      expect.objectContaining({ domainRef: { kind: "task", id: tasks[0]!.id } }),
    );
  } finally {
    for (const ws of sockets) ws.terminate();
    await engine?.shutdown();
    rmSync(root, { recursive: true, force: true });
  }
}, 40000);
