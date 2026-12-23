import { seedPluginPreferences } from "./fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Occurrence } from "@huhu/contracts";
import { HerdrClient } from "@huhu/herdr-client";
import { NotificationStore } from "@huhu/kernel";
import type { HerdrCore } from "@huhu/plugin-homecli/engine";
import { PlanService } from "../../../plugins/automations/src/engine/plan-service.js";
import { expect, test, vi } from "vitest";
import { WebSocket } from "ws";
import { PlanScheduler } from "../../../plugins/automations/src/engine/plan-scheduler.js";
import { journalEntry, insertOccurrence } from "../../../plugins/automations/src/engine/plan-journal.js";
import { getPlan } from "../../../plugins/automations/src/engine/plan-records.js";
type PlanSummary = { planId: string; revision: string; lastOccurrence: { occurrenceId: string; state: string } | null };
import { fixtureProcessRunning } from "../../../plugins/homecli/test/fixtures/core-cli.js";
import { SessionsService } from "../../../plugins/homecli/src/engine/sessions.js";
import { boot, type RunningEngine } from "../src/boot.js";

const fixture = vi.hoisted(() => ({
  now: new Date("2030-02-01T01:00:00.000Z"),
  core: undefined as HerdrCore | undefined,
}));

vi.mock("@huhu/plugin-automations/engine", async (original) => {
  const plugin = await original<typeof import("@huhu/plugin-automations/engine")>();
  return {
    ...plugin,
    apply: ((ctx, api, options) =>
      plugin.apply(ctx, api, { ...options, now: () => fixture.now })) satisfies typeof plugin.apply,
  };
});

vi.mock("@huhu/plugin-homecli/engine", async (original) => {
  const plugin = await original<typeof import("@huhu/plugin-homecli/engine")>();
  return {
    ...plugin,
    apply: ((ctx, api, options) => {
      const applied = plugin.apply(ctx, api, options);
      fixture.core = applied.core;
      return applied;
    }) satisfies typeof plugin.apply,
  };
});

const bin = process.env["HUHU_HOMECLI_HC_BIN"] ?? "";
const title = "AU18 固定活动观察";
const fixtureCore = () => fixture.core;

function coreResources(pid: number) {
  const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
  const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
  const status = readFileSync(`/proc/${pid}/status`, "utf8");
  return {
    cpuTicks: Number(fields[11]) + Number(fields[12]),
    rssBytes: Number(/^VmRSS:\s+(\d+) kB$/m.exec(status)?.[1]) * 1024,
    voluntaryContextSwitches: Number(/^voluntary_ctxt_switches:\s+(\d+)$/m.exec(status)?.[1]),
  };
}

async function call<T>(engine: RunningEngine, capability: string, input: object, intentKey?: string) {
  const response = await fetch(`http://127.0.0.1:${engine.port}/api/v1/call`, {
    method: "POST",
    headers: { authorization: `Bearer ${engine.rendererToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: intentKey ?? randomUUID(),
      intentKey,
    }),
  });
  const body = await response.text();
  const parsed = JSON.parse(body) as { ok: boolean; data: T };
  expect(parsed, capability).toMatchObject({ ok: true });
  return { data: parsed.data, bytes: Buffer.byteLength(body) };
}

function subscribe(engine: RunningEngine) {
  const socket = new WebSocket(`ws://127.0.0.1:${engine.port}/ws/events`, [`bearer.${engine.rendererToken}`]);
  const notices: { id: string; bytes: number }[] = [];
  const ready = new Promise<void>((resolve, reject) => {
    socket.once("message", (raw) => {
      const hello = JSON.parse(raw.toString()) as { type: string };
      if (hello.type === "hello") resolve();
      else reject(new Error("缺少工作台事件握手"));
    });
    socket.once("error", reject);
  });
  socket.on("message", (raw) => {
    const text = raw.toString();
    const frame = JSON.parse(text) as { type: string; payload?: { id: string; title: string } };
    if (frame.type === "notification.created" && frame.payload?.title.startsWith(title)) {
      notices.push({ id: frame.payload.id, bytes: Buffer.byteLength(text) });
    }
  });
  return { ready, notices, close: () => socket.terminate() };
}

test.skipIf(process.platform !== "linux" || !existsSync(bin))(
  "AU18 a shared Engine observes and delivers once across history sizes and subscriber counts",
  async () => {
    vi.stubEnv("HUHU_HOMECLI_HC_BIN", bin);
    const realTick = PlanScheduler.prototype.tick;
    let observations: PlanScheduler | undefined;
    const tick = vi.spyOn(PlanScheduler.prototype, "tick").mockImplementation(function (this: PlanScheduler) {
      // Keep the instance the Engine scheduled so the sample can drive its real tick.
      observations = tick.mock.contexts.at(-1) as PlanScheduler | undefined;
      return Promise.resolve();
    });
    const rpc = vi.spyOn(HerdrClient.prototype, "call");
    const reconcile = vi.spyOn(SessionsService.prototype, "reconcile");
    const notify = vi.spyOn(NotificationStore.prototype, "create");
    const history = vi.spyOn(PlanService.prototype, "history");
    const assertCosts = process.env.HUHU_AUTOMATION_COST_ASSERT !== "0";
    const samples = [];
    const cleanup = [];
    try {
      for (const historyCount of [0, 1_000, 10_000]) {
        fixture.now = new Date("2030-02-01T01:00:00.000Z");
        fixture.core = undefined;
        observations = undefined;
        const dir = mkdtempSync(path.join(tmpdir(), "huhu-au18-"));
        let engine: RunningEngine | undefined;
        let corePid: number | undefined;
        let endpoint: string | undefined;
        let shellPid: number | undefined;
        const sockets: ReturnType<typeof subscribe>[] = [];
        try {
          seedPluginPreferences(dir, { homecli: true });
          const running = (engine = await boot({ vaultPath: dir, create: true }));
          const [space] = (await call<{ id: string; revision: number }[]>(running, "homecli.workspaces.local.list", {}))
            .data;
          reconcile.mockClear();
          const session = (
            await call<{ id: string }>(running, "homecli.sessions.launch", {
              provider: "shell",
              spaceId: space!.id,
              spaceRevision: space!.revision,
              command: 'printf "%s" "$$" > .au18-shell-pid; exec sleep 90',
              requestId: randomUUID(),
            })
          ).data;
          const pidFile = path.join(dir, ".au18-shell-pid");
          await expect.poll(() => existsSync(pidFile) && Number(readFileSync(pidFile, "utf8"))).toBeGreaterThan(0);
          shellPid = Number(readFileSync(pidFile, "utf8"));
          const core = fixtureCore()!;
          const { pid, version } = await core.statusIfRunning(false);
          expect(pid).toEqual(expect.any(Number));
          corePid = pid!;
          endpoint = core.endpoint;
          const coreClient = core.connected!;
          const terminalList = () =>
            coreClient.call<{ terminals: { state: string; labels?: Record<string, string> }[] }>("terminal.list", {});
          const liveTerminals = (await terminalList()).terminals.filter(
            ({ state, labels }) => state === "live" && labels?.["huhu.session"] === session.id,
          );
          expect(liveTerminals).toHaveLength(1);
          expect(fixtureProcessRunning(shellPid)).toBe(true);
          // The initial Core subscription schedules a terminal.list of its own.
          // Finish that startup reconciliation before measuring any subscriber group.
          await expect.poll(() => reconcile.mock.calls.length, { timeout: 10_000 }).toBeGreaterThan(0);
          await Promise.all(reconcile.mock.results.map(({ value }) => value));
          const intentId = randomUUID();
          const {
            data: { plan },
          } = await call<{ plan: PlanSummary }>(running, "automations.plans.createUser", {
            actionId: "homecli.observe.status",
            target: { kind: "homecli-observation", id: session.id },
            intent: "enabled",
            trigger: { kind: "interval", every: 1, unit: "seconds" },
            params: {
              title,
              condition: "running",
              seconds: 1,
              stopAtTerminal: false,
              repeat: true,
              effect: "notification",
            },
            intentId,
          });
          await expect.poll(() => !!observations).toBe(true);
          const scheduler = observations! as PlanScheduler;
          fixture.now = new Date(fixture.now.getTime() + 1000);
          await realTick.call(scheduler);
          scheduler.plans.database.write((db) => {
            const record = getPlan(db, plan.planId)!;
            const first = db.prepare("SELECT occurrence_id FROM occurrences WHERE plan_id=?").get(plan.planId)!;
            const original = journalEntry(db, String(first["occurrence_id"]))!;
            const configuration = scheduler.plans.executionPlan(db, record).configuration!;
            for (let i = 0; i < historyCount; i++) {
              const stamp = new Date(Date.UTC(2030, 0, 1) + 1000 * i).toISOString();
              insertOccurrence(
                db,
                record.plan,
                configuration,
                null,
                original.occurrence.createdBy,
                { trigger: "scheduled", scheduledFor: stamp, slotKey: stamp },
                "UTC",
                Date.parse(stamp),
                {
                  state: "missed",
                  reason: "outside-schedule-window",
                },
              );
            }
          });
          const sample = async (clients: number, priorOccurrences: number) => {
            const viewers = Array.from({ length: clients }, () => subscribe(running));
            sockets.push(...viewers);
            await Promise.all(viewers.map((viewer) => viewer.ready));
            rpc.mockClear();
            notify.mockClear();
            history.mockClear();
            const before = coreResources(pid!);
            const started = performance.now();
            const cpu = process.cpuUsage();
            const wakes = tick.mock.calls.length;
            fixture.now = new Date(fixture.now.getTime() + 1_000);
            await realTick.call(observations);
            if (clients)
              await expect.poll(() => viewers.map(({ notices }) => notices.length)).toEqual(viewers.map(() => 1));
            const historyReads = history.mock.calls.length;
            const results = await Promise.all(
              viewers.map(async ({ notices }) => {
                const [catalogue, page] = await Promise.all([
                  call<{ plans: PlanSummary[] }>(running, "automations.plans.list", {
                    limit: 1,
                    actionId: "homecli.observe.status",
                  }),
                  call<{ occurrences: Occurrence[]; nextCursor: string | null }>(running, "automations.plans.history", {
                    planId: plan.planId,
                    limit: 5,
                  }),
                ]);
                expect(catalogue.data.plans).toMatchObject([
                  { planId: plan.planId, revision: plan.revision, lastOccurrence: { state: "completed" } },
                ]);
                expect(page.data.occurrences[0]?.occurrenceId).toBe(
                  catalogue.data.plans[0]?.lastOccurrence?.occurrenceId,
                );
                expect(page.data.occurrences).toHaveLength(Math.min(5, historyCount + priorOccurrences + 2));
                expect(Boolean(page.data.nextCursor)).toBe(historyCount + priorOccurrences + 2 > 5);
                return {
                  historyRows: page.data.occurrences.length,
                  responseBytes: catalogue.bytes + page.bytes,
                  notificationFrameBytes: notices[0]!.bytes,
                };
              }),
            );
            const terminalLists = rpc.mock.calls.filter(([method]) => method === "terminal.list").length;
            const notifications = notify.mock.calls.filter(([entry]) => entry.title.startsWith(title)).length;
            const after = coreResources(pid!);
            const used = process.cpuUsage(cpu);
            const wallMs = performance.now() - started;
            const queryCounts: Record<string, number> = {};
            for (const [method] of rpc.mock.calls) queryCounts[method] = (queryCounts[method] ?? 0) + 1;
            expect(terminalLists).toBeGreaterThan(0);
            expect(notifications).toBe(1);
            if (assertCosts) expect(historyReads).toBe(0);
            expect(new Set(viewers.flatMap(({ notices }) => notices.map(({ id }) => id))).size).toBe(
              Number(clients > 0),
            );
            const current = (
              await call<{ plans: PlanSummary[] }>(running, "automations.plans.list", {
                limit: 1,
                actionId: "homecli.observe.status",
              })
            ).data.plans.find(({ planId }) => planId === plan.planId)!;
            const id = current.lastOccurrence!.occurrenceId;
            const { occurrence } = (
              await call<{ occurrence: { timing: { scheduledFor: string }; actualAt: string; state: string } }>(
                running,
                "automations.plans.readOccurrence",
                { occurrenceId: id },
              )
            ).data;
            expect(occurrence.state).toBe("completed");
            const dueErrorMs = Date.parse(occurrence.actualAt) - Date.parse(occurrence.timing.scheduledFor);
            expect(dueErrorMs).toBeGreaterThanOrEqual(0);
            const schedulerWakeups = tick.mock.calls.length - wakes;
            viewers.forEach(({ close }) => close());
            return {
              historyCount,
              clients,
              terminalLists,
              notifications,
              historyReads,
              results,
              activeRules: 1,
              liveSessions: liveTerminals.length,
              coreVersion: version,
              dueErrorMs,
              schedulerWakeups,
              measuredTicks: 1,
              wallMs,
              engineCpuMs: (used.user + used.system) / 1000,
              engineRssBytes: process.memoryUsage.rss(),
              core: {
                queryCounts,
                cpuTicks: after.cpuTicks - before.cpuTicks,
                rssBytes: after.rssBytes,
                voluntaryContextSwitches: after.voluntaryContextSwitches - before.voluntaryContextSwitches,
              },
            };
          };
          const one = await sample(1, 0);
          const three = await sample(3, 1);
          const closed = await sample(0, 2);
          if (assertCosts) {
            expect(three.terminalLists).toBe(one.terminalLists);
            expect(three.historyReads).toBe(one.historyReads);
            expect(closed.terminalLists).toBe(one.terminalLists);
          }
          samples.push(one, three, closed);
        } finally {
          sockets.forEach(({ close }) => close());
          try {
            await fixtureCore()?.stop({ requireConfirmation: true });
            if (corePid && endpoint) {
              await expect
                .poll(
                  () =>
                    !existsSync(endpoint!) &&
                    !fixtureProcessRunning(corePid!) &&
                    !!shellPid &&
                    !fixtureProcessRunning(shellPid),
                )
                .toBe(true);
              cleanup.push({ historyCount, socketRemoved: true, coreReaped: true, sessionReaped: true });
            }
          } finally {
            await engine?.shutdown();
            rmSync(dir, { recursive: true, force: true });
          }
        }
      }
      const out = process.env["HUHU_AUTOMATION_COST_OUTPUT"];
      if (out) {
        mkdirSync(path.dirname(out), { recursive: true });
        writeFileSync(out, JSON.stringify({ node: process.version, cleanup, samples }, null, 2) + "\n");
      }
    } finally {
      tick.mockRestore();
      rpc.mockRestore();
      reconcile.mockRestore();
      notify.mockRestore();
      history.mockRestore();
      vi.unstubAllEnvs();
    }
  },
  45_000,
);
