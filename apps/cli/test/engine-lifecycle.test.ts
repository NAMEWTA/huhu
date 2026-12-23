import { randomUUID } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { OccurrenceDetailSchema, PlanHistoryPageSchema, PlanMutationResultSchema, type PlanRef } from "@huhu/contracts";
import { engineEndpointPath, probeEngine, readEngineEndpoint, Vault } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { connect, engineLifecycle } from "../src/connect.js";
import { run } from "../src/main.js";

const engineEntry = path.resolve(import.meta.dirname, "../../engine/src/main.ts");

test.skipIf(!process.getuid)(
  "常驻 Engine 在无页面时运行计划，CLI 同实例，重启记录错过，原计划改期只通知一次",
  { timeout: 55_000 },
  async () => {
    const root = mkdtempSync(path.join(tmpdir(), "huhu-engine-lifecycle-"));
    const other = mkdtempSync(path.join(tmpdir(), "huhu-engine-lifecycle-other-"));
    const command = async (action: string, vault = root, extra: string[] = []) => {
      const output: string[] = [];
      const errors: string[] = [];
      const code = await run(["engine", action, "--vault", vault, "--json", ...extra], {
        out: (line) => output.push(line),
        err: (line) => errors.push(line),
      });
      return {
        code,
        ...(output.length > 0 && { result: JSON.parse(output.join("")) }),
        ...(errors.length > 0 && { error: errors.join("\n") }),
      };
    };
    const attach = async () => {
      const record = readEngineEndpoint(root);
      if (record.state !== "running") throw new Error(`expected live Engine, got ${record.state}`);
      const { status, rendererToken } = await probeEngine(record.endpoint, "attach");
      const baseUrl = `http://127.0.0.1:${status.port}`;
      const call = async <T = unknown>(capability: string, input: unknown = {}): Promise<T> => {
        const response = await fetch(`${baseUrl}/api/v1/call`, {
          method: "POST",
          headers: { authorization: `Bearer ${rendererToken}`, "content-type": "application/json" },
          body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
        });
        const reply = await response.json();
        if (!reply || typeof reply !== "object" || !("ok" in reply) || reply.ok !== true || !("data" in reply)) {
          throw new Error(`Engine call failed: ${capability} ${JSON.stringify(reply)}`);
        }
        return reply.data as T;
      };
      return { status, baseUrl, call };
    };
    try {
      await (await Vault.open(root, { create: true })).close();
      await (await Vault.open(other, { create: true })).close();
      vi.stubEnv("HUHU_ENGINE_ENTRY", engineEntry);
      vi.stubEnv("HUHU_DESKTOP_USER_DATA", path.join(root, "instance-data"));
      expect(await command("status")).toEqual({ code: 0, result: { state: "stopped" } });
      const duplicates = await Promise.all([command("start"), command("start")]);
      expect(duplicates[0]).toMatchObject({
        code: 0,
        result: { state: "running", mode: "resident", pid: expect.any(Number) },
      });
      expect(duplicates[1]).toEqual(duplicates[0]);
      expect(duplicates[0].result).not.toHaveProperty("cliToken");
      expect(duplicates[0].result).not.toHaveProperty("rendererToken");
      expect(await command("start", root, ["--mode", "temporary"])).toMatchObject({
        code: 3,
        error: expect.stringContaining("请先停止"),
      });

      const guide = path.join(root, ".agents/skills/huhu-guide/SKILL.md");
      const bundled = readFileSync(guide);
      writeFileSync(guide, "外部编辑");
      await command("status");
      expect(readFileSync(guide, "utf8")).toBe("外部编辑");
      let host = await attach();
      expect(readFileSync(guide)).toEqual(bundled);
      expect(await connect(root, { engineEntry: "" })).toMatchObject({
        baseUrl: host.baseUrl,
        vaultId: host.status.vaultId,
      });
      await host.call("plugins.setEnabled", { id: "mcp", enabled: true });
      await host.call("gateway.mcp.update", { enabled: true });
      mkdirSync(path.dirname(engineEndpointPath(other)), { recursive: true });
      copyFileSync(engineEndpointPath(root), engineEndpointPath(other));
      expect(await command("stop", other)).toMatchObject({
        code: 3,
        error: expect.stringContaining("不属于所选 Vault"),
      });
      expect(await command("status")).toEqual(duplicates[0]);

      await host.call("settings.update", { patch: { dateTime: { zone: "UTC" } } });
      const writePlan = async (
        operation: "createUser" | "pause" | "resume" | "update",
        input: object,
        intentId = randomUUID(),
      ) => {
        const saved = PlanMutationResultSchema.parse(
          await host.call(`automations.plans.${operation}`, { ...input, intentId }),
        );
        if (saved.outcome !== "completed") throw new Error(JSON.stringify(saved));
        return saved.plan;
      };
      const online = await writePlan("createUser", {
        actionId: "automations.reminder.notify",
        target: { kind: "vault", id: host.status.vaultId },
        trigger: { kind: "once", at: new Date(Date.now() + 3_000).toISOString() },
        params: { text: "在线", mode: "notification" },
        intent: "paused",
      });
      await writePlan("resume", { planId: online.planId, expectedRevision: online.revision });
      await expect.poll(() => host.call("notifications.list"), { timeout: 7_000 }).toMatchObject([{ title: "在线" }]);
      const addReminder = async (title: string, at: string, enabled = true) => {
        const task = await host.call<{ id: string }>("tasks.create", { title, type: "human" });
        const draft = {
          actionId: "tasks.todo.remind",
          target: { kind: "task", id: task.id },
          trigger: { kind: "once", at },
          params: {},
          intent: "enabled",
        };
        const intentId = randomUUID();
        const plan = await writePlan("createUser", draft, intentId);
        expect(await writePlan("createUser", draft, intentId)).toEqual(plan);
        return enabled ? plan : writePlan("pause", { planId: plan.planId, expectedRevision: plan.revision });
      };
      const history = async ({ planId }: PlanRef) =>
        PlanHistoryPageSchema.parse(await host.call("automations.plans.history", { planId, limit: 10 })).occurrences;
      const detail = async (occurrenceId: string) =>
        OccurrenceDetailSchema.parse(await host.call("automations.plans.readOccurrence", { occurrenceId }));
      const notices = () =>
        host.call<{ id: string; title: string; occurrence?: { planId: string; occurrenceId: string } }[]>(
          "notifications.list",
        );
      const before = await notices();
      const future = new Date(Date.now() + 3_100).toISOString();
      const due = await addReminder("停机期间到点", future);
      const paused = await addReminder("已停用", future, false);
      expect(due).toMatchObject({ nextAt: future, intent: "enabled" });
      expect(paused).toMatchObject({ nextAt: null, intent: "paused" });
      expect(await history(due)).toEqual([]);
      expect(await history(paused)).toEqual([]);
      expect(await command("stop")).toEqual({ code: 0, result: { state: "stopped" } });
      expect(readEngineEndpoint(root).state).toBe("stopped");
      expect(Date.now()).toBeLessThan(Date.parse(future));
      // Restart outside the scheduler's one-second heartbeat tolerance for skip.
      await delay(Math.max(0, Date.parse(future) + 1_100 - Date.now()));

      const first = host;
      expect(await command("start")).toMatchObject({ code: 0, result: { mode: "resident", state: "running" } });
      host = await attach();
      expect(host.baseUrl).toBe(first.baseUrl);
      expect(host.status.vaultId).toBe(first.status.vaultId);
      await expect
        .poll(() => history(due))
        .toMatchObject([
          {
            plan: { planId: due.planId, revision: due.revision },
            timing: { trigger: "scheduled", scheduledFor: future },
            state: "missed",
            reason: "outside-schedule-window",
            actualAt: null,
          },
        ]);
      const [missed] = await history(due);
      expect(await detail(missed!.occurrenceId)).toEqual({ occurrence: missed, effects: [] });
      expect(await notices()).toEqual(before);

      const nextAt = new Date(Date.now() + 3_000).toISOString();
      const updated = await writePlan("update", {
        planId: due.planId,
        expectedRevision: due.revision,
        patch: { "trigger.at": nextAt },
      });
      const expectedHistory = [
        {
          plan: { planId: due.planId, revision: updated.revision },
          timing: { trigger: "scheduled", scheduledFor: nextAt },
          phase: "acknowledged",
          state: "completed",
        },
        missed,
      ];
      await expect.poll(() => history(due), { timeout: 7_000 }).toMatchObject(expectedHistory);
      const journal = await history(due);
      const delivered = await detail(journal[0]!.occurrenceId);
      expect(delivered.occurrence).toEqual(journal[0]);
      expect(delivered.effects).toMatchObject([
        { state: "completed", occurrenceId: journal[0]!.occurrenceId, domainRef: { kind: "notification" } },
      ]);
      const check = async () => {
        const notifications = await notices();
        expect(notifications.map(({ title }) => title).sort()).toEqual(["任务提醒：停机期间到点", "在线"].sort());
        expect(notifications.find(({ id }) => id === delivered.effects[0]!.domainRef!.id)).toMatchObject({
          title: "任务提醒：停机期间到点",
          occurrence: { planId: due.planId, occurrenceId: journal[0]!.occurrenceId },
        });
        expect(await history(due)).toEqual(journal);
        expect(await detail(journal[0]!.occurrenceId)).toEqual(delivered);
        expect(await host.call("automations.plans.read", { planId: paused.planId })).toMatchObject({
          revision: paused.revision,
          state: "paused",
          nextAt: null,
        });
        expect(await history(paused)).toEqual([]);
      };
      await check();
      await command("stop");
      await engineLifecycle("start", root, "temporary", { engineEntry, idleExitMs: 850 });
      host = await attach();
      expect(host.status.mode).toBe("temporary");
      await check();
      await expect.poll(() => readEngineEndpoint(root).state, { timeout: 5_000 }).toBe("stopped");
    } finally {
      try {
        await engineLifecycle("stop", root);
      } finally {
        vi.unstubAllEnvs();
        rmSync(root, { recursive: true, force: true });
        rmSync(other, { recursive: true, force: true });
      }
    }
  },
);
