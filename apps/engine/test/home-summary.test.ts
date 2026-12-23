import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import {
  CapabilityRegistry,
  type CapabilityContext,
  Dispatcher,
  defineCapability,
  GatewayAudit,
  IdempotencyStore,
  type PluginManager,
} from "@huhu/kernel";
import type { Vault, VaultIndex } from "@huhu/vault";
import { expect, test, vi, onTestFinished } from "vitest";
import { registerHomeSummary } from "../src/boot-home-summary.js";

function summary(call: unknown, disabled: string[] = []) {
  const registry = new CapabilityRegistry();
  const plugins = {
    isEnabled: (id: string) => !disabled.includes(id),
    status: (id: string) => ({ desiredEnabled: !disabled.includes(id) }),
  } as unknown as PluginManager;
  registerHomeSummary(
    registry,
    { id: "v", info: { name: "demo" } } as Vault,
    { entry: () => undefined } as unknown as VaultIndex,
    plugins,
    {
      current: {
        call,
        discover: () =>
          ["tasks.list", "notes.list", "notes.read", "automations.plans.summary"].map((name) => ({ name })),
      } as unknown as Dispatcher,
    },
  );
  const ctx: CapabilityContext = {
    requestId: "request",
    caller: "web:session",
    subject: "reader",
    signal: new AbortController().signal,
  };
  const def = registry.get("home.summary")!;
  return { ctx, read: async () => def.output.parse(await def.handler(ctx, {})) };
}
test("四路读取并行发起，正文按相同主体另行鉴权", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const call = vi.fn(
    async (_actor: string, { capability }: { capability: string }, _signal: AbortSignal, _subject: string) => {
      await gate;
      if (capability === "notes.read") return { ok: false, error: { code: "PERMISSION_DENIED" } };
      return {
        ok: true,
        data:
          capability === "notes.list"
            ? [{ path: "note.md", title: "note" }]
            : capability === "tasks.list"
              ? [{ id: "one" }]
              : { enabled: 2 },
      };
    },
  );
  const { ctx, read } = summary(call);
  const pending = read();
  expect(call.mock.calls.map(([, q]) => q)).toEqual([
    { requestId: "request", capability: "tasks.list", input: { status: ["open"] } },
    { requestId: "request", capability: "tasks.list", input: { category: "today", status: ["open"] } },
    { requestId: "request", capability: "notes.list", input: { filter: "all" } },
    { requestId: "request", capability: "automations.plans.summary", input: {} },
  ]);
  release();
  expect(await pending).toMatchObject({
    tasksOpen: 1,
    tasksToday: 1,
    notes: 1,
    plansEnabled: 2,
    recentNotes: [{ snippet: "" }],
    status: { notes: "ok", recentNotes: "denied" },
  });
  expect(call).toHaveBeenCalledTimes(5);
  for (const [actor, , signal, subject] of call.mock.calls)
    expect([actor, signal, subject]).toEqual([ctx.caller, ctx.signal, ctx.subject]);
});
test("停用不派发、无权不读正文，失败与可用的零条结果分开标记", async () => {
  const call = vi.fn(
    async (_actor: string, { capability, input }: { capability: string; input: { category?: string } }) => {
      if (capability === "notes.list") return { ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } };
      if (input.category) return { ok: false, error: { code: "INTERNAL" } };
      return { ok: true, data: [] };
    },
  );
  const { read } = summary(call, ["automations"]);
  expect(await read()).toMatchObject({
    enabled: { tasks: true, notes: true, automations: false },
    recentNotes: [],
    status: {
      tasksOpen: "ok",
      tasksToday: "unavailable",
      notes: "denied",
      recentNotes: "denied",
      plansEnabled: "disabled",
    },
  });
  expect(call).toHaveBeenCalledTimes(3);
});

test.each(["notes.read", "notes.list", "tasks.list", "automations.plans.summary"])(
  "真实 Dispatcher 返回前撤销 %s，其他字段仍可用",
  async (revoked) => {
    const dir = mkdtempSync(join(tmpdir(), "huhu-home-policy-"));
    onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
    const registry = new CapabilityRegistry();
    let release!: () => void, started!: () => void;
    const gate = new Promise<void>((r) => {
        release = r;
      }),
      waiting = new Promise<void>((r) => {
        started = r;
      });
    const choices: Record<string, boolean> = { "home.summary": true };
    for (const name of ["notes.list", "notes.read", "tasks.list", "automations.plans.summary"]) {
      choices[name] = true;
      registry.register(
        defineCapability({
          name,
          plugin: name.split(".")[0]!,
          scope: "read",
          exposable: true,
          defaultExposed: true,
          input: z.object({ path: z.string().optional() }).passthrough(),
          output: z.unknown(),
          handler: async (_ctx, input) => {
            if (name === "notes.list")
              return [
                { path: "first.md", title: "first" },
                { path: "second.md", title: "second" },
              ];
            if (name === "notes.read") {
              if (input.path === "second.md") {
                started();
                await gate;
              }
              return { text: "secret-" + input.path };
            }
            if (name === "tasks.list") return [{ id: "one" }];
            return { enabled: 2 };
          },
        }),
      );
    }
    const dispatcher = new Dispatcher({
      registry,
      isPluginEnabled: () => true,
      toolAccess: () => ({ state: "ready", revision: 1, choices }),
      grantedPermissions: () => [],
      pluginOrigin: () => "builtin",
      audit: new GatewayAudit(join(dir, "audit.ndjson")),
      idempotency: new IdempotencyStore(join(dir, "idem.ndjson")),
    });
    registerHomeSummary(
      registry,
      { id: "v", info: { name: "demo" } } as Vault,
      { entry: () => undefined } as unknown as VaultIndex,
      { status: () => ({ desiredEnabled: true }), isEnabled: () => true } as unknown as PluginManager,
      { current: dispatcher },
    );
    const pending = dispatcher.call(
      "cli",
      { capability: "home.summary", input: {}, requestId: "summary" },
      new AbortController().signal,
      "cli-test",
    );
    await waiting;
    await new Promise<void>((resolve) => setImmediate(resolve));
    choices[revoked] = false;
    release();
    const response = await pending;
    expect(response).toMatchObject({
      ok: true,
      data: {
        enabled: { notes: true, tasks: true, automations: true },
        notes: revoked === "notes.list" ? 0 : 2,
        tasksOpen: revoked === "tasks.list" ? 0 : 1,
        tasksToday: revoked === "tasks.list" ? 0 : 1,
        plansEnabled: revoked === "automations.plans.summary" ? 0 : 2,
        status: {
          notes: revoked === "notes.list" ? "denied" : "ok",
          recentNotes: revoked.startsWith("notes.") ? "denied" : "ok",
          tasksOpen: revoked === "tasks.list" ? "denied" : "ok",
          plansEnabled: revoked === "automations.plans.summary" ? "denied" : "ok",
        },
        recentNotes:
          revoked === "notes.list"
            ? []
            : [
                { snippet: revoked === "notes.read" ? "" : "secret-first.md" },
                { snippet: revoked === "notes.read" ? "" : "secret-second.md" },
              ],
      },
    });
    if (revoked.startsWith("notes.")) expect(JSON.stringify(response)).not.toContain("secret-");
  },
);
